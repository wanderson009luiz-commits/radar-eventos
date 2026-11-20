# Radar de Eventos — documento de design

**Data:** 20/11/2026 · **Status:** aprovado pelo Wanderson em 20/11/2026, com os padrões nos 4 pontos abertos · **Origem:** o pedido original, o arquivo de perguntas (`radar-eventos-perguntas.md`) e as respostas dele de 20/11/2026.

## 1. Resumo para aprovar (se estiver com pressa, leia só esta seção e a 15)

- **O que é:** app de celular, instalável (Android e Chrome), com eventos, encontros e palestras **de carro**: onde, quando e quanto custa. Ele marca o que quer ir, o que foi e o que descartou, e acompanha o que já postou.
- **O que nunca entra:** curso (nem workshop, treinamento, formação, capacitação ou turma), moto, caminhão, ônibus, trator, kart.
- **Visual:** fundo preto (#0d0d0d) e amarelo (#FFC107), igual aos destaques do Instagram dele: Eventos = bandeira quadriculada, Encontros = pessoas, Palestras = microfone.
- **Como é feito:** o mesmo jeito do Radar ML: site simples no GitHub Pages, banco no Supabase do Aporte+ (área separada `eventos`), testes antes de publicar.
- **Entrega:** 5 marcos, cada um publicado e conferido no ar. Coleta automática e avisos (Fase 2) vêm depois.
- **Pedido novo dele:** botão "Add à agenda" em cada evento, para mandar ao Google Agenda e ser avisado pelo Google.
- **Aprovado em 20/11/2026**, com os padrões que sugeri nos 4 pontos da seção 15. O repositório `radar-eventos` ainda não existia no GitHub: eu o crio pelo `gh` depois do login dele.

## 2. Intenção e por quê

O Wanderson é mecânico de carros e cria conteúdo para Instagram, TikTok e YouTube (@wanderson.mec9, "Rumo a Stuttgart"). Quer ir a eventos de carro para gravar e fazer contatos. Hoje as datas estão espalhadas em sites de terceiros que mudam e se contradizem. O app junta tudo num lugar confiável, mostra o que vem por aí e guarda o que ele já fez. É irmão do Radar ML: mesmo jeito de construir, testar e publicar.

## 3. Escopo

**Entra**
- Três categorias, que são os destaques do Instagram dele: **Eventos** (shows, festivais, feiras, drift, arrancada, track day), **Encontros** (clubes e reuniões de carros) e **Palestras** (palestra, congresso, fórum, seminário, simpósio).
- Só carros: carros antigos e clássicos, tuning e rebaixados, drift, arrancada e track day, off-road 4x4, carros elétricos, feira de autopeças e serviços, clubes de marca.
- Região inicial: PE e vizinhos (PB, AL, BA, CE, RN, SE, PI). O cadastro aceita o Brasil todo e, na Fase 3, a Alemanha (Stuttgart): país, estado e cidade existem desde o começo.

**Nunca entra** (nem nos dados, nem nas fontes, nem nos avisos, nem nos filtros, nem nos textos)
- Curso e parecidos: curso, minicurso, turma, matrícula, formação, capacitação, treinamento, workshop, masterclass, aula.
- Moto: moto, motos, motofest, moto fest, motociclista(s), motociclismo, motoclube, moto clube, moto rock, motocross, motocicleta(s), motoqueiro(s), scooter, harley.
- Caminhão, ônibus, trator, máquina agrícola, kart e corrida de automobilismo.

**Fases**
- **Fase 1 (esta aprovação):** login, cadastro manual, lista, calendário, filtros, marcas, checklist, contatos, notas, dados iniciais, "Add à agenda", .ics e backup JSON.
- **Fase 2:** coleta automática, fila "Para revisar", avisos por e-mail, Google Agenda automático, assinar agenda.
- **Fase 3:** Brasil todo e Alemanha, mapa, colar um link para preencher o cadastro, página pública.

## 4. Metas, não-metas e anti-metas

**Metas** (as quatro pesam igual, resposta M5 "a, b, c, d"): (a) data e local sempre certos; (b) bonito e rápido no celular; (c) acompanhar o que ele já postou; (d) avisos.

**Não-metas:** venda de ingresso, rede social, ler Instagram, notificação push, mapa (Fase 3), outros usuários além dele (o banco já separa por usuário para abrir depois), página pública (Fase 3).

**Anti-metas** (é falha mesmo que "funcione")
- Aparecer qualquer curso, moto, caminhão ou ônibus na lista.
- Dado de terceiro apresentado como confirmado.
- Data errada sem selo de dúvida.
- Tela cortada ou rolagem para o lado em 320 px.
- Chave secreta no site.
- Marcação perdida ao recarregar ou trocar de aparelho.
- Repetir um erro que ele já apontou. Regra: toda instrução repetida vira trava com teste (hoje: curso, moto e "só carros").

## 5. O que ele decidiu (respostas de 20/11/2026)

- **Repositório e publicação:** `radar-eventos`, público; GitHub Pages por GitHub Actions só se os testes passarem; construir no PC dele com `gh`; celular Android com Chrome.
- **Identidade:** nome "Radar de Eventos"; Barlow Condensed (títulos) e Inter (texto), livres e dentro do site; só tema escuro. Ícones das categorias vêm das capas dos destaques que ele enviou (círculo amarelo, traço preto): Encontros = três pessoas, Palestras = microfone, Eventos = bandeira quadriculada. Redesenho em SVG no mesmo estilo. Logo do app: ele não tem, eu desenho (preto e amarelo) e ele aprova no print.
- **Login:** e-mail e senha, mesma conta do Aporte+; só ele edita o catálogo; eu nunca crio conta nem defino senha.
- **Região:** abre em "Minha região" (PE e vizinhos), um toque mostra o Brasil todo; evento com estrela aparece sempre. Passado fica no histórico; cancelado aparece com selo vermelho.
- **Campos:** os que ele listou, mais horário de início e fim com observação, gratuito, destaque (estrela), edição, tags e link de ingresso; status adiado e sem data; "confirmada" com origem e data; lista de municípios do IBGE e distância a partir de Recife; várias fontes por evento; sem imagem de cartaz.
- **Acompanhamento:** marcas com travas; checklist de 6 itens (vídeo, story, reel, destaque, TikTok, YouTube) com link opcional, visível em "Quero ir" e "Fui"; contatos por evento; nota de 1 a 5; painel de contagens.
- **Telas:** 4 abas na Fase 1 (Próximos, Calendário, Meus, Mais); filtros completos; calendário com pontos no celular e barras no desktop; detalhe com todos os botões; sem mapa; contagem regressiva; offline só leitura.
- **Fase 2:** ler Maxicar, Colecionadores de Histórias e Empetur (Sebrae-PE loja só se o robots.txt couber); itens achados vão para a fila "Para revisar"; mudança de fonte só é aplicada se o evento não está confirmado; leitura diária às 06:00; fonte que falha vira "fonte não lida automaticamente"; leitor com identificação genérica; sem leitura inteligente de reserva; avisos (novo na região, 7 dias, data mudou, cancelado, véspera, "fui e não postei", "saiu a data"); e-mail às 07:00 só com novidade e resumo no domingo às 18:00; push não.
- **Exportar:** .ics por evento e dos "quero ir"; assinar agenda (Fase 2); backup JSON de ida e volta; sem CSV.
- **Banco e processo:** schema `eventos` no projeto do Aporte+ e do Radar ML; eu aplico migrations e publico a função mostrando o SQL (SQL destrutivo só com ok dele); tudo no plano grátis, sem domínio próprio; entrega por marcos; prints antes do primeiro deploy; este documento aprovado antes de qualquer construção.
- **Pedido novo (J3):** botão "Add à agenda" para mandar ao Google Agenda os eventos que ele escolher, para ser avisado.
- **Referência visual (G7):** "algo tipo Webmotors". O Webmotors bloqueia leitura automática (captcha) e eu não contornei; uso só o padrão geral de portal de carros (filtros rápidos no topo, cartão com o dado principal em destaque), sem copiar visual.
- **M4:** "não vamos perder tempo com isso": sem retrospectiva de entregas passadas.

**Correções dele às minhas propostas:** "só sobre carros" tirou caminhão e ônibus (meu padrão B5 os deixava entrar); "nada de curso" reforçado virou filtro duro, e workshop e masterclass também ficam de fora (meu padrão B2 deixava entrar).

## 6. Arquitetura

- **Site:** estático, JavaScript puro (módulos ES), sem framework e sem etapa de build, como o Radar ML: `index.html`, `css/`, `js/`, `fonts/`, `icons/`, `manifest.webmanifest`, `sw.js`. O site fica em subpasta (`/radar-eventos/`), então todos os caminhos são relativos.
- **Login:** Supabase Auth por e-mail e senha, com `supabase-js` copiado para `js/vendor/` (versão fixa, licença junto), como no Aporte+. Todo o resto passa pela função `eventos` (fetch com o token do usuário).
- **Banco:** projeto Supabase existente, schema `eventos`. RLS ligado em todas as tabelas; o schema não é exposto na API pública (mesmo desenho do `radar`).
- **Função `eventos` (Edge Function):** única porta de acesso. Valida o token do Supabase Auth em todo pedido (não depende só do flag `verify_jwt`), descobre o usuário e só lê ou grava o que ele pode. Cada pedido roda numa transação com `set local role authenticated` e o `sub` do token; as tabelas têm políticas RLS por `auth.uid()` e grants mínimos. Assim o banco também barra, não só o código. CORS só para `https://wanderson009luiz-commits.github.io`.
- **Rotas da Fase 1:** `GET /dados` (catálogo aprovado, marcas, checklist e contatos do usuário, se é administrador); `POST /evento` (administrador: criar, editar, arquivar); `POST /marca`; `POST /checklist`; `POST /contato`; `GET /backup`; `POST /importar` (com pré-visualização). **Fase 2:** `POST /coleta` (chave do agendamento, como no `radar`), `GET /avisos`, `GET /agenda/<token>.ics`.
- **Agendamento (Fase 2):** `pg_cron` e `pg_net` chamam a função, como o `radar-ml-coleta`.
- **Publicação:** GitHub Actions com dois jobs. (1) Testes: regras, função em Deno sem rede, Playwright em celular, 320 px e desktop. (2) Montar o site só com os arquivos do app, trocar `?v=dev` pelo SHA do commit e publicar no Pages. Sem teste verde, sem publicação. Depois do deploy, conferir o site no ar.
- **Offline:** `sw.js` guarda o site (cache com o SHA da versão) e o app guarda o último `/dados` no aparelho. Sem internet o app abre em leitura, com aviso; marcar e editar pedem internet, com mensagem clara. Versão nova mostra o aviso "Atualizar".
- **CSP (meta):** `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src https://<projeto>.supabase.co https://www.googleapis.com; manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'`. Sem CDN e sem estilo inline. O `https://www.googleapis.com` entrou em 20/11/2026 para salvar eventos direto no Google Agenda (API do Calendar, com o token do Google só na memória). A página `google-retorno.html`, para onde o Google devolve a pessoa, tem CSP própria e mais estrita: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'`.
- **Código compartilhado:** regras de data, filtros anti-moto e anti-curso e validações ficam em módulos JS puros, copiados por script para o site e para a função (como o `build.sh` do Radar ML), com um só conjunto de testes.

## 7. Dados (schema `eventos`)

Todas as tabelas com RLS ligado. Tabelas internas (`config`, `fontes`, `execucoes`, `descartados`) sem grants e sem políticas: só a função as lê.

| Tabela | Conteúdo |
|---|---|
| `catalogo` | `id` uuid; `slug` (texto único e estável); `nome`; `categoria` (evento, encontro, palestra); `tags` text[]; `edicao`; `destaque`; `data_inicio`, `data_fim` (date; fim ≥ início); `hora_inicio`, `hora_fim`, `obs_horario`; `fuso` (padrão America/Sao_Paulo); `pais` (padrão BR); `uf` (obrigatória no Brasil); `cidade`, `cidade_ibge`; `local_endereco`; `preco_texto`, `gratuito`; `link_oficial`, `link_ingresso` (https); `instagram` (sem @); `telefone`; `data_confirmada`, `confirmada_fonte`, `confirmada_em`; `fontes_divergem`; `situacao_manual` (cancelado, adiado, sem_data); `mes_costuma`, `monitorar_url` (lista de espera); `nota_catalogo`; `origem` (manual, coleta); `revisao_estado` (aprovado, para_revisar); `checado_em`; `dedupe_chave`; `seq` (sobe a cada mudança de data, local ou situação; vira o SEQUENCE do .ics); `criado_em`, `atualizado_em`, `arquivado_em`. Regras: `data_inicio` só pode faltar se `situacao_manual = 'sem_data'`; no Brasil `uf` é uma das 27; cidade pode ficar vazia ("a confirmar"). |
| `fontes_item` | `evento_id`, `rotulo` (oficial, ingresso, matéria, outra), `url`, `checado_em`. |
| `historico` | `evento_id`, `quando`, `campo`, `antes`, `depois`, `origem`, `fonte`. Base do aviso "data mudou". |
| `marcas` | Chave `(user_id, evento_id)`; `marca` (quero_ir, fui, descartei; pode ser vazia); `marcado_em`; `nota` (1 a 5); `nota_texto`; `anotacoes` (até 5.000 caracteres); `agenda_pedida_em`. |
| `checklist` | Chave `(user_id, evento_id, item)`; `item` (video, story, reel, destaque, tiktok, youtube); `feito`, `feito_em`, `link`. |
| `contatos` | `id`, `user_id`, `evento_id`, `nome`, `instagram`, `telefone`, `empresa_clube`, `anotacao`, `falar_de_novo_em`. |
| `admins` | `user_id`. O administrador é uma linha aqui, com o id dele achado no Auth e confirmado com ele. |
| Fase 2 | `fontes` (nome, url, última leitura boa, falhas seguidas, erro), `execucoes`, `descartados` (o que o filtro derrubou, por 30 dias), `avisos`, `avisos_lidos`, `config` (chaves do agendamento e do feed .ics). |

Limites por usuário: até 2.000 linhas em cada tabela pessoal, corpo de pedido até 100 KB, textos com tamanho máximo.

## 8. Regras de negócio (todas com teste)

1. **Datas:** guardadas e trocadas como texto `AAAA-MM-DD`; nunca `new Date('AAAA-MM-DD')` (vira UTC e mostra o dia anterior). "Hoje" é a data em America/Sao_Paulo. Exibição `dd/mm/aaaa`; faixas como "20 a 22/11/2026", "28/11 a 02/12/2026", "30/12/2026 a 02/01/2027". Dinheiro como "R$ 44,50".
2. **Status:** `cancelado`, `adiado` e `sem_data` vêm de `situacao_manual`. Os outros saem das datas: antes do início = futuro; do início ao fim (inclusive) = acontecendo; depois do fim = passou. Sem data de fim, vale a de início. Cancelado e adiado ficam visíveis na lista (selo vermelho e selo âmbar) até a data original passar; depois vão para o histórico. `sem_data` não aparece em Próximos nem no Calendário: fica em Mais, Em espera.
3. **Este fim de semana:** de sexta 00:00 a domingo 23:59. De segunda a quinta vale o próximo; de sexta a domingo vale o atual. **Próximos 30 dias:** de hoje até hoje mais 30. Os dois incluem evento que começou e ainda não acabou.
4. **Travas das marcas:** "Fui" só em evento que já começou; "Quero ir" só em evento que não passou; mensagem clara quando bloqueia.
5. **Minha região:** UF em PE, PB, AL, BA, CE, RN, SE, PI, ou evento com estrela. Um toque mostra o Brasil todo.
6. **Filtros de conteúdo (anti-moto e anti-curso):** texto sem acento, minúsculo, quebrado em palavras; só palavra inteira conta. "automotivo", "motor" e "motorsport" nunca são derrubados; "motofest" e "moto rock" sempre. "concurso de elegância", "percurso" e "recurso" nunca viram curso; "minicurso", "turma", "matrícula", "formação", "capacitação", "treinamento", "workshop" e "masterclass" viram. Na coleta, o item derrubado vai para "Descartados pelo filtro" por 30 dias. No cadastro manual, vira um aviso ("parece curso" ou "parece moto"), e quem decide é ele.
7. **Duplicados:** chave = nome normalizado + data de início + cidade. Igual vira o mesmo evento; parecido vai para "Para revisar".
8. **Selos de confiança:** "Confirmada pelo organizador" só com `data_confirmada`; o resto mostra "Não confirmada". `fontes_divergem` mostra "Datas divergem" e abre a nota. Item de fonte de terceiros nunca entra como confirmado.
9. **Distância:** linha reta (haversine) do ponto de partida (padrão Recife-PE, ajustável em Mais) até a cidade, mostrada como "~123 km em linha reta". Sem cidade, sem distância.
10. **Contagem regressiva:** "acontecendo agora", "hoje", "amanhã", "faltam N dias".
11. **Add à agenda (Fase 1, opção A):** abre em nova aba o link do Google Agenda já preenchido: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=…&details=…&location=…&ctz=America/Sao_Paulo`. Sem hora: dia inteiro (`AAAAMMDD/AAAAMMDD` com o fim somado de 1 dia). Com hora: `AAAAMMDDTHHMMSS/AAAAMMDDTHHMMSS`. Tudo codificado, com limite de tamanho. Grava `agenda_pedida_em`. No Android deve abrir o app Google Agenda; ele toca em "Salvar". Não é automático (ver a seção 12).
12. **Arquivo .ics:** por evento e "todos os que quero ir". `UID` fixo `<id>@radar-eventos`, `SEQUENCE` = `seq`, `DTSTAMP`, linhas de até 75 bytes, escape de vírgula, ponto e vírgula e quebra de linha, fim de linha CRLF. Dia inteiro: `DTEND` = fim mais 1. Com hora: `TZID=America/Sao_Paulo` com `VTIMEZONE`. Local, link e descrição. Alarme 1 dia antes às 09:00 (hora absoluta). Nome de arquivo sem acento.
13. **Backup:** JSON com número de versão. Importar mostra antes o que vai entrar (novos, iguais, em conflito) e não duplica.

## 9. Telas e visual

Mobile primeiro (320 e 390 px); no desktop, coluna central de até 980 px, como o Radar ML.

- **Login:** e-mail, senha, entrar, criar conta, esqueci a senha; mensagens em português para cada erro.
- **Próximos (início):** topo com o nome e o botão de filtros; chips que rolam dentro da própria faixa (nunca a página): categorias, Minha região ou Brasil, fim de semana, 30 dias, só os que quero ir; filtros avançados no botão do topo: estado, busca por nome ou cidade, só gratuitos, só confirmados, mostrar descartados (ocultos por padrão) e ver passados (histórico); lista agrupada em "Acontecendo agora", "Esta semana", "Este mês" e "Mais para frente".
- **Cartão:** bloco de data à esquerda (dia grande em Barlow Condensed, mês e dia da semana); à direita ícone e rótulo da categoria, nome, cidade-UF e distância, preço ou "Gratuito", selo de confiança, situação (acontecendo, cancelado, adiado) e os botões Quero ir, Fui, Descartei e Add à agenda.
- **Calendário:** mês em grade, domingo a sábado. Celular: pontos por categoria, e o toque abre a lista do dia. Desktop: barras com o nome atravessando os dias.
- **Meus:** Quero ir, Fui e Descartei, mais o painel (eventos que foi; posts pendentes = eventos "Fui" com algum item do checklist por fazer; contatos feitos) e o botão para baixar o .ics dos "Quero ir".
- **Mais:** Em espera, Fontes (Fase 2), Backup, Conta, versão.
- **Detalhe:** datas, horário, local, preço, selos, botões (site, Instagram, ligar, WhatsApp do contato, rotas no Google Maps e no Waze, agenda, compartilhar), marcas, checklist, contatos, notas e, para o administrador, histórico e edição.
- **Cadastro e edição (administrador):** formulário com validação rígida: fim ≥ início, UF e cidade válidas (lista do IBGE), link https, @ válido, telefone com DDD, aviso de duplicado e de "parece curso" ou "parece moto".
- **Estados:** carregando, vazio ("Nada com esses filtros" + limpar), erro de rede (dados salvos + "tentar de novo"), sessão vencida (volta ao login).

**Sistema visual:** `--bg #0d0d0d`, `--surface #161616`, `--line #2b2b2b`, `--text #f5f5f5`, `--muted #b3b3b3`, `--amarelo #FFC107` (texto sobre amarelo em #0d0d0d), verde para "Fui", cinza para "Descartei", vermelho para "Cancelado". Nada depende só de cor: sempre ícone e rótulo. Alvos de toque de 44 px ou mais, foco visível em amarelo, `lang="pt-BR"`, respeita "reduzir movimento". Fontes em `woff2` dentro do site (latin e latin-ext). Ícones em SVG, traço de 2 px, no estilo das capas dele.

## 10. Segurança e privacidade

- Nenhuma chave secreta no site: só a URL do projeto e a chave pública do Supabase.
- A função valida o token em todo pedido e valida a entrada com as mesmas regras do site. Todo texto vindo dos dados entra na tela por `textContent`. Links externos só `https:`, `tel:` e `https://wa.me/`, com `rel="noopener noreferrer"`.
- O Auth é do projeto inteiro e qualquer pessoa pode criar conta: por isso só o administrador edita o catálogo, os dados pessoais são do dono (`auth.uid()`) e há limite por usuário.
- Contatos de terceiros (nome, telefone, @) ficam só na conta dele, nunca em página pública, e entram no backup. Telefones de organizadores não vão para o repositório público: entram por SQL avulso ou pela tela.
- O repositório é público: sem segredos, sem dados pessoais; este documento também fica público.
- Depois do primeiro deploy ele adiciona a URL do site em Authentication → URL Configuration → Redirect URLs do Supabase; sem isso "esqueci a senha" e o e-mail de confirmação não voltam para o site certo. Eu o guio no painel.
- Leitor (Fase 2): respeita robots.txt, 1 pedido por segundo por site, no máximo 1 leitura por dia por página, identificação genérica, nunca contorna bloqueio, guarda só fatos e o link da fonte.

## 11. Qualidade e testes

**Camadas:** regras (`node --test`, com milhares de casos aleatórios de datas, filtros e .ics); função (Deno, banco falso, sem rede); ponta a ponta (Playwright em 390 px, 320 px e desktop, API falsa); prints de cada tela olhados antes de publicar; conferência do site no ar (versão carregada, console limpo, nenhum arquivo com status 400 ou mais, fontes carregadas, service worker registrado). Todo bug corrigido ganha um teste.

**Armadilhas com teste próprio (os "erros bestas")**
1. "automotivo", "motor", "motorsport" e "Motor Show" nunca derrubados; "motofest", "Moto Rock" e "moto clube" sempre.
2. "curso", "minicurso", "turma", "matrícula", "formação", "capacitação", "treinamento", "workshop" e "masterclass" derrubados; "concurso", "percurso" e "recurso" não.
3. 23:30 em Recife (02:30 UTC do dia seguinte) ainda é "hoje"; virada de mês e de ano; fevereiro de ano bissexto (2028).
4. Fim de semana: segunda a quinta pega o próximo, sexta a domingo pega o atual, evento que cruza a borda entra.
5. "Fui" em evento futuro e "Quero ir" em evento passado bloqueados.
6. Nomes com aspas, acento, `&`, `<` e emoji ficam seguros na tela, no .ics, no link do Google Agenda e no JSON.
7. 320 px: sem rolagem lateral (largura do conteúdo ≤ largura da janela), botões de 44 px ou mais, nada coberto por topo ou menu fixos.
8. Fontes carregam e não há pedido externo nem violação de CSP.
9. Offline: abre com os dados salvos; salvar sem internet mostra mensagem clara e não perde o que foi digitado.
10. Sessão vencida volta ao login sem perder a tela; resposta estranha da função vira mensagem clara.
11. Link do Google Agenda e arquivo .ics validados por leitura de volta (datas, dia inteiro, fuso, escape).
12. Nenhum curso, moto, caminhão ou ônibus nos dados iniciais (teste sobre o próprio cadastro).

## 12. Marcos, Fase 2 e Fase 3

| Marco | Entrega | Aceite |
|---|---|---|
| 1. Base | Repositório com testes e publicação; schema `eventos` com RLS; função com rota de saúde e `GET /dados`; dados iniciais; login com a conta dele; carimbo de versão; CSP; fontes; ícone; manifesto | Site no ar, console limpo, ele entra e vê os dados iniciais em lista simples |
| 2. Ver | Próximos, filtros, calendário, detalhe, lista de espera, selos, distância, contagem regressiva | Prints em 320, 390 e desktop aprovados; testes das armadilhas 1 a 8 |
| 3. Fazer | Cadastro manual e edição (administrador), marcas com travas, checklist, contatos, notas, painel, "Add à agenda" | Ele marca e posta de verdade no celular; botão testado no Chrome do Android dele |
| 4. Levar | .ics, backup e importação JSON, offline com service worker, polimento | Abre sem internet; backup volta sem duplicar |
| 5. Verificar | Prints finais, todos os testes, conferência do site no ar, README em português | Lista de aceite da seção 11 inteira marcada |

**Fase 2 (visão)**
- **Fontes:** Maxicar (calendário com ficha Data, Horário, Local, Contatos e Cidade), Colecionadores de Histórias (guia dos grandes encontros), Empetur (lista de turismo; precisa do filtro por palavras) e Sebrae-PE loja (só se o robots.txt couber e se sobrar algo que não seja curso). Sympla e Instagram são manuais. Um leitor por fonte, testado com cópias salvas das páginas.
- **Fila e avisos:** achados vão para "Para revisar"; mudança em evento confirmado só é proposta (antes e depois); avisos como definidos na seção 5, em "Novidades" (com bolinha) e em e-mail às 07:00, só quando há novidade, mais resumo no domingo às 18:00. O e-mail sai por tarefa agendada do Claude (como no Radar ML), criada só depois que ele aprovar um e-mail de exemplo.
- **Google Agenda:** **opção A**, entregue na Fase 1: abre o evento preenchido, 1 toque em "Salvar"; não se atualiza sozinho se a data mudar. **Opção B**, "automático de verdade": o app cria e atualiza o evento no Google Agenda dele, com os lembretes que definir (por exemplo 7 dias e 1 dia antes). Exige que ele crie um projeto no Google Cloud, ative a API do Google Agenda, configure a tela de consentimento e crie o acesso OAuth, e cadastre as chaves no painel do Supabase; o app fica "em produção, não verificado" (aviso do Google ao entrar) para o acesso não expirar em 7 dias. **Opção C**, descartada: tarefa agendada do Claude criando eventos pelo conector, porque atrasa (roda uma vez por dia) e gasta o limite do plano Pro.
- **Assinar agenda:** link secreto `.ics` que o Google Agenda atualiza sozinho quando uma data muda; pode ser trocado a qualquer hora.

**Fase 3:** Alemanha (Europe/Berlin e eventos de Stuttgart), Brasil todo, mapa, colar link para preencher o cadastro, página pública.

## 13. Dados iniciais

Conferidos em 20/11/2026. Item de fonte de terceiros entra com "confirmada: não".

| # | Nome | Categoria | Datas | Local | Confirmação e conferência de hoje |
|---|---|---|---|---|---|
| 1 | Recife Drift Show 2026 | Evento | 28 e 29/11/2026, 11h às 20h | Centro de Convenções de Pernambuco, Av. Prof. Andrade Bezerra s/n, Salgadinho, Olinda-PE; R$ 44,50 a R$ 596,00 | Confirmada: sim (página oficial, lida por ele). Não reconferi: o Sympla bloqueia leitura automática |
| 2 | ROTA 67 Festival, 10 anos | Evento | 28 e 29/11/2026 | Serra da Ibiapaba, Carnaubal-CE; @rota67alenda | Não confirmada. Maxicar confere datas, local e @. Formato a confirmar |
| 3 | Automec 2027 (destaque) | Evento | 20 a 24/04/2027 | São Paulo Expo, Rodovia dos Imigrantes, km 1,5, Água Funda, São Paulo-SP | **Confirmada: sim.** Site oficial (automecfeira.com.br) confere data e local; troquei o link do Neventum pelo oficial |
| 4 | XXI Encontro Pernambucano de Veículos Antigos | Encontro | 20 a 22/11/2026 | Hotel Portal de Gravatá, Gravatá-PE | Não confirmada; **datas divergem**: Maxicar diz 19 a 22. O site do clube (caape.com.br) não abre (o domínio não resolve), então o link oficial fica vazio. Telefone do organizador entra por SQL avulso. Status: acontecendo |
| 5 | 18º Encontro Nordestino de Fusca | Encontro | 20 a 22/11/2026 | Av. Santos Dumont, Aracaju-SE (Maxicar escreve "Drumond"); @antigosdofaroloficial | Não confirmada. Maxicar confere data, cidade e @; realização: Clube de Veículos Antigos de Sergipe (Antigos do Farol). Status: acontecendo |
| 6 | 6º Encontro Regional Gurgel Nordeste | Encontro | 20 a 22/11/2026 | Vila do Sítio, Pindoretama-CE; @gurgel_cabra_da_peste | Não confirmada. Maxicar confere. Status: acontecendo |
| 7 | Volksfriends | Encontro | 03 a 06/12/2026 | Pomerode-SC | Não confirmada. Não achei fonte atual; a 17ª edição foi em 5 a 8/12/2024, então início de dezembro é o padrão. Conferir com @volksfriends |
| 8 | EBAA, Encontro Brasileiro de Autos Antigos (destaque) | Encontro | 27 a 30/05/2027 | Águas de Lindóia-SP | Não confirmada. O site oficial veio quase vazio na leitura automática (provavelmente carrega por JavaScript): conferir no navegador |
| 9 | Congresso Brasileiro do Mecânico, 10ª edição | Palestra | sem data (em espera) | link omecanico.com.br/congressodomecanico | A 9ª foi em 31/10/2026, em São Paulo, gratuita |
| 10 | 2º Fórum Estadual Automotivo de Pernambuco | Palestra | sem data (em espera) | PE | O 1º foi em 19/11/2026, no Recife Expo Center, gratuito, Sebrae-PE |

**Fora, por serem curso:** SENAI Petrolina (Injeção Eletrônica) e Eletricidade Veicular (Minas Máquinas). **Fora, por não ser só de carro:** Movimenta Indústria PE 2026 (baterias e mobilidade elétrica na indústria), decisão dele em 20/11/2026. Com isso, Palestras começa só com os 2 itens em espera.

Os dados iniciais entram por uma migration de seed commitada, sem telefones; o telefone do organizador do item 4 entra por SQL avulso.

## 14. Riscos

| Risco | O que faço |
|---|---|
| Projeto Supabase compartilhado com Aporte+ e Radar ML | Schema isolado, migrations pequenas e mostradas antes, backup antes, nunca toco em `public` nem em `radar` |
| Limite de uso do plano Pro | Marcos pequenos, tudo no repositório, retomada do último marco |
| Leitores de página quebram quando o site muda | Testes com cópias salvas; falha vira "fonte não lida automaticamente", nunca dado errado |
| Dado de terceiro errado | Entra como "não confirmada"; mudança em evento confirmado só é proposta |
| Google Agenda automático exige configuração dele | Começo pela opção A; B só se ele quiser |
| Service worker deixar versão velha em cache | Cache com o SHA da versão, aviso "Atualizar", teste de atualização |
| Dados de município com coordenadas (licença) | Conferir a licença antes de usar; plano B: lista só de PE, vizinhos e capitais |
| Sites das fontes saem do ar (ex.: caape.com.br) | Cada fonte tem data da última checagem; link morto vira nota |
| Repositório público | Sem segredos nem dados pessoais; telefones fora do repositório |

## 15. Pontos que estavam em aberto (resolvidos em 20/11/2026: ele aprovou com os meus padrões)

1. **Repositório:** o `radar-eventos` não aparece no GitHub dele (404 na API pública; a lista pública tem só radar-ml, aporte-mais e diagcheck-pro). Ele criou como privado, com outro nome, ou ainda não criou? Se ainda não, posso criar `radar-eventos` público pelo `gh` depois do login?
2. **Add à agenda:** começo pela opção A (abre o Google Agenda preenchido, 1 toque em Salvar) e deixo a B (automático de verdade, com configuração no Google Cloud) para a Fase 2?
3. **Movimenta Indústria PE:** a pauta é baterias e mobilidade elétrica na indústria, não é só de carro. Mantenho (com a anotação) ou tiro?
4. **Ícones:** confirmo Encontros = pessoas, Palestras = microfone, Eventos = bandeira quadriculada?

**Resolução (20/11/2026):** (1) crio `radar-eventos` público pelo `gh` depois do login; (2) começo pela opção A; (3) Movimenta fica de fora; (4) ícones como li nos prints.

## 16. Decisões minhas desde as perguntas (se discordar, diga o número)

1. Caminhão e ônibus fora (por "só carros"); automobilismo e kart continuam fora (B5).
2. Anti-curso duro, igual ao anti-moto; workshop e masterclass também.
3. Função como única porta de acesso, com RLS valendo dentro dela.
4. Service worker para o modo offline.
5. Administrador definido por uma linha em `eventos.admins`, com o id confirmado com ele.
6. "Add à agenda" na Fase 1 como opção A, gravando `agenda_pedida_em` para a Fase 2.
7. Link oficial da Automec no lugar do Neventum.
8. Telefones de organizadores fora do repositório público.
9. Campo `fontes_divergem` e selo "Datas divergem".
10. Webmotors não usado como referência (captcha); só o padrão geral de portal de carros.
11. Cada evento tem um `slug` estável (dados iniciais repetíveis e links diretos futuros); o link do clube de Gravatá, que está fora do ar, não entra como link oficial.

## 17. Dependências externas (peço aprovação na hora de baixar)

`@supabase/supabase-js` (copiado para o site), `playwright` (o Chromium já está no PC), `@fontsource/barlow-condensed` e `@fontsource/inter` (woff2), Deno por `npx`, e o conjunto de municípios do IBGE com coordenadas (fonte e licença a conferir).

## 18. O que fica livre para quem construir

Nomes de arquivos e módulos, estrutura interna do CSS, detalhes finos de layout e de texto, implementação do calendário, ordem interna das tarefas de cada marco e escolha de bibliotecas de teste (padrão: `node:test`), desde que respeitem as seções 3, 6, 8 e 11.
