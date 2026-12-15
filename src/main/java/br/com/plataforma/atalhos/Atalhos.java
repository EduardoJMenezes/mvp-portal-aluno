package br.com.plataforma.atalhos;

import br.com.plataforma.comum.NaoEncontrado;
import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Os códigos curtos dos QR Codes da apostila: {@code /q/K7P2X} leva a um capítulo ou a uma seção.
 *
 * <p>O QR é impresso, então o código não pode depender de nada que muda: nem do nome, nem do id do
 * capítulo. Ele mora nesta tabela e aponta para o destino; gerar de novo para o mesmo destino
 * devolve o mesmo código. O alfabeto deixa de fora o que se confunde no papel (0/O, 1/I/L), e quem
 * digita em minúscula também chega.
 */
@Component
public class Atalhos {

    static final String ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static final int TAMANHO = 5;

    private final JdbcTemplate jdbc;
    private final SecureRandom sorteio = new SecureRandom();

    public Atalhos(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** O código do capítulo ({@code secao} nula) ou de uma seção dele; cria na primeira vez. */
    public String codigoPara(int modulo, Integer secao, int operador) {
        conferirDestino(modulo, secao);
        var existente = buscar(modulo, secao);
        if (existente.isPresent()) return existente.get();
        for (var tentativa = 0; tentativa < 10; tentativa++) {
            var codigo = sortear();
            try {
                jdbc.update("INSERT INTO atalhos (codigo, modulo_id, submodulo_id, criado_por_id) VALUES (?, ?, ?, ?)",
                        codigo, modulo, secao, operador);
                return codigo;
            } catch (DuplicateKeyException e) {
                // Ou o código sorteado já existe (sorteia outro), ou outro pedido criou o deste
                // destino ao mesmo tempo (fica com o dele).
                var criadoAgora = buscar(modulo, secao);
                if (criadoAgora.isPresent()) return criadoAgora.get();
            }
        }
        throw new IllegalStateException("Não consegui sortear um código livre para o QR.");
    }

    /**
     * Para onde o código leva, como caminho do portal. Seção removida cai no capítulo; capítulo
     * removido, ou código que não existe, não leva a lugar nenhum.
     */
    public Optional<String> destino(String codigo) {
        List<String> caminhos = jdbc.query("""
                SELECT a.modulo_id, s.id AS secao
                  FROM atalhos a
                  JOIN modules m ON m.id = a.modulo_id AND m.removido_em IS NULL
                  LEFT JOIN submodules s ON s.id = a.submodulo_id AND s.removido_em IS NULL
                 WHERE a.codigo = ?""",
                (linha, i) -> {
                    var modulo = linha.getInt("modulo_id");
                    var secao = (Integer) linha.getObject("secao");
                    return secao == null
                            ? "/curso/capitulo/?modulo=" + modulo
                            : "/curso/aula/?modulo=" + modulo + "&secao=" + secao;
                },
                codigo.trim().toUpperCase(Locale.ROOT));
        return caminhos.stream().findFirst();
    }

    private Optional<String> buscar(int modulo, Integer secao) {
        return jdbc.queryForList("SELECT codigo FROM atalhos WHERE modulo_id = ? AND COALESCE(submodulo_id, 0) = ?",
                String.class, modulo, secao == null ? 0 : secao).stream().findFirst();
    }

    private void conferirDestino(int modulo, Integer secao) {
        var capitulo = jdbc.queryForList("SELECT nome FROM modules WHERE id = ? AND removido_em IS NULL", String.class, modulo);
        if (capitulo.isEmpty()) throw new NaoEncontrado("Capítulo " + modulo + " não existe.");
        if (secao == null) return;
        var daSecao = jdbc.queryForList("SELECT nome FROM submodules WHERE id = ? AND modulo_id = ? AND removido_em IS NULL",
                String.class, secao, modulo);
        if (daSecao.isEmpty()) {
            var secoes = jdbc.queryForList("SELECT nome FROM submodules WHERE modulo_id = ? AND removido_em IS NULL ORDER BY ordem",
                    String.class, modulo);
            throw new NaoEncontrado("Essa seção não é de " + capitulo.get(0) + ". Seções dele: " + String.join(", ", secoes) + ".");
        }
    }

    private String sortear() {
        var codigo = new StringBuilder(TAMANHO);
        for (var i = 0; i < TAMANHO; i++) codigo.append(ALFABETO.charAt(sorteio.nextInt(ALFABETO.length())));
        return codigo.toString();
    }
}
