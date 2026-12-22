-- O CPF do aluno (pedido pelo Eduardo em 21/12/2026): obrigatório em todo cadastro novo. Quem já
-- tinha conta fica sem até ser cadastrado de novo, importado ou entrar por um link.
ALTER TABLE users ADD COLUMN cpf varchar(11) CHECK (cpf ~ '^[0-9]{11}$');
-- Um CPF, uma conta: é o que pega a mesma pessoa com dois e-mails.
CREATE UNIQUE INDEX uq_users_cpf ON users (cpf) WHERE cpf IS NOT NULL;
