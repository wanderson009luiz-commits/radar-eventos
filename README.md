# Radar de Eventos

Eventos, encontros e palestras **de carro**: onde, quando e quanto custa. Acompanha o que você quer ir, o que já foi e o que já postou. Só carros: sem curso, sem moto, sem caminhão nem ônibus.

**No ar:** https://wanderson009luiz-commits.github.io/radar-eventos/

**Estado:** Marco 1 (base) publicado e conferido no ar em 20/11/2026: login, lista dos 10 dados iniciais, função `eventos` no Supabase e testes (regras e navegador). O dono já entrou e viu a lista. Entregue antes do planejado, a pedido dele: o botão "Add à agenda" em cada evento com data. Falta registrar o dono como administrador (`eventos.admins`), o que só será necessário para cadastrar eventos à mão. Veja o [documento de design](docs/superpowers/specs/2026-11-20-radar-eventos-design.md) e o [plano do marco 1](docs/superpowers/plans/2026-11-20-radar-eventos-marco-1-base.md).

## Como funciona

- Site simples (JavaScript puro) publicado no GitHub Pages por GitHub Actions, só se os testes passarem.
- Banco no Supabase, schema `eventos`, sem acesso pela API pública. A função `eventos` é a única porta.
- Login por e-mail e senha. "Esqueci a senha" manda um link; ele abre o site na tela de senha nova. Link vencido ou já usado mostra um aviso.
- Coleta automática: todo dia às 6h (Recife), a função `eventos-coleta` lê o calendário do Colecionadores de Histórias dos 9 estados do Nordeste e grava o que é novo como "Não confirmada", só fatos e o link. Barra moto, curso, caminhão e ônibus. Só mexe no que ela mesma gravou. Para desligar: `select cron.unschedule('eventos-coleta');` no Supabase.
- Instagram e Facebook não são coletados automaticamente: a Meta proíbe e bloqueia. Cada cartão leva ao perfil do organizador.
- Busca ampla: o topo da lista tem "Buscar na internet" (assuntos prontos ou texto livre) e cada cartão tem "Procurar notícias". São só links para Google, Google Notícias, Facebook, Instagram e X; o site não copia nada de lá. Cada cartão também mostra de onde veio a informação ("Fonte").
- "Add à agenda": cada evento com data (e que não esteja cancelado nem adiado) tem um botão amarelo. Com o Google desligado ele abre o editor do Google Agenda já preenchido (o link do Google não aceita lembrete). Com o Google ligado (ID do cliente em `js/config.js`) ele salva direto na agenda, com avisos 3 dias e 1 dia antes. Evento sem confirmação leva "(data a confirmar)" no título. Como ligar, como funciona e o que cada erro significa: [docs/google-agenda.md](docs/google-agenda.md).
- Publicar: `git push` na `main`. O GitHub Actions roda os testes e só publica se todos passarem. O site publicado leva só os arquivos do app, com o carimbo de versão (os 7 primeiros caracteres do commit) no lugar de `?v=dev`.

## Testes

- `npm test`: regras, dados iniciais e função (sem rede).
- `npm run test:e2e`: navegador (Playwright) em celular, 320 px e desktop, com API falsa.
