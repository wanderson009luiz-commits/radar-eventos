import test from 'node:test';
import assert from 'node:assert/strict';
import { slugDoItem, varrer } from '../supabase/functions/eventos-coleta/varredura.js';
import { avaliar } from '../supabase/functions/eventos-coleta/relevancia.js';

const HOJE = '2026-12-26';

/** Banco de mentira, guardando o que foi gravado. */
function banco({ catalogo = [], achados = [] } = {}) {
  const b = {
    catalogo: [...catalogo], achados: [...achados], execucoes: [], atualizados: [],
    async porUrl(url) { return b.catalogo.find((c) => c.url === url) ?? null; },
    async mesmoDia(data, cidade) { return b.catalogo.filter((c) => c.data_inicio === data && (c.cidade ?? '') === (cidade ?? '')).map((c) => c.nome); },
    async inserir(i) { b.catalogo.push({ id: b.catalogo.length + 1, origem: 'coleta', ...i }); },
    async atualizar(id, i) { b.atualizados.push([id, i.data_inicio]); },
    async achadosRecentes() { return [...b.achados]; },
    async inserirAchado(a) {
      if (b.achados.some((x) => x.url === a.url)) return false;
      b.achados.push(a);
      return true;
    },
    async registrarExecucao(r) { b.execucoes.push(r); },
  };
  return b;
}

/** Relógio de mentira: a pausa anda o tempo. */
function relogio() {
  let t = 0;
  const pausas = [];
  return { agora: () => t, pausa: async (ms) => { pausas.push(ms); t += ms; }, andar: (ms) => { t += ms; }, pausas };
}

const resposta = (corpo, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => corpo });
const deps = {
  avaliar,
  extrairDatas: (texto) => (/10\/01\/2027/.test(texto) ? { inicio: '2027-01-10', fim: null, confianca: 'alta' } : null),
  extrairLocal: (texto) => (/Recife/.test(texto) ? { uf: 'PE', cidade: 'Recife', confianca: 'alta' } : null),
};
const pedido = (id, candidatos, extra = {}) => ({ id, motor: id.split(':')[0], url: `https://${id.split(':')[0]}.com/x`, ler: () => candidatos, ...extra });
const cand = (url, titulo, extra = {}) => ({ url, titulo, motor: 'teste', publicadoEm: '2026-12-20', ...extra });
const rodar = (pedidos, extra = {}) => {
  const r = relogio();
  const repo = extra.repo ?? banco();
  const http = extra.http ?? (async () => resposta(''));
  return { repo, r, promessa: varrer({ grupo: 'teste', pedidos, http, repo, hoje: HOJE, deps, pausa: r.pausa, agora: r.agora, ...extra }) };
};

test('grava o achado novo, ignora lixo e repetido, e registra a execução uma vez', async () => {
  const { repo, promessa } = rodar([
    pedido('a:1', [
      cand('https://j1.com/a', 'Encontro de carros antigos no Recife em 10/01/2027'),
      cand('https://j2.com/b', 'Encontro de carros antigos no Recife em 10/01/2027'),
      cand('https://j3.com/c', 'Curso de funilaria no Recife'),
      cand('https://j4.com/d', 'Prefeito entrega obras no Recife'),
    ]),
  ]);
  const resumo = await promessa;
  assert.equal(resumo.achados_novos, 1);
  assert.deepEqual(resumo.ignorados, { curso: 1, sem_relevancia: 1, repetido: 1 });
  assert.equal(repo.achados[0].data_inicio, '2027-01-10');
  assert.equal(repo.execucoes.length, 1);
  assert.deepEqual([resumo.fontes_ok, resumo.fontes_falha, resumo.falhas], [1, 0, []]);
});

test('não repete o que já foi achado nem o que já está na agenda', async () => {
  const repo = banco({
    achados: [{ url: 'https://velho.com/1', titulo: 'MotorShow Pernambuco chega ao RioMar', data_inicio: null, uf: null }],
    catalogo: [
      { id: 1, url: 'https://agenda.com/x', nome: 'Feira Autonor', data_inicio: '2027-01-10', cidade: 'Recife', origem: 'manual' },
    ],
  });
  const { promessa } = rodar([
    pedido('a:1', [
      cand('https://novo.com/2', 'Exposição de carros MotorShow Pernambuco segue no Recife até 10/01/2027'),
      cand('https://agenda.com/x', 'Encontro de Opalas no Recife em 10/01/2027'),
      cand('https://outro.com/3', 'Autonor, a feira automotiva, no Recife em 10/01/2027'),
    ]),
  ], { repo });
  const resumo = await promessa;
  assert.equal(resumo.achados_novos, 0);
  assert.deepEqual(resumo.ignorados, { ja_achado: 1, ja_na_agenda: 2 });
});

test('evento estruturado entra na agenda uma vez, muda de data só se veio da coleta', async () => {
  const evento = (data) => ({ soCarro: true, evento: { data_inicio: data, uf: 'PE', cidade: 'Gravatá' } });
  const repo = banco({ catalogo: [
    { id: 1, url: 'https://m.com/meu', nome: 'Encontro X', data_inicio: '2027-03-01', cidade: 'Gravatá', origem: 'coleta' },
    { id: 2, url: 'https://m.com/manual', nome: 'Encontro Y', data_inicio: '2027-04-01', cidade: 'Gravatá', origem: 'manual' },
  ] });
  const { promessa } = rodar([
    pedido('maxicar:PE', [
      cand('https://m.com/meu', 'Encontro X', evento('2027-03-08')),
      cand('https://m.com/manual', 'Encontro Y', evento('2027-04-08')),
      cand('https://m.com/novo', 'XX Encontro Pernambucano', evento('2027-10-24')),
      cand('https://m.com/repetido', 'Encontro Pernambucano de Antigos', evento('2027-10-24')),
    ]),
  ], { repo });
  const resumo = await promessa;
  assert.deepEqual([resumo.eventos_novos, resumo.atualizados, resumo.ignorados], [1, 1, { ja_estava: 1, repetido: 1 }]);
  assert.deepEqual(repo.atualizados, [[1, '2027-03-08']]);
  assert.equal(repo.catalogo.at(-1).slug, 'teste-novo-2027-10-24');
});

test('robots.txt: proibido não é pedido; sem arquivo pode; fora do ar não pode', async () => {
  for (const [robots, pede] of [[resposta('User-agent: *\nDisallow: /x'), false], [resposta('', 404), true], [resposta('', 500), false], ['erro', false]]) {
    const pedidos = [];
    const http = async (url) => {
      if (url.endsWith('/robots.txt')) {
        if (robots === 'erro') throw new Error('sem rede');
        return robots;
      }
      pedidos.push(url);
      return resposta('');
    };
    const { promessa } = rodar([pedido('site:1', [], { robots: true })], { http });
    const resumo = await promessa;
    assert.equal(pedidos.length, pede ? 1 : 0);
    assert.equal(resumo.falhas.length, pede ? 0 : 1);
  }
});

test('espera 1 segundo entre pedidos ao mesmo servidor e conta as fontes que responderam ou falharam', async () => {
  const http = async (url) => (url.includes('quebrado') ? resposta('', 429) : resposta(''));
  const { r, promessa } = rodar([pedido('a:1', []), pedido('a:2', []), pedido('b:1', []), pedido('quebrado:1', [])], { http });
  const resumo = await promessa;
  assert.deepEqual(r.pausas, [1000]);
  assert.deepEqual([resumo.fontes_ok, resumo.fontes_falha], [2, 1]);
  assert.deepEqual(resumo.falhas, ['quebrado:1: HTTP 429']);
});

test('resposta que não dá para ler vira falha, não derruba a rodada', async () => {
  const { repo, promessa } = rodar([
    pedido('a:1', [], { ler: () => JSON.parse('<html>') }),
    pedido('b:1', [cand('https://j.com/a', 'Encontro de carros antigos no Recife em 10/01/2027')]),
  ]);
  const resumo = await promessa;
  assert.equal(resumo.falhas.length, 1);
  assert.equal(repo.achados.length, 1);
});

test('passou do tempo: o que sobrou fica para a próxima e o que já veio é gravado', async () => {
  const r = relogio();
  const repo = banco();
  const http = async () => { r.andar(60_000); return resposta(''); };
  const resumo = await varrer({
    grupo: 'teste', repo, hoje: HOJE, deps, http, pausa: r.pausa, agora: r.agora, limiteMs: 100_000,
    pedidos: [pedido('a:1', [cand('https://j.com/a', 'Encontro de carros antigos no Recife em 10/01/2027')]), pedido('b:1', []), pedido('c:1', [])],
  });
  assert.equal(resumo.achados_novos, 1);
  assert.match(resumo.falhas[0], /^c:1: ficou para a próxima/);
});

test('soma as contagens de uma coleta que já rodou no mesmo grupo', async () => {
  const { promessa } = rodar([pedido('maxicar:1', [])], { inicial: { eventos_novos: 3, ignorados: { passou: 2 }, falhas: ['PE: HTTP 500'], responderam: ['colecionadores'] } });
  const resumo = await promessa;
  assert.deepEqual([resumo.eventos_novos, resumo.fontes_ok, resumo.ignorados, resumo.falhas], [3, 2, { passou: 2 }, ['PE: HTTP 500']]);
});

test('fonte em duas etapas: o segundo pedido sai na mesma fila, 1 segundo depois', async () => {
  const vistos = [];
  const http = async (url) => { vistos.push(url); return resposta(''); };
  const { repo, r, promessa } = rodar([pedido('a:1', [], {
    seguir: () => [pedido('a:2', [cand('https://j.com/a', 'Encontro de carros antigos no Recife em 10/01/2027')])],
  })], { http });
  const resumo = await promessa;
  assert.deepEqual(vistos, ['https://a.com/x', 'https://a.com/x']);
  assert.deepEqual(r.pausas, [1000]);
  assert.equal(repo.achados.length, 1);
  assert.equal(resumo.fontes_ok, 1);
});

test('slugDoItem: fonte, fim do endereço e data, sem acento', () => {
  assert.equal(slugDoItem({ motor: 'maxicar', url: 'https://m.com/2026/12/xx-encontro-de-gravatá/?a=1', data_inicio: '2027-10-24' }), 'maxicar-xx-encontro-de-gravata-2027-10-24');
});
