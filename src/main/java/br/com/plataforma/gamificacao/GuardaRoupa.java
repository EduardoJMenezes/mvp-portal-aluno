package br.com.plataforma.gamificacao;

import br.com.plataforma.comum.RegraDeNegocio;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * As peças do avatar do aluno na sala de estudo, e como cada uma se ganha. Decidido com o Eduardo
 * em 03/12/2026.
 *
 * <ul>
 *   <li>Toda semana cumprida da ofensiva libera uma peça nova (a trilha). Conta o total de
 *       semanas cumpridas, não a sequência: perder uma semana não toma nada de ninguém.
 *   <li>Cada peça tem duas edições, a mesma roupa com outro desenho:
 *       <b>Veterano</b>, para quem já está há muito tempo estudando (12 semanas cumpridas depois
 *       de ganhar a peça), e <b>Chama</b>, para quem fez a mais: um recorde de semanas
 *       seguidas (6, ou o número da semana da peça, o que for maior).
 *   <li>Pele, cabelo, cores e o rosto (olhos, boca, barba, brinco...) são livres desde o primeiro dia.
 * </ul>
 *
 * <p>O desenho de cada peça é do portal ({@code frontend/lib/avatar.ts}); aqui ficam as regras.
 */
public final class GuardaRoupa {

    private GuardaRoupa() {}

    public enum Lugar { ROUPA, ROSTO, CABECA, MESA }

    public enum Edicao { PADRAO, VETERANO, CHAMA }

    static final int SEMANAS_DO_VETERANO = 12;
    static final int RECORDE_MINIMO_DA_CHAMA = 6;

    public record Peca(String id, Lugar lugar, String nome, int semanas) {

        int semanasDoVeterano() {
            return semanas + SEMANAS_DO_VETERANO;
        }

        int recordeDaChama() {
            return Math.max(RECORDE_MINIMO_DA_CHAMA, semanas);
        }

        boolean liberada(Edicao edicao, int cumpridas, int recorde) {
            if (cumpridas < semanas) {
                return false;
            }
            return switch (edicao) {
                case PADRAO -> true;
                case VETERANO -> cumpridas >= semanasDoVeterano();
                case CHAMA -> recorde >= recordeDaChama();
            };
        }
    }

    /** A trilha, na ordem em que se ganha. Semana 0: de todo mundo desde o começo. */
    public static final List<Peca> PECAS = List.of(
            new Peca("camiseta", Lugar.ROUPA, "Camiseta", 0),
            new Peca("livro", Lugar.MESA, "Livro", 0),
            new Peca("jaleco", Lugar.ROUPA, "Jaleco", 1),
            new Peca("oculos-de-protecao", Lugar.ROSTO, "Óculos de proteção", 2),
            new Peca("bequer", Lugar.MESA, "Béquer borbulhando", 3),
            new Peca("moletom", Lugar.ROUPA, "Moletom", 4),
            new Peca("fone", Lugar.CABECA, "Fone de ouvido", 5),
            new Peca("planta", Lugar.MESA, "Plantinha", 6),
            new Peca("oculos-redondos", Lugar.ROSTO, "Óculos redondos", 7),
            new Peca("gorro", Lugar.CABECA, "Gorro", 8),
            new Peca("caneca", Lugar.MESA, "Caneca de café", 9),
            new Peca("jaqueta", Lugar.ROUPA, "Jaqueta", 10),
            new Peca("bone", Lugar.CABECA, "Boné", 12),
            new Peca("luminaria", Lugar.MESA, "Luminária", 14),
            new Peca("oculos-escuros", Lugar.ROSTO, "Óculos escuros", 15),
            new Peca("balao", Lugar.MESA, "Balão volumétrico", 18),
            new Peca("cartola", Lugar.CABECA, "Cartola de cientista", 20),
            new Peca("gato", Lugar.MESA, "Gato de estimação", 24),
            new Peca("capelo", Lugar.CABECA, "Capelo de formatura", 28));

    public static final Set<String> PELES = Set.of("p1", "p2", "p3", "p4", "p5", "p6");
    public static final Set<String> CABELOS = Set.of("curto", "longo", "cacheado", "coque", "raspado", "black", "trancas", "franja");
    public static final Set<String> CORES_DO_CABELO = Set.of("preto", "castanho", "ruivo", "loiro", "grisalho", "azul", "rosa", "verde");
    public static final Set<String> CORES_DA_CAMISETA = Set.of("lilas", "azul", "verde", "amarelo", "vermelho", "cinza", "preto", "rosa");

    // As partes do rosto. Todas podem ficar vazias: é o rosto de quem nunca mexeu nelas.
    public static final Set<String> OLHOS = Set.of("normal", "cilios", "gatinho", "brilhantes", "serenos", "sorrindo");
    public static final Set<String> CORES_DOS_OLHOS = Set.of("castanho", "preto", "mel", "verde", "azul", "cinza");
    public static final Set<String> SOBRANCELHAS = Set.of("grossa", "fina", "arqueada", "reta");
    public static final Set<String> BOCAS = Set.of("sorriso", "discreta", "cheia", "aberta", "seria");
    public static final Set<String> BATONS = Set.of("rosa", "vermelho", "vinho", "nude");
    public static final Set<String> BARBAS = Set.of("rala", "bigode", "cavanhaque", "cheia");
    public static final Set<String> MARCAS = Set.of("corada", "sardas", "pinta", "curativo");
    public static final Set<String> BRINCOS = Set.of("ponto", "argola", "pedra");

    /**
     * O avatar. Peça no formato {@code "jaleco"} ou {@code "jaleco:chama"}; {@code rosto} (os
     * óculos), {@code cabeca} e tudo de {@code olhos} em diante podem ficar vazios.
     */
    public record Visual(String pele, String cabelo, String corCabelo, String corCamiseta, String roupa,
            String rosto, String cabeca, String mesa, String olhos, String corOlhos, String sobrancelha,
            String boca, String batom, String barba, String marca, String brinco) {

        public static final Visual INICIAL = new Visual("p3", "curto", "castanho", "lilas", "camiseta", null, null, "livro",
                null, null, null, null, null, null, null, null);

        Map<Lugar, String> pecas() {
            var m = new java.util.EnumMap<Lugar, String>(Lugar.class);
            m.put(Lugar.ROUPA, roupa);
            m.put(Lugar.MESA, mesa);
            if (rosto != null && !rosto.isBlank()) {
                m.put(Lugar.ROSTO, rosto);
            }
            if (cabeca != null && !cabeca.isBlank()) {
                m.put(Lugar.CABECA, cabeca);
            }
            return m;
        }
    }

    public static Optional<Peca> peca(String id) {
        return PECAS.stream().filter(p -> p.id().equals(id)).findFirst();
    }

    /** Confere que o avatar só usa o que existe e o que o aluno já ganhou. */
    public static void validar(Visual v, int cumpridas, int recorde) {
        exigirUm("pele", v.pele(), PELES);
        exigirUm("cabelo", v.cabelo(), CABELOS);
        exigirUm("cor do cabelo", v.corCabelo(), CORES_DO_CABELO);
        exigirUm("cor da camiseta", v.corCamiseta(), CORES_DA_CAMISETA);
        aceitarUm("olhos", v.olhos(), OLHOS);
        aceitarUm("cor dos olhos", v.corOlhos(), CORES_DOS_OLHOS);
        aceitarUm("sobrancelha", v.sobrancelha(), SOBRANCELHAS);
        aceitarUm("boca", v.boca(), BOCAS);
        aceitarUm("batom", v.batom(), BATONS);
        aceitarUm("barba", v.barba(), BARBAS);
        aceitarUm("marca do rosto", v.marca(), MARCAS);
        aceitarUm("brinco", v.brinco(), BRINCOS);
        if (v.roupa() == null || v.mesa() == null) {
            throw new RegraDeNegocio("O avatar precisa de roupa e de um objeto na mesa.");
        }
        v.pecas().forEach((lugar, valor) -> {
            var partes = valor.split(":", 2);
            var peca = peca(partes[0]).filter(p -> p.lugar() == lugar).orElseThrow(() -> new RegraDeNegocio(
                    "'%s' não é peça de %s. Peças: %s.".formatted(partes[0], lugar.name().toLowerCase(),
                            String.join(", ", PECAS.stream().filter(p -> p.lugar() == lugar).map(Peca::id).toList()))));
            Edicao edicao;
            try {
                edicao = partes.length == 1 ? Edicao.PADRAO : Edicao.valueOf(partes[1].toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new RegraDeNegocio("Edição '%s' não existe: padrao, veterano ou chama.".formatted(partes[1]));
            }
            if (!peca.liberada(edicao, cumpridas, recorde)) {
                throw new RegraDeNegocio("'%s'%s ainda não foi liberada para você.".formatted(peca.nome(),
                        edicao == Edicao.PADRAO ? "" : " (edição " + edicao.name().toLowerCase() + ")"));
            }
        });
    }

    /** Como {@link #exigirUm}, mas vazio também vale. */
    private static void aceitarUm(String campo, String valor, Set<String> validos) {
        if (valor != null) {
            exigirUm(campo, valor, validos);
        }
    }

    private static void exigirUm(String campo, String valor, Set<String> validos) {
        if (valor == null || !validos.contains(valor)) {
            throw new RegraDeNegocio("Escolha de %s inválida: '%s'. Opções: %s."
                    .formatted(campo, valor, String.join(", ", validos.stream().sorted().toList())));
        }
    }
}
