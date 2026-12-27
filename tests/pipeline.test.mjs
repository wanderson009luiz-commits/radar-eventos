import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveTitulo, classificar, foraDoBrasil, mesmoAssunto, semRepetidos, tituloLimpo, urlLimpa } from '../supabase/functions/eventos-coleta/pipeline.js';

// Avaliação e leitura de data falsas: aqui só se testa o encaminhamento.
const deps = (extra = {}) => ({
  hoje: '2026-12-26',
  avaliar: () => ({ aceito: true, pontos: 10, categoria: 'encontro', motivo: null }),
  extrairDatas: () => null,
  extrairLocal: () => ({ uf: 'PE', cidade: 'Recife' }),
  ...extra,
});
const cand = (extra = {}) => ({ url: 'https://exemplo.com/a', titulo: 'Encontro de carros antigos no Recife', motor: 'teste', ...extra });

test('urlLimpa: tira rastreador, âncora e barra final; só https e sem usuário', () => {
  assert.equal(urlLimpa('https://Exemplo.com/a/?utm_source=x&fbclid=1#topo'), 'https://exemplo.com/a');
  assert.equal(urlLimpa('https://exemplo.com/?p=12'), 'https://exemplo.com/?p=12');
  assert.equal(urlLimpa('https://exemplo.com/a?id=3&gclid=z'), 'https://exemplo.com/a?id=3');
  for (const ruim of ['http://exemplo.com/a', 'javascript:alert(1)', 'https://u:s@exemplo.com/', '', null, 'nada']) assert.equal(urlLimpa(ruim), null, String(ruim));
});

test('tituloLimpo tira o nome do site no fim e limita o tamanho', () => {
  assert.equal(tituloLimpo('Encontro de carros antigos reúne colecionadores - G1'), 'Encontro de carros antigos reúne colecionadores');
  assert.equal(tituloLimpo('Encontro  de Fusca | Folha PE'), 'Encontro de Fusca | Folha PE');
  assert.equal(tituloLimpo('Drift no Recife'), 'Drift no Recife');
  assert.equal(tituloLimpo(`Encontro ${'x'.repeat(300)}`).length, 200);
});

test('foraDoBrasil: Portugal e domínios de fora; Porto Alegre e Porto de Galinhas passam', () => {
  assert.equal(foraDoBrasil('Encontro de clássicos em Lisboa', 'https://a.com/x'), true);
  assert.equal(foraDoBrasil('Encontro de carros', 'https://jornal.pt/x'), true);
  assert.equal(foraDoBrasil('Encontro em Porto Alegre', 'https://a.com.br/x'), false);
  assert.equal(foraDoBrasil('Encontro em Porto de Galinhas', 'https://a.com.br/x'), false);
});

test('notícia vira achado com data, cidade, fonte e pontos', () => {
  const r = classificar(cand({ url: 'https://www.exemplo.com/a?utm_medium=x', publicadoEm: '2026-12-20' }),
    deps({ extrairDatas: () => ({ inicio: '2027-01-10', fim: '2027-01-11', confianca: 'alta' }) }));
  assert.equal(r.destino, 'achado');
  assert.deepEqual(r.achado, {
    url: 'https://www.exemplo.com/a', titulo: 'Encontro de carros antigos no Recife', fonte: 'exemplo.com', motor: 'teste',
    categoria: 'encontro', uf: 'PE', cidade: 'Recife', data_inicio: '2027-01-10', data_fim: '2027-01-11', publicado_em: '2026-12-20', recorrencia: null, pontos: 50,
  });
});

test('data de baixa confiança não é gravada; o achado entra só se for convite recente', () => {
  const baixa = deps({ extrairDatas: () => ({ inicio: '2027-01-10', fim: null, confianca: 'baixa' }) });
  const r = classificar(cand({ titulo: 'Vem aí encontro de carros antigos no Recife', publicadoEm: '2026-12-20' }), baixa);
  assert.deepEqual([r.destino, r.achado?.data_inicio, r.achado?.data_fim], ['achado', null, null]);
  assert.equal(classificar(cand({ publicadoEm: '2026-12-20' }), baixa).motivo, 'sem_data');
});

test('barra: conteúdo proibido, sem link, fora do Brasil, sem relevância, passado e notícia velha sem data', () => {
  const m = (c, d = deps()) => classificar(c, d).motivo;
  assert.equal(m(cand({ titulo: 'Curso de funilaria no Recife' })), 'curso');
  assert.equal(m(cand({ resumo: 'Vai ter moto também' })), 'moto');
  assert.equal(m(cand({ url: 'http://exemplo.com' })), 'sem_link');
  assert.equal(m(cand({ titulo: 'Encontro de clássicos em Lisboa' })), 'fora_do_brasil');
  assert.equal(m(cand(), deps({ avaliar: () => ({ aceito: false, pontos: 0 }) })), 'sem_relevancia');
  assert.equal(m(cand(), deps({ extrairDatas: () => ({ inicio: '2026-12-01', confianca: 'alta' }) })), 'passou');
  assert.equal(m(cand({ publicadoEm: '2026-09-01' })), 'sem_data');
});

test('fonte estruturada vira evento; fonte só de carro é avaliada só pelos vetos', () => {
  const avaliar = (titulo, resumo, opcoes) => {
    assert.deepEqual(opcoes, { fonteDeCarro: true });
    return { aceito: true, pontos: 5, categoria: 'encontro', motivo: 'ok' };
  };
  const r = classificar(cand({ soCarro: true, evento: { data_inicio: '2027-02-10', hora_inicio: '09:00', uf: 'ba', cidade: 'Salvador' } }), deps({ avaliar }));
  assert.equal(r.destino, 'evento');
  assert.deepEqual([r.item.data_inicio, r.item.data_fim, r.item.hora_inicio, r.item.uf, r.item.cidade, r.item.categoria], ['2027-02-10', null, '09:00', 'BA', 'Salvador', 'encontro']);
  const m = (evento) => classificar(cand({ soCarro: true, evento }), deps()).motivo;
  assert.equal(m({ data_inicio: '2027-02-10', uf: 'XX' }), 'sem_estado');
  assert.equal(m({ data_inicio: '2026-12-01', uf: 'PE' }), 'passou');
  assert.equal(m({ data_inicio: '2035-01-01', uf: 'PE' }), 'data_longe');
});

test('semRepetidos: mesmo link ou mesmo assunto ficam uma vez, preferindo quem tem data', () => {
  const a = { url: 'https://a.com/1', titulo: 'Encontro de Fusca em Recife', data_inicio: null, pontos: 40 };
  const b = { url: 'https://b.com/2', titulo: 'Em Recife, encontro de Fusca', data_inicio: null, pontos: 10 };
  const c = { url: 'https://a.com/1', titulo: 'Encontro de Fusca em Recife', data_inicio: '2027-01-10', pontos: 5 };
  assert.equal(chaveTitulo(a.titulo), chaveTitulo(b.titulo));
  assert.deepEqual(semRepetidos([a, b, c]), [c]);
  assert.deepEqual(semRepetidos([a, b]), [a]);
});

test('mesmoAssunto: a mesma notícia em sites diferentes junta; eventos diferentes não', () => {
  const t = (titulo, data_inicio = null, uf = null) => ({ titulo, data_inicio, uf });
  assert.ok(mesmoAssunto(t('MotorShow Pernambuco chega à 10ª edição com mais de 40 veículos'), t('ÚLTIMOS DIAS: MotorShow Pernambuco no RioMar Recife')));
  assert.ok(mesmoAssunto(t('Autonor 2027 em Olinda', '2027-09-15'), t('Feira Autonor acontece em setembro', '2027-09-15')));
  for (const [x, y] of [
    [t('Encontro de Jipeiros do Sertão'), t('Encontro de Jipeiros de Gravatá')],
    [t('Encontro de carros antigos no Recife'), t('Encontro de carros antigos em Caruaru')],
    [t('Encontro Os Cabas', '2027-01-19'), t('Encontro Os Cabas', '2027-02-16')],
    [t('Volksfriends', null, 'SC'), t('Volksfriends Nordeste', null, 'PE')],
    [t('Exposição de carros antigos'), t('Passeio de Opalas')],
  ]) assert.equal(mesmoAssunto(x, y), false, `${x.titulo} x ${y.titulo}`);
});

test('com o filtro de verdade: o que é vetado numa fonte de carro não entra', async () => {
  const { avaliar } = await import('../supabase/functions/eventos-coleta/relevancia.js');
  const m = (titulo, resumo) => classificar(cand({ soCarro: true, titulo, resumo, evento: { data_inicio: '2027-02-10', uf: 'PE' } }), deps({ avaliar }));
  assert.equal(m('Leilão de relíquias').motivo, 'sem_relevancia');
  assert.equal(m('Moto Encontro').motivo, 'moto');
  assert.equal(m('Caruaru Retrô').destino, 'evento');
  assert.equal(m('Encontro de antigos com food truck').destino, 'evento');
});

test('achado só com data firme à frente, encontro fixo recente ou convite novo; recado do que já houve sai', () => {
  // Como o leitor de verdade: sem data de publicação, só lê data com o ano escrito.
  const comData = deps({ extrairDatas: (texto, pub) => (pub || /2027/.test(texto) ? { inicio: '2027-01-10', fim: null, confianca: 'alta' } : null) });
  const convite = 'Vem aí o encontro de carros antigos no Recife';
  const r = (c, d = deps()) => classificar(cand(c), d);
  assert.equal(r({}).motivo, 'sem_data');
  assert.equal(r({ publicadoEm: '2026-12-20' }).motivo, 'sem_data');
  assert.equal(r({ titulo: convite, publicadoEm: '2026-12-20' }).destino, 'achado');
  assert.equal(r({ titulo: convite, publicadoEm: '2026-12-01' }).motivo, 'sem_data');
  assert.equal(r({ titulo: convite }).motivo, 'sem_data');
  assert.equal(r({ titulo: 'Encontro de carros antigos reuniu multidão no Recife', publicadoEm: '2026-12-20' }).motivo, 'passou');
  assert.equal(r({ publicadoEm: '2026-06-01' }, comData).destino, 'achado');
  assert.equal(r({ titulo: 'Encontro de carros no Recife em 10/01/2027' }, comData).destino, 'achado');
  assert.equal(r({}, comData).motivo, 'sem_data');
});

test('lista, agenda e "como fazer" não são convite', () => {
  const d = deps({ extrairDatas: () => ({ inicio: '2027-01-10', fim: null, confianca: 'alta' }) });
  for (const titulo of [
    'Agenda de eventos de carros antigos no Brasil', 'Calendário de carros antigos 2027: as novas datas anunciadas',
    'Encontros de carros antigos 2027: as primeiras datas confirmadas', 'Encontros de carros antigos em janeiro de 2027: agenda',
    'Exposição de carros antigos: como levar o seu carro a um encontro',
  ]) assert.equal(classificar(cand({ titulo }), d).motivo, 'lista_ou_guia', titulo);
  assert.equal(classificar(cand({ titulo: 'Encontro Corollovers no Recife: veja como participar' }), d).destino, 'achado');
});

test('achado precisa ser do Nordeste: cidade no título vale mais; site do governo diz o estado', async () => {
  const { extrairDatas, extrairLocal } = await import('../supabase/functions/eventos-coleta/extrair.js');
  const d = deps({ extrairDatas, extrairLocal });
  const r = (titulo, resumo = '', url = 'https://exemplo.com/a') => classificar(cand({ titulo: `${titulo} dia 10/01/2027`, resumo, url }), d);
  assert.equal(r('Encontro de carros no Recife', 'Vêm clubes de São Paulo e de Curitiba - PR').achado?.cidade, 'Recife');
  assert.equal(r('Encontro de carros em Curitiba').motivo, 'fora_da_regiao');
  assert.equal(r('Encontro de carros antigos').motivo, 'sem_local');
  assert.equal(r('Encontro de carros antigos', '', 'https://mucuri.ba.gov.br/noticia').achado?.uf, 'BA');
});

test('encontro fixo ("toda terceira terça-feira"): guarda a repetição, mesmo com anúncio de meses atrás', async () => {
  const { extrairDatas, extrairLocal, detectarRecorrencia } = await import('../supabase/functions/eventos-coleta/extrair.js');
  const { avaliar } = await import('../supabase/functions/eventos-coleta/relevancia.js');
  const real = deps({ avaliar, extrairDatas, extrairLocal, detectarRecorrencia });
  const fixo = 'Encontro de carros antigos no Recife acontece toda terceira terça-feira do mês';
  const r = classificar(cand({ motor: 'keenable', titulo: fixo, publicadoEm: '2026-05-10' }), real);
  assert.equal(r.destino, 'achado', JSON.stringify(r));
  assert.match(r.achado.recorrencia, /terceira ter/i);
  assert.deepEqual([r.achado.data_inicio, r.achado.cidade, r.achado.uf], [null, 'Recife', 'PE']);
  assert.equal(classificar(cand({ titulo: fixo, publicadoEm: '2024-05-10' }), real).motivo, 'sem_data');
  assert.equal(classificar(cand({ titulo: fixo }), real).motivo, 'sem_data');
});
