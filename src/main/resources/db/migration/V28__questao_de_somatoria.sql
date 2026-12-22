-- Questão de somatória: os itens valem 01, 02, 04, 08… e a resposta é a soma dos corretos.
--
-- Cada item é uma linha de question_options, com a letra dando a posição (A = 01, B = 02, C = 04…);
-- por isso a letra vai até G, que é o item 64. O gabarito e a resposta do aluno são a soma, em
-- coluna própria: a questão tem uma letra ou uma soma, nunca as duas. Só existe em aula: a prova
-- (exam_answers) continua exigindo a letra.

ALTER TABLE questions
    ALTER COLUMN gabarito DROP NOT NULL,
    ADD COLUMN gabarito_soma integer,
    ADD CONSTRAINT ck_questions_letra_ou_soma CHECK ((gabarito IS NULL) <> (gabarito_soma IS NULL)),
    ADD CONSTRAINT ck_questions_gabarito_soma CHECK (gabarito_soma BETWEEN 1 AND 127);

ALTER TABLE question_options DROP CONSTRAINT ck_options_letra;
ALTER TABLE question_options
    ADD CONSTRAINT ck_options_letra CHECK (letra IN ('A', 'B', 'C', 'D', 'E', 'F', 'G'));

ALTER TABLE item_answers
    ALTER COLUMN alternativa_marcada DROP NOT NULL,
    ADD COLUMN soma_marcada integer,
    ADD CONSTRAINT ck_item_answers_letra_ou_soma CHECK ((alternativa_marcada IS NULL) <> (soma_marcada IS NULL)),
    ADD CONSTRAINT ck_item_answers_soma CHECK (soma_marcada BETWEEN 1 AND 127);
