import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planoDoEvento, podeAdicionarNaAgenda, urlGoogleAgenda } from '../js/regras/agenda.js';

const seed = JSON.parse(readFileSync(new URL('../supabase/seed/dados-iniciais.json', import.meta.url), 'utf8'));
const por = (slug) => seed.find((i) => i.slug === slug);
const HOJE = '2026-11-20';
const BASE = { nome: 'Encontro de Teste', categoria: 'encontro', uf: 'PE', cidade: 'Recife', data_confirmada: true };
const params = (ev) => new URL(urlGoogleAgenda(ev)).searchParams;

test('planoDoEvento: vários dias vira dia inteiro, com o fim no dia seguinte ao último', () => {
  const p = planoDoEvento({ ...BASE, data_inicio: '2026-11-20', data_fim: '2026-11-22' });
  assert.equal(p.titulo, 'Encontro de Teste');
  assert.deepEqual(p.dia, { inicio: '2026-11-20', fimExclusivo: '2026-11-23' });
  assert.equal(p.horario, null);
  assert.equal(p.local, 'Recife - PE');
  assert.match(p.descricao, /Radar de Eventos\.$/);
});

test('planoDoEvento: um dia com início e fim vira horário no fuso do evento, e só um dos dois (dia ou horário) existe', () => {
  const p = planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30:00' });
  assert.deepEqual(p.horario, { dia: '2026-12-05', de: '18:00:00', ate: '22:30:00', fuso: 'America/Sao_Paulo' });
  assert.equal(p.dia, null);
  assert.equal(planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30', fuso: 'America/Recife' }).horario.fuso, 'America/Recife');
  assert.equal(planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30', fuso: 'x; drop table' }).horario.fuso, 'America/Sao_Paulo');
  assert.equal(planoDoEvento({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '25:00', hora_fim: '26:00' }).horario, null, 'hora impossível não vira horário');
});

test('planoDoEvento: título e descrição são os mesmos do link, e sem data válida o plano é null', () => {
  const ev = { ...BASE, data_confirmada: false, fontes_divergem: true, data_inicio: '2026-12-05' };
  const p = planoDoEvento(ev);
  assert.equal(p.titulo, 'Encontro de Teste (data a confirmar)');
  assert.equal(p.titulo, params(ev).get('text'));
  assert.equal(p.descricao, params(ev).get('details'));
  assert.equal(planoDoEvento({ ...BASE }), null);
  assert.equal(planoDoEvento({ ...BASE, data_inicio: '2026-02-30' }), null);
  assert.equal(planoDoEvento({ ...BASE, nome: '  ', data_inicio: '2026-12-05' }), null);
});

test('o link abre o Google Agenda na página de novo evento (ação TEMPLATE) e leva o nome', () => {
  const u = new URL(urlGoogleAgenda({ ...BASE, data_inicio: '2026-12-05' }));
  assert.equal(u.origin, 'https://calendar.google.com');
  assert.equal(u.pathname, '/calendar/render');
  assert.equal(u.searchParams.get('action'), 'TEMPLATE');
  assert.equal(u.searchParams.get('text'), 'Encontro de Teste');
});

test('um dia sem horário vira evento de dia inteiro: o fim vale o dia seguinte (o Google conta o fim como exclusivo)', () => {
  const p = params({ ...BASE, data_inicio: '2026-12-05' });
  assert.equal(p.get('dates'), '20261205/20261206');
  assert.equal(p.get('ctz'), null);
});

test('vários dias: do primeiro ao último dia, fim no dia seguinte ao último', () => {
  assert.equal(params({ ...BASE, data_inicio: '2026-11-20', data_fim: '2026-11-22' }).get('dates'), '20261120/20261123');
});

test('virada de mês, de ano e ano bissexto', () => {
  assert.equal(params({ ...BASE, data_inicio: '2026-12-30', data_fim: '2026-12-31' }).get('dates'), '20261230/20270101');
  assert.equal(params({ ...BASE, data_inicio: '2027-02-28' }).get('dates'), '20270228/20270301');
  assert.equal(params({ ...BASE, data_inicio: '2028-02-28' }).get('dates'), '20280228/20280229');
  assert.equal(params({ ...BASE, data_inicio: '2028-02-29' }).get('dates'), '20280229/20280301');
});

test('um dia com início e fim vira evento com horário, no fuso do evento', () => {
  const p = params({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30:00' });
  assert.equal(p.get('dates'), '20261205T180000/20261205T223000');
  assert.equal(p.get('ctz'), 'America/Sao_Paulo');
  assert.equal(params({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30', fuso: 'America/Recife' }).get('ctz'), 'America/Recife');
  assert.equal(params({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30', fuso: 'x; drop table' }).get('ctz'), 'America/Sao_Paulo');
});

test('horário em vários dias não vira um evento contínuo: fica dia inteiro e o horário vai na descrição', () => {
  const drift = params(por('recife-drift-show-2026'));
  assert.equal(drift.get('dates'), '20261128/20261130');
  assert.equal(drift.get('ctz'), null);
  assert.match(drift.get('details'), /Horário: 11h às 20h/);
});

test('só início, ou fim antes do início, também ficam dia inteiro com o horário na descrição', () => {
  const soInicio = params({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '18:00' });
  assert.equal(soInicio.get('dates'), '20261205/20261206');
  assert.match(soInicio.get('details'), /Horário: a partir das 18h/);
  const viraNoite = params({ ...BASE, data_inicio: '2026-12-05', hora_inicio: '22:00', hora_fim: '02:00' });
  assert.equal(viraNoite.get('dates'), '20261205/20261206');
  assert.match(viraNoite.get('details'), /Horário: 22h às 2h/);
});

test('data não confirmada: o título e a descrição avisam para conferir antes de ir', () => {
  const p = params({ ...BASE, data_confirmada: false, data_inicio: '2026-12-05' });
  assert.equal(p.get('text'), 'Encontro de Teste (data a confirmar)');
  assert.match(p.get('details'), /^ATENÇÃO: a data ainda não foi confirmada pelo organizador\. Confira antes de ir\./);
});

test('data confirmada: título limpo e sem aviso', () => {
  const p = params({ ...BASE, data_inicio: '2026-12-05' });
  assert.equal(p.get('text'), 'Encontro de Teste');
  assert.doesNotMatch(p.get('details'), /ATENÇÃO/);
});

test('fontes divergentes: a descrição avisa, mesmo com a data confirmada', () => {
  const p = params({ ...BASE, fontes_divergem: true, data_inicio: '2026-12-05' });
  assert.match(p.get('details'), /As fontes divergem sobre a data\. Confira antes de ir\./);
});

test('a descrição leva preço, site, ingresso (só se for outro link) e Instagram', () => {
  const drift = params(por('recife-drift-show-2026')).get('details');
  assert.match(drift, /Preço: R\$ 44,50 a R\$ 596,00/);
  assert.match(drift, /Site oficial: https:\/\/www\.sympla\.com\.br\/evento\/recife-drift-show-2026\/3429130/);
  assert.doesNotMatch(drift, /Ingressos:/);
  assert.match(params(por('rota-67-festival-10-anos')).get('details'), /Instagram: https:\/\/www\.instagram\.com\/rota67alenda\//);
  const outro = params({ ...BASE, data_inicio: '2026-12-05', link_oficial: 'https://exemplo.com.br/', link_ingresso: 'https://ingressos.exemplo.com.br/x' }).get('details');
  assert.match(outro, /Ingressos: https:\/\/ingressos\.exemplo\.com\.br\/x/);
  assert.match(params({ ...BASE, data_inicio: '2026-12-05', gratuito: true }).get('details'), /Preço: Gratuito/);
  assert.doesNotMatch(params({ ...BASE, data_inicio: '2026-12-05' }).get('details'), /Preço:/);
  assert.match(params({ ...BASE, data_inicio: '2026-12-05' }).get('details'), /Radar de Eventos\.$/);
});

test('link que não é https não entra na descrição', () => {
  const p = params({ ...BASE, data_inicio: '2026-12-05', link_oficial: 'javascript:alert(1)', instagram: 'não é @ válido' });
  assert.doesNotMatch(p.get('details'), /javascript:|Site oficial|Instagram/);
  const telefone = params({ ...BASE, data_inicio: '2026-12-05', link_oficial: 'tel:+5581999999999', link_ingresso: 'http://sem-https.exemplo.com.br/' });
  assert.doesNotMatch(telefone.get('details'), /tel:|Site oficial|Ingressos|http:/);
});

test('o local junta endereço e cidade; sem cidade e sem endereço não manda local', () => {
  assert.equal(params(por('recife-drift-show-2026')).get('location'), 'Centro de Convenções de Pernambuco, Av. Prof. Andrade Bezerra s/n, Salgadinho, Olinda - PE');
  assert.equal(params({ ...BASE, data_inicio: '2026-12-05' }).get('location'), 'Recife - PE');
  assert.equal(params({ ...BASE, cidade: '', data_inicio: '2026-12-05' }).get('location'), null);
  assert.equal(params({ ...BASE, pais: 'DE', uf: null, cidade: 'Stuttgart', data_inicio: '2026-12-05' }).get('location'), 'Stuttgart, DE');
});

test('caracteres especiais no nome (&, #, %, +, aspas, acento, emoji, HTML, quebra de linha) chegam inteiros e nada vira outro parâmetro', () => {
  const nome = 'Rock & Roll #1 100% +café "ação" <img src=x onerror=alert(1)> 🚗\nlinha 2';
  const u = new URL(urlGoogleAgenda({ ...BASE, nome, data_inicio: '2026-12-05' }));
  assert.equal(u.searchParams.get('text'), nome);
  assert.deepEqual([...u.searchParams.keys()], ['action', 'text', 'dates', 'details', 'location']);
  assert.equal(u.searchParams.getAll('text').length, 1);
});

test('descrição enorme é cortada pelo fim, sem quebrar emoji, e o link nunca passa de 4000 caracteres (um emoji vira 12 no link)', () => {
  const ev = { ...BASE, data_confirmada: false, data_inicio: '2026-12-05', preco_texto: '🚗'.repeat(3000) };
  const link = urlGoogleAgenda(ev);
  assert.ok(link.length <= 4000, `link com ${link.length} caracteres`);
  const detalhes = new URL(link).searchParams.get('details');
  assert.ok(Array.from(detalhes).length <= 900, `descrição com ${Array.from(detalhes).length} caracteres`);
  assert.ok(!/[\uD800-\uDBFF]$/.test(detalhes) && !/^[\uDC00-\uDFFF]/.test(detalhes), 'sem emoji partido');
  assert.match(detalhes, /^ATENÇÃO: a data ainda não foi confirmada/, 'o aviso importante fica no começo e sobrevive ao corte');
  assert.match(detalhes, /…$/);
  // Links normais ficam inteiros, sem corte nenhum.
  const normal = urlGoogleAgenda({ ...BASE, data_inicio: '2026-12-05', preco_texto: 'R$ 50,00' });
  assert.match(new URL(normal).searchParams.get('details'), /Radar de Eventos\.$/);
});

test('sem data ou com data inválida não monta link (e não quebra a lista)', () => {
  assert.equal(urlGoogleAgenda({ ...BASE }), null);
  assert.equal(urlGoogleAgenda({ ...BASE, data_inicio: null }), null);
  assert.equal(urlGoogleAgenda({ ...BASE, data_inicio: 'amanhã' }), null);
  assert.equal(urlGoogleAgenda({ ...BASE, data_inicio: '2026-02-30' }), null);
  assert.equal(urlGoogleAgenda({ ...BASE, data_inicio: '2026-12-05', data_fim: 'depois' }), null);
});

test('só acontecendo e futuro podem ir para a agenda; cancelado, adiado e sem data não', () => {
  const ev = { ...BASE, data_inicio: '2026-12-05' };
  assert.equal(podeAdicionarNaAgenda(ev, HOJE), true);
  assert.equal(podeAdicionarNaAgenda({ ...ev, data_inicio: '2026-11-20', data_fim: '2026-11-22' }, HOJE), true);
  assert.equal(podeAdicionarNaAgenda({ ...ev, situacao_manual: 'cancelado' }, HOJE), false);
  assert.equal(podeAdicionarNaAgenda({ ...ev, situacao_manual: 'adiado' }, HOJE), false);
  assert.equal(podeAdicionarNaAgenda({ ...BASE, situacao_manual: 'sem_data' }, HOJE), false);
  assert.equal(podeAdicionarNaAgenda({ ...ev, data_inicio: '2026-11-01' }, HOJE), false);
  assert.equal(podeAdicionarNaAgenda({ ...ev, data_inicio: 'amanhã' }, HOJE), false);
});

test('os 10 dados iniciais: os 8 com data geram link, com o nome certo e curto; os 2 em espera não geram', () => {
  const comData = seed.filter((i) => i.data_inicio);
  const semData = seed.filter((i) => !i.data_inicio);
  assert.equal(comData.length, 8);
  assert.equal(semData.length, 2);
  for (const item of comData) {
    const url = urlGoogleAgenda(item);
    const esperado = item.data_confirmada ? item.nome : `${item.nome} (data a confirmar)`;
    assert.equal(new URL(url).searchParams.get('text'), esperado, item.slug);
    assert.ok(url.length < 2000, `${item.slug}: link com ${url.length} caracteres`);
    assert.equal(podeAdicionarNaAgenda(item, HOJE), true, item.slug);
  }
  for (const item of semData) {
    assert.equal(urlGoogleAgenda(item), null, item.slug);
    assert.equal(podeAdicionarNaAgenda(item, HOJE), false, item.slug);
  }
});
