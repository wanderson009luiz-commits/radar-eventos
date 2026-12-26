// Gera as migrations de dados (os dados iniciais e os lotes de coleta) a partir dos JSON em supabase/seed.
// Uso: node scripts/gerar-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const COLUNAS = [
  'slug', 'nome', 'categoria', 'tags', 'edicao', 'destaque', 'data_inicio', 'data_fim', 'hora_inicio',
  'hora_fim', 'obs_horario', 'fuso', 'pais', 'uf', 'cidade', 'cidade_ibge', 'local_endereco',
  'preco_texto', 'gratuito', 'link_oficial', 'link_ingresso', 'instagram', 'data_confirmada',
  'confirmada_fonte', 'confirmada_em', 'fontes_divergem', 'situacao_manual', 'mes_costuma',
  'monitorar_url', 'nota_catalogo', 'checado_em', 'origem',
];

export const LOTES = [
  { json: 'supabase/seed/dados-iniciais.json', sql: 'supabase/migrations/20261120120100_eventos_dados_iniciais.sql' },
  { json: 'supabase/seed/eventos-2026-12-25.json', sql: 'supabase/migrations/20261225171500_eventos_coleta_2026_12_25.sql' },
  { json: 'supabase/seed/eventos-2026-12-26.json', sql: 'supabase/migrations/20261226150000_eventos_coleta_2026_12_26.sql' },
];

function literal(valor) {
  if (valor === null || valor === undefined) return 'null';
  if (typeof valor === 'boolean') return valor ? 'true' : 'false';
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) throw new RangeError('número inválido');
    return String(valor);
  }
  if (Array.isArray(valor)) return valor.length ? `array[${valor.map(literal).join(', ')}]::text[]` : "'{}'::text[]";
  if (typeof valor === 'string') return `'${valor.replaceAll("'", "''")}'`;
  throw new TypeError(`tipo não suportado: ${typeof valor}`);
}

/** Itens do JSON -> texto da migration (insere só o que ainda não existe; seguro para rodar de novo). */
export function gerarSql(itens, arquivo = LOTES[0].json) {
  const linhas = [
    `-- Gerado por scripts/gerar-seed.mjs a partir de ${arquivo}. Não edite à mão.`,
    '-- Seguro para rodar de novo: itens que já existem (mesmo slug) são ignorados.',
    '',
  ];
  for (const item of itens) {
    const desconhecidas = Object.keys(item).filter((k) => k !== 'fontes' && !COLUNAS.includes(k));
    if (desconhecidas.length) throw new Error(`campo desconhecido em ${item.slug}: ${desconhecidas.join(', ')}`);
    const colunas = COLUNAS.filter((c) => c in item);
    linhas.push(
      `insert into eventos.catalogo (${colunas.join(', ')}) values (${colunas.map((c) => literal(item[c])).join(', ')})`,
      'on conflict (slug) do nothing;',
    );
    for (const f of item.fontes ?? []) {
      linhas.push(
        `insert into eventos.fontes_item (evento_id, rotulo, url, checado_em) select c.id, ${literal(f.rotulo)}, ${literal(f.url)}, ${literal(f.checado_em ?? null)}::date from eventos.catalogo c where c.slug = ${literal(item.slug)} and not exists (select 1 from eventos.fontes_item x where x.evento_id = c.id and x.url = ${literal(f.url)});`,
      );
    }
    linhas.push('');
  }
  return linhas.join('\n');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const raiz = new URL('../', import.meta.url);
  for (const lote of LOTES) {
    const itens = JSON.parse(readFileSync(new URL(lote.json, raiz), 'utf8'));
    writeFileSync(new URL(lote.sql, raiz), gerarSql(itens, lote.json), 'utf8');
    console.log(`${lote.sql}: ${itens.length} itens`);
  }
}
