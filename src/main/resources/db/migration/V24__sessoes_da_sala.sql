-- Sala de estudo v2 (decidida com o Eduardo em 12 e 13/12/2026): entrar na sala é começar uma
-- sessão de estudo, como um Pomodoro, com tempo, objetivo e lugar. O ranking soma as sessões.
--
-- O cronômetro é do servidor e corre pelo relógio: trocar de aba ou de app não para nada. Conta do
-- começo até o último sinal do aluno, limitado ao fim previsto; se ele some e volta, o buraco
-- conta. Só desistir encerra antes.
CREATE TABLE sala_sessoes (
    id            serial PRIMARY KEY,
    usuario_id    integer NOT NULL REFERENCES users(id),
    objetivo      varchar(60) NOT NULL,
    lugar         smallint NOT NULL,
    minutos       smallint NOT NULL,
    comecou_em    timestamptz NOT NULL,
    fim_previsto  timestamptz NOT NULL,
    ultimo_sinal  timestamptz NOT NULL,
    -- nulo: a sessão está aberta
    terminou_em   timestamptz,
    -- CONCLUIDA, DESISTIU ou CAIU (sumiu e não voltou); nulo enquanto aberta
    desfecho      varchar(12)
);
CREATE UNIQUE INDEX sala_sessoes_uma_aberta ON sala_sessoes (usuario_id) WHERE terminou_em IS NULL;
CREATE INDEX sala_sessoes_por_comeco ON sala_sessoes (comecou_em);
