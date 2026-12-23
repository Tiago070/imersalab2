# 0016. Termo no primeiro acesso, exclusão pela própria pessoa e limites de uso

- Status: Aceita
- Data: 2026-12-23

## Contexto

Com outras pessoas criando tours, o ImersaLab passa a guardar dados pessoais e fotos de terceiros. A LGPD pede finalidade, prazo e um jeito de sair. E o serviço precisa continuar gratuito: o R2 cobra acima de 10 GB.

## Decisão

- O servidor só libera o painel depois do aceite da versão atual do termo. Ver, baixar e apagar os próprios dados funciona mesmo sem aceitar.
- Guardar o mínimo: nome, e-mail, data do aceite, registro de ações (12 meses) e contagem diária da IA (30 dias). O registro usa um código, então excluir a pessoa o deixa sem nome nem e-mail.
- A pessoa exclui a própria conta em Minha conta. Os tours dela saem do ar e são apagados na hora.
- Limites por pessoa e no total, conferidos no mesmo comando que reserva o espaço, para que envios simultâneos não passem.
- A chave do Gemini fica no servidor, que monta o pedido. Quem edita não consegue usá-la para outra coisa.
- Um arquivo guardado nunca é trocado por outro com o mesmo nome. Assim, a foto aprovada é a que vai ao ar.

## Consequências

- Excluir a conta apaga também tours feitos para uma instituição. A página avisa para antes passá-los a outra pessoa.
- Todas as pessoas dividem a cota gratuita diária do Gemini.
- Os `tour.json` guardados (até 10 versões) não contam no limite por pessoa. A diferença entre 8 GB e 10 GB cobre isso com folga no uso esperado.
- Os textos foram escritos a partir da lei e das práticas do projeto, mas não passaram por advogado. Precisam dessa revisão antes de o editor ser divulgado.
