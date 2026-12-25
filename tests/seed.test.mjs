import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { statusDe, somarDias } from '../js/regras/datas.js';
import { conteudoProibido } from '../js/regras/filtros.js';
import { gerarSql, LOTES } from '../scripts/gerar-seed.mjs';

const raiz = new URL('../', import.meta.url);
const ler = (arquivo) => readFileSync(new URL(arquivo, raiz), 'utf8');
const itens = JSON.parse(ler('supabase/seed/dados-iniciais.json'));
const lotes = LOTES.map((l) => ({ ...l, itens: JSON.parse(ler(l.json)) }));
const todos = lotes.flatMap((l) => l.itens);
const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

test('são 10 itens: 3 eventos, 5 encontros e 2 palestras em espera', () => {
  assert.equal(itens.length, 10);
  const contagem = {};
  for (const i of itens) contagem[i.categoria] = (contagem[i.categoria] ?? 0) + 1;
  assert.deepEqual(contagem, { evento: 3, encontro: 5, palestra: 2 });
});

test('nenhum item é proibido (nome, nota, local e tags), em todos os lotes', () => {
  for (const i of todos) {
    const texto = [i.nome, i.nota_catalogo, i.local_endereco, ...(i.tags ?? [])].join(' ');
    assert.deepEqual(conteudoProibido(texto), { proibido: false, motivo: null }, i.slug);
  }
});

test('itens de coleta: origem marcada, data da checagem e pelo menos uma fonte https', () => {
  for (const lote of lotes.slice(1)) {
    for (const i of lote.itens) {
      assert.equal(i.origem, 'coleta', i.slug);
      assert.match(i.checado_em, /^\d{4}-\d{2}-\d{2}$/, i.slug);
      assert.ok((i.fontes ?? []).length >= 1, `sem fonte: ${i.slug}`);
    }
  }
});

test('campos válidos: slug único, datas, UF, links https, instagram, tamanhos do banco e sem telefone', () => {
  const slugs = new Set();
  for (const i of todos) {
    assert.match(i.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(i.nome.length >= 3 && i.nome.length <= 160, i.slug);
    assert.ok((i.cidade ?? '').length <= 80 && (i.local_endereco ?? '').length <= 200, i.slug);
    assert.ok((i.obs_horario ?? '').length <= 80 && (i.nota_catalogo ?? '').length <= 500, i.slug);
    if (i.mes_costuma !== undefined) assert.ok(i.mes_costuma >= 1 && i.mes_costuma <= 12, i.slug);
    assert.ok(!slugs.has(i.slug), `slug repetido: ${i.slug}`);
    slugs.add(i.slug);
    assert.ok(['evento', 'encontro', 'palestra'].includes(i.categoria), i.slug);
    assert.ok(!('telefone' in i), `telefone no repositório público: ${i.slug}`);
    if (i.situacao_manual === 'sem_data') {
      assert.equal(i.data_inicio, undefined, i.slug);
    } else {
      assert.equal(somarDias(i.data_inicio, 0), i.data_inicio, i.slug);
      if (i.data_fim) {
        assert.equal(somarDias(i.data_fim, 0), i.data_fim, i.slug);
        assert.ok(i.data_fim >= i.data_inicio, i.slug);
      }
      assert.ok(UFS.has(i.uf), `UF de ${i.slug}`);
    }
    if (i.uf) assert.ok(UFS.has(i.uf), `UF de ${i.slug}`);
    for (const campo of ['link_oficial', 'link_ingresso', 'monitorar_url']) {
      if (i[campo]) assert.match(i[campo], /^https:\/\//, `${campo} de ${i.slug}`);
    }
    if (i.instagram) assert.match(i.instagram, /^[A-Za-z0-9._]{1,30}$/, i.slug);
    for (const f of i.fontes ?? []) {
      assert.match(f.url, /^https:\/\//, i.slug);
      assert.ok(['oficial', 'ingresso', 'materia', 'outra'].includes(f.rotulo), i.slug);
    }
  }
});

test('em 2026-11-20: 3 acontecendo, 5 futuros e 2 sem data', () => {
  const contagem = {};
  for (const i of itens) {
    const s = statusDe(i, '2026-11-20');
    contagem[s] = (contagem[s] ?? 0) + 1;
  }
  assert.deepEqual(contagem, { acontecendo: 3, futuro: 5, sem_data: 2 });
});

test('Recife Drift Show confirmado, Automec confirmada, Gravatá com datas divergentes', () => {
  const por = (slug) => itens.find((i) => i.slug === slug);
  assert.equal(por('recife-drift-show-2026').data_confirmada, true);
  assert.equal(por('automec-2027').data_confirmada, true);
  assert.equal(por('xxi-encontro-pernambucano-veiculos-antigos').fontes_divergem, true);
  assert.equal(itens.filter((i) => i.data_confirmada).length, 2);
});

test('gerarSql escapa aspas, converte datas e recusa campo desconhecido', () => {
  const sql = gerarSql([{ slug: 'teste', nome: "D'Artagnan Rally", categoria: 'evento', data_inicio: '2026-12-01', uf: 'PE', tags: ['drift'], fontes: [{ rotulo: 'oficial', url: 'https://exemplo.com', checado_em: '2026-11-20' }] }]);
  assert.match(sql, /'D''Artagnan Rally'/);
  assert.match(sql, /array\['drift'\]::text\[\]/);
  assert.match(sql, /'2026-11-20'::date/);
  assert.match(sql, /on conflict \(slug\) do nothing/);
  assert.throws(() => gerarSql([{ slug: 'x', nomee: 'typo' }]), /campo desconhecido/);
});

test('as migrations geradas estão em dia com os JSON', () => {
  for (const lote of lotes) {
    assert.equal(ler(lote.sql).replace(/\r\n/g, '\n'), gerarSql(lote.itens, lote.json), lote.sql);
  }
});
