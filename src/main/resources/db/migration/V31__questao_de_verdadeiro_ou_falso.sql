-- Questão de verdadeiro ou falso: o aluno julga cada item, e a resposta é a sequência ("FVVFF").
--
-- Cada item é uma linha de question_options, como na somatória, com a letra dando a posição (A = 1º,
-- B = 2º…). O gabarito e a resposta ficam em coluna própria, e não como soma: aqui "tudo falso" é
-- uma resposta, e o item deixado em branco não é o mesmo que falso. Também só existe em aula.

ALTER TABLE questions
    ADD COLUMN gabarito_vf varchar(7),
    DROP CONSTRAINT ck_questions_letra_ou_soma,
    ADD CONSTRAINT ck_questions_um_gabarito CHECK (num_nonnulls(gabarito, gabarito_soma, gabarito_vf) = 1),
    ADD CONSTRAINT ck_questions_gabarito_vf CHECK (gabarito_vf ~ '^[VF]{2,7}$');

ALTER TABLE item_answers
    ADD COLUMN vf_marcado varchar(7),
    DROP CONSTRAINT ck_item_answers_letra_ou_soma,
    ADD CONSTRAINT ck_item_answers_uma_resposta CHECK (num_nonnulls(alternativa_marcada, soma_marcada, vf_marcado) = 1),
    ADD CONSTRAINT ck_item_answers_vf CHECK (vf_marcado ~ '^[VF]{2,7}$');
