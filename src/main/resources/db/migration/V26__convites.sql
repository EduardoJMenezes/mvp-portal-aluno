-- Link de cadastro (pedido pelo Eduardo em 21/12/2026): em 2027 o pagamento é numa plataforma à
-- parte, e o aluno entra na turma por um link que o curso manda. O link não é guardado: ele é
-- assinado a partir do id (ConvitesServico), então o banco não devolve um link usável.
CREATE TABLE convites (
    id            serial PRIMARY KEY,
    turma_id      integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    -- nulos: sem prazo, sem limite de alunos
    expira_em     timestamptz,
    limite        integer CHECK (limite > 0),
    usos          integer NOT NULL DEFAULT 0,
    -- Link encerrado não volta: se vazou, cria-se outro.
    encerrado_em  timestamptz,
    criado_em     timestamptz NOT NULL DEFAULT now(),
    criado_por_id integer NOT NULL REFERENCES users(id)
);

-- Por qual link o aluno entrou: é o que deixa a equipe conferir com a lista de quem pagou.
ALTER TABLE enrollments ADD COLUMN convite_id integer REFERENCES convites(id) ON DELETE SET NULL;
CREATE INDEX enrollments_por_convite ON enrollments (convite_id) WHERE convite_id IS NOT NULL;
