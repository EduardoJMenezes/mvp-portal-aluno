-- Os QR Codes da apostila (pedidos pelo Eduardo em 14/12/2026). O QR é impresso e não muda nunca
-- mais: por isso ele leva um código curto nosso (/q/K7P2X), não o id nem o nome do capítulo. O
-- código aponta para um capítulo inteiro ou para uma seção dele (Aulas, Materiais...). Renomear o
-- capítulo ou acrescentar coisa na seção não mexe no código; se um dia o capítulo for recriado ou
-- copiado de ano, basta apontar o mesmo código para o novo, e a apostila impressa continua valendo.
CREATE TABLE atalhos (
    codigo        varchar(8) PRIMARY KEY,
    modulo_id     integer NOT NULL REFERENCES modules(id),
    -- nulo: o capítulo inteiro
    submodulo_id  integer REFERENCES submodules(id),
    criado_em     timestamptz NOT NULL DEFAULT now(),
    criado_por_id integer REFERENCES users(id)
);
-- Um código por destino: gerar de novo devolve o mesmo, e o QR já impresso continua sendo o certo.
CREATE UNIQUE INDEX atalhos_um_por_destino ON atalhos (modulo_id, COALESCE(submodulo_id, 0));
