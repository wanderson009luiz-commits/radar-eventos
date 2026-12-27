// Teste de ponta a ponta do site: Playwright + Supabase falso, em celular (390 px), 320 px e desktop.
// Uso: node tests/e2e/run.mjs [pasta-de-prints]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { acharChromium } from '../../scripts/chromium.mjs';
import { AGORA_FALSA, SUPABASE_ORIGEM, EMAIL, SENHA, jwtFalso, respostaLogin, respostaUsuario, dadosFalsos, catalogoDaSemente, achadosFalsos, BUSCA_FALSA, TITULO_PERIGOSO } from './fixtures.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '../..');
const pastaPrints = path.resolve(process.argv[2] || path.join(aqui, 'prints'));
fs.mkdirSync(pastaPrints, { recursive: true });

const ARQUIVOS = ['index.html', 'google-retorno.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const CLIENTE_FALSO = 'cliente-falso-123.apps.googleusercontent.com';
const PASTAS = ['css', 'js', 'fonts'];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

// Servidor local só com os arquivos do site (o mesmo recorte que vai para o GitHub Pages).
const servidor = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const permitido = ARQUIVOS.includes(rel) || PASTAS.some((p) => rel.startsWith(`${p}/`));
  const arquivo = path.join(raiz, rel);
  if (!permitido || !arquivo.startsWith(raiz) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    res.writeHead(404);
    res.end('nao encontrado');
    return;
  }
  if (rel === 'js/config.js') {
    // O teste decide se o Google está ligado, seja qual for o ID que está no arquivo: com o cookie teste_google=com
    // vale um ID falso; sem ele, vazio (o botão só abre o editor do Google).
    const ligar = /(?:^|;\s*)teste_google=com(?:;|$)/.test(req.headers.cookie ?? '');
    res.writeHead(200, { 'content-type': TIPOS['.js'] });
    res.end(fs.readFileSync(arquivo, 'utf8').replace(/GOOGLE_CLIENT_ID = '[^']*'/, `GOOGLE_CLIENT_ID = '${ligar ? CLIENTE_FALSO : ''}'`));
    return;
  }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
  fs.createReadStream(arquivo).pipe(res);
});
await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${servidor.address().port}/`;

const navegador = await chromium.launch({ executablePath: acharChromium() });
const CEL = { width: 390, height: 844 };
const MINI = { width: 320, height: 640 };
const DESK = { width: 1366, height: 900 };

let passou = 0;
let falhas = 0;
const problemas = [];
function check(condicao, mensagem) {
  if (condicao) { passou++; console.log('  ✓', mensagem); } else { falhas++; console.log('  ✗', mensagem); }
}

const ERRO_ESPERADO = /Failed to load resource: the server responded with a status of (400|401)|net::ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/;

const TOKEN_FALSO = 'ya29.token-falso-do-teste-123456789';
const ESCOPO_GOOGLE = 'https://www.googleapis.com/auth/calendar.events';
const LINK_EVENTO_FALSO = 'https://www.google.com/calendar/event?eid=evento-falso';
const ok = (extra = {}) => ({ status: 200, corpo: { status: 'confirmed', htmlLink: LINK_EVENTO_FALSO, ...extra } });
const erroApi = (status, reason) => ({ status, corpo: { error: { code: status, errors: [{ reason }] } } });

/**
 * Google falso: a tela de autorização devolve o token (ou a recusa, a falta de permissão, um state forjado) pela página
 * de retorno, e a API do Calendar responde o que o cenário combinou (fila `respostas`; vazia = 200 com o evento).
 */
async function ligarGoogleFalso(context, { retorno = 'ok', estadoForjado = null, respostas = [] } = {}) {
  const g = { autorizacoes: [], pedidos: [], respostas: [...respostas] };
  await context.addCookies([{ name: 'teste_google', value: 'com', url: base }]);
  await context.route('https://accounts.google.com/o/oauth2/v2/auth**', (route) => {
    const u = new URL(route.request().url());
    g.autorizacoes.push(Object.fromEntries(u.searchParams));
    const state = estadoForjado ?? u.searchParams.get('state');
    const fragmentos = {
      ok: `access_token=${TOKEN_FALSO}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(ESCOPO_GOOGLE)}&state=${state}`,
      negar: `error=access_denied&state=${state}`,
      sem_permissao: `access_token=${TOKEN_FALSO}&token_type=Bearer&expires_in=3599&scope=openid&state=${state}`,
    };
    return route.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}#${fragmentos[retorno]}` } });
  });
  await context.route('https://www.googleapis.com/calendar/v3/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': req.headers().origin ?? '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    g.pedidos.push({ metodo: req.method(), url: req.url(), auth: req.headers().authorization, corpo: req.postData() ? JSON.parse(req.postData()) : null });
    const r = g.respostas.shift() ?? ok();
    if (r === 'abortar') return route.abort('internetdisconnected');
    return route.fulfill({ status: r.status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(r.corpo ?? {}) });
  });
  return g;
}

async function abrir(nome, { viewport = CEL, api = {}, google: configGoogle = null, erroEsperado = null, hash = '' } = {}) {
  const context = await navegador.newContext({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  context.setDefaultTimeout(8000);
  await context.clock.setFixedTime(new Date(AGORA_FALSA));
  const estado = { dados: { status: 200, corpo: dadosFalsos() }, pedidosDados: 0, trocasDeSenha: [], ocultacoes: [], statusOcultar: 200, ...api };
  await context.addInitScript(() => {
    window.__csp = [];
    window.__alertou = false;
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    window.alert = () => { window.__alertou = true; };
  });
  // Qualquer pedido para fora do servidor local e do Supabase falso é bloqueado e vira problema.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    problemas.push(`[${nome}] pedido externo inesperado: ${route.request().url()}`);
    route.abort();
  });
  await context.route(`${SUPABASE_ORIGEM}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'access-control-allow-origin': req.headers().origin ?? '*',
      'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    };
    const json = (status, corpo) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/auth/v1/token') {
      const corpo = req.postDataJSON() ?? {};
      if (url.searchParams.get('grant_type') === 'refresh_token' && corpo.refresh_token === 'refresh-falso') return json(200, respostaLogin());
      if (corpo.email === EMAIL && corpo.password === SENHA) return json(200, respostaLogin());
      return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (url.pathname === '/auth/v1/user' && req.method() === 'PUT') {
      const corpo = req.postDataJSON() ?? {};
      estado.trocasDeSenha.push(corpo);
      if (corpo.password === SENHA) return json(422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' });
      return json(200, respostaUsuario());
    }
    if (url.pathname === '/auth/v1/user') return json(200, respostaUsuario());
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/functions/v1/eventos/dados') {
      estado.pedidosDados++;
      const d = typeof estado.dados === 'function' ? estado.dados(req) : estado.dados;
      if (d.abortar) return route.abort('internetdisconnected');
      return json(d.status, d.corpo);
    }
    const ocultar = /^\/functions\/v1\/eventos\/(ocultar|mostrar)$/.exec(url.pathname);
    if (ocultar && req.method() === 'POST') {
      estado.ocultacoes.push({ rota: ocultar[1], corpo: req.postDataJSON(), auth: req.headers().authorization });
      return json(estado.statusOcultar, estado.statusOcultar === 200 ? { ok: true } : { erro: 'falhou' });
    }
    problemas.push(`[${nome}] pedido inesperado ao Supabase falso: ${req.method()} ${url.pathname}`);
    return json(404, { erro: 'rota inesperada' });
  });
  const google = configGoogle ? await ligarGoogleFalso(context, configGoogle) : null;
  const page = await context.newPage();
  page.on('pageerror', (e) => problemas.push(`[${nome}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !ERRO_ESPERADO.test(m.text()) && !erroEsperado?.test(m.text())) problemas.push(`[${nome}] console: ${m.text()}`); });
  page.on('dialog', (d) => { problemas.push(`[${nome}] diálogo inesperado: ${d.message()}`); d.dismiss(); });
  page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) problemas.push(`[${nome}] ${r.status()} ${r.url()}`); });
  await page.goto(`${base}index.html${hash}`);
  return { page, context, estado, google };
}

const entrar = async (page, email = EMAIL, senha = SENHA) => {
  await page.fill('#campo-email', email);
  await page.fill('#campo-senha', senha);
  await page.click('#btn-entrar');
};
const esperarLista = (page) => page.locator('#tela-lista:not([hidden]) .card:visible').first().waitFor();
const texto = (page, seletor) => page.locator(seletor).first().textContent();
const semRolagemLateral = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const alturasDosBotoes = (page) => page.$$eval('.btn, .btn-sec, .btn-agenda', (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.getBoundingClientRect().height));
const print = async (page, nome) => {
  await page.evaluate(() => window.scrollTo(0, 0)); // o cabeçalho é fixo: sem voltar ao topo ele sai deslocado no print
  return page.screenshot({ path: path.join(pastaPrints, `${nome}.png`), fullPage: true });
};

async function conferirTecnico(page, nome) {
  const csp = await page.evaluate(() => window.__csp);
  check(csp.length === 0, `${nome}: nenhuma violação de CSP ${csp.length ? JSON.stringify(csp) : ''}`);
  const fontes = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''));
  });
  check(fontes.includes('Barlow Condensed') && fontes.includes('Inter'), `${nome}: fontes carregadas (${[...new Set(fontes)].join(', ')})`);
  check(await semRolagemLateral(page), `${nome}: sem rolagem lateral`);
  const topo = await page.evaluate(() => {
    const titulo = document.querySelector('.marca h1');
    const sair = document.querySelector('#btn-sair');
    const caixa = titulo.getBoundingClientRect();
    const sairAcima = sair.offsetParent !== null ? sair.getBoundingClientRect().left : Infinity;
    return { fim: caixa.right, sair: sairAcima, cortado: titulo.scrollWidth > titulo.clientWidth + 1 };
  });
  check(topo.fim <= topo.sair && !topo.cortado, `${nome}: título do topo inteiro e sem ficar embaixo do botão Sair`);
  const alturas = await alturasDosBotoes(page);
  check(alturas.length > 0 && alturas.every((h) => h >= 43.9), `${nome}: botões com 44 px ou mais (${alturas.map(Math.round).join(', ')})`);
}

// Cada cenário é independente: se um falha (inclusive por tempo esgotado), os outros continuam.
async function cenario(titulo, fn) {
  console.log(`\n== ${titulo} ==`);
  try {
    await fn();
  } catch (e) {
    falhas++;
    console.log('  ✗ cenário interrompido:', String(e.message).split('\n')[0]);
  }
}

try {
  for (const [rotulo, viewport] of [['390', CEL], ['320', MINI], ['desktop', DESK]]) {
    await cenario(`Login e lista (${rotulo})`, async () => {
      const { page, context } = await abrir(`lista-${rotulo}`, { viewport });
      await page.waitForSelector('#tela-login:not([hidden])');
      check(await page.locator('#btn-sair').isHidden(), `${rotulo}: botão Sair escondido no login`);
      await conferirTecnico(page, `${rotulo} login`);
      await print(page, `login-${rotulo}`);
      await entrar(page);
      await esperarLista(page);
      const cartoes = await page.locator('#tela-lista .card').count();
      check(cartoes === 10, `${rotulo}: 10 cartões (8 com data e 2 em espera), vi ${cartoes}`);
      check((await page.locator('#painel-agenda .card').count()) === 8 && (await page.locator('#painel-espera .card').count()) === 2, `${rotulo}: 8 cartões na aba Agenda e 2 na aba Em espera`);
      const nomes = await page.locator('.card h3').allTextContents();
      check(nomes[0] === '18º Encontro Nordestino de Fusca', `${rotulo}: o primeiro é o encontro que já está acontecendo (${nomes[0]})`);
      check((await page.locator('.situacao.acontecendo').allInnerTexts()).join() === 'Começa hoje,Começa hoje,Começa hoje', `${rotulo}: os 3 de hoje, sem hora marcada, dizem "Começa hoje" (não "Acontecendo agora")`);
      check((await texto(page, '[data-slug="18-encontro-nordestino-de-fusca"]')).includes('Av. Santos Dumont'), `${rotulo}: o cartão mostra o local`);
      check((await page.locator('.selo.divergem').count()) === 1, `${rotulo}: 1 com "Datas divergem"`);
      check((await page.locator('.selo.confirmada').count()) === 2, `${rotulo}: 2 confirmados pelo organizador`);
      check((await page.locator('.distintivo svg').count()) === 10, `${rotulo}: ícone de categoria em todos os cartões`);
      const perfis = page.locator('.meta.links a[href^="https://www.instagram.com/"]');
      check((await perfis.count()) === 3, `${rotulo}: 3 cartões com o Instagram do organizador`);
      check((await page.locator('.meta.links a', { hasText: 'Site oficial' }).count()) === 4, `${rotulo}: 4 com link do site oficial`);
      const links_ = await page.locator('.meta.links a:visible').evaluateAll((els) => els.map((a) => ({ alvo: a.target, rel: a.rel, alto: a.getBoundingClientRect().height })));
      check(links_.every((l) => l.alvo === '_blank' && l.rel.includes('noopener') && l.alto >= 43.9), `${rotulo}: links abrem em outra aba e têm 44 px de toque`);
      const botoesAgenda = page.locator('.btn-agenda');
      check((await botoesAgenda.count()) === 8, `${rotulo}: 8 botões "Add à agenda", um por evento com data`);
      check((await page.locator('#painel-espera .btn-agenda').count()) === 0, `${rotulo}: os itens em espera não têm o botão`);
      const links = await botoesAgenda.evaluateAll((els) => els.map((a) => ({ href: a.href, alvo: a.target, rel: a.rel, texto: a.textContent.trim() })));
      check(links.every((l) => l.href.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE&') && l.alvo === '_blank' && l.rel.includes('noopener') && l.rel.includes('noreferrer') && l.texto === 'Add à agenda'), `${rotulo}: todos os botões levam ao Google Agenda, abrem em outra aba e dizem "Add à agenda"`);
      const primeiroLink = new URL(links[0].href).searchParams;
      check(primeiroLink.get('text') === '18º Encontro Nordestino de Fusca (data a confirmar)' && primeiroLink.get('dates') === '20261120/20261123', `${rotulo}: o primeiro botão leva o nome, com o aviso de data a confirmar, e as datas certas`);
      const posicao = await page.evaluate(() => {
        const card = document.querySelector('.card.com-agenda');
        const corpo = card.querySelector('.card-corpo').getBoundingClientRect();
        const botao = card.querySelector('.btn-agenda').getBoundingClientRect();
        const caixa = card.getBoundingClientRect();
        return { aoLado: botao.left >= corpo.right - 1, abaixo: botao.top >= corpo.bottom - 1, dentro: botao.top >= caixa.top && botao.bottom <= caixa.bottom && botao.right <= caixa.right && botao.left >= caixa.left };
      });
      if (rotulo === 'desktop') check(posicao.aoLado && posicao.dentro, 'desktop: o botão fica ao lado do evento, dentro do cartão');
      else check(posicao.abaixo && posicao.dentro, `${rotulo}: o botão fica abaixo do texto, dentro do cartão`);
      check(await page.locator('#btn-sair').isVisible(), `${rotulo}: botão Sair aparece na lista`);
      check((await texto(page, '#rodape')).includes('versão dev'), `${rotulo}: rodapé com a versão`);
      await conferirTecnico(page, `${rotulo} lista`);
      await print(page, `lista-${rotulo}`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(pastaPrints, `lista-${rotulo}-topo.png`) });

      // Fonte no cartão: de onde veio a informação.
      check((await page.locator('.meta.fontes a[href^="https://www.maxicar.com.br/"]').count()) === 4, `${rotulo}: 4 cartões mostram a fonte (os outros só têm o site oficial)`);
      // Abas: Agenda aberta; "Em espera" com os 2 sem data; "Achados" vazio antes da primeira busca.
      check((await texto(page, '.busca-status')) === 'Busca automática: todo dia às 6h.', `${rotulo}: a linha da busca automática aparece no topo`);
      const abas = await page.locator('.abas [role="tab"]').evaluateAll((els) => els.map((e) => ({ nome: e.textContent.trim(), ativa: e.getAttribute('aria-selected') === 'true', alto: Math.round(e.getBoundingClientRect().height) })));
      check(abas.map((x) => x.nome).join() === 'Agenda 8,Achados 0,Em espera 2' && abas[0].ativa && abas.every((x) => x.alto >= 44), `${rotulo}: 3 abas com a contagem, Agenda aberta, 44 px de toque (${JSON.stringify(abas)})`);
      await page.click('#aba-espera');
      check((await page.locator('#painel-espera .card:visible').count()) === 2 && (await page.locator('#painel-agenda').isHidden()), `${rotulo}: a aba "Em espera" mostra só os 2 sem data`);
      await page.click('#aba-achados');
      check((await texto(page, '#painel-achados .vazio')) === 'Nada novo para conferir. A busca roda sozinha todo dia às 6h, e o que vem das agendas de clubes entra direto na aba Agenda.', `${rotulo}: aba "Achados" vazia explica que a busca roda e onde os eventos entram`);
      await page.click('#aba-agenda');

      if (rotulo === '390') {
        // O Google é falso: o teste só confere que o clique abre a aba certa, sem sair do site.
        await context.route('https://calendar.google.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<title>Google Agenda (falso)</title>' }));
        const [aba] = await Promise.all([context.waitForEvent('page'), botoesAgenda.first().click()]);
        await aba.waitForLoadState();
        check(aba.url().startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'), '390: clicar em "Add à agenda" abre o Google Agenda em outra aba');
        check((await page.locator('#tela-lista').isVisible()) && page.url().startsWith(base), '390: a lista continua aberta na aba original');
        await aba.close();
        await page.click('#btn-sair');
        await page.waitForSelector('#tela-login:not([hidden])');
        check((await page.evaluate(() => localStorage.getItem('eventos:cache'))) === null, 'Sair apaga os dados salvos');
      }
      await context.close();
    });
  }

  await cenario('Login errado', async () => {
    const { page, context } = await abrir('login-errado');
    await entrar(page, EMAIL, 'senha-errada');
    await page.waitForSelector('#erro-login:not([hidden])');
    check((await texto(page, '#erro-login')) === 'E-mail ou senha incorretos.', 'mensagem de senha errada em português');
    check(await page.locator('#tela-login').isVisible(), 'continua na tela de login');
    await print(page, 'login-erro-390');
    await context.close();
  });

  await cenario('Campos vazios e cadastro inválido', async () => {
    const { page, context } = await abrir('campos-vazios');
    await page.click('#btn-entrar');
    check((await texto(page, '#erro-login')) === 'Digite o e-mail e a senha.', 'login sem preencher pede e-mail e senha');
    await page.click('#btn-trocar-modo');
    await page.fill('#campo-email', 'sem-arroba');
    await page.fill('#campo-senha', '123');
    await page.click('#btn-entrar');
    check((await texto(page, '#erro-login')) === 'Digite um e-mail válido.', 'cadastro com e-mail inválido');
    await page.fill('#campo-email', 'a@b.com');
    await page.click('#btn-entrar');
    check((await texto(page, '#erro-login')) === 'A senha precisa ter pelo menos 8 caracteres.', 'cadastro com senha curta');
    await context.close();
  });

  await cenario('Sessão vencida (401 em /dados)', async () => {
    const { page, context } = await abrir('sessao-vencida', { api: { dados: { status: 401, corpo: { erro: 'sessão inválida' } } } });
    await entrar(page);
    await page.waitForSelector('#aviso:not([hidden])');
    check((await texto(page, '#aviso')).includes('Sua sessão venceu. Entre de novo.'), 'aviso de sessão vencida');
    check(await page.locator('#tela-login').isVisible(), 'volta ao login');
    await page.waitForTimeout(300);
    check((await texto(page, '#aviso')).includes('Sua sessão venceu. Entre de novo.'), 'o aviso continua depois do fim da sessão');
    await context.close();
  });

  await cenario('Sem internet, com dados salvos', async () => {
    const { page, context, estado } = await abrir('sem-internet');
    await entrar(page);
    await esperarLista(page);
    estado.dados = { abortar: true };
    await page.reload();
    await esperarLista(page);
    await page.waitForSelector('#aviso:not([hidden])');
    check((await texto(page, '#aviso')).includes('Sem conexão com o servidor agora. Mostrando os dados salvos.'), 'aviso de dados salvos');
    check((await page.locator('#tela-lista .card').count()) === 10, 'os 10 cartões salvos aparecem');
    check((await texto(page, '#sub')) === 'dados salvos neste aparelho', 'subtítulo diz que são dados salvos');
    const alturaDoBotao = await page.locator('#aviso button').evaluate((b) => b.getBoundingClientRect().height);
    check(alturaDoBotao <= 50, `o botão "Tentar de novo" cabe numa linha (${Math.round(alturaDoBotao)} px)`);
    await print(page, 'lista-offline-390');
    await context.close();
  });

  await cenario('Sem internet e sem dados salvos', async () => {
    const { page, context } = await abrir('sem-internet-sem-cache', { api: { dados: { abortar: true } } });
    await entrar(page);
    await page.waitForSelector('#aviso:not([hidden])');
    check((await texto(page, '#msg-carregando')).includes('Confira a internet e tente de novo.'), 'mensagem clara, sem tela quebrada');
    check((await texto(page, '#aviso button')) === 'Tentar de novo', 'botão para tentar de novo');
    await context.close();
  });

  await cenario('Resposta estranha do servidor', async () => {
    const { page, context } = await abrir('formato', { api: { dados: { status: 200, corpo: '{"catalogo":"isto não é lista"}' } } });
    await entrar(page);
    await page.waitForSelector('#aviso:not([hidden])');
    check((await texto(page, '#aviso')).includes('O servidor respondeu algo inesperado.'), 'resposta fora do formato vira mensagem clara');
    await context.close();
  });

  await cenario('Catálogo vazio', async () => {
    const { page, context } = await abrir('vazio', { api: { dados: { status: 200, corpo: dadosFalsos([]) } } });
    await entrar(page);
    await page.waitForSelector('#tela-lista:not([hidden]) .vazio');
    check((await texto(page, '#painel-agenda .vazio')) === 'Nenhum evento com data por enquanto.', 'mensagem de catálogo vazio');
    await conferirTecnico(page, 'vazio');
    await context.close();
  });

  await cenario('Nome com HTML e emoji', async () => {
    const perigoso = { ...catalogoDaSemente()[0], slug: 'perigoso', nome: '<img src=x onerror=alert(1)> Encontro 🏁 <b>negrito</b>' };
    const { page, context } = await abrir('html', { api: { dados: { status: 200, corpo: dadosFalsos([perigoso]) } } });
    await entrar(page);
    await esperarLista(page);
    check((await texto(page, '.card h3')) === perigoso.nome, 'o nome aparece como texto puro');
    check((await page.locator('img[src="x"]').count()) === 0 && (await page.locator('.card b').count()) === 0, 'nenhum elemento foi criado a partir do nome');
    check(!(await page.evaluate(() => window.__alertou)), 'nenhum alerta foi disparado');
    const botao = page.locator('.btn-agenda').first();
    check((await botao.getAttribute('aria-label')) === `Add à agenda: ${perigoso.nome}`, 'o nome com HTML vai inteiro, como texto, no nome acessível do botão');
    check(new URL(await botao.getAttribute('href')).searchParams.get('text') === perigoso.nome, 'o nome com HTML chega inteiro, como texto, no link da agenda');
    await context.close();
  });

  // ---------- Achados da busca automática ----------
  const comAchados = () => ({ dados: { status: 200, corpo: dadosFalsos(catalogoDaSemente(), { achados: achadosFalsos(), busca: BUSCA_FALSA }) } });
  const ID_COM_DATA = 'aaaaaaaa-0000-4000-8000-000000000001';
  const titulosDosAchados = (page) => page.locator('#painel-achados .card h3').allTextContents();

  for (const [rotulo, viewport] of [['390', CEL], ['320', MINI], ['desktop', DESK]]) {
    await cenario(`Achados da busca (${rotulo})`, async () => {
      const { page, context } = await abrir(`achados-${rotulo}`, { viewport, api: comAchados() });
      await entrar(page);
      await esperarLista(page);
      check((await texto(page, '.busca-status')) === 'Busca automática: hoje às 06:00 · 14 fontes · 4 novidades', `${rotulo}: diz quando a busca rodou (${await texto(page, '.busca-status')})`);
      check((await texto(page, '#aba-achados')).trim() === 'Achados 3' && (await page.locator('#aba-achados .conta.nova').count()) === 1, `${rotulo}: a aba mostra 3 achados e marca que há novidade`);
      await page.click('#aba-achados');
      check((await page.locator('#painel-achados .card:visible').count()) === 3, `${rotulo}: 3 achados (o que já passou e o link perigoso ficam fora)`);
      check((await titulosDosAchados(page)).join('|') === [TITULO_PERIGOSO, 'Mucuri terá o 2º Encontro de Carros Antigos', 'Encontro de Opalas toda terceira terça-feira do mês'].join('|'), `${rotulo}: novos primeiro, depois os antigos`);
      check((await page.locator('#painel-achados .novo').count()) === 2, `${rotulo}: 2 com o selo "Novo"`);
      const datas = await page.locator('#painel-achados .card-data').allTextContents();
      check(datas.join('|') === '?SEM DATA|16JAN|↻REPETE', `${rotulo}: quadro da data: sem data, com data e que se repete (${datas.join('|')})`);
      const quandos = await page.locator('#painel-achados .card-corpo .meta strong').allTextContents();
      check(quandos.join('|') === 'Data não encontrada: abra para ver|Data citada: 16/01/2027|Se repete: toda terceira terça-feira do mês', `${rotulo}: cada cartão diz o que sabe da data (${quandos.join('|')})`);
      check((await page.locator('img[src="x"]').count()) === 0 && !(await page.evaluate(() => window.__alertou)), `${rotulo}: título com HTML aparece como texto, sem rodar nada`);
      const botoes = await page.locator('#painel-achados .acoes-achado a, #painel-achados .acoes-achado button').evaluateAll((els) => els.map((e) => ({ alto: e.getBoundingClientRect().height, tag: e.tagName, alvo: e.target, rel: e.rel })));
      check(botoes.length === 6 && botoes.every((x) => x.alto >= 43.9) && botoes.filter((x) => x.tag === 'A').every((x) => x.alvo === '_blank' && x.rel.includes('noopener') && x.rel.includes('noreferrer')), `${rotulo}: "Abrir" em outra aba e "Ocultar", todos com 44 px`);
      const agenda = page.locator('#painel-achados .btn-agenda');
      check((await agenda.count()) === 1 && new URL(await agenda.getAttribute('href')).searchParams.get('text') === 'Mucuri terá o 2º Encontro de Carros Antigos (data a confirmar)', `${rotulo}: só o achado com data tem "Add à agenda", com o aviso de data a confirmar`);
      await conferirTecnico(page, `${rotulo} achados`);
      await print(page, `achados-${rotulo}`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(pastaPrints, `achados-${rotulo}-topo.png`) });
      await page.reload();
      await esperarLista(page);
      check((await page.locator('#aba-achados').getAttribute('aria-selected')) === 'true', `${rotulo}: recarregar volta na aba em que a pessoa estava`);
      await context.close();
    });
  }

  await cenario('Ocultar um achado e desfazer', async () => {
    const { page, context, estado } = await abrir('ocultar', { api: comAchados(), erroEsperado: /status of 500/ });
    await entrar(page);
    await esperarLista(page);
    await page.click('#aba-achados');
    const primeiro = page.locator(`[data-slug="achado-${ID_COM_DATA}"]`);
    await primeiro.getByRole('button', { name: /^Ocultar/ }).click();
    await page.waitForSelector('#aviso:not([hidden]) button');
    check((await titulosDosAchados(page)).length === 2 && (await primeiro.count()) === 0, 'o cartão some na hora');
    check(estado.ocultacoes.length === 1 && estado.ocultacoes[0].rota === 'ocultar' && estado.ocultacoes[0].corpo.id === ID_COM_DATA && estado.ocultacoes[0].auth?.startsWith('Bearer '), 'pede ao servidor para ocultar, com o login');
    check((await texto(page, '#aviso span')) === 'Ocultado.', 'avisa e oferece "Desfazer"');
    await print(page, 'ocultado-390');
    await page.click('#aviso button');
    await primeiro.waitFor();
    check((await titulosDosAchados(page)).length === 3 && estado.ocultacoes.at(-1).rota === 'mostrar', '"Desfazer" traz o cartão de volta');
    estado.statusOcultar = 500;
    await primeiro.getByRole('button', { name: /^Ocultar/ }).click();
    await page.waitForFunction(() => document.querySelector('#aviso')?.textContent.includes('Não consegui ocultar agora.'));
    check((await titulosDosAchados(page)).length === 3, 'se o servidor falhar, o cartão volta e a tela avisa');
    await context.close();
  });

  // ---------- Google Agenda: salvar direto, com avisos (Google falso, sem rede de verdade) ----------
  const SLUG_GRAVATA = 'xxi-encontro-pernambucano-veiculos-antigos';
  const SLUG_DRIFT = 'recife-drift-show-2026';
  const cartaoDe = (page, slug) => page.locator(`[data-slug="${slug}"]`);
  const tocarAgenda = (page, slug) => cartaoDe(page, slug).locator('.btn-agenda').click();
  const esperarSalvo = (page, slug) => page.waitForSelector(`[data-slug="${slug}"] .btn-agenda.salvo`);
  const esperarErro = (page, slug) => page.waitForSelector(`[data-slug="${slug}"] .agenda-estado.erro`);
  const metodos = (google) => google.pedidos.map((p) => p.metodo).join(',');
  const semRastroDoGoogle = async (page) => {
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    return !guardado.includes(TOKEN_FALSO) && !guardado.includes('google:');
  };
  const entrarNaLista = async (page) => { await entrar(page); await esperarLista(page); };

  await cenario('Google ligado: vai ao Google, volta e salva com os avisos', async () => {
    const { page, context, google } = await abrir('google-salvar', { google: {} });
    await entrarNaLista(page);
    check((await page.locator('button.btn-agenda').count()) === 8 && (await page.locator('a.btn-agenda').count()) === 0, 'com o Google ligado são 8 botões de verdade, não links');
    await conferirTecnico(page, 'google lista');
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarSalvo(page, SLUG_GRAVATA);
    check(google.autorizacoes.length === 1, 'foi ao Google uma vez');
    const a = google.autorizacoes[0];
    check(a.client_id === CLIENTE_FALSO && a.response_type === 'token' && a.scope === ESCOPO_GOOGLE && a.redirect_uri === `${base}google-retorno.html` && /^[0-9a-f]{32}$/.test(a.state), 'pediu o acesso certo (cliente, token, só eventos da agenda, endereço de retorno, state)');
    const p = google.pedidos[0];
    check(google.pedidos.length === 1 && p.metodo === 'POST' && p.url === 'https://www.googleapis.com/calendar/v3/calendars/primary/events' && p.auth === `Bearer ${TOKEN_FALSO}`, 'um POST na agenda principal, com o token');
    check(/^radar[0-9a-f]{40}$/.test(p.corpo.id) && p.corpo.summary === 'XXI Encontro Pernambucano de Veículos Antigos (data a confirmar)', 'id estável e título com o aviso de data a confirmar');
    check(p.corpo.start.date === '2026-11-20' && p.corpo.end.date === '2026-11-23', 'dia inteiro, com o fim no dia seguinte ao último');
    check(JSON.stringify(p.corpo.reminders) === JSON.stringify({ useDefault: false, overrides: [{ method: 'popup', minutes: 3780 }, { method: 'popup', minutes: 900 }] }), 'avisos de 3 dias e de 1 dia antes, às 9h');
    const marca = cartaoDe(page, SLUG_GRAVATA).locator('.btn-agenda.salvo');
    check((await marca.textContent()).trim() === 'Na sua agenda ✓' && (await marca.getAttribute('href')) === LINK_EVENTO_FALSO, 'o botão vira "Na sua agenda ✓" e leva ao evento no Google');
    check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)) === 'Avisos 3 dias e 1 dia antes, às 9h.', 'o cartão diz quando os avisos tocam');
    check(new URL(page.url()).hash === '' && !page.url().includes('access_token'), 'o token não fica no endereço');
    check(await semRastroDoGoogle(page), 'token e restos do fluxo não ficam guardados no navegador');
    const caixa = await cartaoDe(page, SLUG_GRAVATA).boundingBox();
    check(caixa.y + caixa.height > 0 && caixa.y < CEL.height, 'o cartão tocado está à vista depois da volta');
    await conferirTecnico(page, 'google salvo');
    await print(page, 'google-salvo-390');
    // O segundo evento já tem acesso: salva direto, sem ir ao Google de novo.
    const urlAntes = page.url();
    await tocarAgenda(page, SLUG_DRIFT);
    await esperarSalvo(page, SLUG_DRIFT);
    check(google.autorizacoes.length === 1 && page.url() === urlAntes, 'o segundo evento salva direto, sem ir ao Google de novo');
    check(google.pedidos.length === 2 && google.pedidos[1].corpo.id !== p.corpo.id && google.pedidos[1].corpo.summary === 'Recife Drift Show 2026', 'o segundo POST é de outro evento, com o título limpo (data confirmada)');
    check((await page.locator('button.btn-agenda').count()) === 6 && (await page.locator('.btn-agenda.salvo').count()) === 2, 'dois salvos e seis ainda para tocar');
    await context.close();
  });

  await cenario('Google ligado: salvar um achado volta na aba certa', async () => {
    const { page, context, google } = await abrir('google-achado', { google: {}, api: comAchados() });
    await entrarNaLista(page);
    await page.click('#aba-achados');
    await tocarAgenda(page, `achado-${ID_COM_DATA}`);
    await esperarSalvo(page, `achado-${ID_COM_DATA}`);
    check(await page.locator(`[data-slug="achado-${ID_COM_DATA}"] .btn-agenda.salvo`).isVisible(), 'volta do Google na aba "Achados", com o achado salvo à vista');
    check(google.pedidos.length === 1 && google.pedidos[0].corpo.summary === 'Mucuri terá o 2º Encontro de Carros Antigos (data a confirmar)' && google.pedidos[0].corpo.start.date === '2027-01-16', 'salva o achado certo, com o aviso de data a confirmar');
    await context.close();
  });

  await cenario('Google ligado: evento de um dia com horário', async () => {
    const comHorario = { ...catalogoDaSemente()[0], slug: 'com-horario', nome: 'Encontro com horário', data_inicio: '2026-12-05', data_fim: '2026-12-05', hora_inicio: '18:00', hora_fim: '22:30', data_confirmada: true };
    const { page, context, google } = await abrir('google-horario', { google: {}, api: { dados: { status: 200, corpo: dadosFalsos([comHorario]) } } });
    await entrarNaLista(page);
    await tocarAgenda(page, 'com-horario');
    await esperarSalvo(page, 'com-horario');
    const c = google.pedidos[0].corpo;
    check(c.start.dateTime === '2026-12-05T18:00:00' && c.start.timeZone === 'America/Sao_Paulo' && c.end.dateTime === '2026-12-05T22:30:00', 'início e fim com horário e fuso');
    check(JSON.stringify(c.reminders.overrides) === JSON.stringify([{ method: 'popup', minutes: 4320 }, { method: 'popup', minutes: 1440 }]) && c.summary === 'Encontro com horário', 'avisos na hora do evento e título limpo');
    check((await texto(page, '.agenda-estado')) === 'Avisos 3 dias e 1 dia antes, na hora do evento.', 'o cartão diz que os avisos tocam na hora do evento');
    await context.close();
  });

  await cenario('Google ligado: o evento já estava na agenda (409)', async () => {
    const { page, context, google } = await abrir('google-409', { google: { respostas: [erroApi(409, 'duplicate'), ok()] }, erroEsperado: /status of 409/ });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarSalvo(page, SLUG_GRAVATA);
    check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)) === 'Já estava na sua agenda.', 'avisa que já estava na agenda');
    check(metodos(google) === 'POST,GET', 'confere o evento existente sem alterar nada (POST e GET)');
    await context.close();
  });

  await cenario('Google ligado: o evento tinha sido apagado da agenda (cancelled)', async () => {
    const { page, context, google } = await abrir('google-cancelado', { google: { respostas: [erroApi(409, 'duplicate'), ok({ status: 'cancelled' }), ok()] }, erroEsperado: /status of 409/ });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarSalvo(page, SLUG_GRAVATA);
    check(metodos(google) === 'POST,GET,PUT' && google.pedidos[2].corpo.status === 'confirmed' && JSON.stringify(google.pedidos[2].corpo) === JSON.stringify(google.pedidos[0].corpo), 'reativa o evento apagado com o mesmo corpo (POST, GET e PUT)');
    check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)) === 'Avisos 3 dias e 1 dia antes, às 9h.', 'e mostra os avisos como em um evento novo');
    await context.close();
  });

  await cenario('Google ligado: acesso recusado (401) renova uma vez e salva', async () => {
    const { page, context, google } = await abrir('google-401', { google: { respostas: [erroApi(401, 'authError'), ok()] } });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarSalvo(page, SLUG_GRAVATA);
    check(google.autorizacoes.length === 2 && metodos(google) === 'POST,POST', 'foi ao Google duas vezes (a segunda para renovar) e salvou');
    check(await semRastroDoGoogle(page), 'nada do fluxo fica guardado, nem o aviso de renovação');
    await context.close();
  });

  await cenario('Google ligado: 401 duas vezes para com erro e oferece o link do Google', async () => {
    const { page, context, google } = await abrir('google-401-duas', { google: { respostas: [erroApi(401, 'authError'), erroApi(401, 'authError')] } });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarErro(page, SLUG_GRAVATA);
    check(google.autorizacoes.length === 2, 'não entra em laço: foi ao Google só duas vezes');
    const estado = await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`);
    check(estado.includes('O Google não aceitou o acesso. Tente de novo.'), 'explica o erro em português');
    check((await cartaoDe(page, SLUG_GRAVATA).locator('.agenda-estado a').getAttribute('href')).startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'), 'oferece "Abrir no Google Agenda" como saída');
    check(await cartaoDe(page, SLUG_GRAVATA).locator('button.btn-agenda').isEnabled(), 'o botão volta a funcionar para tentar de novo');
    await context.close();
  });

  await cenario('Google ligado: API do Calendar desligada no projeto (403)', async () => {
    const { page, context, google } = await abrir('google-403', { google: { respostas: [erroApi(403, 'accessNotConfigured')] }, erroEsperado: /status of 403/ });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarErro(page, SLUG_GRAVATA);
    check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)).includes('A Google Calendar API está desligada no projeto do Google Cloud.'), 'explica que a API está desligada');
    check(google.autorizacoes.length === 1 && google.pedidos.length === 1, 'não volta ao Google por causa de 403');
    await context.close();
  });

  await cenario('Google ligado: sem conexão com o Google', async () => {
    const { page, context } = await abrir('google-rede', { google: { respostas: ['abortar'] } });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarErro(page, SLUG_GRAVATA);
    check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)).includes('Sem conexão com o Google agora.'), 'explica que ficou sem conexão');
    await context.close();
  });

  for (const [retorno, estadoForjado, mensagem] of [
    ['negar', null, 'Você não autorizou o Google Agenda. Toque de novo para tentar.'],
    ['sem_permissao', null, 'Faltou marcar a permissão da agenda no Google. Toque de novo e deixe a opção marcada.'],
    ['ok', 'forjado1234', 'A resposta do Google não confere. Tente de novo.'],
  ]) {
    await cenario(`Google ligado: volta do Google com ${estadoForjado ? 'state forjado' : retorno}`, async () => {
      const { page, context, google } = await abrir(`google-${retorno}`, { google: { retorno, estadoForjado } });
      await entrarNaLista(page);
      await tocarAgenda(page, SLUG_GRAVATA);
      await esperarErro(page, SLUG_GRAVATA);
      check((await texto(page, `[data-slug="${SLUG_GRAVATA}"] .agenda-estado`)).includes(mensagem), `mostra no cartão: ${mensagem}`);
      check(google.pedidos.length === 0, 'nada é salvo');
      check(await semRastroDoGoogle(page) && new URL(page.url()).hash === '', 'nenhum token guardado e nada no endereço');
      check(await cartaoDe(page, SLUG_GRAVATA).locator('button.btn-agenda').isEnabled(), 'o botão volta a funcionar');
      await context.close();
    });
  }

  await cenario('Página de retorno do Google aberta sem ninguém ter pedido', async () => {
    const { page, context } = await abrir('google-solto', { google: {} });
    await entrarNaLista(page);
    await page.goto(`${base}google-retorno.html#access_token=${TOKEN_FALSO}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(ESCOPO_GOOGLE)}&state=abc`);
    await esperarLista(page);
    check(new URL(page.url()).hash === '' && (await semRastroDoGoogle(page)), 'o token solto não fica no endereço nem guardado');
    check((await page.locator('.btn-agenda.salvo').count()) === 0 && (await page.locator('.agenda-estado:not(:empty)').count()) === 0, 'nada é salvo nem mostrado');
    await context.close();
  });

  await cenario('Google ligado: erro no cartão em 320 px', async () => {
    const { page, context } = await abrir('google-erro-320', { viewport: MINI, google: { respostas: [erroApi(403, 'accessNotConfigured')] }, erroEsperado: /status of 403/ });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarErro(page, SLUG_GRAVATA);
    check(await semRolagemLateral(page), 'sem rolagem lateral com a mensagem de erro');
    const dentro = await page.evaluate((slug) => {
      const card = document.querySelector(`[data-slug="${slug}"]`).getBoundingClientRect();
      const msg = document.querySelector(`[data-slug="${slug}"] .agenda-estado`).getBoundingClientRect();
      return msg.left >= card.left && msg.right <= card.right;
    }, SLUG_GRAVATA);
    check(dentro, 'a mensagem cabe dentro do cartão');
    await print(page, 'google-erro-320');
    await context.close();
  });

  await cenario('Google ligado: salvo e com erro no desktop, o botão fica ao lado do evento', async () => {
    const { page, context } = await abrir('google-desktop', { viewport: DESK, google: { respostas: [ok(), erroApi(403, 'accessNotConfigured')] }, erroEsperado: /status of 403/ });
    await entrarNaLista(page);
    await tocarAgenda(page, SLUG_GRAVATA);
    await esperarSalvo(page, SLUG_GRAVATA);
    await tocarAgenda(page, SLUG_DRIFT);
    await esperarErro(page, SLUG_DRIFT);
    check(await semRolagemLateral(page), 'desktop: sem rolagem lateral com os estados do Google');
    const caixas = await page.evaluate((slugs) => slugs.map((slug) => {
      const card = document.querySelector(`[data-slug="${slug}"]`).getBoundingClientRect();
      const corpo = document.querySelector(`[data-slug="${slug}"] .card-corpo`).getBoundingClientRect();
      const acoes = document.querySelector(`[data-slug="${slug}"] .card-acoes`).getBoundingClientRect();
      return { aoLado: acoes.left >= corpo.right - 1, dentro: acoes.left >= card.left && acoes.right <= card.right && acoes.top >= card.top && acoes.bottom <= card.bottom };
    }), [SLUG_GRAVATA, SLUG_DRIFT]);
    check(caixas.every((c) => c.aoLado && c.dentro), 'desktop: nos dois estados (salvo e erro) o botão e a mensagem ficam ao lado do evento, dentro do cartão');
    await print(page, 'google-estados-desktop');
    await context.close();
  });

  // ---------- "Esqueci a senha": o link do e-mail volta para o site com o endereço abaixo ----------
  const LINK_SENHA = `#access_token=${jwtFalso()}&expires_at=${Math.floor(AGORA_FALSA / 1000) + 3600}&expires_in=3600&refresh_token=refresh-falso&token_type=bearer&type=recovery`;
  const LINK_VENCIDO = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=';
  const AVISO_VENCIDO = 'Esse link do e-mail venceu ou já foi usado. Peça outro em "Esqueci a senha".';
  const trocar = async (page, senha, repetida = senha) => {
    await page.fill('#campo-nova-senha', senha);
    await page.fill('#campo-repetir-senha', repetida);
    await page.click('#btn-salvar-senha');
  };

  for (const [rotulo, viewport] of [['390', CEL], ['320', MINI], ['desktop', DESK]]) {
    await cenario(`Link de "Esqueci a senha" abre a tela de senha nova (${rotulo})`, async () => {
      const { page, context, estado } = await abrir(`senha-${rotulo}`, { viewport, hash: LINK_SENHA, erroEsperado: /status of 422/ });
      await page.waitForSelector('#tela-senha:not([hidden])');
      await page.waitForTimeout(300);
      check((await page.locator('#tela-senha').isVisible()) && (await page.locator('#tela-lista').isHidden()), `${rotulo}: fica na tela de senha nova, sem pular para a lista`);
      check(!page.url().includes('access_token'), `${rotulo}: o token não fica no endereço`);
      check(await page.locator('#btn-sair').isHidden(), `${rotulo}: sem botão Sair nessa tela`);
      check((await page.inputValue('#campo-usuario-senha')) === EMAIL, `${rotulo}: o e-mail da conta vai junto para o navegador guardar a senha certa`);
      await conferirTecnico(page, `${rotulo} senha nova`);
      await print(page, `senha-nova-${rotulo}`);
      await trocar(page, '1234567');
      check((await texto(page, '#erro-senha')) === 'A senha precisa ter pelo menos 8 caracteres.', `${rotulo}: senha curta é recusada`);
      await trocar(page, 'senha-nova-123', 'senha-nova-124');
      check((await texto(page, '#erro-senha')) === 'As duas senhas não são iguais.' && estado.trocasDeSenha.length === 0, `${rotulo}: senhas diferentes são recusadas, sem pedido ao servidor`);
      await trocar(page, SENHA);
      await page.waitForFunction(() => document.querySelector('#erro-senha').textContent.includes('diferente da atual'));
      check((await texto(page, '#erro-senha')) === 'Escolha uma senha diferente da atual.', `${rotulo}: recusa do servidor em português`);
      await print(page, `senha-nova-erro-${rotulo}`);
      await trocar(page, 'senha-nova-123');
      await esperarLista(page);
      check(estado.trocasDeSenha.at(-1)?.password === 'senha-nova-123', `${rotulo}: a senha nova foi enviada`);
      check((await texto(page, '#aviso')) === 'Senha trocada.', `${rotulo}: avisa que a senha foi trocada`);
      await print(page, `senha-trocada-${rotulo}`);
      await page.reload();
      await esperarLista(page);
      check(await page.locator('#tela-senha').isHidden(), `${rotulo}: recarregar não volta para a tela de senha`);
      await context.close();
    });
  }

  await cenario('Senha nova: "Agora não" vai para a lista sem trocar nada', async () => {
    const { page, context, estado } = await abrir('senha-agora-nao', { hash: LINK_SENHA });
    await page.waitForSelector('#tela-senha:not([hidden])');
    await page.click('#btn-agora-nao');
    await esperarLista(page);
    check(estado.trocasDeSenha.length === 0, 'nenhuma troca foi pedida');
    await context.close();
  });

  await cenario('Link do e-mail vencido, sem estar logado', async () => {
    const { page, context } = await abrir('link-vencido', { hash: LINK_VENCIDO });
    await page.waitForSelector('#aviso:not([hidden])');
    await page.waitForTimeout(500);
    check((await texto(page, '#aviso')) === AVISO_VENCIDO, 'explica que o link venceu e como pedir outro (e o aviso não some)');
    check(await page.locator('#tela-login').isVisible(), 'mostra o login');
    check(!page.url().includes('error'), 'o endereço fica limpo');
    await print(page, 'link-vencido-390');
    await context.close();
  });

  await cenario('Link do e-mail vencido com a pessoa já logada', async () => {
    const { page, context } = await abrir('link-vencido-logado');
    await entrar(page);
    await esperarLista(page);
    await page.goto(`${base}index.html${LINK_VENCIDO}`);
    await page.reload();
    await page.waitForSelector('#aviso:not([hidden])');
    await page.waitForTimeout(500);
    check((await texto(page, '#aviso')).includes('Esse link do e-mail venceu'), 'avisa que o link venceu');
    check((await page.locator('#tela-login').isVisible()) || (await page.locator('#tela-lista').isVisible()), 'a tela não fica presa no carregando');
    await context.close();
  });

  await cenario('Tela de cadastro em 320 px', async () => {
    const { page, context } = await abrir('login-320', { viewport: MINI });
    await page.click('#btn-trocar-modo');
    check((await texto(page, '#titulo-login')) === 'Criar conta', 'modo criar conta');
    check(await semRolagemLateral(page), 'sem rolagem lateral no cadastro em 320 px');
    await print(page, 'cadastro-320');
    await context.close();
  });
} finally {
  await navegador.close();
  servidor.close();
}

for (const p of problemas) { falhas++; console.log('  ✗', p); }
console.log(`\n${passou} verificações passaram, ${falhas} falharam. Prints em ${pastaPrints}`);
process.exit(falhas ? 1 : 0);
