# Radar de Eventos

Eventos, encontros e palestras **de carro**: onde, quando e quanto custa. Acompanha o que você quer ir, o que já foi e o que já postou. Só carros: sem curso, sem moto, sem caminhão nem ônibus.

**No ar:** https://wanderson009luiz-commits.github.io/radar-eventos/

**Estado:** Marco 1 (base) publicado e conferido no ar em 20/11/2026: login, lista dos 10 dados iniciais, função `eventos` no Supabase e testes (regras e navegador). Falta o primeiro login do dono no site e o registro dele como administrador (`eventos.admins`). Veja o [documento de design](docs/superpowers/specs/2026-11-20-radar-eventos-design.md) e o [plano do marco 1](docs/superpowers/plans/2026-11-20-radar-eventos-marco-1-base.md).

## Como funciona

- Site simples (JavaScript puro) publicado no GitHub Pages por GitHub Actions, só se os testes passarem.
- Banco no Supabase, schema `eventos`, sem acesso pela API pública. A função `eventos` é a única porta.
- Login por e-mail e senha.
- Publicar: `git push` na `main`. O GitHub Actions roda os testes e só publica se todos passarem. O site publicado leva só os arquivos do app, com o carimbo de versão (os 7 primeiros caracteres do commit) no lugar de `?v=dev`.

## Testes

- `npm test`: regras, dados iniciais e função (sem rede).
- `npm run test:e2e`: navegador (Playwright) em celular, 320 px e desktop, com API falsa.
