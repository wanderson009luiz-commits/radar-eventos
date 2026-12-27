// Dados falsos para o teste de ponta a ponta: sessão do Supabase Auth e resposta da função "eventos".
import { readFileSync } from 'node:fs';

export const SUPABASE_ORIGEM = 'https://vldiylyynkgprpfxyyej.supabase.co';
export const EMAIL = 'teste@exemplo.invalid';
export const SENHA = 'senha-certa-123';
const ID = '11111111-1111-4111-8111-111111111111';
/** O relógio fixo do teste: a validade do token falso segue este horário, não o relógio real. */
export const AGORA_FALSA = Date.parse('2026-11-20T15:00:00Z');

const semente = JSON.parse(readFileSync(new URL('../../supabase/seed/dados-iniciais.json', import.meta.url), 'utf8'));
const base64url = (objeto) => Buffer.from(JSON.stringify(objeto)).toString('base64url');

/** JWT só no formato (3 partes, exp no futuro): o servidor falso não confere assinatura. */
export function jwtFalso(agora = AGORA_FALSA) {
  const cabecalho = base64url({ alg: 'HS256', typ: 'JWT' });
  const corpo = base64url({ sub: ID, role: 'authenticated', aud: 'authenticated', exp: Math.floor(agora / 1000) + 3600 });
  return `${cabecalho}.${corpo}.assinatura-falsa`;
}

export function respostaUsuario() {
  return { id: ID, aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-09-11T00:00:00Z' };
}

export function respostaLogin() {
  const agora = AGORA_FALSA;
  return {
    access_token: jwtFalso(agora),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(agora / 1000) + 3600,
    refresh_token: 'refresh-falso',
    user: respostaUsuario(),
  };
}

/** Os 10 itens dos dados iniciais, no formato que a função devolve (linhas do banco). */
export function catalogoDaSemente() {
  return semente.map((item, n) => ({
    id: `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
    pais: 'BR',
    tags: [],
    destaque: false,
    data_confirmada: false,
    fontes_divergem: false,
    ...item,
    fontes: item.fontes ?? [],
  }));
}

export function dadosFalsos(catalogo = catalogoDaSemente(), extra = {}) {
  return { gerado_em: '2026-11-20T15:00:00.000Z', usuario: { id: ID, admin: false }, catalogo, marcas: [], checklist: [], contatos: [], ...extra };
}

const achado = (n, campos) => ({
  id: `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`, categoria: 'encontro', uf: 'PE', cidade: 'Recife', data_inicio: null,
  data_fim: null, publicado_em: null, recorrencia: null, pontos: 40, achado_em: '2026-11-20T09:00:00.123456+00:00', ...campos,
});
export const TITULO_PERIGOSO = '<img src=x onerror=alert(1)> Vem aí palestra de mecânica no SENAI Recife';
/** Três achados que aparecem (com data, encontro que se repete, sem data) e dois que a tela tem que esconder. */
export function achadosFalsos() {
  return [
    achado(1, { url: 'https://mucuri.ba.gov.br/encontro', titulo: 'Mucuri terá o 2º Encontro de Carros Antigos', fonte: 'mucuri.ba.gov.br', uf: 'BA', cidade: 'Mucuri', data_inicio: '2027-01-16', publicado_em: '2026-11-19' }),
    achado(2, { url: 'https://www.instagram.com/p/ABC123/', titulo: 'Encontro de Opalas toda terceira terça-feira do mês', fonte: 'instagram.com', recorrencia: 'toda terceira terça-feira do mês', pontos: 55, achado_em: '2026-11-10T09:00:00+00:00' }),
    achado(3, { url: 'https://www.folhape.com.br/palestra', titulo: TITULO_PERIGOSO, fonte: 'folhape.com.br', categoria: 'palestra', pontos: 45 }),
    achado(4, { url: 'javascript:alert(1)', titulo: 'Link perigoso', fonte: 'x' }),
    achado(5, { url: 'https://exemplo.com/passado', titulo: 'Encontro que já passou', fonte: 'exemplo.com', data_inicio: '2026-11-01' }),
  ];
}
export const BUSCA_FALSA = { quando: '2026-11-20T09:00:12.345678+00:00', fontes_ok: 14, fontes_falha: 1, eventos_novos: 1, achados_novos: 3 };
