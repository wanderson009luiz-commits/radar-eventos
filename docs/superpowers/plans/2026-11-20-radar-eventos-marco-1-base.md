# Radar de Eventos — Marco 1 (Base) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar a base do Radar de Eventos: login, schema `eventos` com RLS e dados iniciais, função `eventos` (`/saude` e `/dados`) e uma lista simples no ar, tudo com testes.

**Architecture:** Site estático em JavaScript puro no GitHub Pages. Banco no projeto Supabase do Aporte+ (schema `eventos`, fora da API pública). A Edge Function `eventos` é a única porta: valida o token do Supabase Auth e roda cada pedido com `set local role authenticated`, de modo que o RLS vale também dentro dela. Regras puras ficam em `js/regras/` e são testadas com `node --test`.

**Tech Stack:** JavaScript ESM, Node 24 (`node --test`), Playwright (`playwright-core` com o Chromium local; no CI, `playwright` com Chromium próprio), Supabase (Postgres, Auth, Edge Functions, `npm:postgres@3.4.5`), GitHub Actions e Pages.

**Spec:** `docs/superpowers/specs/2026-11-20-radar-eventos-design.md` (seções 6 a 13 e 18).

**Execução (decisão de 20/11/2026):** nativa, nesta sessão, sem subagentes (só entram se o Wanderson pedir). Pontos em que a aprovação dele é obrigatória: prints antes do primeiro deploy (Task 11) e o primeiro login dele no site (Task 12). Migrations e função: o SQL e os arquivos aparecem nas chamadas antes de aplicar; SQL destrutivo só com ok explícito.

## Progresso (20/11/2026)

Tasks 1 a 11 concluídas e commitadas, todas com o teste vermelho antes e verde depois. Task 12: passos 1 a 5 feitos em 20/11/2026 (ele aprovou os prints, push na `main`, run verde nos dois jobs, site conferido no ar com a versão `49f0e97`). Faltam o passo 6 (ele entrar no site com a conta do Aporte+) e o 7 (registrar o administrador depois do login dele). Banco (`eventos_schema`, `eventos_corrige_checks`, `eventos_dados_iniciais`) e função `eventos` (versão 1) estão no Supabase e foram testados ao vivo.

Depois do primeiro login (20/11/2026), o Wanderson viu a lista inteira, não conseguiu clicar em nada e cobrou o botão "Add à agenda" e o aviso de 2 a 3 dias antes. O botão (`js/regras/agenda.js`, testado em `tests/agenda.test.mjs` e no navegador) foi entregue na mesma hora, antes do marco 3 em que estava. O aviso ficou em duas partes: o Google Agenda avisa pela configuração de notificações dele (o link do Google não carrega horário de lembrete), e o aviso do próprio app, com "Quero ir" gravado no banco, é o próximo passo. O registro do administrador (passo 7 da Task 12) fica para quando o cadastro manual precisar dele.

"Google com lembrete" (20/11/2026): o Wanderson escolheu salvar com um toque direto no Google Agenda, com avisos de 3 dias e 1 dia antes. O código está pronto e testado contra um Google falso (tela de autorização, página `google-retorno.html`, API do Calendar, e os erros 409, apagado, 401, 403, recusa, state forjado e sem rede), mas fica desligado até ele criar o projeto no Google Cloud e passar o ID do cliente (público). Veja [docs/google-agenda.md](../../google-agenda.md).

Desvios do plano, com o motivo:
- O teste de RLS pegou um defeito real (CHECK com NULL passa em silêncio): corrigido pela migration `20261120120050_eventos_corrige_checks.sql`.
- Neste PC o `chrome.exe` completo do Playwright não inicia (configuração lado a lado); os testes usam o `chrome-headless-shell` (`scripts/chromium.mjs`). No CI o Playwright usa o navegador dele.
- O CI usa `playwright-core` (já nas dependências) em vez de instalar `playwright` à parte.
- Todo import local do site leva `?v=dev` (testado em `tests/workflow.test.mjs`), para o carimbo de versão cobrir o grafo inteiro.
- O cartão ganhou `dia`, `mes` e `costuma` (mês em que a lista de espera costuma acontecer).
- O painel do navegador do app mostra um erro 404 sem endereço no console. Ele aparece em qualquer página, até numa página mínima local com ícone declarado (testado), então vem do painel e não do site. No site publicado, a rede, o Resource Timing e um navegador de teste (Playwright, contra o endereço do Pages) não mostram erro, falha de rede nem aviso de CSP.

## Global Constraints

- CSP exata (meta): `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src https://vldiylyynkgprpfxyyej.supabase.co; manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'`. Sem CDN, sem `style=""`, sem script inline.
- Site em subpasta (`/radar-eventos/`): todos os caminhos relativos; manifesto com `start_url: "./"` e `scope: "./"`.
- Visual: `--bg #0d0d0d`, `--amarelo #FFC107`, texto sobre amarelo `#0d0d0d`; Barlow Condensed (600 e 700) e Inter (400, 500 e 600) em woff2 dentro do site; alvos de toque de 44 px ou mais; sem rolagem lateral em 320 px.
- Datas como texto `AAAA-MM-DD`, nunca `new Date('AAAA-MM-DD')`; "hoje" = America/Sao_Paulo; exibição `dd/mm/aaaa`; dinheiro `R$ 44,50`.
- Nunca entra (dados, filtros, textos): curso, moto, caminhão, ônibus, trator, kart, automobilismo.
- Sem segredos no site (só a URL do projeto e a chave pública `sb_publishable_BMP4UptFBUDE3JHgJtGaBg_aw7GkHmX`); sem telefones no repositório; todo texto vindo dos dados entra por `textContent`.
- Interface e mensagens em português do Brasil, frases curtas.
- Git: identidade local (não mexer na global) com nome `wanderson009luiz-commits` e e-mail `271897846+wanderson009luiz-commits@users.noreply.github.com` (nunca o e-mail pessoal); toda mensagem de commit termina com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Supabase: projeto `vldiylyynkgprpfxyyej`; só o schema `eventos`; nunca tocar em `public` nem em `radar`.

## Review Focus

1. Evento sem `data_fim`: faixa, status e contagem usam a data de início (Task 2).
2. Evento fora do Brasil (`pais: 'DE'`, `uf` nulo) e faixa que cruza o ano: formatam sem quebrar (Tasks 2 e 3).
3. Nome com HTML ou emoji (`<img src=x onerror=alert(1)>`): aparece como texto, nunca vira elemento (Task 10).
4. `/dados` com `catalogo` vazio: a tela mostra "Nada cadastrado ainda", sem erro (Tasks 9 e 10).
5. Sessão vencida no meio do uso (401 em `/dados`): volta ao login com aviso, sem tela quebrada (Tasks 8 e 10).

## File Structure

- Raiz do site: `index.html`, `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `.nojekyll`, `css/app.css`, `fonts/`.
- `js/config.js` (URLs e chave pública), `js/auth.js`, `js/api.js`, `js/app.js` (início e telas); `js/regras/{datas,filtros,formato,lista}.js` (regras puras); `js/ui/{dom,icones,cartao,telas}.js`; `js/vendor/supabase.js` e `supabase-LICENSE.txt`.
- `supabase/migrations/*.sql`, `supabase/seed/dados-iniciais.json`, `supabase/tests/rls.sql`, `supabase/functions/eventos/{index.ts,handlers.js,repo.js,autenticar.js}`.
- `scripts/{gerar-seed,gerar-icones}.mjs`; `tests/*.test.mjs`; `tests/e2e/{run,fixtures}.mjs`; `.github/workflows/pages.yml`.

---

### Task 1: Esqueleto do repositório

**Files:**
- Create: `package.json`, `.gitignore`, `.nojekyll`, `README.md`
- Test: `tests/ambiente.test.mjs`

**Interfaces:**
- Produces: `npm test` = `node --test tests/*.test.mjs`; `npm run test:e2e` = `node tests/e2e/run.mjs e2e-prints`; `package.json` com `"type": "module"`, `"private": true`, `"engines": { "node": ">=22" }`.

- [ ] **Step 1:** `git init -b main` em `D:\claude\radar-eventos` e configurar a identidade local (Global Constraints).
- [ ] **Step 2: Write the failing test** `tests/ambiente.test.mjs`:

```js
test('package.json define type module e os scripts test e test:e2e', () => {
  assert.equal(pkg.type, 'module');
  assert.match(pkg.scripts.test, /node --test/);
  assert.ok(pkg.scripts['test:e2e']);
});
test('.gitignore ignora node_modules, e2e-prints e _site', () => {
  for (const p of ['node_modules/', 'e2e-prints/', '_site/']) assert.ok(gitignore.includes(p));
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL (`package.json` não existe).
- [ ] **Step 4:** Criar os arquivos. O README fica curto, em português: o que é, links para o design e o plano, como rodar os testes.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `chore: esqueleto do repositório` (inclui `docs/`).

---

### Task 2: Regras de data

**Files:**
- Create: `js/regras/datas.js`
- Test: `tests/regras-datas.test.mjs`

**Interfaces:**
- Produces (todas puras, datas como `'AAAA-MM-DD'`):

```js
/** @typedef {'futuro'|'acontecendo'|'passou'|'cancelado'|'adiado'|'sem_data'} Status */
export function hojeSP(agora = new Date())      // -> 'AAAA-MM-DD' em America/Sao_Paulo
export function somarDias(iso, n)               // -> 'AAAA-MM-DD'
export function diaDaSemana(iso)                // -> 0..6, 0 = domingo
export function faixaDatas(inicio, fim)         // fim pode ser null/undefined -> string
export function statusDe(ev, hoje)              // ev: { data_inicio, data_fim, situacao_manual } -> Status
export function diasAte(iso, hoje)              // -> inteiro (iso - hoje)
export function rotuloContagem(ev, hoje)        // -> '' | 'hoje' | 'amanhã' | 'faltam N dias' | 'acontecendo agora'
```

- [ ] **Step 1: Write the failing tests** em `tests/regras-datas.test.mjs`:

```js
test('hojeSP: 23:30 em São Paulo ainda é o mesmo dia', () => {
  assert.equal(hojeSP(new Date('2026-11-21T02:30:00Z')), '2026-11-20');
  assert.equal(hojeSP(new Date('2026-11-20T03:00:00Z')), '2026-11-20');
  assert.equal(hojeSP(new Date('2026-11-20T02:59:59Z')), '2026-11-19');
});
test('somarDias: virada de mês, de ano e ano bissexto', () => {
  assert.equal(somarDias('2026-12-30', 3), '2027-01-02');
  assert.equal(somarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
});
test('diaDaSemana: 20/11/2026 é sexta', () => assert.equal(diaDaSemana('2026-11-20'), 5));
test('faixaDatas: formatos do documento de design', () => {
  assert.equal(faixaDatas('2026-11-20', '2026-11-22'), '20 a 22/11/2026');
  assert.equal(faixaDatas('2026-11-28', '2026-11-29'), '28 e 29/11/2026');
  assert.equal(faixaDatas('2026-11-28', '2026-12-02'), '28/11 a 02/12/2026');
  assert.equal(faixaDatas('2026-12-30', '2027-01-02'), '30/12/2026 a 02/01/2027');
  assert.equal(faixaDatas('2026-11-26', null), '26/11/2026');
  assert.equal(faixaDatas('2026-11-26', '2026-11-26'), '26/11/2026');
});
test('statusDe com hoje = 2026-11-20', () => {
  const h = '2026-11-20';
  assert.equal(statusDe({ data_inicio: '2026-11-20', data_fim: '2026-11-22' }, h), 'acontecendo');
  assert.equal(statusDe({ data_inicio: '2026-11-28', data_fim: '2026-11-29' }, h), 'futuro');
  assert.equal(statusDe({ data_inicio: '2026-11-18', data_fim: '2026-11-19' }, h), 'passou');
  assert.equal(statusDe({ data_inicio: '2026-11-20', data_fim: null }, h), 'acontecendo');   // sem fim vale o início
  assert.equal(statusDe({ data_inicio: '2026-11-19', data_fim: null }, h), 'passou');
  assert.equal(statusDe({ data_inicio: '2026-11-28', situacao_manual: 'cancelado' }, h), 'cancelado');
  assert.equal(statusDe({ data_inicio: '2026-11-28', situacao_manual: 'adiado' }, h), 'adiado');
  assert.equal(statusDe({ data_inicio: null, situacao_manual: 'sem_data' }, h), 'sem_data');
});
test('rotuloContagem', () => {
  const h = '2026-11-20';
  assert.equal(rotuloContagem({ data_inicio: '2026-11-20', data_fim: '2026-11-22' }, h), 'hoje');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-19', data_fim: '2026-11-22' }, h), 'acontecendo agora');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-21', data_fim: null }, h), 'amanhã');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-28', data_fim: '2026-11-29' }, h), 'faltam 8 dias');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-10', data_fim: '2026-11-12' }, h), '');
  assert.equal(rotuloContagem({ data_inicio: '2026-11-28', situacao_manual: 'cancelado' }, h), '');
  assert.equal(diasAte('2026-11-28', h), 8);
});
```

- [ ] **Step 2:** Run `node --test tests/regras-datas.test.mjs`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement `js/regras/datas.js`.** Interpretar `AAAA-MM-DD` com `Date.UTC` e `getUTC*`; `hojeSP` com `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })`; `statusDe` usa `data_fim ?? data_inicio`; `situacao_manual` vence as datas.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: regras de data`.

---

### Task 3: Filtros de conteúdo e formatadores

**Files:**
- Create: `js/regras/filtros.js`, `js/regras/formato.js`
- Test: `tests/regras-filtros.test.mjs`, `tests/regras-formato.test.mjs`

**Interfaces:**
- Produces:

```js
export function normalizar(texto)            // sem acento, minúsculo, só [a-z0-9] e espaço simples; não-string -> ''
export function palavras(texto)              // -> string[] (palavras inteiras normalizadas)
export function conteudoProibido(texto)      // -> { proibido: boolean, motivo: 'moto'|'curso'|'fora_de_escopo'|null }
export function brl(n)                       // 44.5 -> 'R$ 44,50'; 1234.5 -> 'R$ 1.234,50'; null -> '—'
export function cidadeUf(ev)                 // { cidade, uf, pais }
export function instagramUrl(handle)         // '@rota67alenda' -> 'https://www.instagram.com/rota67alenda/'; inválido -> null
export function linkSeguro(url)              // só https: (e tel:, https://wa.me/...); resto -> null
export function horarioTexto(ev)             // { hora_inicio, hora_fim, obs_horario } -> '11h às 20h'
```

Listas fixas (já normalizadas, palavra inteira): **moto** = moto, motos, motofest, motoclube, motociclista, motociclistas, motociclismo, motocross, motocicleta, motocicletas, motoqueiro, motoqueiros, scooter, harley. **curso** = curso, cursos, minicurso, minicursos, turma, turmas, matricula, matriculas, formacao, capacitacao, treinamento, treinamentos, workshop, workshops, masterclass, aula, aulas. **fora_de_escopo** = caminhao, caminhoes, onibus, trator, tratores, kart, karts, karting, agricola, agricolas, automobilismo, truck, trucks. Precedência: moto, depois curso, depois fora_de_escopo.

- [ ] **Step 1: Write the failing tests:**

```js
test('moto: derruba só palavra inteira', () => {
  for (const t of ['Motofest 2026', 'Moto Rock Nordeste', 'Encontro de Motociclistas', 'moto clube do Recife'])
    assert.deepEqual(conteudoProibido(t), { proibido: true, motivo: 'moto' });
  for (const t of ['Encontro Automotivo', 'Motor Show', 'Motorsport Day', 'Feira de Autopeças Automotivas'])
    assert.deepEqual(conteudoProibido(t), { proibido: false, motivo: null });
});
test('curso: derruba curso e parecidos, poupa concurso e percurso', () => {
  for (const t of ['Curso de Injeção Eletrônica', 'Minicurso de Diagnóstico', 'Turma aberta', 'Treinamento Mercedes', 'Workshop de Scanner', 'Masterclass de Câmbio'])
    assert.equal(conteudoProibido(t).motivo, 'curso');
  for (const t of ['Concurso de Elegância', 'Percurso do Rally', 'Recurso Zero'])
    assert.equal(conteudoProibido(t).proibido, false);
});
test('fora de escopo: caminhão, ônibus, trator, kart', () => {
  for (const t of ['Encontro de Caminhões', 'Truck Fest', 'Expo Trator', 'Copa de Kart', 'Show de Ônibus'])
    assert.equal(conteudoProibido(t).motivo, 'fora_de_escopo');
});
test('fuzz: 5.000 nomes seguros nunca são derrubados e 5.000 com palavra proibida sempre são', () => {
  // PRNG com semente fixa (mulberry32); vocabulário seguro: encontro, carros, antigos, automotivo, motor,
  // motorsport, show, festival, drift, feira, autopecas, clube, fusca, concurso, percurso, recurso, mercedes, rally, congresso, forum
  // asserção: seguros -> proibido === false; com 1 palavra proibida sorteada em posição aleatória -> proibido === true e motivo esperado
});
```

```js
test('brl', () => { assert.equal(brl(44.5), 'R$ 44,50'); assert.equal(brl(1234.5), 'R$ 1.234,50'); assert.equal(brl(null), '—'); });
test('cidadeUf: Brasil, cidade a confirmar e exterior', () => {
  assert.equal(cidadeUf({ cidade: 'Olinda', uf: 'PE', pais: 'BR' }), 'Olinda-PE');
  assert.equal(cidadeUf({ cidade: null, uf: 'PE', pais: 'BR' }), 'PE (cidade a confirmar)');
  assert.equal(cidadeUf({ cidade: 'Stuttgart', uf: null, pais: 'DE' }), 'Stuttgart, DE');
});
test('links e instagram', () => {
  assert.equal(instagramUrl('@rota67alenda'), 'https://www.instagram.com/rota67alenda/');
  assert.equal(instagramUrl('com espaço'), null);
  assert.equal(linkSeguro('https://wa.me/5581999999999'), 'https://wa.me/5581999999999');
  assert.equal(linkSeguro('javascript:alert(1)'), null);
  assert.equal(linkSeguro('http://exemplo.com'), null);
});
test('horarioTexto', () => {
  assert.equal(horarioTexto({ hora_inicio: '11:00', hora_fim: '20:00' }), '11h às 20h');
  assert.equal(horarioTexto({ hora_inicio: '09:30', hora_fim: '13:00' }), '9h30 às 13h');
  assert.equal(horarioTexto({ hora_inicio: null, hora_fim: null, obs_horario: 'noite' }), 'noite');
  assert.equal(horarioTexto({}), '');
});
```

- [ ] **Step 2:** Run `node --test tests/regras-filtros.test.mjs tests/regras-formato.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** os dois módulos com as assinaturas acima. `palavras` quebra o texto normalizado em espaços; `conteudoProibido` compara cada palavra com conjuntos (`Set`) das listas fixas.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: filtros anti-moto, anti-curso e formatadores`.

---

### Task 4: Schema `eventos` com RLS

**Files:**
- Create: `supabase/migrations/20261120120000_eventos_schema.sql`, `supabase/tests/rls.sql`

**Interfaces:**
- Produces: tabelas `eventos.catalogo`, `fontes_item`, `historico`, `marcas`, `checklist`, `contatos`, `admins`, `config` (colunas do documento de design, seção 7; `catalogo.slug text unique not null`). Funções `eventos.eh_admin() returns boolean` (`security definer`, `set search_path = ''`) e `eventos.dados_do_usuario() returns jsonb` (`security invoker`, `stable`, `set search_path = ''`) com as chaves `admin` (boolean), `catalogo` (cada item com `fontes`: lista de `{rotulo, url, checado_em}`), `marcas`, `checklist`, `contatos`.
- Regras no SQL: `categoria` em (evento, encontro, palestra); `situacao_manual` em (cancelado, adiado, sem_data); `revisao_estado` em (aprovado, para_revisar); `data_fim >= data_inicio`; `data_inicio` só nulo com `situacao_manual = 'sem_data'`; `uf` entre as 27 siglas; `uf` obrigatória quando `pais = 'BR'`, exceto `sem_data`; links começam com `https://`; `marcas.marca` em (quero_ir, fui, descartei) ou nula; `nota` de 1 a 5; `checklist.item` em (video, story, reel, destaque, tiktok, youtube); `user_id` referencia `auth.users(id)` com `on delete cascade`.
- Segurança: RLS ligado em todas; `revoke all on schema eventos from public, anon`; `grant usage on schema eventos to authenticated`. `catalogo` e `fontes_item`: `select` para `authenticated` só de `revisao_estado = 'aprovado' and arquivado_em is null`; escrita só com `eventos.eh_admin()`. `marcas`, `checklist`, `contatos`: tudo só com `user_id = auth.uid()`. `admins`, `config`, `historico`: sem grants para `anon` e `authenticated`.

- [ ] **Step 1: Write the failing test** `supabase/tests/rls.sql`: uma transação com 3 usuários de teste em `auth.users` (A, B, C), C em `eventos.admins`, e `do $$ ... assert ... $$` para: (a) `anon` não lê nenhuma tabela de `eventos`; (b) A vê só `catalogo` aprovado e não arquivado; (c) A não consegue `insert`, `update` nem `delete` em `catalogo`, C consegue; (d) A vê só as próprias `marcas`, `checklist` e `contatos` e não consegue gravar com `user_id` de B; (e) A e C não leem `admins`, `config` nem `historico`; (f) `eventos.dados_do_usuario()` como A devolve `admin = false` e só as linhas dele, como C devolve `admin = true`; (g) as constraints rejeitam: `data_fim` antes de `data_inicio`, `uf = 'XX'`, evento sem data e sem `sem_data`, `marca = 'talvez'`, `nota = 6`, `item = 'foo'`. Termina com `rollback;` e `select 'rls ok' as resultado;`.
- [ ] **Step 2:** Rodar o script pelo MCP (`execute_sql`). Expected: FAIL (schema `eventos` não existe).
- [ ] **Step 3: Write the migration** `supabase/migrations/20261120120000_eventos_schema.sql` e aplicar com `apply_migration` (nome `eventos_schema`).
- [ ] **Step 4:** Rodar `rls.sql` de novo. Expected: `rls ok`.
- [ ] **Step 5:** `get_advisors` (security). Expected: nenhum erro nem aviso de `eventos` (avisos informativos de "RLS sem política" nas tabelas internas são esperados).
- [ ] **Step 6: Commit** `feat: schema eventos com RLS`.

---

### Task 5: Dados iniciais

**Files:**
- Create: `supabase/seed/dados-iniciais.json`, `scripts/gerar-seed.mjs`, `supabase/migrations/20261120120100_eventos_dados_iniciais.sql` (gerado)
- Test: `tests/seed.test.mjs`

**Interfaces:**
- Consumes: Task 2 (`statusDe`), Task 3 (`conteudoProibido`, `linkSeguro`).
- Produces: `dados-iniciais.json` = lista de objetos com as colunas de `catalogo` (sem `id`, sem telefone) mais `fontes: [{ rotulo, url, checado_em }]`. `scripts/gerar-seed.mjs` exporta `gerarSql(itens: object[]): string` (usa `insert ... on conflict (slug) do nothing` e insere `fontes_item` pelo `slug`) e, quando executado, grava a migration.
- Os 10 itens (todos com `checado_em = 2026-11-20`):

| slug | categoria | datas | cidade/UF | notas pinadas |
|---|---|---|---|---|
| `recife-drift-show-2026` | evento | 2026-11-28 a 2026-11-29, 11:00 às 20:00 | Olinda/PE | local "Centro de Convenções de Pernambuco, Av. Prof. Andrade Bezerra s/n, Salgadinho"; `preco_texto` "R$ 44,50 a R$ 596,00"; `link_oficial` e `link_ingresso` = `https://www.sympla.com.br/evento/recife-drift-show-2026/3429130`; `data_confirmada` true, "página oficial" |
| `rota-67-festival-10-anos` | evento | 2026-11-28 a 2026-11-29 | Carnaubal/CE | local "Serra da Ibiapaba"; instagram `rota67alenda`; edição "10 anos"; não confirmada; nota "Formato a confirmar." |
| `automec-2027` | evento | 2027-04-20 a 2027-04-24 | São Paulo/SP | local "São Paulo Expo, Rodovia dos Imigrantes, km 1,5, Água Funda"; `link_oficial` `https://www.automecfeira.com.br/`; destaque; confirmada ("site oficial") |
| `xxi-encontro-pernambucano-veiculos-antigos` | encontro | 2026-11-20 a 2026-11-22 | Gravatá/PE | local "Hotel Portal de Gravatá"; edição "XXI"; `fontes_divergem` true; sem `link_oficial`; nota "Maxicar diz 19 a 22/11/2026. O site do clube (caape.com.br) não abre." |
| `18-encontro-nordestino-de-fusca` | encontro | 2026-11-20 a 2026-11-22 | Aracaju/SE | local "Av. Santos Dumont"; instagram `antigosdofaroloficial`; edição "18º"; nota "Maxicar escreve Av. Santos Drumond." |
| `6-encontro-regional-gurgel-nordeste` | encontro | 2026-11-20 a 2026-11-22 | Pindoretama/CE | local "Vila do Sítio"; instagram `gurgel_cabra_da_peste`; edição "6º" |
| `volksfriends-2026` | encontro | 2026-12-03 a 2026-12-06 | Pomerode/SC | nota "Datas de lista de terceiros. A 17ª edição foi em 5 a 8/12/2024; conferir com o organizador." |
| `ebaa-2027` | encontro | 2027-05-27 a 2027-05-30 | Águas de Lindóia/SP | nome "EBAA, Encontro Brasileiro de Autos Antigos"; `link_oficial` `https://www.encontroaguasdelindoia.com.br/`; destaque; nota "Site oficial veio quase vazio na leitura de 20/11/2026: conferir as datas no navegador." |
| `congresso-brasileiro-do-mecanico-10` | palestra | `situacao_manual: 'sem_data'` | sem UF | edição "10ª"; `link_oficial` e `monitorar_url` `https://omecanico.com.br/congressodomecanico/`; `mes_costuma` 10; nota "A 9ª edição foi em 31/10/2026, em São Paulo, gratuita." |
| `2-forum-estadual-automotivo-pernambuco` | palestra | `situacao_manual: 'sem_data'` | PE | edição "2º"; `mes_costuma` 11; nota "O 1º Fórum foi em 19/11/2026, no Recife Expo Center, gratuito, Sebrae-PE." |

Cada item de encontro ou evento tem em `fontes` o link do Maxicar ou do site oficial conferido em 20/11/2026 (os de Fusca, Gurgel, Rota 67 e Gravatá: página do Maxicar já citada no documento de design).

- [ ] **Step 1: Write the failing tests** em `tests/seed.test.mjs`:

```js
test('são 10 itens: 3 eventos, 5 encontros e 2 palestras em espera', () => {
  assert.equal(itens.length, 10);
  assert.deepEqual(contar('categoria'), { evento: 3, encontro: 5, palestra: 2 });
});
test('nenhum item é proibido (nome, nota e tags)', () => {
  for (const i of itens) assert.equal(conteudoProibido([i.nome, i.nota_catalogo, ...(i.tags ?? [])].join(' ')).proibido, false, i.slug);
});
test('datas válidas, fim >= início, UF válida, links https, slugs únicos, sem telefone', () => { /* percorre os itens */ });
test('em 2026-11-20: 3 acontecendo, 5 futuros e 2 sem data', () => {
  assert.deepEqual(contarStatus('2026-11-20'), { acontecendo: 3, futuro: 5, sem_data: 2 });
});
test('a migration gerada está em dia com o JSON', () => assert.equal(lerArquivo(migration), gerarSql(itens)));
```

- [ ] **Step 2:** Run `node --test tests/seed.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Criar o JSON e `gerar-seed.mjs`; rodar `node scripts/gerar-seed.mjs`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Aplicar a migration com `apply_migration` (nome `eventos_dados_iniciais`); conferir por `execute_sql` que `select categoria, count(*) from eventos.catalogo group by 1` dá evento 3, encontro 5, palestra 2.
- [ ] **Step 6: Commit** `feat: dados iniciais`.

---

### Task 6: Função `eventos`

**Files:**
- Create: `supabase/functions/eventos/handlers.js`, `autenticar.js`, `repo.js`, `index.ts`
- Test: `tests/funcao.test.mjs`

**Interfaces:**
- Consumes: `eventos.dados_do_usuario()` (Task 4).
- Produces:

```js
// handlers.js
export function criarHandler({ repo, verificarToken, origensPermitidas, agora = () => new Date() }) // -> (req: Request) => Promise<Response>
// repo: { dados(userId: string): Promise<{admin, catalogo, marcas, checklist, contatos}> }
// verificarToken: (token: string) => Promise<{ id: string } | null>
// autenticar.js
export function criarVerificador({ url, anonKey, fetchFn = fetch }) // -> verificarToken (GET {url}/auth/v1/user)
// repo.js
export function criarRepo(sql)  // sql = cliente npm:postgres; cada pedido numa transação com set_config('request.jwt.claims', ...) e set local role authenticated
```

Rotas: `GET /saude` -> 200 `{ ok: true }` (público); `GET /dados` -> 200 `{ gerado_em, usuario: { id, admin }, catalogo, marcas, checklist, contatos }` (exige `Authorization: Bearer <token>`). Erros: 401 `{ erro: 'sessão inválida' }`; 404 e 405 em texto; 500 `Erro interno.` sem detalhes. CORS só para as origens permitidas (`https://wanderson009luiz-commits.github.io`), com `vary: origin`; `OPTIONS` -> 204 com `access-control-allow-headers: authorization, content-type, apikey, x-client-info`. `index.ts` liga `Deno.serve` ao handler lendo `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_DB_URL`. A função é publicada com `verify_jwt: false` porque valida o token por conta própria.

- [ ] **Step 1: Write the failing tests** em `tests/funcao.test.mjs` (repo e `verificarToken` falsos):

```js
test('GET /saude responde 200 sem token', ...);
test('GET /dados sem token -> 401 e o repo não é chamado', ...);
test('GET /dados com token recusado -> 401', ...);
test('GET /dados com token válido -> 200 com usuario.id e as 4 listas, e o repo recebe o id verificado', ...);
test('OPTIONS de origem permitida -> 204 com access-control-allow-origin; origem desconhecida -> sem esse cabeçalho', ...);
test('POST /dados -> 405; rota desconhecida -> 404', ...);
test('erro do repo -> 500 com texto genérico, sem stack nem mensagem do banco', ...);
test('criarVerificador: 200 devolve { id }; 401 devolve null; falha de rede lança', ...);
```

- [ ] **Step 2:** Run `node --test tests/funcao.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** os quatro arquivos. `repo.js`: `sql.begin(tx => ...)` com `select set_config('request.jwt.claims', ${JSON.stringify({ sub, role: 'authenticated' })}, true)`, `set local role authenticated`, `select eventos.dados_do_usuario() as d`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Publicar com `deploy_edge_function` (nome `eventos`, `verify_jwt: false`, arquivos da pasta). Conferir ao vivo (PowerShell): `/functions/v1/eventos/saude` -> 200; `/dados` sem token -> 401; `/dados` com token falso -> 401; `OPTIONS` com `Origin: https://wanderson009luiz-commits.github.io` -> 204 com o cabeçalho de CORS.
- [ ] **Step 6: Commit** `feat: função eventos com /saude e /dados`.

---

### Task 7: Casca do site

**Files:**
- Create: `index.html`, `css/app.css`, `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `fonts/*`, `js/ui/icones.js`, `scripts/gerar-icones.mjs`
- Test: `tests/site-estatico.test.mjs`

**Interfaces:**
- Produces: `js/ui/icones.js` exporta `icone(nome: 'evento'|'encontro'|'palestra', tamanho?: number): SVGElement` (círculo amarelo, traço preto de 2 px: bandeira quadriculada, três pessoas, microfone) e `iconeApp(): string` (o SVG do `icon.svg`). `index.html` tem `<link rel="stylesheet" href="css/app.css?v=dev">` e `<script type="module" src="js/app.js?v=dev">`; `css/app.css` define as variáveis `--bg`, `--surface`, `--line`, `--text`, `--muted`, `--amarelo` e os `@font-face` das 5 famílias/pesos.

- [ ] **Step 1: Write the failing tests** em `tests/site-estatico.test.mjs`:

```js
test('a CSP do index.html é exatamente a do documento de design', () => assert.equal(csp, CSP_ESPERADA));
test('sem script inline, sem atributo style e sem recurso externo', () => { ... });
test('todo src/href local do index.html e todo url() do CSS existem', () => { ... });
test('manifesto: nome, nome curto, standalone, cores, ícones 192 e 512 com o tamanho certo (cabeçalho PNG)', () => { ... });
test('css define --bg #0d0d0d e --amarelo #FFC107', () => { ... });
```

- [ ] **Step 2:** Run `node --test tests/site-estatico.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Baixar as fontes com aprovação (`@fontsource/barlow-condensed` 600 e 700; `@fontsource/inter` 400, 500 e 600; latin e latin-ext; copiar os woff2 e as licenças OFL para `fonts/`). Desenhar `icon.svg` (círculo amarelo com bandeira quadriculada e arcos de radar, em preto) e gerar os PNG com `scripts/gerar-icones.mjs` (Chromium local). Escrever `index.html`, `css/app.css` e `manifest.webmanifest`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: casca do site, fontes, ícones e manifesto`.

---

### Task 8: Login e API do site

**Files:**
- Create: `js/config.js`, `js/auth.js`, `js/api.js`, `js/vendor/supabase.js`, `js/vendor/supabase-LICENSE.txt`
- Test: `tests/api-auth.test.mjs`

**Interfaces:**
- Consumes: `index.html` (Task 7).
- Produces:

```js
// config.js
export const SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, API_URL   // API_URL = SUPABASE_URL + '/functions/v1/eventos'
// auth.js
export function traduzirErroAuth(mensagem)       // -> string em português
export function validarCadastro(email, senha)    // -> '' se ok, senão a mensagem de erro
export function appUrl(loc = location)           // origin + pathname, sem hash
export function criarAuth(sb)                    // -> { entrar(email, senha), criarConta(email, senha), recuperar(email), sair(), sessao(), aoMudar(cb) }
// api.js
export class ErroApi extends Error { tipo }      // 'sessao' | 'rede' | 'servidor' | 'formato'
export function dadosValidos(d)                  // -> boolean
export async function buscarDados(token, { fetchFn = fetch, url = API_URL } = {})  // -> dados ou lança ErroApi
```

Mensagens: "Invalid login credentials" -> "E-mail ou senha incorretos."; "Email not confirmed" -> "Confirme seu e-mail pelo link que enviamos."; "User already registered" -> "Esse e-mail já tem conta. Use Entrar."; erros de limite de tentativas -> "Muitas tentativas. Espere um pouco e tente de novo."; "Failed to fetch" e rede -> "Sem conexão. Confira a internet."; qualquer outra -> "Não deu certo. Tente de novo.". Senha com menos de 8 caracteres -> "A senha precisa ter pelo menos 8 caracteres."

- [ ] **Step 1: Write the failing tests** em `tests/api-auth.test.mjs`:

```js
test('traduzirErroAuth cobre as 6 mensagens', ...);
test('validarCadastro: e-mail inválido e senha curta', ...);
test('appUrl não inclui o hash', () => assert.equal(appUrl({ origin: 'https://x.github.io', pathname: '/radar-eventos/', hash: '#a' }), 'https://x.github.io/radar-eventos/'));
test('buscarDados: 401 -> tipo sessao; TypeError -> rede; 500 -> servidor; JSON ruim ou formato errado -> formato; ok com catalogo vazio -> dados', ...);
test('dadosValidos rejeita catalogo que não é lista e aceita as 4 listas vazias', ...);
test('criarAuth.entrar chama signInWithPassword e traduz o erro', ...);
```

- [ ] **Step 2:** Run `node --test tests/api-auth.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Copiar `supabase.js` (versão 2.118.0, `dist/umd/supabase.js`) e a licença de `D:\claude\bussola-build\vendor-dl\package` para `js/vendor/`. Implementar `config.js`, `auth.js` (`signUp` com `emailRedirectTo: appUrl()`, `resetPasswordForEmail` com `redirectTo: appUrl()`) e `api.js`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: login e cliente da API`.

---

### Task 9: Lista inicial

**Files:**
- Create: `js/regras/lista.js`, `js/ui/dom.js`, `js/ui/cartao.js`, `js/ui/telas.js`, `js/app.js`
- Test: `tests/lista.test.mjs`

**Interfaces:**
- Consumes: Tasks 2, 3, 7 e 8.
- Produces:

```js
// regras/lista.js
export function ordenarCatalogo(catalogo, hoje)   // -> { datados: Evento[], espera: Evento[] }
// datados: acontecendo e futuros, mais cancelado/adiado enquanto (data_fim ?? data_inicio) >= hoje; passou fora; ordem: acontecendo primeiro, depois por data_inicio e nome
// espera: situacao_manual 'sem_data', por nome
export function dadosDoCartao(ev, hoje)
// -> { id, categoria, categoriaRotulo: 'Evento'|'Encontro'|'Palestra', nome, datas, horario, local, preco,
//      selos: [{ tipo: 'confirmada'|'nao_confirmada'|'divergem', rotulo }], situacao: {tipo, rotulo}|null, contagem }
// ui/dom.js: el(tag, attrs, ...filhos) com textContent; ui/cartao.js: cartao(ev, hoje); ui/telas.js: telaLogin, telaCarregando, telaLista, telaErro
```

Rótulos dos selos: "Confirmada pelo organizador", "Não confirmada", "Datas divergem". Situação: "Cancelado" (vermelho), "Adiado" (âmbar), "Acontecendo agora".

- [ ] **Step 1: Write the failing tests** em `tests/lista.test.mjs` (fixture = os 10 itens do seed):

```js
test('ordenarCatalogo em 2026-11-20: 3 acontecendo primeiro, depois Recife Drift (28/11), e 2 em espera', () => {
  const { datados, espera } = ordenarCatalogo(seed, '2026-11-20');
  assert.equal(datados.length, 8);
  assert.deepEqual(datados.slice(0, 3).map(e => e.data_inicio), ['2026-11-20', '2026-11-20', '2026-11-20']);
  assert.equal(espera.length, 2);
});
test('passou sai; cancelado e adiado ficam até a data original passar', ...);
test('dadosDoCartao: Recife Drift Show', () => {
  const c = dadosDoCartao(drift, '2026-11-20');
  assert.equal(c.datas, '28 e 29/11/2026'); assert.equal(c.horario, '11h às 20h'); assert.equal(c.local, 'Olinda-PE');
  assert.equal(c.preco, 'R$ 44,50 a R$ 596,00'); assert.equal(c.contagem, 'faltam 8 dias');
  assert.deepEqual(c.selos.map(s => s.tipo), ['confirmada']);
});
test('dadosDoCartao: Gravatá tem os selos nao_confirmada e divergem; evento com data_fim nula usa o início', ...);
test('dadosDoCartao: evento no exterior sem UF não quebra (Stuttgart, DE)', ...);
```

- [ ] **Step 2:** Run `node --test tests/lista.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `lista.js` e a interface: `app.js` lê a sessão (via `criarAuth`), mostra login ou, com sessão, chama `buscarDados`, guarda o último resultado no `localStorage` (com `try/catch`) e desenha a lista; "Nada cadastrado ainda" quando `catalogo` vem vazio; 401 volta ao login com o aviso "Sua sessão venceu. Entre de novo."; rede caída mostra os dados salvos com o aviso "Sem conexão com o servidor agora. Mostrando os dados salvos.". Rodapé com a versão (`const VERSAO = 'dev'`, trocada no deploy).
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: lista inicial e telas`.

---

### Task 10: Testes de ponta a ponta

**Files:**
- Create: `tests/e2e/fixtures.mjs`, `tests/e2e/run.mjs`
- Modify: `package.json` (devDependency `playwright-core`)

**Interfaces:**
- Consumes: tudo do site.
- Produces: `node tests/e2e/run.mjs e2e-prints` sobe um servidor local só com os arquivos do site, abre o Chromium (`PW_CHROMIUM` ou o do `ms-playwright`), intercepta `https://vldiylyynkgprpfxyyej.supabase.co/**` com respostas falsas (`fixtures.mjs`: sessão com JWT válido de formato, `/dados` com o seed) e grava prints em `e2e-prints/`. Sai com código 1 se algum `check` falhar.

- [ ] **Step 1: Write the failing e2e** em 3 viewports (390x844, 320x640, 1366x900). Cenários e asserções:
  - login certo -> lista com 8 cartões datados e 2 em espera; prints de login, lista e lista em 320 px;
  - login errado -> texto "E-mail ou senha incorretos." e nenhum erro de console;
  - `/dados` responde 401 -> volta ao login com "Sua sessão venceu. Entre de novo.";
  - rede caída com dados salvos -> lista com aviso "Sem conexão com o servidor agora. Mostrando os dados salvos.";
  - `catalogo` vazio -> "Nada cadastrado ainda";
  - evento com nome `<img src=x onerror=alert(1)>` e emoji -> aparece como texto e `document.querySelectorAll('img[src="x"]').length === 0`;
  - em todos: `document.documentElement.scrollWidth <= window.innerWidth` (sem rolagem lateral), nenhum pedido fora do servidor local e do Supabase, nenhuma violação de CSP (evento `securitypolicyviolation`), nenhuma resposta 400 ou mais do site, `document.fonts.check('700 16px "Barlow Condensed"')` e `document.fonts.check('400 16px Inter')` verdadeiros, alvos de toque com 44 px ou mais (botões do cartão).
- [ ] **Step 2:** Run `node tests/e2e/run.mjs e2e-prints`. Expected: FAIL (e2e ainda sem runner).
- [ ] **Step 3:** Implementar `fixtures.mjs` e `run.mjs`; `npm install --save-dev playwright-core` (com aprovação). Corrigir o site onde os checks apontarem.
- [ ] **Step 4:** Run the same command. Expected: todos os checks passam; ler cada print.
- [ ] **Step 5: Commit** `test: ponta a ponta em celular, 320 px e desktop`.

---

### Task 11: Publicação por GitHub Actions e prints para aprovação

**Files:**
- Create: `.github/workflows/pages.yml`
- Test: `tests/workflow.test.mjs`

**Interfaces:**
- Produces: workflow com dois jobs. `testes`: Node 22, `npm test`, `npm install --no-save playwright@<versão fixa>`, `npx playwright install --with-deps chromium`, `node tests/e2e/run.mjs e2e-prints`, envio dos prints como artefato. `publicar` (`needs: testes`): monta `_site` só com `index.html manifest.webmanifest icon.svg icon-192.png icon-512.png apple-touch-icon.png .nojekyll css js fonts`; troca `?v=dev` pelo SHA de 7 caracteres em `index.html` e `js/app.js` e `const VERSAO = 'dev'` pelo mesmo SHA, e falha se sobrar `?v=dev` ou `VERSAO = 'dev'`; `configure-pages`, `upload-pages-artifact`, `deploy-pages`.

- [ ] **Step 1: Write the failing test** `tests/workflow.test.mjs`: `publicar` tem `needs: testes`; o `cp` inclui exatamente os arquivos acima e não inclui `tests`, `supabase`, `docs` nem `node_modules`; há os comandos `sed` do carimbo e a verificação `! grep ... ?v=dev`.
- [ ] **Step 2:** Run `node --test tests/workflow.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Escrever o workflow (mesmo desenho do `radar-ml`).
- [ ] **Step 4:** Run the same command e `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `ci: testes e publicação no GitHub Pages`.
- [ ] **Step 6: Aprovação visual (M2 do Wanderson):** mostrar no chat os prints de login, lista em 390 px, lista em 320 px e desktop, mais o ícone do app, e **esperar o ok dele** antes de qualquer push.

---

### Task 12: Subir ao ar e conferir

**Files:**
- Modify: `README.md` (estado do marco 1), `docs/superpowers/plans/2026-11-20-radar-eventos-marco-1-base.md` (checkboxes)

**Interfaces:**
- Consumes: `gh` logado (o Wanderson roda `gh auth login`), todas as tasks anteriores.

- [x] **Step 1:** `gh auth status` deve mostrar o login com o escopo `workflow`. Se não, pedir que ele conclua o login no Terminal.
- [x] **Step 2:** `gh repo view wanderson009luiz-commits/radar-eventos`. Se der 404 (aprovado por ele em 20/11/2026): `gh repo create wanderson009luiz-commits/radar-eventos --public --description "Radar de Eventos: eventos, encontros e palestras de carro"` e `gh api -X POST repos/wanderson009luiz-commits/radar-eventos/pages -f build_type=workflow` (se já existir, `PUT`; se a API recusar antes do primeiro push, ligar depois do push).
- [x] **Step 3:** `git remote add origin https://github.com/wanderson009luiz-commits/radar-eventos.git` e `git push -u origin main`.
- [x] **Step 4:** `gh run watch --exit-status`. Expected: os dois jobs verdes. Se falhar: ler o log, corrigir com teste, novo push. Feito: run `44726072415` verde. Aviso sem efeito: as ações `checkout`, `setup-node` e `upload-artifact` ainda declaram Node 20 e o GitHub as roda em Node 24.
- [x] **Step 5: Conferir o site no ar** (navegador do app): `https://wanderson009luiz-commits.github.io/radar-eventos/` carrega; a versão no rodapé é o SHA de 7 caracteres do commit; console limpo; nenhum arquivo com status 400 ou mais; fontes carregadas. `GET /functions/v1/eventos/saude` responde 200. Feito em 20/11/2026: 29 arquivos do site com 200 e nenhum arquivo interno publicado (`package.json`, `tests`, `supabase`, `docs`, `scripts`, `.github` e `README.md` dão 404); `?v=49f0e97` em todos os imports e `VERSAO = '49f0e97'`; fontes Barlow Condensed 700, Inter 400 e Inter 600 carregadas; sem rolagem lateral; `/saude` dá 200 com CORS só para o site; `/dados` sem token dá 401. O rodapé com a versão só aparece depois do login, porque fica na tela da lista.
- [ ] **Step 6:** Guiar o Wanderson: adicionar a URL do site em Authentication → URL Configuration → Redirect URLs do Supabase; entrar no site com a conta do Aporte+ e ver a lista.
- [ ] **Step 7:** Depois do primeiro login dele, achar o `id` do usuário com `last_sign_in_at` mais recente (sem listar e-mails), confirmar com ele e inserir em `eventos.admins`.
- [ ] **Step 8:** Atualizar README e checkboxes; commit `docs: marco 1 publicado` e push. Resultado final no chat: o que mudou, o que ele precisa fazer, testes e conferência no ar.
