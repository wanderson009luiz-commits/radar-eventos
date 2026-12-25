// Login por e-mail e senha (Supabase Auth), com mensagens em português.

export class ErroAuth extends Error {}

/** Traduz a mensagem do Supabase Auth para português simples. */
export function traduzirErroAuth(mensagem) {
  const m = String(mensagem ?? '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('different from the old password')) return 'Escolha uma senha diferente da atual.';
  if (m.includes('password should') || m.includes('weak')) return 'Essa senha é fraca. Use uma maior ou mais difícil.';
  if (m.includes('auth session missing')) return 'O link venceu. Peça outro em "Esqueci a senha".';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'Esse e-mail já tem conta. Use Entrar.';
  if (m.includes('for security purposes') || m.includes('rate limit') || m.includes('too many')) {
    return 'Muitas tentativas. Espere um pouco e tente de novo.';
  }
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed')) {
    return 'Sem conexão. Confira a internet.';
  }
  return 'Não deu certo. Tente de novo.';
}

/** '' se o cadastro está ok; senão a mensagem de erro. */
export function validarCadastro(email, senha) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? '').trim())) return 'Digite um e-mail válido.';
  if (String(senha ?? '').length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  return '';
}

/** '' se a senha nova está ok; senão a mensagem de erro. */
export function validarNovaSenha(senha, repetida) {
  if (String(senha ?? '').length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (senha !== repetida) return 'As duas senhas não são iguais.';
  return '';
}

/**
 * O que o link de um e-mail do Supabase trouxe no endereço: 'recuperacao' (trocar a senha), 'erro' (link vencido ou já
 * usado) ou '' (nada). Ler antes de criar o cliente do Supabase, que limpa o endereço.
 */
export function linkDoEmail(hash) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  if (p.get('type') === 'recovery' && p.get('access_token')) return 'recuperacao';
  if (p.get('error_code') || p.get('error_description')) return 'erro';
  return '';
}

/** Endereço do site sem hash nem busca (para onde os e-mails do Supabase devem voltar). */
export function appUrl(loc = globalThis.location) {
  return `${loc.origin}${loc.pathname}`;
}

/** Envolve o cliente do Supabase (sb) com as ações do app. Erros viram ErroAuth em português. */
export function criarAuth(sb, loc = globalThis.location) {
  const desembrulhar = ({ data, error }) => {
    if (error) throw new ErroAuth(traduzirErroAuth(error.message));
    return data;
  };
  return {
    entrar: async (email, senha) => desembrulhar(await sb.auth.signInWithPassword({ email: email.trim(), password: senha })),
    criarConta: async (email, senha) =>
      desembrulhar(await sb.auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: appUrl(loc) } })),
    recuperar: async (email) => desembrulhar(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl(loc) })),
    novaSenha: async (senha) => desembrulhar(await sb.auth.updateUser({ password: senha })),
    sair: async () => desembrulhar(await sb.auth.signOut()),
    sessao: async () => {
      const { data } = await sb.auth.getSession();
      return data?.session ?? null;
    },
    aoMudar: (callback) => sb.auth.onAuthStateChange((evento, sessao) => callback(evento, sessao)),
  };
}
