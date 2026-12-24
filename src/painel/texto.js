export const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Tamanho em MB ou GB, do jeito que se escreve aqui. */
export function tamanho(bytes) {
  const mb = bytes / 1024 ** 2;
  const [n, un] = mb >= 1024 ? [mb / 1024, 'GB'] : [mb, 'MB'];
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${un}`;
}

const ACOES = {
  'tour:criar': 'Criou o tour',
  'tour:publicar': 'Publicou',
  'tour:pedir-aprovacao': 'Pediu aprovação',
  'tour:aprovar': 'Aprovou',
  'tour:devolver': 'Devolveu',
  'tour:retirar': 'Tirou do ar o próprio tour',
  'tour:suspender': 'Tirou do ar',
  'tour:reativar': 'Liberou a publicação',
  'tour:mudar-dono': 'Mudou o dono',
  'tour:restaurar': 'Voltou a uma versão antiga',
  'tour:excluir': 'Excluiu o tour',
  'pessoa:criar': 'Cadastrou',
  'pessoa:bloquear': 'Bloqueou',
  'pessoa:desbloquear': 'Liberou o acesso',
  'pessoa:excluir': 'Excluiu o cadastro',
  'termo:aceitar': 'Aceitou os termos',
  'conta:excluir': 'Excluiu a própria conta',
  'midia:enviar': 'Enviou arquivo',
  'repositorio:retirar': 'Pediu para tirar do ar',
  'github:put': 'Gravou no GitHub',
  'github:post': 'Abriu no GitHub',
};
export const nomeDaAcao = (a) => ACOES[a] ?? a;
