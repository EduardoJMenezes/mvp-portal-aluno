-- O cronograma integrado: o horário de cada turma e uma lista só de assuntos por semana.
--
-- Das duas coisas saem os eventos da agenda, um por turma e assunto (agenda_events.cronograma_id).
-- Quem libera conteúdo continua lendo só a agenda. A turma com horário tem o curso inteiro no
-- cronograma: módulo sem semana marcada fica escondido para ela.

CREATE TABLE class_timetables (
    turma_id integer PRIMARY KEY REFERENCES classes (id) ON DELETE CASCADE,
    dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 1 AND 7), -- 1 = segunda
    inicio time NOT NULL,
    fim time NOT NULL,
    primeira_aula date NOT NULL,
    ultima_aula date NOT NULL,
    recebe_videoaula boolean NOT NULL DEFAULT true,
    alterado_por_id integer REFERENCES users (id),
    alterado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_class_timetables_horas CHECK (fim > inicio),
    CONSTRAINT ck_class_timetables_datas CHECK (ultima_aula >= primeira_aula)
);

CREATE TABLE schedule_weeks (
    id serial PRIMARY KEY,
    semana date NOT NULL CHECK (extract(isodow FROM semana) = 1),
    ordem integer NOT NULL,
    modulo_id integer REFERENCES modules (id),
    titulo varchar(200),
    alterado_por_id integer REFERENCES users (id),
    alterado_em timestamptz NOT NULL DEFAULT now(),
    removido_em timestamptz,
    CONSTRAINT ck_schedule_weeks_conteudo CHECK ((modulo_id IS NULL) <> (titulo IS NULL))
);
CREATE UNIQUE INDEX uq_schedule_weeks_modulo ON schedule_weeks (semana, modulo_id)
    WHERE removido_em IS NULL AND modulo_id IS NOT NULL;

-- ajustado: a turma saiu do cronograma naquela semana (outro horário, ou sem aula). O recálculo
-- não mexe nele.
ALTER TABLE agenda_events
    ADD COLUMN cronograma_id integer REFERENCES schedule_weeks (id),
    ADD COLUMN cronograma_turma_id integer REFERENCES classes (id) ON DELETE CASCADE,
    ADD COLUMN ajustado boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT ck_agenda_events_cronograma CHECK ((cronograma_id IS NULL) = (cronograma_turma_id IS NULL));
CREATE UNIQUE INDEX uq_agenda_events_cronograma ON agenda_events (cronograma_id, cronograma_turma_id);
