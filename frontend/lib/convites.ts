// Os dois links que a equipe manda ao aluno: o da turma (ele se cadastra) e o de acesso (é só dele,
// para criar a senha). O token é assinado pelo servidor (ConvitesServico).

export const linkDeCadastro = (token: string) => `${window.location.origin}/cadastro/?c=${token}`;
export const linkDeAcesso = (token: string) => `${window.location.origin}/cadastro/acesso/?c=${token}`;

export const mensagemDeAcesso = (nome: string, token: string) =>
  `Oi, ${nome.split(" ")[0]}! Seu acesso ao curso de Química está pronto. Crie sua senha por este link, que é só seu: ${linkDeAcesso(token)}`;
