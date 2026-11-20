// Botão "Add à agenda" do cartão. Com o Google ligado salva direto na agenda e mostra o resultado no próprio cartão.
// Sem o Google ligado (ou quando algo dá errado) há sempre o link para o editor do Google Agenda, que funciona sozinho.
import { planoDoEvento } from '../regras/agenda.js?v=dev';
import { mensagemDoErro, textoDosAvisos } from '../regras/google.js?v=dev';
import { el } from './dom.js?v=dev';
import { iconeAgenda } from './icones.js?v=dev';

const ROTULO = 'Add à agenda';

/**
 * Área do botão dentro do cartão. google = serviço de js/google.js (ou null); linkEditor = link do editor do Google.
 * O app dispara 'agenda:salvar' (retomar depois do Google) e 'agenda:erro' (mostrar o erro da volta) neste elemento.
 */
export function acoesDeAgenda({ ev, nome, linkEditor, google }) {
  const raiz = el('div', { class: 'card-acoes' });

  if (!google?.configurado) {
    raiz.append(el('a', { class: 'btn-agenda', href: linkEditor, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${ROTULO}: ${nome}` }, iconeAgenda(), el('span', {}, ROTULO)));
    return raiz;
  }

  const texto = el('span', {}, ROTULO);
  let botao = el('button', { class: 'btn-agenda', type: 'button', 'aria-label': `${ROTULO}: ${nome}`, onclick: salvar }, iconeAgenda(), texto);
  // Área de aviso sempre presente (vazia some sozinha no CSS): leitor de tela só anuncia mudança em área que já existe.
  const estado = el('p', { class: 'agenda-estado', role: 'status' });
  raiz.append(botao, estado);

  function dizer(mensagem, { erro = false, abrir = null } = {}) {
    estado.replaceChildren();
    estado.className = erro ? 'agenda-estado erro' : 'agenda-estado';
    if (mensagem) estado.append(mensagem);
    if (abrir) estado.append(' ', el('a', { href: abrir, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir no Google Agenda'));
  }

  function ocupar(rotulo) {
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    texto.textContent = rotulo;
  }

  function liberar() {
    botao.disabled = false;
    botao.removeAttribute('aria-busy');
    texto.textContent = ROTULO;
  }

  function concluir({ estado: como, link }) {
    const marca = el(link ? 'a' : 'span', { class: 'btn-agenda salvo', href: link, target: link ? '_blank' : null, rel: link ? 'noopener noreferrer' : null, 'aria-label': link ? `Na sua agenda: ${nome}` : null },
      iconeAgenda(), el('span', {}, 'Na sua agenda ✓'));
    botao.replaceWith(marca);
    botao = marca;
    const plano = planoDoEvento(ev);
    dizer(como === 'ja_existia' ? 'Já estava na sua agenda.' : (plano ? textoDosAvisos(plano) : ''));
  }

  async function salvar() {
    if (botao.tagName !== 'BUTTON' || botao.disabled) return; // já salvo ou em andamento
    ocupar('Salvando…');
    dizer('');
    try {
      const resultado = await google.salvar(ev);
      if (resultado.estado === 'autorizando') { // a página vai sair para o Google
        ocupar('Abrindo o Google…');
        // Se a ida ao Google não acontecer (navegação barrada), o botão não pode ficar travado.
        setTimeout(() => { if (botao.tagName === 'BUTTON' && botao.getAttribute('aria-busy') === 'true') liberar(); }, 8000);
        return;
      }
      concluir(resultado);
    } catch (e) {
      liberar();
      dizer(mensagemDoErro(e), { erro: true, abrir: linkEditor });
    }
  }

  raiz.addEventListener('agenda:salvar', salvar);
  raiz.addEventListener('agenda:erro', (e) => {
    liberar();
    dizer(mensagemDoErro(e.detail), { erro: true, abrir: linkEditor });
  });
  // Voltar do Google pelo botão "voltar" do navegador restaura a página como estava (em "Abrindo o Google…").
  const aoVoltar = (e) => {
    if (!raiz.isConnected) window.removeEventListener('pageshow', aoVoltar);
    else if (e.persisted && botao.tagName === 'BUTTON') liberar();
  };
  window.addEventListener('pageshow', aoVoltar);
  return raiz;
}
