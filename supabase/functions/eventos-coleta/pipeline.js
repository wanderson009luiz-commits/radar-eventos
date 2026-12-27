// Junta o que vem de todas as fontes da busca automática: limpa o link, barra o que nunca entra, exige sinal de evento
// de carro, lê data e cidade e decide o destino: "evento" (calendário com data) ou "achado" (notícia ou busca, para
// conferir). Puro: a avaliação e a leitura de data entram por parâmetro.
import { normalizar, palavras } from './filtros.js';
import { categoriaDe } from './coleta.js';
import { barreira } from './relevancia.js';

const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const NORDESTE = new Set(['PE', 'PB', 'AL', 'SE', 'BA', 'CE', 'RN', 'PI', 'MA']);
// Página que reúne vários eventos ou ensina a fazer não é um convite.
const LISTA_OU_GUIA = /^(?:agenda|calend[aá]rio|guia|lista|roteiro)\b|\b(?:agenda|calend[aá]rio) de eventos\b|\bcomo (?:levar|organizar)\b|:\s*(?:agenda|as (?:primeiras|novas) datas)\b|\b(?:agenda|datas) (?:de|em) (?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|20\d\d)\b|^o que fazer\b|\bveja onde ir\b|\bprincipais encontros\b|^como preparar\b|^\d+ dicas\b/i;
// Texto de quem conta o que já houve. "Todo último domingo do mês" é encontro fixo, não passado.
const JA_FOI = /(?:foi|foram) realizad|aconteceu|reuniu|reuniram|atraiu|atra[ií]ram|atrai (?:multid|p[uú]blico|curiosos)|movimentou|levaram|encantou|agitou|fez bonito|fizeram a alegria|\blot(?:a|ou|aram)\b|encerrou|encerra (?:a )?edi|como foi|(?:veja|confira) (?:as )?fotos|cobertura|balan[cç]o|sucesso de p[uú]blico|foi um sucesso|agradecemos|obrigad[oa] a todos|at[eé] a pr[oó]xima|que venham mais|(?<!\btod[oa] (?:o )?)(?:[uú]ltim[oa] (?:s[aá]bado|domingo|fim de semana)|no [uú]ltimo (?:dia|final de semana))(?! (?:de cada|do|de todo) m[eê]s)|(?:s[aá]bado|domingo) passado|est[aá] rolando/i;
// Texto de quem chama para o que vem.
const CONVITE = /vem a[ií]|(?:neste|nesse) (?:s[aá]bado|domingo|fim de semana|final de semana)|nesta (?:sexta|quinta)|pr[oó]xim[oa]|em breve|confirmad[oa]|inscri[cç][oõ]es abertas|save the date|marque na agenda|anota|vai (?:acontecer|rolar|ser)|ser[aá] realizad|acontece (?:no dia|dia|neste)|convidamos|esperamos voc/i;
// Título que chama para o que vem: aí o resumo pode contar a edição anterior.
const CHAMA_NO_TITULO = /vem a[ií]|neste (?:s[aá]bado|domingo|fim de semana)|pr[oó]xim[oa] (?:s[aá]bado|domingo|fim de semana)|ter[aá] nova edi/i;
// Título de recordação, ou de evento que não vai acontecer (adiado com nova data continua valendo).
const RECORDACAO = /\b(?:relembre|retrospectiva)\b|\bcomo foi\b|^fotos\b|\b(?:veja|confira) (?:as )?fotos\b/i;
const CANCELADO = /\b(?:cancelad[oa]|suspens[oa])\b(?![^.]*remarcad)/i;
const UF_DITA = { pernambuco: 'PE', paraiba: 'PB', alagoas: 'AL', sergipe: 'SE', bahia: 'BA', ceara: 'CE', 'rio grande do norte': 'RN', piaui: 'PI', maranhao: 'MA' };
// "na Paraíba", "no sertão da Bahia": o estado escrito por extenso, quando não há cidade conhecida.
const ESTADO_DITO = /(?<![a-zà-ÿ])(?:(?:na|no|em)|(?:sert[aã]o|agreste|interior|litoral) d[eoa]) (pernambuco|para[ií]ba|alagoas|sergipe|bahia|cear[aá]|rio grande do norte|piau[ií]|maranh[aã]o)(?![a-zà-ÿ])/i;
// Cidade com nome repetido no país: "em Minas Gerais" sem nenhuma menção a Pernambuco mostra que não é a daqui.
const EM_OUTRO_ESTADO = /(?<![a-zà-ÿ])(?:(?:em|no|na)|interior (?:de|do|da)) (?:s[aã]o paulo|minas|paran[aá]|santa catarina|rio grande do sul|rio de janeiro|goi[aá]s|mato grosso|esp[ií]rito santo)(?![a-zà-ÿ])/i;
const RASTREIO = /^(utm_[a-z]+|fbclid|gclid|igshid|mc_cid|mc_eid|ref|ref_src|oc|amp)$/i;

/** Texto de fora em uma linha, sem caracteres de controle (o banco recusa o caractere nulo). */
export const limpo = (texto) => String(texto ?? '').replace(/[\u0000-\u0008\u000e-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Link https sem rastreadores, sem âncora e sem barra no fim; o que não for https vira null. */
export function urlLimpa(entrada) {
  let u;
  try {
    u = new URL(String(entrada ?? '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  u.hash = '';
  for (const chave of [...u.searchParams.keys()]) if (RASTREIO.test(chave)) u.searchParams.delete(chave);
  const limpa = u.toString().replace(/\/(?=$|\?)/, (barra) => (u.pathname === '/' ? barra : ''));
  return limpa.length <= 600 ? limpa : null;
}

/** Título sem o nome do site no fim ("... - G1", "... | Folha PE") e sem espaços sobrando. */
export function tituloLimpo(titulo) {
  let t = String(titulo ?? '').replace(/\s+/g, ' ').trim();
  const corte = t.match(/^(.{20,}?)\s+[-–—|]\s+[^-–—|]{2,40}$/);
  if (corte) t = corte[1];
  if (t.length > 200) t = `${t.slice(0, 197).trimEnd()}...`;
  return t;
}

/** Notícias em português de fora do Brasil (Portugal, sobretudo) não entram. */
export function foraDoBrasil(texto, url) {
  const host = url ? new URL(url).hostname : '';
  if (/\.(pt|ao|mz|cv)$/.test(host)) return true;
  const p = new Set(palavras(texto));
  return ['portugal', 'lisboa', 'coimbra', 'algarve', 'angola', 'mocambique'].some((x) => p.has(x));
}

/** Chave para achar o mesmo assunto publicado por sites diferentes. */
export function chaveTitulo(titulo) {
  const comuns = new Set(['de', 'da', 'do', 'dos', 'das', 'em', 'no', 'na', 'para', 'com', 'que', 'por', 'um', 'uma', 'os', 'as', 'e', 'o', 'a']);
  return normalizar(titulo).split(' ').filter((w) => w && !comuns.has(w)).sort().join(' ');
}

/** 'AAAA-MM-DD' que existe no calendário. */
const dataValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(`${s}T12:00:00Z`))
  && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;

/** Estado no endereço de um site do governo ("mucuri.ba.gov.br"). */
function ufDoSite(url) {
  const uf = /\.([a-z]{2})\.(?:gov|leg)\.br$/.exec(new URL(url).hostname)?.[1].toUpperCase();
  return UFS.has(uf) ? uf : null;
}

const somaDias = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function pontosDe(base, { uf, data }) {
  let p = base ?? 0;
  if (uf === 'PE') p += 30;
  else if (uf && NORDESTE.has(uf)) p += 15;
  if (data) p += 10;
  return Math.max(-100, Math.min(1000, Math.round(p)));
}

/**
 * candidato: { url, titulo, resumo?, publicadoEm?, motor, fonte?, soCarro?, evento? }
 * evento (quando a fonte já traz estruturado): { data_inicio, data_fim?, hora_inicio?, hora_fim?, uf, cidade?,
 *   local_endereco?, cancelado?, categoria? }
 * deps: { hoje, avaliar(titulo, resumo, { fonteDeCarro }), extrairDatas(texto, publicadoEm), extrairLocal(texto),
 *   detectarRecorrencia(texto) }
 * Devolve { destino: 'evento', item } | { destino: 'achado', achado } | { destino: null, motivo }.
 */
export function classificar(candidato, { hoje, avaliar, extrairDatas, extrairLocal, detectarRecorrencia = () => null }) {
  const nada = (motivo) => ({ destino: null, motivo });
  const url = urlLimpa(candidato?.url);
  if (!url) return nada('sem_link');
  const bruto = limpo(candidato.titulo);
  const titulo = tituloLimpo(bruto);
  // O banco conta letras (um emoji é uma só), não unidades do JavaScript.
  if ([...titulo].length < 3) return nada('sem_nome');
  const resumoInteiro = limpo(candidato.resumo).slice(0, 5000);
  const resumo = resumoInteiro.slice(0, 1000);
  const texto = `${titulo}. ${resumo}`;
  // A barreira lê tudo, inclusive o que depois é cortado.
  const barrado = barreira(bruto, resumoInteiro);
  if (barrado.proibido) return nada(barrado.motivo);
  if (foraDoBrasil(texto, url)) return nada('fora_do_brasil');

  // Fonte que só publica carro passa apenas pelos vetos (curso, moto, venda, notícia de acidente...).
  const r = avaliar(titulo, resumo, { fonteDeCarro: Boolean(candidato.soCarro) });
  if (!r.aceito) return nada(['moto', 'curso', 'fora_de_escopo'].includes(r.motivo) ? r.motivo : 'sem_relevancia');
  const categoria = candidato.evento?.categoria ?? r.categoria ?? categoriaDe(titulo);
  const base = r.pontos;

  const ev = candidato.evento;
  if (ev?.data_inicio) {
    const uf = String(ev.uf ?? '').toUpperCase();
    if (!UFS.has(uf)) return nada('sem_estado');
    const fim = ev.data_fim && ev.data_fim > ev.data_inicio ? ev.data_fim : null;
    if ((fim ?? ev.data_inicio) < hoje) return nada('passou');
    if (ev.data_inicio > somaDias(hoje, 800)) return nada('data_longe');
    return {
      destino: 'evento',
      item: {
        nome: titulo.slice(0, 160),
        categoria,
        data_inicio: ev.data_inicio,
        data_fim: fim,
        hora_inicio: fim ? null : ev.hora_inicio ?? null,
        hora_fim: fim ? null : ev.hora_fim ?? null,
        uf,
        cidade: limpo(ev.cidade).slice(0, 80) || null,
        local_endereco: limpo(ev.local_endereco).slice(0, 200) || null,
        cancelado: Boolean(ev.cancelado),
        url,
        motor: candidato.motor,
      },
    };
  }

  // Daqui para baixo é notícia ou resultado de busca: só vale convite para o que vem, no Nordeste.
  if (LISTA_OU_GUIA.test(titulo)) return nada('lista_ou_guia');
  if (RECORDACAO.test(titulo) || CANCELADO.test(titulo)) return nada('passou');
  const publicadoEm = dataValida(candidato.publicadoEm) ? candidato.publicadoEm : null;
  // Sem data de publicação, o leitor só aceita data com o ano escrito.
  const datas = extrairDatas(texto, publicadoEm);
  const fimData = datas ? datas.fim ?? datas.inicio : null;
  const repete = detectarRecorrencia(texto)?.trecho.slice(0, 120) || null;
  // Num encontro que se repete, uma data passada é só uma das edições.
  if (fimData && fimData < hoje && !repete) return nada('passou');
  // Data sem ano, jogada para muitos meses depois da publicação, é chute do leitor e não anúncio.
  const chutada = Boolean(datas && publicadoEm) && !/20\d\d/.test(datas.trecho ?? '') && datas.inicio > somaDias(publicadoEm, 240);
  const firme = !chutada && Boolean(datas) && datas.confianca !== 'baixa' && fimData >= hoje && datas.inicio <= somaDias(hoje, 800);
  if (!firme && (JA_FOI.test(titulo) || (!CHAMA_NO_TITULO.test(titulo) && JA_FOI.test(resumo)))) return nada('passou');
  const publicadoHa = (dias) => Boolean(publicadoEm) && publicadoEm >= somaDias(hoje, -dias);
  // Sem data firme: ou é encontro fixo anunciado no último ano, ou é convite publicado nas duas últimas semanas.
  if (!firme && !(repete && publicadoHa(365)) && !(publicadoHa(14) && CONVITE.test(texto))) return nada('sem_data');
  const certo = (l) => (l && l.confianca !== 'baixa' ? l : null);
  // Cidade que só aparece no final cortado do título ("... | Garanhuns"): vale se o final for só o nome dela, porque
  // nome de jornal ("Folha de Caruaru") não diz onde é o evento.
  const final = /\s[-–—|]\s*([^-–—|]{2,40})$/.exec(bruto)?.[1];
  const doFinal = final ? certo(extrairLocal(`em ${final}`)) : null;
  const local = certo(extrairLocal(titulo)) ?? certo(extrairLocal(texto))
    ?? (doFinal?.cidade && normalizar(final).replace(/ [a-z]{2}$/, '') === normalizar(doFinal.cidade) ? doFinal : null);
  const dito = ESTADO_DITO.exec(texto)?.[1];
  const uf = local?.uf ?? ufDoSite(url) ?? (dito ? UF_DITA[normalizar(dito)] : null);
  if (!uf) return nada('sem_local');
  if (!NORDESTE.has(uf)) return nada('fora_da_regiao');
  if (uf === 'PE' && EM_OUTRO_ESTADO.test(texto) && !/pernambuco|recife/i.test(texto)) return nada('fora_da_regiao');
  return {
    destino: 'achado',
    achado: {
      url,
      titulo,
      fonte: (limpo(candidato.fonte) || new URL(url).hostname.replace(/^www\./, '')).slice(0, 80),
      motor: candidato.motor,
      categoria,
      uf,
      cidade: local?.cidade ? local.cidade.slice(0, 80) : null,
      data_inicio: firme ? datas.inicio : null,
      data_fim: firme && datas.fim && datas.fim > datas.inicio ? datas.fim : null,
      publicado_em: publicadoEm,
      recorrencia: repete,
      pontos: pontosDe(base, { uf, data: firme || repete }),
    },
  };
}

// Palavras que muitos eventos de carro dividem: sozinhas não dizem que duas notícias falam do mesmo.
const GENERICAS = new Set(('de da do dos das em no na para com que por um uma os as e o a ao pelo pela seu sua este esta neste nesta mais ' +
  'encontro encontros carro carros antigo antigos automotivo automotivos automotiva automoveis automovel veiculo veiculos veiculares ' +
  'evento eventos feira exposicao festival show drift clube anual edicao classicos colecionadores colecionador antigomobilismo ' +
  'palestra palestras congresso forum mecanica mecanicos jipeiros jipeata fusqueata carreata rebaixados opaleiros kombeiros ' +
  'customizados modificados esportivos eletricos hibridos confraternizacao aniversario proprietarios apaixonados reune reunem ' +
  'gratuita gratuito entrada programacao confira sabado domingo janeiro fevereiro marco abril maio junho julho agosto setembro ' +
  'outubro novembro dezembro recife olinda caruaru gravata garanhuns petrolina jaboatao paulista camaragibe pernambuco paraiba ' +
  'alagoas sergipe bahia ceara maceio natal fortaleza salvador aracaju joao pessoa nordeste agreste sertao cidade shopping viagem').split(' '));
const marcas = (titulo) => new Set(normalizar(titulo).replace(/\b(motor|auto) show\b/g, '$1show').split(' ')
  .filter((w) => w && !GENERICAS.has(w) && !/^\d+[oa]?$/.test(w)));
// Nomes de feiras e encontros grandes: um só em comum basta.
const NOMES_PROPRIOS = new Set('motorshow autoshow autonor autop automec revolks volksfriends exporenovaveis rioparts ebaa'.split(' '));

const jaLidos = new WeakMap();
/** Chave, palavras próprias e cidade de uma publicação, calculadas uma vez só. */
function resumida(a) {
  let r = jaLidos.get(a);
  if (!r) {
    r = { chave: chaveTitulo(a.titulo), marcas: marcas(a.titulo), cidade: a.cidade ? normalizar(a.cidade) : '' };
    jaLidos.set(a, r);
  }
  return r;
}

/** Duas publicações falam do mesmo evento? Datas ou estados diferentes nunca; nome de feira em comum, sim; cidades
 *  diferentes, não; senão, mesmo título ou muitas palavras próprias iguais. */
export function mesmoAssunto(a, b) {
  if (a.data_inicio && b.data_inicio && a.data_inicio !== b.data_inicio) return false;
  if (a.uf && b.uf && a.uf !== b.uf) return false;
  const x = resumida(a);
  const y = resumida(b);
  const comuns = [...x.marcas].filter((p) => y.marcas.has(p));
  if (comuns.some((p) => NOMES_PROPRIOS.has(p))) return true;
  if (x.cidade && y.cidade && x.cidade !== y.cidade) return false;
  if (x.chave === y.chave) return true;
  return comuns.length >= 2 && comuns.length / new Set([...x.marcas, ...y.marcas]).size >= 0.5;
}

/** Tira repetidos dentro de uma mesma busca: mesmo link, ou mesmo assunto (fica o com data, depois o com mais pontos). */
export function semRepetidos(achados) {
  const melhor = (a, b) => (Boolean(a.data_inicio) !== Boolean(b.data_inicio) ? (a.data_inicio ? a : b) : a.pontos >= b.pontos ? a : b);
  const porUrl = new Map();
  for (const a of achados) porUrl.set(a.url, porUrl.has(a.url) ? melhor(porUrl.get(a.url), a) : a);
  const unicos = [];
  for (const a of porUrl.values()) {
    const i = unicos.findIndex((u) => mesmoAssunto(u, a));
    if (i < 0) unicos.push(a);
    else unicos[i] = melhor(unicos[i], a);
  }
  return unicos;
}
