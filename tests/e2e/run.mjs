// Teste de ponta a ponta do site: Playwright + Supabase falso, em celular (390 px), 320 px e desktop.
// Uso: node tests/e2e/run.mjs [pasta-de-prints]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { acharChromium } from '../../scripts/chromium.mjs';
import { AGORA_FALSA, SUPABASE_ORIGEM, EMAIL, SENHA, respostaLogin, respostaUsuario, dadosFalsos, catalogoDaSemente } from './fixtures.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '../..');
const pastaPrints = path.resolve(process.argv[2] || path.join(aqui, 'prints'));
fs.mkdirSync(pastaPrints, { recursive: true });

const ARQUIVOS = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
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

async function abrir(nome, { viewport = CEL, api = {} } = {}) {
  const context = await navegador.newContext({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  context.setDefaultTimeout(8000);
  await context.clock.setFixedTime(new Date(AGORA_FALSA));
  const estado = { dados: { status: 200, corpo: dadosFalsos() }, pedidosDados: 0, ...api };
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
    if (url.pathname === '/auth/v1/user') return json(200, respostaUsuario());
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/functions/v1/eventos/dados') {
      estado.pedidosDados++;
      const d = typeof estado.dados === 'function' ? estado.dados(req) : estado.dados;
      if (d.abortar) return route.abort('internetdisconnected');
      return json(d.status, d.corpo);
    }
    problemas.push(`[${nome}] pedido inesperado ao Supabase falso: ${req.method()} ${url.pathname}`);
    return json(404, { erro: 'rota inesperada' });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problemas.push(`[${nome}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !ERRO_ESPERADO.test(m.text())) problemas.push(`[${nome}] console: ${m.text()}`); });
  page.on('dialog', (d) => { problemas.push(`[${nome}] diálogo inesperado: ${d.message()}`); d.dismiss(); });
  page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) problemas.push(`[${nome}] ${r.status()} ${r.url()}`); });
  await page.goto(`${base}index.html`);
  return { page, context, estado };
}

const entrar = async (page, email = EMAIL, senha = SENHA) => {
  await page.fill('#campo-email', email);
  await page.fill('#campo-senha', senha);
  await page.click('#btn-entrar');
};
const esperarLista = (page) => page.waitForSelector('#tela-lista:not([hidden]) .card');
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
      check((await page.locator('#lista-conteudo > ul.lista').first().locator('.card').count()) === 8, `${rotulo}: 8 cartões com data na primeira lista`);
      check((await texto(page, '.secao-titulo')) === 'Em espera', `${rotulo}: seção "Em espera"`);
      const nomes = await page.locator('.card h3').allTextContents();
      check(nomes[0] === '18º Encontro Nordestino de Fusca', `${rotulo}: o primeiro é o encontro que já está acontecendo (${nomes[0]})`);
      check((await page.locator('.situacao.acontecendo').count()) === 3, `${rotulo}: 3 com "Acontecendo agora"`);
      check((await page.locator('.selo.divergem').count()) === 1, `${rotulo}: 1 com "Datas divergem"`);
      check((await page.locator('.selo.confirmada').count()) === 2, `${rotulo}: 2 confirmados pelo organizador`);
      check((await page.locator('.distintivo svg').count()) === 10, `${rotulo}: ícone de categoria em todos os cartões`);
      const botoesAgenda = page.locator('.btn-agenda');
      check((await botoesAgenda.count()) === 8, `${rotulo}: 8 botões "Add à agenda", um por evento com data`);
      check((await page.locator('#lista-conteudo > ul.lista').nth(1).locator('.btn-agenda').count()) === 0, `${rotulo}: os itens em espera não têm o botão`);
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
    check((await texto(page, '.vazio')) === 'Nada cadastrado ainda.', 'mensagem de catálogo vazio');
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
