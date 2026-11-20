import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICONES } from '../js/ui/icones.js';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const caminho = (...partes) => resolve(raiz, ...partes);
const ler = (arquivo) => readFileSync(caminho(arquivo), 'utf8');

const CSP_ESPERADA =
  "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; " +
  "connect-src https://vldiylyynkgprpfxyyej.supabase.co; manifest-src 'self'; worker-src 'self'; " +
  "base-uri 'self'; form-action 'none'; object-src 'none'";

const html = ler('index.html');
const css = ler('css/app.css');

test('a CSP do index.html é exatamente a do documento de design', () => {
  const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html);
  assert.ok(m, 'meta CSP não encontrada');
  assert.equal(m[1], CSP_ESPERADA);
});

test('index.html: idioma, viewport, título, tema e manifesto', () => {
  assert.match(html, /<html lang="pt-BR">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/);
  assert.match(html, /<title>Radar de Eventos<\/title>/);
  assert.match(html, /<meta name="theme-color" content="#0d0d0d">/);
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
});

test('sem script inline, sem atributo style e sem recurso externo', () => {
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) assert.match(m[1], /\bsrc="/, `script inline: ${m[0]}`);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) assert.doesNotMatch(m[1], /^(?:https?:)?\/\//, `recurso externo: ${m[1]}`);
});

test('todo src/href local do index.html e todo url() do CSS existem', () => {
  for (const m of html.matchAll(/\b(?:src|href)="([^"#]+)"/g)) {
    const arquivo = m[1].split('?')[0];
    assert.ok(existsSync(caminho(arquivo)), `faltando: ${arquivo}`);
  }
  for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
    const alvo = m[1].replace(/["']/g, '');
    if (alvo.startsWith('data:')) continue;
    assert.ok(existsSync(caminho('css', alvo.split('?')[0])), `faltando no CSS: ${alvo}`);
  }
});

test('manifesto: nome, standalone, cores e ícones PNG com o tamanho declarado', () => {
  const man = JSON.parse(ler('manifest.webmanifest'));
  assert.equal(man.name, 'Radar de Eventos');
  assert.equal(man.short_name, 'Radar Eventos');
  assert.equal(man.display, 'standalone');
  assert.equal(man.start_url, './');
  assert.equal(man.scope, './');
  assert.equal(man.theme_color, '#0d0d0d');
  assert.equal(man.background_color, '#0d0d0d');
  const png = man.icons.filter((i) => i.type === 'image/png');
  assert.ok(png.some((i) => i.sizes === '192x192') && png.some((i) => i.sizes === '512x512'));
  assert.ok(man.icons.some((i) => i.purpose === 'maskable'));
  for (const i of png) {
    const bytes = readFileSync(caminho(i.src));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG', i.src);
    const [l, a] = i.sizes.split('x').map(Number);
    assert.equal(bytes.readUInt32BE(16), l, `largura de ${i.src}`);
    assert.equal(bytes.readUInt32BE(20), a, `altura de ${i.src}`);
  }
  const apple = readFileSync(caminho('apple-touch-icon.png'));
  assert.equal(apple.readUInt32BE(16), 180);
  assert.equal(apple.readUInt32BE(20), 180);
});

test('css: tema (#0d0d0d e #FFC107) e as 5 fontes (Barlow Condensed 600/700 e Inter 400/500/600)', () => {
  assert.match(css, /--bg:\s*#0d0d0d/i);
  assert.match(css, /--amarelo:\s*#FFC107/i);
  const blocos = css.split('@font-face').slice(1);
  const tem = (familia, peso) => blocos.some((b) => b.includes(`font-family: "${familia}"`) && new RegExp(`font-weight:\\s*${peso}\\b`).test(b));
  for (const peso of [600, 700]) assert.ok(tem('Barlow Condensed', peso), `Barlow Condensed ${peso}`);
  for (const peso of [400, 500, 600]) assert.ok(tem('Inter', peso), `Inter ${peso}`);
});

test('css: alvos de toque de 44 px e respeito a reduzir movimento', () => {
  assert.match(css, /--toque:\s*44px/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('ícones das categorias: evento, encontro e palestra, só com formas simples', () => {
  assert.deepEqual(Object.keys(ICONES).sort(), ['encontro', 'evento', 'palestra']);
  for (const [nome, formas] of Object.entries(ICONES)) {
    assert.ok(formas.length >= 3, nome);
    for (const f of formas) assert.ok(['path', 'rect', 'circle'].includes(f.tag), `${nome}: ${f.tag}`);
  }
});
