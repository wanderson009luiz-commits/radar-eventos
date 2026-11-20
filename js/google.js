// Google Agenda no site: guarda o token só na memória, leva a pessoa ao Google quando falta acesso e salva o evento
// pela API do Calendar. Tudo que fala com o mundo (rede, armazenamento, navegação, relógio) entra por parâmetro,
// para testar sem navegador. As regras puras ficam em js/regras/google.js.
import {
  ErroGoogle, corpoDoEvento, erroDaResposta, idDoEvento, lerRetorno, novoState, tokenValido, urlAutorizacao,
} from './regras/google.js?v=dev';

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const CH_ESTADO = 'google:state'; // state enviado ao Google, para conferir na volta
const CH_PENDENTE = 'google:pendente'; // qual evento a pessoa tocou antes de ir ao Google
const CH_RETORNO = 'google:retorno'; // o que o Google devolveu, deixado por google-retorno.html
const CH_RENOVOU = 'google:renovou'; // já renovamos o acesso por causa de um 401: não entrar em laço
const VALIDADE_MS = 10 * 60_000;

function lerJson(armazem, chave) {
  try {
    const valor = JSON.parse(armazem.ler(chave) || 'null');
    return valor && typeof valor === 'object' ? valor : null;
  } catch {
    return null;
  }
}

/** Grava e confere se o navegador guardou mesmo (armazenamento bloqueado engole a gravação em silêncio). */
function gravarJson(armazem, chave, valor) {
  armazem.gravar(chave, JSON.stringify(valor));
  const lido = lerJson(armazem, chave);
  return Boolean(lido) && JSON.stringify(lido) === JSON.stringify(valor);
}

/**
 * Chamada por google-retorno.html logo que o Google devolve a pessoa ao site. Confere o state e deixa o resultado no
 * armazenamento para o app ler. Se o state não confere, o token nem é guardado. Devolve false se não conseguiu guardar.
 */
export function registrarRetorno({ hash, armazem, agora = Date.now() }) {
  const lido = lerRetorno(hash, { agora });
  const estado = lerJson(armazem, CH_ESTADO);
  const confere = Boolean(estado?.state) && lido.state === estado.state;
  const registro = confere ? lido : { ok: false, motivo: 'estado', state: '' };
  return gravarJson(armazem, CH_RETORNO, { ...registro, em: agora });
}

export function criarGoogle({
  clientId,
  redirectUri,
  armazem,
  buscar = (...args) => fetch(...args),
  agora = () => Date.now(),
  irPara = (url) => location.assign(url),
  aleatorio = novoState,
  tempoLimiteMs = 15_000,
}) {
  let token = null; // { token, expiraEm }: só na memória, nunca no armazenamento
  const fresco = (registro) => Boolean(registro) && Number.isFinite(registro.em) && agora() - registro.em < VALIDADE_MS;

  /** Manda a pessoa ao Google. O app volta pela página google-retorno.html e retoma o evento tocado. */
  function autorizar(ev) {
    const state = aleatorio();
    const t = agora();
    const guardou = gravarJson(armazem, CH_ESTADO, { state, em: t }) && gravarJson(armazem, CH_PENDENTE, { slug: ev.slug, em: t });
    if (!guardou) {
      armazem.apagar(CH_ESTADO);
      armazem.apagar(CH_PENDENTE);
      throw new ErroGoogle('armazenamento');
    }
    armazem.apagar(CH_RETORNO);
    irPara(urlAutorizacao({ clientId, redirectUri, state }));
    return { estado: 'autorizando' };
  }

  async function chamar(metodo, url, corpo) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), tempoLimiteMs);
    try {
      const resposta = await buscar(url, {
        method: metodo,
        headers: { Authorization: `Bearer ${token.token}`, 'Content-Type': 'application/json' },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: controle.signal,
      });
      let json = null;
      try { json = await resposta.json(); } catch { /* resposta sem corpo */ }
      return { ok: resposta.ok, status: resposta.status, corpo: json };
    } catch {
      throw new ErroGoogle('rede');
    } finally {
      clearTimeout(relogio);
    }
  }

  const sucesso = (estado, resposta) => {
    armazem.apagar(CH_RENOVOU);
    return { estado, link: resposta.corpo?.htmlLink ?? null };
  };

  /** 409: o id já existe. Evento ativo = já estava na agenda; apagado (cancelled) = reativa com o mesmo corpo. */
  async function jaExiste(id, corpo) {
    const atual = await chamar('GET', `${API}/${id}`);
    if (!atual.ok) throw erroDaResposta(atual.status, atual.corpo);
    if (atual.corpo?.status !== 'cancelled') return sucesso('ja_existia', atual);
    const reativado = await chamar('PUT', `${API}/${id}`, corpo);
    if (!reativado.ok) throw erroDaResposta(reativado.status, reativado.corpo);
    return sucesso('salvo', reativado);
  }

  function falhou(ev, resposta) {
    const erro = erroDaResposta(resposta.status, resposta.corpo);
    if (erro.tipo === 'auth') {
      token = null;
      if (!fresco(lerJson(armazem, CH_RENOVOU))) {
        gravarJson(armazem, CH_RENOVOU, { em: agora() });
        return autorizar(ev);
      }
      armazem.apagar(CH_RENOVOU);
    }
    throw erro;
  }

  return {
    configurado: Boolean(clientId),

    /** Salva o evento na agenda. Devolve { estado: 'salvo' | 'ja_existia', link } ou { estado: 'autorizando' } (a página vai sair). */
    async salvar(ev) {
      const id = await idDoEvento(ev);
      const corpo = corpoDoEvento(ev, id);
      if (!corpo) throw new ErroGoogle('invalido', 'evento sem data válida');
      if (!tokenValido(token, agora())) return autorizar(ev);
      const resposta = await chamar('POST', API, corpo);
      if (resposta.ok) return sucesso('salvo', resposta);
      if (resposta.status === 409) return jaExiste(id, corpo);
      return falhou(ev, resposta);
    },

    /**
     * Chamada uma vez ao abrir o app. Se a pessoa acabou de voltar do Google, guarda o token na memória e diz o que
     * fazer: { slug } (retomar o salvamento daquele evento), { erro, slug } (mostrar o erro nele) ou null (nada).
     */
    consumirRetorno() {
      const pendente = lerJson(armazem, CH_PENDENTE);
      const retorno = lerJson(armazem, CH_RETORNO);
      const estado = lerJson(armazem, CH_ESTADO);
      for (const chave of [CH_PENDENTE, CH_RETORNO, CH_ESTADO]) armazem.apagar(chave);
      if (!fresco(pendente) || !fresco(retorno)) return null;
      const { slug } = pendente;
      if (!retorno.ok) return { erro: retorno.motivo === 'negado' || retorno.motivo === 'sem_permissao' ? retorno.motivo : 'estado', slug };
      if (!fresco(estado) || estado.state !== retorno.state) return { erro: 'estado', slug };
      token = { token: retorno.token, expiraEm: retorno.expiraEm };
      return { slug };
    },

    /** Ao sair do app, esquece o acesso ao Google. */
    limparToken() {
      token = null;
    },
  };
}
