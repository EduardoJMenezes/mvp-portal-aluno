-- Gamificação (etapa 5): emblemas, o avatar do aluno e a sala de estudo.

-- Emblema ganho não se perde: fica gravado na hora em que o aluno o conquista, e só sobe de
-- nível (bronze → prata → ouro). Conteúdo novo posto depois no capítulo não o tira de ninguém.
CREATE TABLE emblemas_do_aluno (
    id             serial PRIMARY KEY,
    usuario_id     integer NOT NULL REFERENCES users(id),
    codigo         varchar(40) NOT NULL,
    nivel          varchar(10) NOT NULL,
    conquistado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em  timestamptz NOT NULL DEFAULT now(),
    -- nulo: o aluno ainda não viu (a home comemora uma vez e marca)
    visto_em       timestamptz,
    UNIQUE (usuario_id, codigo)
);

-- A arte de cada emblema, que o professor sobe pelo portal (feita no ChatGPT, por exemplo).
-- Código: CAP-<id do módulo>, CAMADA-K, OFENSIVA-8. Sem arte, o portal desenha o emblema.
CREATE TABLE emblemas_arte (
    codigo        varchar(40) PRIMARY KEY,
    imagem        bytea NOT NULL,
    tipo          varchar(40) NOT NULL,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    por_id        integer NOT NULL REFERENCES users(id)
);
ALTER TABLE emblemas_arte ALTER COLUMN imagem SET STORAGE EXTERNAL;

-- O boneco do aluno na sala: as peças escolhidas e os emblemas que ele expõe na mesa.
CREATE TABLE avatares (
    usuario_id    integer PRIMARY KEY REFERENCES users(id),
    visual        jsonb NOT NULL DEFAULT '{}'::jsonb,
    vitrine       jsonb NOT NULL DEFAULT '[]'::jsonb,
    atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- O chat da sala. Nada se apaga: a mensagem removida pela equipe fica, com quem removeu.
CREATE TABLE sala_mensagens (
    id                serial PRIMARY KEY,
    autor_id          integer NOT NULL REFERENCES users(id),
    texto             varchar(280) NOT NULL,
    criado_em         timestamptz NOT NULL DEFAULT now(),
    -- escondida sozinha ao juntar denúncias; a equipe confirma ou devolve
    oculta_em         timestamptz,
    removido_em       timestamptz,
    removido_por_id   integer REFERENCES users(id)
);
CREATE INDEX sala_mensagens_recentes ON sala_mensagens (id DESC) WHERE removido_em IS NULL;

CREATE TABLE sala_reacoes (
    mensagem_id integer NOT NULL REFERENCES sala_mensagens(id),
    usuario_id  integer NOT NULL REFERENCES users(id),
    reacao      varchar(16) NOT NULL,
    criado_em   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (mensagem_id, usuario_id, reacao)
);

CREATE TABLE sala_denuncias (
    mensagem_id integer NOT NULL REFERENCES sala_mensagens(id),
    usuario_id  integer NOT NULL REFERENCES users(id),
    criado_em   timestamptz NOT NULL DEFAULT now(),
    resolvida_em timestamptz,
    PRIMARY KEY (mensagem_id, usuario_id)
);

-- Quem a equipe silenciou no chat. ate nulo: até a equipe liberar.
CREATE TABLE sala_silenciados (
    usuario_id integer PRIMARY KEY REFERENCES users(id),
    ate        timestamptz,
    motivo     varchar(200),
    por_id     integer NOT NULL REFERENCES users(id),
    criado_em  timestamptz NOT NULL DEFAULT now()
);
