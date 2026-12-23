# 0013. Rascunho de textos com o Gemini gratuito, com revisão humana

- Status: Aceita
- Data: 2026-12-23

## Contexto

Escrever resumo, texto alternativo e audiodescrição de cada cena é a parte mais demorada de criar um tour, e é a que mais fica por fazer. O projeto não pode pagar por IA agora e ainda não tem servidor.

## Decisão

- O editor chama a API do Gemini direto do navegador, com a chave de cada pessoa, guardada só no `localStorage` dela.
- A IA recebe quatro vistas comuns da foto, e não a 360° inteira: a imagem equirretangular é distorcida e não deixa claro o que está à frente, à direita, atrás e à esquerda.
- O nome do local é sempre da pessoa. A IA não sabe que lugar é aquele, e o editor não envia cenas com nome de arquivo de câmera.
- Antes de cada envio, a pessoa lê o que sai do computador e confirma a autorização do local.
- O texto entra como rascunho (`source: "ai"`, `reviewed: false`) e só preenche campos em branco. Quem aprova é uma pessoa, na fila de revisão. O índice de acessibilidade só conta textos revisados.

## Alternativas consideradas

- **Cloudflare Workers AI:** não usa as fotos para treinar modelos, mas exige uma função no servidor. É a opção a reavaliar para locais que não aceitem os termos do Gemini gratuito.
- **IA embutida no Chrome:** a foto não sairia do computador, mas exige máquina forte e não lista o português.
- **Uma chave do projeto no código:** qualquer visitante poderia copiá-la.

## Consequências

- Na versão gratuita, o Google pode usar o conteúdo enviado para melhorar os produtos, com leitura por pessoas ([termos](https://ai.google.dev/gemini-api/terms)). Fotos com pessoas reconhecíveis, telas ou áreas restritas não devem ser enviadas; o aviso ajuda, mas quem decide é quem edita.
- Os mesmos termos exigem o serviço pago para oferecer o recurso a usuários do Espaço Econômico Europeu, do Reino Unido e da Suíça.
- A documentação do Google desaconselha chaves no navegador em produção. Aqui a chave é da própria pessoa e não vai no código, mas um ataque de script no site poderia lê-la. Quando houver servidor, a chamada deve ir para ele: só `src/shared/gemini.js` muda.
- Modelos e cotas gratuitas mudam sem aviso. A lista de modelos está num lugar só.
