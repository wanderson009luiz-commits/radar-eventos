# Google Agenda no Radar de Eventos

O botão **Add à agenda** de cada evento com data (e que não esteja cancelado nem adiado) tem dois modos.

- **Google desligado** (`GOOGLE_CLIENT_ID` vazio em `js/config.js`): o botão é um link que abre o editor do Google Agenda já preenchido. A pessoa toca em Salvar. O link do Google não tem campo de lembrete, então o aviso depende da configuração de notificações do próprio Google Agenda.
- **Google ligado**: o botão salva o evento direto na agenda principal, em amarelo, com avisos de **3 dias** e de **1 dia** antes. Em evento de dia inteiro os avisos tocam às 9h; em evento de um dia com horário, tocam na hora do evento.

## Como funciona, com o Google ligado

1. **Primeiro toque, sem acesso.** O site manda a pessoa para a tela de autorização do Google (fluxo implícito, só com a permissão `https://www.googleapis.com/auth/calendar.events`). O evento tocado fica anotado por 10 minutos.
2. **Volta.** O Google devolve a pessoa para `google-retorno.html` com o token depois do `#`. Essa página confere o `state`, tira o token da barra de endereço e do histórico, deixa o resultado no `localStorage` por alguns segundos e volta para o app. Se o `state` não confere, o token nem é guardado.
3. **Retomada.** O app guarda o token **só na memória** (vale até 1 hora; some ao recarregar a página ou ao sair do app), apaga o resto do fluxo e salva o evento que a pessoa tinha tocado.
4. **Evento no Google.** Cada evento vira um evento do Google Agenda com id estável (`radar` mais 40 hexadecimais, tirados do slug e das datas), cor amarela (Banana) e os dois avisos. Tocar duas vezes não duplica: o Google responde 409 e o cartão diz "Já estava na sua agenda". Se a pessoa tinha apagado o evento, o app o reativa.
5. **Erros.** Qualquer problema aparece no próprio cartão, em português, com o link "Abrir no Google Agenda" como saída que sempre funciona.

Os próximos toques, com o token ainda válido, salvam direto, sem ir ao Google de novo. Se o Google recusar o token (401), o app renova o acesso uma vez; se recusar de novo, para com erro, sem laço.

## Segurança

- O **ID do cliente** é público por desenho (como a chave publishable do Supabase) e pode ficar no repositório. O **segredo do cliente** nunca entra no app nem no repositório: um teste em `tests/site-estatico.test.mjs` falha se aparecer `GOCSPX-` em qualquer arquivo.
- O token fica só na memória da página. Nada de token no endereço, no histórico, nem guardado depois do retorno.
- A CSP do `index.html` ganhou `https://www.googleapis.com` em `connect-src`. A página `google-retorno.html` tem CSP própria e mais estrita, sem rede.
- O app no Google Cloud fica em modo **Teste**: só as contas listadas como usuários de teste entram. O Google mostra "não verificou este app" e a pessoa avança em Avançado.
- O fluxo implícito ainda está documentado pelo Google para apps de navegador. O Google prefere o fluxo de código com PKCE, que precisaria de um servidor guardando o segredo do cliente. Se o Google desligar o fluxo implícito, é isso que entra no lugar.

## Ligar, passo a passo

1. Em console.cloud.google.com, com a conta do Google da agenda, crie o projeto **Radar de Eventos**.
2. **APIs e serviços**, **Biblioteca**: ative a **Google Calendar API**.
3. **Google Auth Platform**, **Começar**: nome do app Radar de Eventos, e-mails de suporte e de contato, público **Externo**.
4. **Público-alvo** (Audience), **Usuários de teste**: adicione o Gmail da agenda. Deixe em **Teste**.
5. **Acesso a dados** (Data Access): adicione o escopo `https://www.googleapis.com/auth/calendar.events`.
6. **Clientes** (Clients), **Criar cliente**: tipo **Aplicativo da Web**, nome Radar de Eventos, e em **URIs de redirecionamento autorizados** o endereço exato `https://wanderson009luiz-commits.github.io/radar-eventos/google-retorno.html`.
7. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`) e coloque em `GOOGLE_CLIENT_ID`, em `js/config.js`. Faça commit e push: a publicação roda os testes e sobe o site.

Para desligar, deixe `GOOGLE_CLIENT_ID = ''`: o botão volta a ser só o link do editor.

## Se algo der errado

| Mensagem no cartão | O que significa |
| --- | --- |
| Você não autorizou o Google Agenda. | A pessoa recusou na tela do Google. Basta tocar de novo. |
| Faltou marcar a permissão da agenda no Google. | O Google deixa desmarcar a permissão da agenda. Tocar de novo e deixar marcada. |
| A resposta do Google não confere. | O `state` não bateu, ou a resposta veio estranha. Tocar de novo. |
| O navegador bloqueou o armazenamento do site… | O navegador impede `localStorage` (modo restrito). Usar o link "Abrir no Google Agenda". |
| O Google não aceitou o acesso. | Dois 401 seguidos. Conferir se a conta é um usuário de teste do projeto. |
| A Google Calendar API está desligada no projeto do Google Cloud. | Passo 2 não foi feito (ou foi em outro projeto). |
| O Google recusou salvar nesta agenda. | 403 por permissão. Conferir o escopo do passo 5 e a conta. |
| O Google pediu para esperar. | Limite de uso (429). Esperar 1 minuto. |
| Sem conexão com o Google agora. | Sem internet ou o Google não respondeu em 15 segundos. |
| O Google não aceitou os dados deste evento. | 400: algum campo do evento é inválido. Avisar o desenvolvedor com o nome do evento. |

Erro `redirect_uri_mismatch` na tela do Google: o endereço do passo 6 não é exatamente o do site. Corrigir em **Clientes**.
