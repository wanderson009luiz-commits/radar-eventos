// Endereços e chave pública do projeto. A chave "publishable" é pública por desenho: pode ficar no site.
export const SUPABASE_URL = 'https://vldiylyynkgprpfxyyej.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_BMP4UptFBUDE3JHgJtGaBg_aw7GkHmX';
export const API_URL = `${SUPABASE_URL}/functions/v1/eventos`;
// ID do cliente OAuth do Google (projeto do Google Cloud do dono). É público por desenho, como a chave publishable.
// Nunca coloque aqui o segredo do cliente. Vazio = o botão "Add à agenda" só abre o Google Agenda, sem salvar direto.
export const GOOGLE_CLIENT_ID = '587256754911-omkf0jrnogtiel2chc8ntmdor77h125h.apps.googleusercontent.com';
