// Extrai data e cidade de notícias, páginas e posts em português (Radar de Eventos).
// Regra número um: data errada é a pior falha. Na dúvida, devolve null ou confiança 'baixa'.
// JS puro, sem dependências (Node e Deno). Datas em texto 'AAAA-MM-DD' montadas com Date.UTC,
// nunca com new Date('AAAA-MM-DD').
//
//   extrairDatas(texto, publicadoEm) -> { inicio, fim, confianca: 'alta'|'media'|'baixa', trecho } | null
//       fim é null em evento de um dia só (mesma convenção de data_fim no banco).
//       publicadoEm ('AAAA-MM-DD') pode faltar: aí só vale data com ano escrito.
//   extrairLocal(texto, ufPadrao) -> { cidade, uf, confianca } | null
//   detectarRecorrencia(texto)    -> { trecho } | null   ("todo 2º domingo do mês", "aos sábados")

// ---------- Calendário ----------

const DIA_MS = 86_400_000;
const dd = (n) => String(n).padStart(2, '0');

/** Data 'AAAA-MM-DD' ou null se o dia não existe (31/04, 29/02 fora de bissexto). */
function iso(a, m, d) {
  const x = new Date(Date.UTC(a, m - 1, d));
  if (x.getUTCFullYear() !== a || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return null;
  return `${a}-${dd(m)}-${dd(d)}`;
}
const ms = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const dias = (a, b) => Math.round((ms(a) - ms(b)) / DIA_MS);
const semanaDe = (s) => new Date(ms(s)).getUTCDay();
function soma(s, n) {
  const x = new Date(ms(s) + n * DIA_MS);
  return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

function validarPublicacao(p) {
  if (p === null || p === undefined || p === '') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(p));
  if (!m || iso(+m[1], +m[2], +m[3]) !== p) throw new RangeError(`publicadoEm inválida: ${p}`);
  return p;
}

// ---------- Texto ----------

/** Minúsculo e sem acento, caractere a caractere, para as posições baterem com o original. */
function dobrar(s) {
  return s.replace(/[^\x00-\x7f]/g, (c) => {
    const b = c.normalize('NFD')[0].toLowerCase();
    return b.length === 1 ? b : c;
  }).toLowerCase();
}

const brancos = (m) => ' '.repeat(m.length);
const HORA = String.raw`\d{1,2}(?:h(?:00|15|30|45)?|:(?:00|15|30|45))(?![a-z0-9])`;
const RE_HORARIO = new RegExp(String.raw`(?<![a-z])(?:a partir d[ae]s? +|das +|as +|de +(?=\d{1,2}h))${HORA}(?: *(?:as|a|ate) +${HORA})?`, 'g');

function preparar(texto) {
  const orig = texto.normalize('NFC');
  const f = dobrar(orig)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[^\S\n]/g, ' ')
    // data dentro de endereço não é do evento (o e-mail só começa em começo de palavra: senão o custo é cúbico)
    .replace(/https?:\/\/\S+|www\.\S+|(?<![^\s@])[^\s@]+@[^\s@]+\.[^\s@]+/g, brancos)
    .replace(/\([^()\n]*\b\d{1,2}(?:h\b|:\d\d)[^()\n]*\)/g, brancos) // "(a partir das 9h)" não separa as datas
    .replace(RE_HORARIO, brancos)
    .replace(/\n(?: *\n)+/g, (m) => '\n'.repeat(m.length)) // linha em branco separa assunto
    .replace(/(?<!\n)\n(?!\n)/g, ' '); // quebra simples (flyer) é espaço
  return { orig, f };
}

/** O que vem antes e depois, dentro da mesma frase (no máximo 300 caracteres para trás e 200 para a frente). */
function fraseAoRedor(f, ini, fim) {
  let a = Math.max(0, ini - 300);
  for (const m of f.slice(a, ini).matchAll(/[.!?;](?=\s)|\n/g)) a = Math.max(a, Math.max(0, ini - 300) + m.index + 1);
  const corte = /[.!?;](?=\s|$)|\n/.exec(f.slice(fim, fim + 200));
  const b = corte ? fim + corte.index : Math.min(f.length, fim + 200);
  return { a, pre: f.slice(a, ini), post: f.slice(fim, b) };
}

function recorte(orig, ini, fim, limite) {
  let a = Math.max(limite, ini - 30);
  let b = Math.min(orig.length, fim + 20);
  while (a > 0 && a < ini && /\S/.test(orig[a - 1])) a++;
  while (b < orig.length && b > fim && /\S/.test(orig[b])) b--;
  return orig.slice(a, b).replace(/\s+/g, ' ').trim();
}

// ---------- Datas: vocabulário ----------

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const MES_RE = MESES.join('|');

const ORD = String.raw`(?:\d{1,2}[º°oª]?|primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|ultim[oa])`;
const DSEM = String.raw`(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)s?(?:[- ]feiras?)?`;

const RE_RECORRENTE = new RegExp([
  String.raw`(?<![a-z])(?:tod[oa]s?(?: os| as)?|cada|aos|as|sempre (?:no|na|nos|aos))\s+(?:${ORD}(?:\s*(?:,|e)\s*${ORD})*\s+)?(?:${DSEM}|fim de semana|final de semana|dia \d{1,2}(?![\d/]))(?:\s+(?:do|de cada|de todo)\s+mes(?!\s+de\s+(?:${MES_RE})))?`,
  String.raw`(?<![a-z0-9])${ORD}(?:\s*(?:,|e)\s*${ORD})*\s+${DSEM}\s+(?:do|de cada|de todo)\s+mes(?!\s+de\s+(?:${MES_RE}))`,
  String.raw`(?<![a-z])(?:nos|aos)\s+(?:sabados|domingos)(?![a-z])`,
  String.raw`(?<![a-z])(?:semanalmente|mensalmente|quinzenalmente|toda semana|todo mes|semanal|mensal)(?![a-z])`,
].join('|'), 'g');

const RE_ORDINAL = new RegExp(
  String.raw`(?<![a-z0-9])([1-5][º°oª]|primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|ultim[oa])\s+(sabado|domingo|(?:segunda|terca|quarta|quinta|sexta)(?:[- ]feira)?)\s+(?:do mes )?de\s+(${MES_RE})(?![a-z])(?:\s+(?:de\s+)?(20\d\d))?`, 'g');

const RE_TOKEN = new RegExp([
  String.raw`(?<iso>(?<![\w/.-])20\d\d-\d\d-\d\d(?![\dt]))`,
  String.raw`(?<dma>(?<![\d.,:$/-])\d{1,2}(?<sep>[.-])\d{1,2}\k<sep>20\d\d(?!\d))`,
  String.raw`(?<barra>(?<![\d.,:$/])\d{1,2}(?:/\d{1,4}){1,3}(?![\d/]))`,
  String.raw`(?<ano>(?<![\d/.,:$-])20\d\d(?![\d/]|-\d))`,
  String.raw`(?<num>(?<![\d.,:$a-z])\d{1,2}(?:º|°|ª|o(?![a-z])|a(?![a-z]))?(?!\w))`,
  String.raw`(?<mes>(?<![a-z])(?:${MES_RE})(?![a-z]))`,
  String.raw`(?<abrev>(?<![a-z])(?:${ABREV.join('|')})(?![a-z])\.?)`,
  String.raw`(?<sem>(?<![a-z])${DSEM}(?![a-z]))`,
  String.raw`(?<rel>(?<![a-z])(?:depois de amanha|amanha|hoje)(?![a-z]))`,
  String.raw`(?<fds>(?<![a-z])(?:fim|final) de semana(?![a-z]))`,
  String.raw`(?<con>[&+,/-]|(?<![a-z])(?:ate|aos|ao|e|a)(?![a-z]))`,
  String.raw`(?<fil>[()]|(?<![a-z])(?:de|do|da|dos|das|dias|dia|os|o|nos|no|nas|na|entre|neste|nesta|nesse|nessa|deste|desta|desse|este|esta|proximo|proxima|ultimo|ultima|passado|passada|que|vem|mes|ano)(?![a-z]))`,
  String.raw`(?<esp> +)`,
  String.raw`(?<pal>[a-z0-9]+|[^])`,
].join('|'), 'g');

// Número seguido disto não é dia do mês (hora, medida, quantidade).
const NAO_E_DIA_DEPOIS = /^\s*(?:h\b|hs\b|hr|horas?\b|:\d|[.,]\d|%|x\b|anos?\b|mil\b|milhao|milhoes|km\b|cv\b|hp\b|reais|litros?\b|vagas|pessoas|visitantes|participantes|carros|veiculos|expositores|metros|m\b|kg\b|cilindr|polegadas|minutos|meses|semanas|dias?\b|encontros|eventos|palestras|edicoes|estados|cidades|clubes|unidades|modelos|vezes|lugares|marchas|portas|rodas)/;
const NAO_E_DIA_ANTES = /(?:(?<![a-z])(?:as|das|n[º°]|n\.|numero|aro|edicao|lote|km|sala|stand|estande|box|apto|galpao|loja|bloco|pavilhao|portao|quadra|ed\.|vol\.)|r\$|[a-z]-)\s*$/;
const NAO_E_ANO_DEPOIS = /^\s*(?:pessoas|carros|veiculos|visitantes|participantes|expositores|inscritos|metros|reais|unidades|vagas|cv\b|kg\b|mil\b)/;
const ANTES_DE_MES = new RegExp(String.raw`^\s*(?:de\s+)?(?:${MES_RE}|${ABREV.join('|')})(?![a-z])`);
const NUMERO_COM_MES = new RegExp(String.raw`^\s*(?:de\s+)?(?:${MES_RE})(?![a-z])|^/`);
const NOME_DE_RUA = /\b(?:rua|avenida|av\.?|praca|travessa|estrada|rodovia|largo|alameda|ponte|viaduto|escola|colegio|edificio|condominio|conjunto|vila|estadio|terminal|clube|grupo|bairro|parque|loja|instituto|associacao|erem)\s+$/;
// "domingo de Páscoa", "sábado de Zé Pereira": é um dia certo do calendário, não o próximo fim de semana.
const DIA_DE_FESTA = /^\s+(?:de\s+(?:pascoa|carnaval|aleluia|ramos|ze pereira|cinzas)|santa\b|gordo\b|magro\b)/;
const ORDINAL_DE_EVENTO = /^\s*(?:encontro|edicao|forum|congresso|salao|festival|seminario|simposio|feira|passeio|rally|evento|semana|semestre|lugar)/;
const DIA_UTIL_NAO = /^\s+(?:edicao|vez|etapa|fase|rodada|temporada|quinzena|maior|parte|geracao|posicao|colocacao|marcha|volta|corrida|mao)/;

// ---------- Datas: tokens e grupos ----------

const TIPOS = ['iso', 'dma', 'barra', 'ano', 'num', 'mes', 'abrev', 'sem', 'rel', 'fds', 'con', 'fil'];

function tokenizar(f, orig) {
  const tokens = [];
  const anterior = () => tokens.at(-1);
  for (const m of f.matchAll(RE_TOKEN)) {
    const g = m.groups;
    if (g.esp !== undefined) continue;
    const v = m[0];
    const i = m.index;
    const j = i + v.length;
    const push = (t, extra = {}) => tokens.push({ t, v, i, j, ...extra });
    if (g.pal !== undefined) { push('pal'); continue; }
    const tipo = TIPOS.find((k) => g[k] !== undefined);
    const pre = f.slice(Math.max(0, i - 14), i);
    const post = f.slice(j, j + 24);

    if (tipo === 'iso') {
      const [a, mes, d] = v.split('-').map(Number);
      push('data', { d, m: mes, a });
    } else if (tipo === 'dma') {
      const [d, mes, a] = v.split(/[.-]/).map(Number);
      push('data', { d, m: mes, a });
    } else if (tipo === 'barra') {
      const p = v.split('/');
      const n = p.map(Number);
      const antesDeMes = ANTES_DE_MES.test(post);
      const lixo = v === '24/7' || /(?:r\$|[a-z]-|km|br)\s*$/.test(pre) || /^\s*(?:x\b|%|(?:de )?(?:milha|hora|polegada|volta))/.test(post);
      const semContexto = p.length === 2 && p[1].length === 1 && !/(?:\b(?:dias?|em|de|ate|a|e|sabado|domingo|sexta)\s*|\()$/.test(pre);
      if (lixo) push('pal');
      else if (!antesDeMes && p.length === 2 && n[1] >= 1 && n[1] <= 12) push(semContexto ? 'pal' : 'data', { d: n[0], m: n[1] });
      else if (!antesDeMes && p.length === 3 && n[1] >= 1 && n[1] <= 12 && (p[2].length === 2 || p[2].length === 4)) {
        push('data', { d: n[0], m: n[1], a: p[2].length === 2 ? 2000 + n[2] : n[2] });
      } else if (p.every((x) => x.length <= 2 && +x >= 1 && +x <= 31)) {
        let pos = i;
        p.forEach((x, k) => {
          if (k) tokens.push({ t: 'con', v: '/', i: pos - 1, j: pos, faixa: false });
          tokens.push({ t: 'num', v: x, i: pos, j: pos + x.length, d: +x });
          pos += x.length + 1;
        });
      } else push('pal');
    } else if (tipo === 'ano') push(NAO_E_ANO_DEPOIS.test(post) ? 'pal' : 'ano', { a: Number(v) });
    else if (tipo === 'num') {
      const d = parseInt(v, 10);
      const ordinal = /\D$/.test(v);
      const comMes = NUMERO_COM_MES.test(post);
      const rua = comMes && NOME_DE_RUA.test(f.slice(Math.max(0, i - 40), i)); // "Rua 13 de Maio"
      const naoDia = d < 1 || d > 31 || rua || NAO_E_DIA_DEPOIS.test(post) || NAO_E_DIA_ANTES.test(pre)
        || (ordinal && (/[ªa]$/.test(v) || (d !== 1 && !comMes) || (d === 1 && ORDINAL_DE_EVENTO.test(post))));
      push(naoDia ? 'pal' : 'num', { d });
    } else if (tipo === 'mes') {
      const mes = MESES.indexOf(v) + 1;
      let vale = !(v === 'janeiro' && /rio de\s*$/.test(pre));
      if (v === 'marco') {
        const semCedilha = !/ç/i.test(orig.slice(i, j));
        if (/^\s+zero\b/.test(post)) vale = false;
        else if (semCedilha && !['de', '/'].includes(anterior()?.v)) vale = false;
      }
      push(vale ? 'mes' : 'pal', { m: mes });
    } else if (tipo === 'abrev') {
      const a = anterior();
      const b = tokens.at(-2);
      const depoisDeDia = a?.t === 'num' || ((a?.v === 'de' || a?.v === '/') && b?.t === 'num');
      push(depoisDeDia ? 'mes' : 'pal', { m: ABREV.indexOf(v.replace('.', '')) + 1 });
    } else if (tipo === 'sem') {
      const nome = v.replace(/s?(?:[- ]feiras?)?$/, '').replace(/s$/, '');
      const w = SEMANA.indexOf(nome);
      const util = w >= 1 && w <= 5 && !/feira/.test(v);
      const ehSemana = !util || (!DIA_UTIL_NAO.test(post) && (
        /^\s*[(,]?\s*(?:dia\s+)?\d/.test(post) || /^\s+(?:a|e|ate)\s+(?:domingo|sabado|sexta|quinta)/.test(post)
        || /\b(?:nesta|neste|esta|proxima|na)\s+$/.test(pre)));
      push(w >= 0 && ehSemana && !DIA_DE_FESTA.test(post) ? 'sem' : 'pal', { w });
    } else if (tipo === 'rel') push('rel', { off: v === 'hoje' ? 0 : v === 'amanha' ? 1 : 2 });
    else if (tipo === 'con') push('con', { faixa: ['a', 'ao', 'aos', 'ate', '-'].includes(v) });
    else push(tipo);
  }
  return tokens;
}

const NUCLEO = new Set(['num', 'data', 'sem', 'rel', 'fds']);

function agrupar(tokens) {
  const grupos = [];
  let g = [];
  const fechar = () => {
    while (g.length && g[0].t === 'con') g.shift();
    while (g.length && g.at(-1).t === 'con') g.pop();
    if (g.some((t) => NUCLEO.has(t.t))) grupos.push(g);
    g = [];
  };
  for (const t of tokens) {
    if (t.t === 'pal') { fechar(); continue; }
    if (t.t === 'num' || t.t === 'data') {
      // Dois números sem conector entre eles são assuntos diferentes.
      const ultimo = g.findLastIndex((x) => x.t === 'num' || x.t === 'data');
      if (ultimo >= 0 && !g.slice(ultimo + 1).some((x) => x.t === 'con')) fechar();
    }
    g.push(t);
  }
  fechar();
  return grupos;
}

// ---------- Datas: leitura de um grupo ----------

function preencherMes(itens, mes, ate) {
  let atual = mes;
  for (let k = ate; k >= 0 && itens[k].m === null; k--) {
    const p = itens[k + 1];
    // "28 a 2 de março" e "29, 30 e 1º de maio" começam no mês anterior
    if (p && p.m === atual && itens[k].d - p.d >= 15 && (p.conn === 'faixa' || (itens[k].d >= 28 && p.d <= 3))) atual = atual === 1 ? 12 : atual - 1;
    itens[k].m = atual;
  }
}

function preencherAno(itens, ano, ate) {
  for (let k = ate; k >= 0 && itens[k].a === null; k--) {
    const p = itens[k + 1];
    const viraAno = p && p.a !== null && itens[k].m !== null && p.m !== null && itens[k].m > p.m; // "30/12 a 2/1/2027"
    itens[k].a = viraAno ? p.a - 1 : ano;
  }
}

/**
 * Número ligado só por vírgula, fora de sequência e sem mês próprio, é outra coisa:
 * "Galpão 3, 14 de março", "14 de março, 30 estandes". "5, 12 e 19 de março" continua valendo.
 */
function tirarIntrusos(g, itens) {
  const ligacao = (k) => g.slice(g.indexOf(itens[k - 1].tok) + 1, g.indexOf(itens[k].tok)).filter((x) => x.t === 'con');
  const soVirgula = (k) => ligacao(k).length > 0 && ligacao(k).every((x) => x.v === ',');
  for (let k = itens.length - 1; k > 0; k--) {
    if (!soVirgula(k) || itens[k].d === itens[k - 1].d + 1) continue;
    let temE = false;
    for (let q = k + 1; q < itens.length; q++) if (!soVirgula(q)) temE = true;
    if (temE) continue;
    if (itens[k].mesProprio && !itens[k - 1].mesProprio) {
      itens.splice(0, k);
      itens[0].conn = null;
      return;
    }
    if (itens[k - 1].mesProprio && !itens[k].mesProprio) itens.splice(k);
  }
}

/** Liga cada dia da semana (ou hoje/amanhã) ao número certo: "sábado (14)", "14, sábado", "sábado e domingo, 14 e 15". */
function ligarSemana(g, itens) {
  const ehMarca = (t) => t.t === 'sem' || t.t === 'rel';
  const marcaDe = (t) => (t.t === 'sem' ? { w: t.w } : { off: t.off });
  const itemDe = new Map(itens.map((it) => [it.tok, it]));
  for (let k = 0; k < g.length; k++) {
    if (!ehMarca(g[k])) continue;
    const cacho = [g[k]];
    let fim = k;
    for (let q = k + 1; q < g.length && !itemDe.has(g[q]); q++) if (ehMarca(g[q])) { cacho.push(g[q]); fim = q; }
    const proximo = g.slice(fim + 1).find((x) => x.t !== 'fil' && x.v !== ',');
    const depois = proximo && itemDe.has(proximo) ? itens.slice(itens.indexOf(itemDe.get(proximo))) : null;
    const antes = itens.filter((it) => it.tok.i < g[k].i);
    if (cacho.length === 1) {
      const alvo = depois ? depois[0] : antes.at(-1);
      if (alvo && !alvo.marca) alvo.marca = marcaDe(g[k]);
    } else {
      const alvos = depois ?? antes.slice(-cacho.length);
      if (alvos.length) {
        alvos[0].marca = marcaDe(cacho[0]);
        if (alvos.length > 1) {
          if (alvos.length === cacho.length) alvos.forEach((it, n) => { it.marca = marcaDe(cacho[n]); });
          else alvos.at(-1).marca = marcaDe(cacho.at(-1));
        }
      }
    }
    k = fim;
  }
}

function montar(itens, anoInicial) {
  let a = anoInicial;
  const datas = [];
  for (let k = 0; k < itens.length; k++) {
    const it = itens[k];
    if (it.a !== null) a = it.a;
    else if (k && it.m < itens[k - 1].m) a += 1;
    const data = iso(a, it.m, it.d);
    if (!data) return null;
    datas.push(data);
  }
  return datas;
}

/** Primeiro bloco contínuo de datas. "5, 12 e 19" não é uma faixa: fica só o dia 5 e marca incompleto. */
function bloco(itens, datas) {
  let fim = datas[0];
  let k = 1;
  for (; k < datas.length; k++) {
    const x = datas[k];
    if (x === fim) continue;
    if (x < fim) return null;
    if (itens[k].conn === 'faixa' || dias(x, fim) === 1) fim = x;
    else break;
  }
  return { inicio: datas[0], fim, incompleto: k < datas.length };
}

function marcasBatem(itens, datas, pub) {
  return itens.every((it, k) => {
    if (!it.marca) return true;
    if (it.marca.w !== undefined) return semanaDe(datas[k]) === it.marca.w;
    return pub !== null && datas[k] === soma(pub, it.marca.off);
  });
}

function opcao(itens, datas, pub) {
  if (!datas) return null;
  const b = bloco(itens, datas);
  return b && { ...b, ok: marcasBatem(itens, datas, pub) };
}

function resolverComMes(itens, pub, info) {
  const temMarca = itens.some((it) => it.marca);
  if (itens[0].a !== null) {
    const o = opcao(itens, montar(itens, itens[0].a), pub);
    return o && { ...o, conf: o.ok ? 'alta' : 'baixa', anoEscrito: true, semanaOk: temMarca && o.ok };
  }
  if (!pub) return null;
  const A = Number(pub.slice(0, 4));
  const opcoes = [A - 1, A, A + 1].map((a) => {
    const o = opcao(itens, montar(itens, a), pub);
    return o && { ...o, ano: a };
  }).filter(Boolean);
  let o = null;
  let fraco = false;
  if (info.anoRel !== null) o = opcoes.find((x) => x.ano === A + info.anoRel);
  else if (info.tempo === 'passado' || info.quando === 'passado') {
    const passadas = opcoes.filter((x) => x.inicio <= pub);
    o = passadas.filter((x) => info.citados.includes(x.ano)).at(-1) // "a edição 2025, realizada em 14 de março"
      ?? passadas.filter((x) => x.ok).at(-1) ?? passadas.at(-1);
  } else {
    const futura = opcoes.find((x) => x.fim >= pub);
    const passada = opcoes.filter((x) => x.fim < pub).at(-1);
    const atraso = passada ? dias(pub, passada.fim) : Infinity;
    if (temMarca) o = futura?.ok ? futura : passada?.ok && atraso <= 300 ? passada : futura;
    else if (atraso <= 14) return null; // acabou de passar: ou é resumo, ou é erro da fonte
    else if (atraso <= 90) {
      if (info.tempo !== 'futuro') return null;
      o = futura;
      fraco = true;
    } else o = futura;
  }
  if (!o) return null;
  const conf = !o.ok || fraco ? 'baixa' : temMarca ? 'alta' : 'media';
  return { ...o, conf, anoEscrito: false, semanaOk: temMarca && o.ok };
}

const contradizMes = (data, info) => info.mesesCitados.size > 0 && !info.mesesCitados.has(Number(data.slice(5, 7)));

/** Só o número do dia ("sábado (12)", "no dia 14"): o mês sai da data de publicação. */
function resolverSoDia(itens, pub, info) {
  const temMarca = itens.some((it) => it.marca);
  if (!pub || (!info.temDia && !temMarca && info.mesRel === null)) return null;
  const [A, M] = pub.split('-').map(Number);
  const saltos = info.mesRel !== null ? [info.mesRel] : [-2, -1, 0, 1, 2];
  let opcoes = saltos.map((salto) => {
    let n = A * 12 + (M - 1) + salto;
    const datas = [];
    for (let k = 0; k < itens.length; k++) {
      if (k && itens[k].d < itens[k - 1].d) n += 1;
      const data = iso(Math.floor(n / 12), (n % 12) + 1, itens[k].d);
      if (!data) return null;
      datas.push(data);
    }
    return opcao(itens, datas, pub);
  }).filter(Boolean);
  if (temMarca) opcoes = opcoes.filter((x) => x.ok);
  let o;
  if (info.mesRel !== null) o = opcoes[0];
  else if (info.quando === 'proximo') o = opcoes.find((x) => x.inicio > pub);
  else if (info.quando === 'neste') {
    const perto = opcoes.filter((x) => dias(x.inicio, pub) >= -7 && dias(x.inicio, pub) <= 14);
    o = info.tempo === 'passado' ? perto.filter((x) => x.inicio <= pub).at(-1) : perto.find((x) => x.fim >= pub) ?? perto.at(-1);
  } else if (info.tempo === 'passado' || info.quando === 'passado') o = opcoes.filter((x) => x.inicio <= pub).at(-1);
  else {
    const passada = opcoes.filter((x) => x.fim < pub).at(-1);
    if (!temMarca && passada && dias(pub, passada.fim) <= 7 && info.tempo !== 'futuro') return null;
    o = opcoes.find((x) => x.fim >= pub);
  }
  if (!o || dias(o.inicio, pub) > 31 || dias(pub, o.fim) > 31) return null;
  // "O encontro é em março... sábado (13)": o mês deduzido da publicação não é o do evento.
  const perto = (info.quando === 'neste' || info.quando === 'proximo') && Math.abs(dias(o.inicio, pub)) <= 14;
  if (info.mesRel === null && !perto && contradizMes(o.inicio, info)) return null;
  let conf = 'baixa';
  if (temMarca) conf = Math.abs(dias(o.inicio, pub)) <= 14 ? 'alta' : 'media';
  else if (info.mesRel !== null || info.quando === 'proximo') conf = 'media';
  return { ...o, conf, anoEscrito: false, semanaOk: temMarca, diaSolto: true };
}

/** Sem número nenhum: "neste sábado", "próximo domingo", "sábado e domingo", "amanhã". */
function resolverSoSemana(g, pub, info, redor, orig) {
  if (!pub || g.some((t) => t.t === 'mes' || t.t === 'ano')) return null; // "neste sábado de março": não é este
  const sems = g.filter((t) => t.t === 'sem');
  const fds = g.some((t) => t.t === 'fds');
  const rel = g.find((t) => t.t === 'rel');
  const fraco = { anoEscrito: false, semanaOk: false, soRelativo: true };
  if (!sems.length && !fds) {
    if (!rel) return null;
    const comGancho = /(?:^|\s)é\s+$/i.test(orig.slice(Math.max(0, rel.i - 3), rel.i)) // "é amanhã", não "e amanhã"
      || /\b(?:tem|sera|acontece|comeca)\s+$/.test(redor.pre) || /^\s*(?:tem|acontece|sera|comeca|tera)\b/.test(redor.post);
    const data = soma(pub, rel.off);
    if (!comGancho || contradizMes(data, info)) return null;
    return { inicio: data, fim: data, conf: 'baixa', ...fraco };
  }
  const comPreposicao = /\b(?:no|na)\b/.test(info.frase);
  if (info.quando === null && (fds || (!comPreposicao && sems.length < 2))) return null;
  const w1 = sems.length ? sems[0].w : 6;
  const w2 = sems.length > 1 ? sems.at(-1).w : sems.length ? null : 0;
  const passo = w2 === null ? 0 : (w2 - w1 + 7) % 7;
  const ligadoPorE = sems.length === 2 && g.some((t) => t.t === 'con' && !t.faixa && t.i > sems[0].i && t.i < sems[1].i);
  const incompleto = ligadoPorE && passo !== 1;
  if (info.quando === 'passado' && info.tempo === 'futuro') return null; // "acontece no último domingo" (do mês)
  const passado = info.quando === 'passado' || info.tempo === 'passado';
  let inicio = null;
  for (let off = passado ? 0 : -6; inicio === null && Math.abs(off) <= 14; off += passado ? -1 : 1) {
    const s = soma(pub, off);
    if (semanaDe(s) !== w1) continue;
    if (passado) { if (info.quando !== 'passado' || off < 0) inicio = s; }
    else if (info.quando === 'proximo') { if (off > 0) inicio = s; }
    else if (soma(s, passo) >= pub) inicio = s;
  }
  if (!inicio || contradizMes(inicio, info)) return null;
  let conf = info.quando ? 'media' : 'baixa';
  if (info.quando === 'proximo' && (dias(inicio, pub) <= 1 || dias(inicio, pub) >= 7)) conf = 'baixa';
  if (fds || incompleto) conf = 'baixa';
  return { inicio, fim: incompleto ? inicio : soma(inicio, passo), incompleto, conf, ...fraco, qualificado: info.quando !== null };
}

// ---------- Datas: contexto (o que a frase diz sobre o número) ----------

// Dia em que a notícia foi anunciada: "divulgou nesta quinta (24)", "nesta segunda (21), a organização anunciou".
const RE_ANUNCIO_ANTES = /\b(?:(?:anunci|divulg|inform|public)(?:ou|aram|ad[oa])\s*,?\s*(?:(?:nesta|neste|nessa|nesse|n[ao]|em|ontem|hoje)\s*)?|(?:(?:confirm|comunic|revel|afirm|lanc|apresent)(?:ou|aram)|disse)\s*,?\s*(?:(?:nesta|neste|nessa|nesse|ontem|hoje)\s*)?)(?:\(\s*)?$/;
const RE_ANUNCIO_DEPOIS = /^\s*\)?\s*,?\s*(?:(?:a|o|as|os)\s+)?(?:[\w-]+\s+){0,3}(?:anunci|divulg|inform|confirm|comunic|revel|afirm)(?:ou|aram)\b|^\s*\)?\s*,?\s*disse\b/;
const RE_NAO_EVENTO_COLADO = /\b(?:publicad[oa]|atualizad[oa]|postad[oa]|modificad[oa]|editad[oa]|publicacao|atualizacao|desde|fundad[oa]|criad[oa]|inaugurad[oa]|nascid[oa])\s*(?:em|as|no dia|o dia|dia|:|-|,)?\s*:?\s*$/;
// "adiado de 14 de março para...", "seria no dia 14", "inicialmente previsto para": é a data velha.
const RE_DATA_VELHA = /\b(?:(?:adiad[oa]|transferid[oa]|remarcad[oa]|alterad[oa]|mudou|passou) +(?:de|do dia|dos dias)|(?:(?:inicialmente|originalmente|anteriormente|antes) +|(?:estava|tinha sido|havia sido) +)(?:previst[oa]|marcad[oa]|programad[oa]) +(?:para|pra|em|no)(?: +o| +os)?(?: +dias?)?|(?:seria|seriam|aconteceria|ocorreria)(?: +(?:realizad[oa]s?|feit[oa]))?(?: +(?:em|no|nos))?(?: +dias?)?) *:? *$/;
const RE_COMEMORATIVA = /\bdia (?:(?:nacional|mundial|internacional) )?d[eoa]s? [^.!?\n]{0,40}\b(?:comemorad|celebrad)[oa] +(?:em|no dia) *$/;
const RE_PRAZO_COLADO = /\b(?:ate|antes d[eo]|prazo)(?:\s+(?:o|final|e|:))*(?:\s+dia)?\s*:?\s*$/;
const RE_VENDA = /\b(?:inscric\w*|ingressos?|vendas?|pre-venda|sorteio|votacao|cadastr\w*|pagamento)\b[^.!?\n]{0,60}?\b(?:abrem|abre|comecam|comeca|a partir|ate|encerram|encerra|terminam|vao)\b/g;
const RE_NEGATIVA = /\b(?:inscric\w*|ingressos?|vendas?|pre-venda|lote|prazo|cadastr\w*|vencimento|pagamento|sorteio|votacao|publicad\w*|atualizad\w*|postad\w*|redacao|desde|fundad\w*|inaugurad\w*|edicao (?:passada|anterior)|ultima edicao)\b/g;
const RE_POSITIVA = /\b(?:acontec\w*|serao?|realiz\w*|ocorr\w*|marcad[oa]|programad[oa]|evento|encontro|feira|exposicao|festival|salao|estara|recebe|reune|promove|quando|data|agenda|confirmad[oa]|palestra|forum|congresso|show|mostra|dias?|neste|nesta)\b|📅|🗓|📆/g;
const RE_PASSADO = /\b(?:aconteceu|aconteceram|ocorreu|ocorreram|foi|foram|realizou|reuniu|reuniram|rolou|teve|tiveram|participaram|atraiu|movimentou|encerrou|ontem|anteontem)\b/g;
const RE_FUTURO = /\b(?:sera|serao|vai|vao|acontece|acontecem|acontecera|ocorre|ocorrera|volta|retorna|confirmad[oa]|marcad[oa]|programad[oa]|anunciad[oa] para|adiad[oa]|transferid[oa]|remarcad[oa]|proxim[oa]|ira|irao|estara|estarao|promete|chega|recebe|reune|promove|nao perca|vem ai)\b/g;

const ultimaPosicao = (re, s) => [...s.matchAll(re)].reduce((p, m) => Math.max(p, m.index + m[0].length), -1);

function naoEDataDoEvento(f, redor, ini, itens) {
  const colado = f.slice(Math.max(0, ini - 40), ini);
  if (RE_ANUNCIO_ANTES.test(colado) || RE_DATA_VELHA.test(colado)) return true;
  if (RE_COMEMORATIVA.test(f.slice(Math.max(0, ini - 90), ini))) return true;
  if (itens.every((it) => it.m === null) && RE_ANUNCIO_DEPOIS.test(redor.post)) return true;
  if (RE_NAO_EVENTO_COLADO.test(colado) || RE_PRAZO_COLADO.test(colado)) return true;
  // carimbo de publicação: hora "quebrada" depois da data
  if (!/\b(?:data|dia|quando)\s*:/.test(f.slice(Math.max(0, ini - 15), ini + 5)) && /^\s*(?:-|\||,|as|·)?\s*(?:hora(?:rio)?\s*:?\s*)?\d{1,2}(?:h|:)(?!00|15|30|45)\d\d/.test(redor.post)) return true;
  if (/^\s*(?:-|\||·)?\s*(?:atualizad|publicad)/.test(redor.post)) return true;
  if (/^\s*(?:[•|·-]\s*)?\d+\s*min(?:utos?)?\s*(?:de\s+)?leitura/.test(redor.post)) return true;
  const venda = ultimaPosicao(RE_VENDA, redor.pre);
  const positiva = ultimaPosicao(RE_POSITIVA, redor.pre.replace(/\b(?:no dia|dias?)\s*$/, ''));
  if (venda >= 0 && positiva <= venda) return true;
  return ultimaPosicao(RE_NEGATIVA, redor.pre) > positiva;
}

function tempoVerbal(redor) {
  const perto = (re) => Math.min(
    ...[...redor.pre.matchAll(re)].map((m) => redor.pre.length - m.index - m[0].length),
    ...[...redor.post.matchAll(re)].map((m) => m.index),
    Infinity,
  );
  const p = perto(RE_PASSADO);
  const fu = perto(RE_FUTURO);
  if (p === Infinity && fu === Infinity) return null;
  return p < fu ? 'passado' : 'futuro';
}

function lerGrupo(g, pub, f, orig, mesesCitados) {
  const frase = g.map((t) => (t.t === 'num' || t.t === 'data' ? 'N' : t.t === 'sem' ? 'S' : t.v)).join(' ');
  const mesRel = /\b(?:proximo mes|mes que vem)\b/.test(frase) ? 1 : /\b(?:deste|neste|este|desse|nesse) mes\b/.test(frase) ? 0 : null;
  const anoRel = /\b(?:proximo ano|ano que vem)\b/.test(frase) ? 1 : /\bano passado\b/.test(frase) ? -1 : /\b(?:deste|neste|este|desse|nesse) ano\b/.test(frase) ? 0 : null;
  const resto = frase.replace(/\b(?:proximo mes|mes que vem|ano que vem|proximo ano|ano passado|(?:deste|neste|este|desse|nesse) (?:mes|ano))\b/g, ' ');
  const quando = /\b(?:passad[oa]|ultim[oa])\b/.test(resto) ? 'passado'
    : /\b(?:proxim[oa]|que vem)\b/.test(resto) ? 'proximo'
      : /\b(?:neste|nesta|este|esta|nesse|nessa)\b/.test(resto) ? 'neste' : null;

  const nucleos = g.filter((t) => NUCLEO.has(t.t) || t.t === 'mes' || t.t === 'ano');
  const ini = g.find((t) => NUCLEO.has(t.t)).i;
  const fimTok = nucleos.at(-1).j;
  const redor = fraseAoRedor(f, ini, fimTok);

  const itens = [];
  let conn = null;
  let mesAntes = null;
  for (let k = 0; k < g.length; k++) {
    const t = g[k];
    if (t.t === 'con') conn = t.faixa ? 'faixa' : conn ?? 'lista';
    else if (t.t === 'num' || t.t === 'data') {
      itens.push({ d: t.d, m: t.m ?? null, a: t.a ?? null, conn: itens.length ? conn ?? 'lista' : null, marca: null, tok: t, mesProprio: t.t === 'data' });
      conn = null;
      if (t.t === 'data') {
        if (itens.length > 1) preencherMes(itens, t.m, itens.length - 2);
        if (t.a !== undefined && itens.length > 1) preencherAno(itens, t.a, itens.length - 2);
      }
    } else if (t.t === 'mes') {
      if (itens.length) {
        const ultimo = itens.at(-1);
        if (g.slice(g.indexOf(ultimo.tok) + 1, k).every((x) => x.t === 'fil' || x.v === '/')) ultimo.mesProprio = true;
        preencherMes(itens, t.m, itens.length - 1);
      } else mesAntes = { m: t.m, k };
    } else if (t.t === 'ano' && itens.length) preencherAno(itens, t.a, itens.length - 1);
  }
  if (/\bentre\b/.test(frase)) for (const it of itens) if (it.conn) it.conn = 'faixa';
  tirarIntrusos(g, itens);
  ligarSemana(g, itens);
  const temFds = g.some((t) => t.t === 'fds');
  if (temFds && itens.every((it) => !it.marca)) {
    const nomes = { 2: [6, 0], 3: [5, 6, 0] }[itens.length];
    if (nomes) itens.forEach((it, k) => { it.marca = { w: nomes[k] }; });
  }

  const temDia = /\bdias?\b/.test(frase);
  if (mesAntes && itens.length && itens.every((it) => it.m === null)) {
    if (temDia || g[mesAntes.k + 1] === itens[0].tok) preencherMes(itens, mesAntes.m, itens.length - 1);
  }
  for (let k = 1; k < itens.length; k++) {
    if (itens[k].m === null && itens[k - 1].m !== null) {
      itens[k].m = itens[k].d < itens[k - 1].d ? (itens[k - 1].m % 12) + 1 : itens[k - 1].m;
    }
  }

  if (naoEDataDoEvento(f, redor, ini, itens)) return null;
  const citados = pub ? [...(redor.pre + ' ' + redor.post).replace(DATA_POR_EXTENSO, ' ').matchAll(/(?<![\d/.-])20\d\d(?![\d/.-])/g)]
    .map((m) => Number(m[0])).filter((a) => a >= Number(pub.slice(0, 4)) - 1 && a <= Number(pub.slice(0, 4)) + 2) : [];
  const info = { quando, mesRel, anoRel, temDia: temDia || temFds, frase, mesesCitados, citados, tempo: tempoVerbal(redor) };
  let r;
  if (!itens.length) r = resolverSoSemana(g, pub, info, redor, orig);
  else if (itens.every((it) => it.m !== null)) r = resolverComMes(itens, pub, info);
  else r = resolverSoDia(itens, pub, info);
  if (!r) return null;

  const temPositiva = ultimaPosicao(RE_POSITIVA, redor.pre) >= 0 || ultimaPosicao(RE_POSITIVA, redor.post) >= 0;
  // Data igual à da publicação, solta na página ou abrindo o texto, é o cabeçalho da notícia.
  if (pub && r.inicio === pub && r.fim === pub && !quando) {
    if (!temPositiva && !r.semanaOk) return null;
    const dateline = !r.diaSolto && !r.soRelativo // "RECIFE, 26 de dezembro -"
      && /(?:^|\n) *(?:[a-z -]+, *){1,2}$/.test(f.slice(Math.max(0, ini - 60), ini))
      && /^[ \t\r]*(?:\n|$|[-–—|.])/.test(orig.slice(fimTok, fimTok + 4));
    if ((r.anoEscrito || dateline) && ultimaPosicao(RE_POSITIVA, redor.pre) < 0) return null;
  }
  r = { ...r, qualificado: quando !== null }; // "neste domingo", "próximo sábado"
  // Dia da semana e ano sozinhos na linha podem ser o "hoje" do topo do portal.
  const numero = g.find((t) => t.t === 'num' || t.t === 'data');
  if (r.anoEscrito && numero && g.some((t) => t.t === 'sem')
    && /^\s*(?:(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\s*,?\s*)?(?:dia\s+)?$/.test(dobrar(orig.slice(orig.lastIndexOf('\n', numero.i) + 1, numero.i)))
    && /^[ \t\r.,|–—-]*(?:\d{1,2}[h:]\d{0,2})?[ \t\r]*(?:\n|$)/.test(orig.slice(fimTok, fimTok + 24))) r = { ...r, cabecalho: true };
  // Ano citado na mesma frase que contradiz o ano deduzido; "em 1970" indica relato histórico.
  if (!r.anoEscrito) {
    const contradiz = citados.length && !citados.includes(Number(r.inicio.slice(0, 4)));
    if (contradiz || /\b(?:em|no ano de) 19\d\d\b/.test(redor.pre + ' ' + redor.post)) r = { ...r, conf: 'baixa' };
  }
  let pontos = 0;
  if (temPositiva) pontos += 3;
  if (r.anoEscrito) pontos += 2;
  if (itens.length && !r.diaSolto) pontos += 2;
  if (r.fim > r.inicio) pontos += 1;
  if (r.semanaOk) pontos += 2;
  if (r.diaSolto) pontos -= 1;
  if (r.soRelativo) pontos -= 3;
  if (ini < 200) pontos += 1;
  return { ...r, pontos, ini, fimTok, corte: redor.a };
}

function ordinais(f, pub) {
  const achados = [];
  let limpo = f;
  for (const m of f.matchAll(RE_ORDINAL)) {
    const [tudo, ord, sem, mesNome, anoTxt] = m;
    limpo = limpo.slice(0, m.index) + '#'.repeat(tudo.length) + limpo.slice(m.index + tudo.length);
    const n = /^\d/.test(ord) ? Number(ord[0]) : ord.startsWith('ultim') ? -1 : ['prim', 'segu', 'terc', 'quar', 'quin'].indexOf(ord.slice(0, 4)) + 1;
    const w = SEMANA.indexOf(sem.replace(/[- ]feira$/, ''));
    const mes = MESES.indexOf(mesNome) + 1;
    const calcular = (a) => {
      if (n < 0) {
        const ultimo = soma(mes === 12 ? iso(a + 1, 1, 1) : iso(a, mes + 1, 1), -1);
        return soma(ultimo, -((semanaDe(ultimo) - w + 7) % 7));
      }
      const primeiro = iso(a, mes, 1);
      return iso(a, mes, 1 + ((w - semanaDe(primeiro) + 7) % 7) + (n - 1) * 7);
    };
    let data = null;
    if (anoTxt) data = calcular(Number(anoTxt));
    else if (pub) {
      const A = Number(pub.slice(0, 4));
      const desteAno = calcular(A);
      if (desteAno && desteAno >= pub) data = desteAno;
      else if (!desteAno || dias(pub, desteAno) > 90) data = calcular(A + 1);
    }
    if (!data) continue;
    const redor = fraseAoRedor(f, m.index, m.index + tudo.length);
    if (naoEDataDoEvento(f, redor, m.index, [])) continue;
    achados.push({
      inicio: data, fim: data, conf: 'media', anoEscrito: Boolean(anoTxt),
      pontos: 4 + (anoTxt ? 2 : 0), ini: m.index, fimTok: m.index + tudo.length, corte: redor.a,
    });
  }
  return { achados, limpo };
}

const DATA_POR_EXTENSO = new RegExp(String.raw`\d{1,2}[º°o]? +(?:de +)?(?:${MES_RE}) +(?:de +)?20\d\d`, 'g');

const contem = (a, b) => a.inicio <= b.inicio && b.fim <= a.fim;

export function detectarRecorrencia(texto) {
  if (typeof texto !== 'string') return null;
  const { orig, f } = preparar(texto);
  RE_RECORRENTE.lastIndex = 0;
  const m = RE_RECORRENTE.exec(f);
  RE_RECORRENTE.lastIndex = 0;
  return m ? { trecho: orig.slice(m.index, m.index + m[0].length).replace(/\s+/g, ' ').trim() } : null;
}

export function extrairDatas(texto, publicadoEm) {
  const pub = validarPublicacao(publicadoEm);
  if (typeof texto !== 'string' || !texto.trim()) return null;
  const preparado = preparar(texto);
  const { orig } = preparado;
  let f = preparado.f
    .replace(RE_RECORRENTE, (m) => '#'.repeat(m.length))
    // "de 13 e vai até 15", "começa dia 13 e termina dia 15"
    .replace(/(?<![a-z])(?:e )?(?:vai|segue|fica|permanece|continua)(?: abert[oa]| em cartaz| disponivel)?(?: ao publico| para visitacao)? ate(?![a-z])|(?<![a-z])e (?:termina|encerra)(?: no| em)?(?=\s+(?:dia|\d))/g, (m) => ' ate'.padEnd(m.length));
  if (pub) {
    // "... no domingo - 21/07/2026 | Portal" e "21/07/2026 | 12:30": carimbo de publicação, não é o evento.
    const [a, m, d] = pub.split('-');
    const data = `0?${Number(d)}\\s*/\\s*0?${Number(m)}\\s*/\\s*(?:${a}|${a.slice(2)})`;
    f = f.replace(new RegExp(`(?<![\\d/])${data}(?=\\s*\\|)|(?<=\\|\\s*)${data}(?![\\d/])`, 'g'), (x) => '#'.repeat(x.length));
  }
  const ord = ordinais(f, pub);
  f = ord.limpo;

  const anoMax = pub ? Number(pub.slice(0, 4)) + 3 : 2099;
  const tokens = tokenizar(f, orig);
  // Só mês solto ("o encontro de março") contradiz data deduzida; o de "21 de dezembro" já é uma data.
  const temDiaAntes = (k) => tokens[k - 1]?.t === 'num' || (['de', '/'].includes(tokens[k - 1]?.v) && tokens[k - 2]?.t === 'num');
  const mesesCitados = new Set(tokens.filter((t, k) => t.t === 'mes' && !temDiaAntes(k)).map((t) => t.m));
  let todos = [...agrupar(tokens).map((g) => lerGrupo(g, pub, f, orig, mesesCitados)).filter(Boolean), ...ord.achados]
    .filter((c) => Number(c.inicio.slice(0, 4)) <= anoMax);
  // Cabeçalho sai quando uma frase com "neste/próximo" diz outra data e nenhuma frase confirma a dele.
  const frases = todos.filter((c) => !c.cabecalho);
  const toca = (a, b) => a.inicio <= b.fim && b.inicio <= a.fim;
  const semCabecalho = todos.filter((c) => !c.cabecalho || !frases.some((o) => o.qualificado) || frases.some((o) => toca(o, c)));
  const tirouCabecalho = semCabecalho.length < todos.length;
  todos = semCabecalho;
  // "sábado (13)" solto ao lado de "13 e 14 de março" é a mesma data dita de novo, não outra.
  const diasDoMes = (c) => {
    const lista = [];
    for (let x = c.inicio; x <= c.fim && lista.length < 40; x = soma(x, 1)) lista.push(Number(x.slice(8)));
    return lista;
  };
  const comMes = todos.filter((c) => !c.diaSolto && !c.soRelativo).map(diasDoMes);
  todos = todos.filter((c) => !c.diaSolto || !comMes.some((o) => diasDoMes(c).every((d) => o.includes(d))));
  if (!todos.length) return null;

  // Futuro antes de passado; data com número antes de "neste sábado" solto.
  const futuros = pub ? todos.filter((c) => c.fim >= pub) : todos;
  const base = futuros.length ? futuros : todos;
  const comNumero = base.filter((c) => !c.soRelativo);
  const grupo = comNumero.length ? comNumero : base;

  let melhor = grupo.reduce((a, b) => (b.pontos > a.pontos || (b.pontos === a.pontos && b.ini < a.ini) ? b : a));
  let conf = melhor.conf;
  const maior = grupo.find((c) => c !== melhor && contem(c, melhor) && !contem(melhor, c) && c.pontos >= melhor.pontos - 2);
  if (maior) {
    if (maior.conf === 'baixa') conf = 'baixa';
    melhor = maior;
  }
  const conflito = grupo.some((c) => !contem(melhor, c) && !contem(c, melhor) && c.pontos >= melhor.pontos - 2);
  const duracao = dias(melhor.fim, melhor.inicio);
  if ((duracao > 31 || tirouCabecalho) && conf === 'alta') conf = 'media';
  if (conflito || melhor.incompleto || duracao > 60) conf = 'baixa';

  const abertura = todos.filter((c) => c.soRelativo && c.qualificado && c.ini < 400)
    .sort((a, b) => dias(b.fim, b.inicio) - dias(a.fim, a.inicio) || a.ini - b.ini)[0];
  if (pub && abertura && !melhor.soRelativo && melhor.ini > 400 && Math.abs(dias(melhor.inicio, pub)) > 60) {
    melhor = abertura;
    conf = 'baixa';
  }

  return {
    inicio: melhor.inicio,
    fim: melhor.fim === melhor.inicio ? null : melhor.fim,
    confianca: conf,
    trecho: recorte(orig, melhor.ini, melhor.fimTok, melhor.corte),
  };
}

// ---------- Local ----------

// <ibge> (gerado por gera-ibge.mjs: não editar à mão)
// 185 municípios de PE (localidades) e 52 do resto do Nordeste com 100 mil+ habitantes (Censo 2022, tabela 4714).
const IBGE_PE = 'Abreu e Lima|Afogados da Ingazeira|Afrânio|Agrestina|Água Preta|Águas Belas|Alagoinha|Aliança|Altinho|Amaraji|Angelim|Araçoiaba|Araripina|Arcoverde|Barra de Guabiraba|Barreiros|Belém de Maria|Belém do São Francisco|Belo Jardim|Betânia|Bezerros|Bodocó|Bom Conselho|Bom Jardim|Bonito|Brejão|Brejinho|Brejo da Madre de Deus|Buenos Aires|Buíque|Cabo de Santo Agostinho|Cabrobó|Cachoeirinha|Caetés|Calçado|Calumbi|Camaragibe|Camocim de São Félix|Camutanga|Canhotinho|Capoeiras|Carnaíba|Carnaubeira da Penha|Carpina|Caruaru|Casinhas|Catende|Cedro|Chã de Alegria|Chã Grande|Condado|Correntes|Cortês|Cumaru|Cupira|Custódia|Dormentes|Escada|Exu|Feira Nova|Fernando de Noronha|Ferreiros|Flores|Floresta|Frei Miguelinho|Gameleira|Garanhuns|Glória do Goitá|Goiana|Granito|Gravatá|Iati|Ibimirim|Ibirajuba|Igarassu|Iguaracy|Ilha de Itamaracá|Inajá|Ingazeira|Ipojuca|Ipubi|Itacuruba|Itaíba|Itambé|Itapetim|Itapissuma|Itaquitinga|Jaboatão dos Guararapes|Jaqueira|Jataúba|Jatobá|João Alfredo|Joaquim Nabuco|Jucati|Jupi|Jurema|Lagoa de Itaenga|Lagoa do Carro|Lagoa do Ouro|Lagoa dos Gatos|Lagoa Grande|Lajedo|Limoeiro|Macaparana|Machados|Manari|Maraial|Mirandiba|Moreilândia|Moreno|Nazaré da Mata|Olinda|Orobó|Orocó|Ouricuri|Palmares|Palmeirina|Panelas|Paranatama|Parnamirim|Passira|Paudalho|Paulista|Pedra|Pesqueira|Petrolândia|Petrolina|Poção|Pombos|Primavera|Quipapá|Quixaba|Recife|Riacho das Almas|Ribeirão|Rio Formoso|Sairé|Salgadinho|Salgueiro|Saloá|Sanharó|Santa Cruz|Santa Cruz da Baixa Verde|Santa Cruz do Capibaribe|Santa Filomena|Santa Maria da Boa Vista|Santa Maria do Cambucá|Santa Terezinha|São Benedito do Sul|São Bento do Una|São Caitano|São João|São Joaquim do Monte|São José da Coroa Grande|São José do Belmonte|São José do Egito|São Lourenço da Mata|São Vicente Férrer|Serra Talhada|Serrita|Sertânia|Sirinhaém|Solidão|Surubim|Tabira|Tacaimbó|Tacaratu|Tamandaré|Taquaritinga do Norte|Terezinha|Terra Nova|Timbaúba|Toritama|Tracunhaém|Trindade|Triunfo|Tupanatinga|Tuparetama|Venturosa|Verdejante|Vertente do Lério|Vertentes|Vicência|Vitória de Santo Antão|Xexéu';
const IBGE_NE = 'Fortaleza/CE|Salvador/BA|São Luís/MA|Maceió/AL|Teresina/PI|João Pessoa/PB|Natal/RN|Feira de Santana/BA|Aracaju/SE|Campina Grande/PB|Vitória da Conquista/BA|Caucaia/CE|Camaçari/BA|Juazeiro do Norte/CE|Imperatriz/MA|Mossoró/RN|Parnamirim/RN|São José de Ribamar/MA|Juazeiro/BA|Arapiraca/AL|Maracanaú/CE|Lauro de Freitas/BA|Sobral/CE|Nossa Senhora do Socorro/SE|Itabuna/BA|Ilhéus/BA|Timon/MA|Porto Seguro/BA|Parnaíba/PI|Barreiras/BA|Jequié/BA|Caxias/MA|Alagoinhas/BA|Santa Rita/PB|Paço do Lumiar/MA|Teixeira de Freitas/BA|Itapipoca/CE|Crato/CE|São Gonçalo do Amarante/RN|Simões Filho/BA|Codó/MA|Eunápolis/BA|Paulo Afonso/BA|Luís Eduardo Magalhães/BA|Açailândia/MA|Maranguape/CE|Bacabal/MA|Itabaiana/SE|Patos/PB|Santo Antônio de Jesus/BA|Balsas/MA|Lagarto/SE';
// </ibge>

const UFS = {
  AC: 'acre', AL: 'alagoas', AP: 'amapa', AM: 'amazonas', BA: 'bahia', CE: 'ceara', DF: 'distrito federal', ES: 'espirito santo',
  GO: 'goias', MA: 'maranhao', MT: 'mato grosso', MS: 'mato grosso do sul', MG: 'minas gerais', PA: 'para', PB: 'paraiba',
  PR: 'parana', PE: 'pernambuco', PI: 'piaui', RJ: 'rio de janeiro', RN: 'rio grande do norte', RS: 'rio grande do sul',
  RO: 'rondonia', RR: 'roraima', SC: 'santa catarina', SP: 'sao paulo', SE: 'sergipe', TO: 'tocantins',
};
// Estados que dá para reconhecer pelo nome depois da cidade (SP e RJ têm nome de capital; "para" é preposição).
const UF_POR_NOME = new Map(Object.entries(UFS).filter(([uf]) => !['SP', 'RJ', 'PA'].includes(uf)).map(([uf, n]) => [n, uf]));
const NOMES_UF = [...UF_POR_NOME.keys()].sort((a, b) => b.length - a.length).join('|');

const CAPITAIS = 'Rio Branco/AC|Maceió/AL|Macapá/AP|Manaus/AM|Salvador/BA|Fortaleza/CE|Brasília/DF|Vitória/ES|Goiânia/GO|São Luís/MA|Cuiabá/MT|Campo Grande/MS|Belo Horizonte/MG|Belém/PA|João Pessoa/PB|Curitiba/PR|Recife/PE|Teresina/PI|Rio de Janeiro/RJ|Natal/RN|Porto Alegre/RS|Porto Velho/RO|Boa Vista/RR|Florianópolis/SC|São Paulo/SP|Aracaju/SE|Palmas/TO';

// Nomes que também são palavra comum, festa ou sobrenome: só valem com "em", "cidade de", "Local:" ou a UF.
const AMBIGUOS = new Set(('paulista|bonito|pedra|primavera|solidao|flores|escada|correntes|calcado|panelas|pombos|machados|bezerros|ferreiros|triunfo|alianca|venturosa|verdejante|moreno|sao joao|santa cruz|santa terezinha|terezinha|trindade|condado|custodia|granito|jaqueira|cachoeirinha|casinhas|feira nova|bom jardim|belo jardim|rio formoso|agua preta|aguas belas|terra nova|buenos aires|betania|vicencia|salgueiro|limoeiro|gameleira|jatoba|cedro|floresta|lajedo|cupira|jurema|palmares|ribeirao|barreiros|goiana|cortes|parnamirim|vitoria|natal|patos|imperatriz|sobral|santa rita|lagarto|barreiras|timon|caxias|paulo afonso|simoes filho|lauro de freitas|luis eduardo magalhaes|campo grande|boa vista|palmas|belem|salvador|rio branco').split('|'));

const DIC = new Map(); // chave sem acento -> lista de entradas

function registrar(chave, entrada) {
  const lista = DIC.get(chave) ?? [];
  if (!lista.some((e) => e.nome === entrada.nome && e.uf === entrada.uf && e.tipo === entrada.tipo)) lista.push(entrada);
  DIC.set(chave, lista);
}
const cidade = (nome, uf) => registrar(dobrar(nome), { nome, uf, tipo: 'cidade' });

for (const n of IBGE_PE.split('|').filter(Boolean)) cidade(n, 'PE');
for (const s of [...IBGE_NE.split('|'), ...CAPITAIS.split('|')].filter(Boolean)) cidade(...s.split('/'));

const apelidos = (tipo, nome, uf, chaves, extra = {}) => {
  for (const c of chaves.split('|')) registrar(c, { nome, uf, tipo, ...extra });
};
apelidos('apelido', 'Jaboatão dos Guararapes', 'PE', 'jaboatao');
apelidos('apelido', 'Cabo de Santo Agostinho', 'PE', 'cabo', { artigo: /\bno\s+$/ });
apelidos('apelido', 'Cabo de Santo Agostinho', 'PE', 'gaibu|reserva do paiva');
apelidos('apelido', 'Ilha de Itamaracá', 'PE', 'itamaraca');
apelidos('apelido', 'Fernando de Noronha', 'PE', 'noronha');
apelidos('apelido', 'São Lourenço da Mata', 'PE', 'sao lourenco');
apelidos('apelido', 'São Caitano', 'PE', 'sao caetano');
apelidos('apelido', 'Belém do São Francisco', 'PE', 'belem de sao francisco');
apelidos('apelido', 'Lagoa de Itaenga', 'PE', 'lagoa do itaenga');
apelidos('apelido', 'Iguaracy', 'PE', 'iguaraci');
apelidos('apelido', 'Ipojuca', 'PE', 'porto de galinhas|maracaipe|muro alto');
apelidos('apelido', 'Rio de Janeiro', 'RJ', 'rio', { artigo: /\bno\s+$/ });
apelidos('local', 'Olinda', 'PE', 'chevrolet hall|classic hall|centro de convencoes de pernambuco');
apelidos('local', 'Fortaleza', 'CE', 'arena castelao');
for (const [chave, nome, uf] of [
  ['pernambucana', 'Recife', 'PE'], ['paraibana', 'João Pessoa', 'PB'], ['potiguar', 'Natal', 'RN'], ['alagoana', 'Maceió', 'AL'],
  ['sergipana', 'Aracaju', 'SE'], ['baiana', 'Salvador', 'BA'], ['cearense', 'Fortaleza', 'CE'], ['piauiense', 'Teresina', 'PI'],
  ['maranhense', 'São Luís', 'MA'], ['paulista', 'São Paulo', 'SP'], ['fluminense', 'Rio de Janeiro', 'RJ'], ['carioca', 'Rio de Janeiro', 'RJ'],
  ['mineira', 'Belo Horizonte', 'MG'], ['gaucha', 'Porto Alegre', 'RS'], ['paranaense', 'Curitiba', 'PR'], ['catarinense', 'Florianópolis', 'SC'],
  ['capixaba', 'Vitória', 'ES'], ['goiana', 'Goiânia', 'GO'], ['federal', 'Brasília', 'DF'],
]) registrar(`capital ${chave}`, { nome, uf, tipo: 'gentilico' });
apelidos('epiteto', 'Caruaru', 'PE', 'capital do forro|capital do agreste');
apelidos('epiteto', 'Recife', 'PE', 'veneza brasileira');

// Bairros e pontos do Grande Recife. Os "soltos" também são palavra comum: só com "no/na" ou "bairro".
apelidos('bairro', 'Recife', 'PE', 'boa viagem|casa forte|casa amarela|espinheiro|imbiribeira|tamarineira|aflitos|caxanga|iputinga|pina|ipsep|ibura|brasilia teimosa|ilha do leite|recife antigo|bairro do recife|lagoa do araca|parque dona lindu');
apelidos('bairro', 'Recife', 'PE', 'boa vista|torre|gracas|derby|varzea|madalena|cordeiro|afogados|encruzilhada|arruda|santo amaro|parnamirim|jaqueira|marco zero', { solto: true });
apelidos('bairro', 'Jaboatão dos Guararapes', 'PE', 'piedade|candeias');

const RE_LUGAR = new RegExp(`(?<![a-z0-9])(?:${[...DIC.keys()].sort((a, b) => b.length - a.length).join('|')})(?![a-z0-9])`, 'g');

const RE_PREFIXO_NOME = /\b(?:nov[oa]|sant[oa]|sao|bo[am]|porto|vila|monte|alto|lagoa|campo|rio|barra|serra|riacho|terra|aguas?|senador|governador|presidente|dom|padre|frei|coronel|doutor|dr\.?)\s+$/;
const RE_LOGRADOURO = /\b(?:rua|avenida|av\.?|travessa|praca|estrada|rodovia|alameda|largo)\s+(?:d[aeo]s?\s+)?$/;
const RE_METRO = /\b(?:regiao metropolitana|grande|metropolitana)(?:\s+d[eoa])?\s+$/;
const RE_ORIGEM = /\b(?:apaixonados|fas|amantes|pilotos?|colecionadores|clubes?|caravanas?|moradores|participantes|expositores|vind[oa]s|oriund[oa]s|equipes?|grupos?|membros|amigos)\s+(?:de|do|da|em)\s+$/;
const NAO_E_CIDADE = new Set(('praca|parque|shopping|arena|centro|clube|rua|avenida|av|estadio|ginasio|patio|auditorio|teatro|hotel|sede|loja|posto|restaurante|bar|marina|autodromo|kartodromo|estacionamento|expo|pavilhao|mercado|museu|igreja|escola|universidade|faculdade|senai|sesc|sest|senac|fazenda|sitio|haras|condominio|galpao|oficina|concessionaria|polo|espaco|salao|feira|festival|encontro|evento|rio|br|dutra|rodovia|estrada|grande').split('|'));

function ufDepois(orig, f, fim) {
  const o = orig.slice(fim, fim + 30).replace(/[\u2010-\u2015\u2212]/g, '-');
  let m = /^\s*(?:-|\/|\()\s*([A-Z]{2})(?!\p{L})/u.exec(o);
  if (m && UFS[m[1]]) return { uf: m[1], forte: true };
  m = /^\s*,\s*([A-Z]{2})(?!\p{L})/u.exec(o);
  // "EM CARUARU, SE CHOVER": sigla que também é palavra só vale no fim de frase.
  if (m && UFS[m[1]] && (!['SE', 'TO', 'PA', 'AM', 'MA', 'ES'].includes(m[1]) || /^\s*,\s*[A-Z]{2}\s*(?:$|[.,;!?)\n])/.test(o))) return { uf: m[1], forte: true };
  const n = new RegExp(`^\\s*(-|/|\\(|,)\\s*(${NOMES_UF})(?![a-z])(?!\\s+e\\s)`).exec(f.slice(fim, fim + 40));
  if (n) return { uf: UF_POR_NOME.get(n[2]), forte: n[1] !== ',' };
  return null;
}

export function extrairLocal(texto, ufPadrao) {
  if (typeof texto !== 'string' || !texto.trim()) return null;
  const { orig, f } = preparar(texto);
  const semMaiuscula = orig === orig.toLowerCase();
  const estadosCitados = new Set([...f.matchAll(new RegExp(`(?<![a-z])(?:${NOMES_UF})(?![a-z])`, 'g'))].map((m) => UF_POR_NOME.get(m[0])));
  const citaPE = estadosCitados.has('PE') || /(?<![a-z])recife(?![a-z])|[-/]\s*pe(?![a-z])/.test(f);
  const ehPE = ufPadrao === 'PE' || citaPE;
  const achados = [];
  let anterior = null;

  for (const m of f.matchAll(RE_LUGAR)) {
    const chave = m[0];
    const i = m.index;
    const j = i + chave.length;
    const antes = f.slice(Math.max(0, i - 40), i);
    const depois = f.slice(j, j + 40);
    const depoisOrig = orig.slice(j, j + 40);
    const uf = ufDepois(orig, f, j);
    const maiuscula = orig[i] !== orig[i].toLowerCase();
    const tipo = DIC.get(chave)[0].tipo;
    const gentilico = tipo === 'gentilico';

    if (!maiuscula && !semMaiuscula && !uf && !gentilico && tipo !== 'epiteto') continue;
    if (RE_LOGRADOURO.test(antes) || RE_METRO.test(antes)) continue;
    const pre = RE_PREFIXO_NOME.exec(antes);
    if (pre && orig[i - pre[0].length] !== orig[i - pre[0].length].toLowerCase()) continue; // "Nova Olinda"
    const continuaNome = /^\s+(?:do|da|de|dos|das|del|DO|DA|DE)\s+\p{Lu}/u.test(depoisOrig);
    if (!uf && !gentilico && continuaNome) continue; // "Santa Cruz do Sul", "São João del Rei"
    if (chave === 'rio' && /^\s+grande\b/.test(depois)) continue; // "Rio Grande do Norte" não é o Rio

    const rotulo = /(?:📍|\blocal|\bonde|\bendereco)\s*:?\s*-?\s*$/.test(antes) || /\b(?:cidade|municipio)\s+d[eoa]\s+$/.test(antes)
      || /(?:📍|\b(?:local|onde|endereco) *:)[^.!?\n]{0,120}, *$/.test(f.slice(Math.max(0, i - 150), i)); // "Local: Pátio X, Caruaru"
    const em = /\bem\s+$/.test(antes);
    const no = /\b(?:no|na|nos|nas)\s+$/.test(antes) || /\b(?:vai|vao|rumo|chega|volta|vamos)\s+(?:a|ao|para|pra)\s+$/.test(antes);
    const bairroDito = /\bbairro(?:\s+d[eoa])?\s+$/.test(antes);
    const regiao = /^ *,? *(?:no|na) +(?:agreste|sertao|zona da mata|mata (?:norte|sul)|litoral (?:norte|sul))\b/.test(depois);
    const sedia = /^(?: *,[^,.!?]{0,60},)? +(?:recebe|sedia|vai receber|vai sediar|sera palco)\b/.test(depois);
    const origem = RE_ORIGEM.test(antes);

    let entradas = DIC.get(chave);
    const bairros = entradas.filter((e) => e.tipo === 'bairro');
    const outras = entradas.filter((e) => e.tipo !== 'bairro');
    const solto = bairros.some((e) => e.solto);
    // "na Boa Vista", "no Parnamirim" é bairro; "em Parnamirim" é a cidade.
    const usarBairro = bairros.length && ehPE && (!uf || uf.uf === 'PE') && (bairroDito || rotulo || (solto ? no : true));
    if (usarBairro) entradas = bairros;
    else if (outras.length) entradas = outras;
    else if (uf && uf.uf !== 'PE') entradas = [{ nome: orig.slice(i, j), uf: uf.uf, tipo: 'cidade' }]; // "Boa Viagem-CE"
    else continue;

    const ambiguo = !usarBairro && AMBIGUOS.has(chave);
    if (ambiguo && !(uf || rotulo || em || sedia || regiao)) continue;
    if (ambiguo && !uf && /^\s+\p{Lu}\p{Ll}/u.test(depoisOrig)) continue;
    if (entradas[0].artigo && !(uf || entradas[0].artigo.test(antes))) continue;
    if (entradas[0].tipo === 'apelido' && chave === 'cabo' && !ehPE) continue;
    if (chave === 'sao caetano' && uf?.uf !== 'PE' && !citaPE) continue;

    let escolha = null;
    if (uf) {
      escolha = entradas.find((e) => e.uf === uf.uf);
      if (!escolha && uf.forte) escolha = { ...entradas[0], uf: uf.uf, tipo: 'fora_da_lista' };
    }
    if (!escolha) {
      // "Vitória" e "Santa Cruz" em Pernambuco podem ser Vitória de Santo Antão ou Santa Cruz do Capibaribe.
      if ((chave === 'vitoria' || chave === 'santa cruz') && ehPE && !uf) continue;
      const citadas = entradas.filter((e) => estadosCitados.has(e.uf));
      escolha = entradas.length === 1 ? entradas[0]
        : citadas.length === 1 ? citadas[0]
          : entradas.find((e) => e.uf === ufPadrao) ?? null;
      if (!escolha) continue;
    }
    if (chave === 'vitoria' && uf?.uf === 'PE') escolha = { nome: 'Vitória de Santo Antão', uf: 'PE', tipo: 'apelido' };

    let pontos = 2;
    if (uf && (uf.forte || escolha.uf === uf.uf)) pontos = 10;
    else if (regiao) pontos = 8;
    else if (rotulo) pontos = 7;
    else if (origem) pontos = 1;
    else if (sedia) pontos = 6;
    // "palestra no SENAI Caruaru", "encontro de Fuscas de Garanhuns"
    else if (/\b(?:senai|sesc|sebrae) +$|\b(?:autodromo|feira|exposicao|encontro|carros|antigos)(?: [a-z]+){0,2} +d[eo] +$/.test(antes)) pontos = 5;
    else if (/\b(?:centro|zona (?:sul|norte|oeste|leste)|orla|parque de exposicoes|patio de eventos|polo cultural) +d[eo] +$/.test(antes)) pontos = 5;
    else if (!ambiguo && /\b(?:riomar|shopping(?: [a-z]+)?) +$/.test(antes)) pontos = 5;
    else if (em || no) pontos = /\b(?:acontec\w*|sera|realiz\w*|encontro|evento|feira|palestra|exposicao)\b/.test(antes) ? 6 : 5;
    else if (escolha.tipo === 'gentilico' || escolha.tipo === 'epiteto') pontos = 5;
    else if (escolha.tipo === 'local') pontos = 4;
    else if (anterior && /^\s*(?:,|e)\s*$/.test(f.slice(anterior.j, i))) pontos = anterior.pontos; // lista "de Recife, Caruaru e ..."

    anterior = {
      cidade: escolha.nome, uf: escolha.uf, pontos, i, j,
      exato: (escolha.tipo === 'cidade' || escolha.tipo === 'gentilico') && (!ambiguo || escolha.uf === uf?.uf),
    };
    achados.push(anterior);
  }

  // Cidade fora da lista, mas escrita com a UF: "em Pomerode (SC)".
  const origTracos = orig.replace(/[\u2010-\u2015\u2212]/g, '-');
  const RE_FORA = /(\p{Lu}[\p{L}'’]+(?:\s+(?:(?:de|da|do|das|dos|DE|DA|DO)\s+)?\p{Lu}[\p{L}'’]+){0,4})\s*(?:-|\/|\(\s*|,\s*)\s*([A-Z]{2})(?!\p{L})/gu;
  for (const m of origTracos.matchAll(RE_FORA)) {
    if (!UFS[m[2]]) continue;
    let nome = m[1];
    let i = m.index;
    const prep = /^(?:Em|No|Na|EM|NO|NA)\s+/.exec(nome);
    if (prep) { nome = nome.slice(prep[0].length); i += prep[0].length; }
    const antes = f.slice(Math.max(0, i - 30), i);
    if (!prep && !/(?:\b(?:em|no|na|cidade de|municipio de)\s+|📍\s*|\blocal:\s*)$/.test(antes)) continue;
    const dobrado = dobrar(nome).replace(/\s+/g, ' ');
    // já tratado pelo dicionário, local de evento ou "Festa de Gravatá"
    const citaConhecida = [...dobrado.matchAll(RE_LUGAR)].some((x) => x.index + x[0].length === dobrado.length && /\bd[eoa] $/.test(dobrado.slice(0, x.index)));
    if (NAO_E_CIDADE.has(dobrado.split(' ')[0]) || DIC.has(dobrado) || citaConhecida) continue;
    achados.push({ cidade: nome.replace(/\s+/g, ' '), uf: m[2], pontos: 9, i, j: i + nome.length, exato: false });
  }
  if (!achados.length) return null;

  const porCidade = new Map();
  for (const a of achados.sort((x, y) => x.i - y.i)) {
    const k = `${a.cidade}|${a.uf}`;
    const atual = porCidade.get(k);
    if (!atual) porCidade.set(k, { ...a, vezes: 1 });
    else {
      atual.vezes += 1;
      atual.exato ||= a.exato;
      atual.pontos = Math.max(atual.pontos, a.pontos);
    }
  }
  const placar = [...porCidade.values()]
    .map((c) => ({ ...c, total: c.pontos + Math.min(2, c.vezes - 1) }))
    .sort((a, b) => b.total - a.total || a.i - b.i);
  const [melhor, segundo] = placar;
  let confianca = melhor.pontos >= 5 ? (melhor.exato ? 'alta' : 'media') : melhor.pontos >= 4 ? 'media' : 'baixa';
  if (segundo && segundo.total >= melhor.total - 2 && segundo.pontos >= 2 && (segundo.pontos >= 4 || melhor.pontos < 5)) confianca = 'baixa';
  return { cidade: melhor.cidade, uf: melhor.uf, confianca };
}
