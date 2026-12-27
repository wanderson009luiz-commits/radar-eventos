// Regras da lista de eventos: o que aparece, em que ordem e o que cada cartão mostra (tudo texto puro).
import { statusDe, faixaDatas, rotuloContagem } from './datas.js?v=dev';
import { cidadeUf, horarioTexto, instagramUrl, linkSeguro } from './formato.js?v=dev';
import { podeAdicionarNaAgenda, urlGoogleAgenda } from './agenda.js?v=dev';

const MESES_ABREV = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MESES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ROTULO_CATEGORIA = { evento: 'Evento', encontro: 'Encontro', palestra: 'Palestra' };

const fimOuInicio = (ev) => ev.data_fim || ev.data_inicio;

/** Quantos meses faltam para o mês em que costuma ser. Passado o dia 20 do próprio mês, vale o ano que vem. */
function mesesAte(mes, hoje) {
  if (!mes) return -1;
  const [, mesHoje, diaHoje] = hoje.split('-').map(Number);
  const adiante = (mes - mesHoje + 12) % 12;
  return adiante === 0 && diaHoje > 20 ? 12 : adiante;
}

/**
 * datados: acontecendo e futuros, mais cancelado e adiado até a data original passar; o que passou fica de fora.
 * Ordem: acontecendo primeiro (por data de fim), depois por data de início e nome.
 * espera: itens sem data (lista de espera), por nome.
 */
export function ordenarCatalogo(catalogo, hoje) {
  const datados = [];
  const espera = [];
  for (const ev of catalogo) {
    const status = statusDe(ev, hoje);
    if (status === 'sem_data') espera.push(ev);
    else if (status === 'passou') continue;
    else if ((status === 'cancelado' || status === 'adiado') && fimOuInicio(ev) < hoje) continue;
    else datados.push({ ev, status });
  }
  const comparar = (a, b) => {
    const rankA = a.status === 'acontecendo' ? 0 : 1;
    const rankB = b.status === 'acontecendo' ? 0 : 1;
    if (rankA !== rankB) return rankA - rankB;
    const dataA = rankA === 0 ? fimOuInicio(a.ev) : a.ev.data_inicio;
    const dataB = rankB === 0 ? fimOuInicio(b.ev) : b.ev.data_inicio;
    if (dataA !== dataB) return dataA < dataB ? -1 : 1;
    return a.ev.nome.localeCompare(b.ev.nome, 'pt-BR');
  };
  datados.sort(comparar);
  // Em espera: primeiro os de toda semana ou todo mês (sem mês certo), depois pelo próximo mês em que costumam ser.
  espera.sort((a, b) => mesesAte(a.mes_costuma, hoje) - mesesAte(b.mes_costuma, hoje) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { datados: datados.map((d) => d.ev), espera };
}

/** De onde a informação veio: até 3 links https, um por site, sem repetir o site oficial. */
function fontesDoCartao(fontes, site) {
  const porSite = new Map();
  for (const f of fontes ?? []) {
    const url = linkSeguro(f?.url);
    if (!url?.startsWith('https://') || url === site) continue;
    const rotulo = new URL(url).hostname.replace(/^www\./, '');
    if (!porSite.has(rotulo)) porSite.set(rotulo, { url, rotulo });
  }
  return [...porSite.values()].slice(0, 3);
}

/** O selo de quem é de hoje ou está no meio: só afirma "acontecendo" quando já começou. `hora` é 'HH:MM' ou nada. */
function rotuloAcontecendo(ev, hoje, hora) {
  const primeiro = ev.data_inicio === hoje;
  const ultimo = (ev.data_fim || ev.data_inicio) === hoje;
  const comeca = String(ev.hora_inicio ?? '').slice(0, 5);
  const acaba = String(ev.hora_fim ?? '').slice(0, 5);
  if (primeiro && (!comeca || !hora || hora < comeca)) return ultimo ? 'É hoje' : 'Começa hoje';
  // Só dá para dizer que acabou quando começo e fim são no mesmo dia (15h às 0h vira a noite).
  if (ultimo && comeca && acaba > comeca && hora >= acaba) return 'Já encerrou hoje';
  return 'Acontecendo agora';
}

/** Tudo o que o cartão mostra, já em texto. O desenho na tela usa só textContent. */
export function dadosDoCartao(ev, hoje, hora = null) {
  const status = statusDe(ev, hoje);
  const site = linkSeguro(ev.link_oficial)?.startsWith('https://') ? linkSeguro(ev.link_oficial) : null;
  const semData = status === 'sem_data';
  const [, mes, dia] = semData ? [] : ev.data_inicio.split('-');
  const selos = [
    ev.data_confirmada
      ? { tipo: 'confirmada', rotulo: 'Confirmada pelo organizador' }
      : { tipo: 'nao_confirmada', rotulo: 'Não confirmada' },
  ];
  if (ev.fontes_divergem) selos.push({ tipo: 'divergem', rotulo: 'Datas divergem' });
  const situacoes = {
    cancelado: { tipo: 'cancelado', rotulo: 'Cancelado' },
    adiado: { tipo: 'adiado', rotulo: 'Adiado' },
    acontecendo: status === 'acontecendo' ? { tipo: 'acontecendo', rotulo: rotuloAcontecendo(ev, hoje, hora) } : null,
  };
  return {
    id: ev.id ?? ev.slug,
    categoria: ev.categoria,
    categoriaRotulo: ROTULO_CATEGORIA[ev.categoria] ?? ev.categoria,
    nome: ev.nome,
    dia: semData ? '—' : String(Number(dia)),
    mes: semData ? 'SEM DATA' : MESES_ABREV[Number(mes) - 1],
    datas: semData ? 'Sem data ainda' : faixaDatas(ev.data_inicio, ev.data_fim),
    horario: horarioTexto(ev),
    endereco: String(ev.local_endereco ?? '').trim(),
    local: cidadeUf(ev),
    preco: ev.preco_texto || (ev.gratuito ? 'Gratuito' : ''),
    costuma: semData && ev.mes_costuma ? `Costuma ser em ${MESES_NOME[ev.mes_costuma - 1]}` : '',
    selos,
    situacao: situacoes[status] ?? null,
    contagem: status === 'futuro' ? rotuloContagem(ev, hoje) : '',
    agendaUrl: podeAdicionarNaAgenda(ev, hoje) ? urlGoogleAgenda(ev) : null,
    instagram: instagramUrl(ev.instagram) ? { url: instagramUrl(ev.instagram), rotulo: `@${ev.instagram.trim().replace(/^@/, '')}` } : null,
    site,
    fontes: fontesDoCartao(ev.fontes, site),
  };
}
