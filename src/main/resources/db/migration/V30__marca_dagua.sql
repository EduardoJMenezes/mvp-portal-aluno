-- Marca d'água nos materiais (pedido do Eduardo em 29/12/2026): o professor liga por material, e o
-- aluno recebe o PDF com o nome, o e-mail e parte do CPF dele em todas as páginas.
ALTER TABLE materials ADD COLUMN marca_dagua boolean NOT NULL DEFAULT false;

-- A cópia preparada: o mesmo PDF, com um espaço reservado que todas as páginas desenham. Os dados
-- do aluno entram nesse espaço na hora de servir e nunca são gravados. O original, em
-- materials.conteudo, não muda.
CREATE TABLE material_marcas (
    material_id integer PRIMARY KEY REFERENCES materials (id) ON DELETE CASCADE,
    conteudo bytea NOT NULL,
    tamanho integer NOT NULL,
    espaco_inicio integer NOT NULL,
    espaco_tamanho integer NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now()
);
-- Sem compressão, como em materials: o substring devolve a faixa sem ler o arquivo inteiro.
ALTER TABLE material_marcas ALTER COLUMN conteudo SET STORAGE EXTERNAL;

-- Com o que o material novo nasce. Uma linha só; sem ela, desligada.
CREATE TABLE material_padrao (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    marca_dagua boolean NOT NULL DEFAULT false,
    alterado_por_id integer REFERENCES users (id),
    alterado_em timestamptz NOT NULL DEFAULT now()
);
