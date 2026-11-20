// Página de retorno do Google: lê o token que vem depois do # do endereço, tira ele da barra e volta para o app.
import { guardar } from './armazem.js?v=dev';
import { registrarRetorno } from './google.js?v=dev';
import { mensagemDoErro } from './regras/google.js?v=dev';

const hash = location.hash;
history.replaceState(null, '', location.pathname); // o token sai do endereço e do histórico do navegador
if (registrarRetorno({ hash, armazem: guardar })) {
  location.replace('./');
} else {
  document.querySelector('#msg').textContent = mensagemDoErro('armazenamento');
}
