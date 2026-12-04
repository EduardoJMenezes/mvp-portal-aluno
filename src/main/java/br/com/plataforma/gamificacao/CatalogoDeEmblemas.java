package br.com.plataforma.gamificacao;

import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Os emblemas que existem e como cada um se ganha. Decidido com o Eduardo em 03/12/2026.
 *
 * <ul>
 *   <li><b>Capítulo</b> ({@code CAP-<id do módulo>}): fechou tudo o que conta para a ofensiva no
 *       módulo (sem nada marcado, todas as linhas publicadas). Três níveis, o mesmo emblema com
 *       outra moldura: <b>bronze</b> fechou depois do prazo da agenda; <b>prata</b> fechou no
 *       prazo (sem o capítulo na agenda, fechar já é prata); <b>ouro</b> fechou no prazo e
 *       acertou pelo menos 80% das questões na primeira resposta.
 *   <li><b>Camada</b> ({@code CAMADA-K}): fechou todos os capítulos da camada. O nível é o menor
 *       dos capítulos: camada de ouro é todo capítulo de ouro.
 *   <li><b>Ofensiva</b> ({@code OFENSIVA-n}): a primeira semana cumprida e os marcos de semanas
 *       seguidas (recorde), com nomes de reação química.
 * </ul>
 *
 * <p>O capítulo é o módulo, não o código "K01": o K01 de 2026 (Dispersões) e o de 2027 (O átomo)
 * são emblemas diferentes. A camada sai da letra do código no nome do módulo.
 */
public final class CatalogoDeEmblemas {

    private CatalogoDeEmblemas() {}

    public enum Tipo { CAPITULO, CAMADA, OFENSIVA }

    /** O nível só sobe. {@code UNICO}: emblema sem níveis (os da ofensiva). */
    public enum Nivel {
        BRONZE, PRATA, OURO, UNICO;

        boolean acimaDe(Nivel outro) {
            return outro == null || ordinal() > outro.ordinal();
        }
    }

    /** O acerto mínimo nas questões do capítulo para o ouro. */
    static final double ACERTO_DO_OURO = 0.8;

    /**
     * Uma camada do Extensivo 2027 e quantos capítulos ela tem. O número evita dar a camada a quem
     * fechou o K01 quando o K02 ainda nem foi cadastrado.
     */
    public record Camada(String letra, String nome, String conteudo, int capitulos) {
        public String codigo() {
            return "CAMADA-" + letra;
        }
    }

    /** A estrutura do sumário de 2027 (versão de 29/11/2026). A camada Q é revisão: sem emblema. */
    public static final List<Camada> CAMADAS = List.of(
            new Camada("K", "Selo do Átomo", "Do átomo às ligações e à química orgânica", 5),
            new Camada("L", "Selo do Mol", "Misturas, cálculos químicos, estequiometria e redox", 4),
            new Camada("M", "Selo das Funções", "Funções inorgânicas e orgânicas, eletroquímica e radioatividade", 4),
            new Camada("N", "Selo da Energia", "Dispersões, coligativas, termoquímica e cinética", 5),
            new Camada("O", "Selo do Equilíbrio", "Equilíbrio molecular e iônico, isomeria", 3),
            new Camada("P", "Selo dos Polímeros", "Reações orgânicas, polímeros e macromoléculas", 3));

    /** Um marco da ofensiva. {@code recorde}: semanas seguidas; o primeiro conta semanas cumpridas. */
    public record Marco(int semanas, String nome, String descricao, boolean seguidas) {
        public String codigo() {
            return "OFENSIVA-" + semanas;
        }
    }

    public static final List<Marco> MARCOS = List.of(
            new Marco(1, "Primeira reação", "Cumpriu a primeira semana da ofensiva.", false),
            new Marco(4, "Faísca", "4 semanas seguidas cumpridas.", true),
            new Marco(8, "Combustão", "8 semanas seguidas cumpridas.", true),
            new Marco(16, "Chama azul", "16 semanas seguidas: a combustão completa.", true),
            new Marco(32, "Plasma", "32 semanas seguidas: o quarto estado da matéria.", true));

    private static final Pattern CODIGO = Pattern.compile("^\\s*([A-Za-z])(\\d{2})\\b");

    /** "K01 - O átomo" → "K01". Módulo sem código no nome não tem camada. */
    public static Optional<String> codigoDoCapitulo(String nomeDoModulo) {
        if (nomeDoModulo == null) {
            return Optional.empty();
        }
        var m = CODIGO.matcher(nomeDoModulo);
        return m.find() ? Optional.of(m.group(1).toUpperCase() + m.group(2)) : Optional.empty();
    }

    public static Optional<Camada> camadaDo(String nomeDoModulo) {
        return codigoDoCapitulo(nomeDoModulo)
                .flatMap(c -> CAMADAS.stream().filter(k -> k.letra().equals(c.substring(0, 1))).findFirst());
    }

    public static String codigoDoModulo(int moduloId) {
        return "CAP-" + moduloId;
    }

    /** Os códigos válidos para arte: capítulo de qualquer módulo, camada e marco que existem. */
    public static boolean codigoValido(String codigo) {
        if (codigo == null) {
            return false;
        }
        return codigo.matches("CAP-\\d{1,9}")
                || CAMADAS.stream().anyMatch(c -> c.codigo().equals(codigo))
                || MARCOS.stream().anyMatch(m -> m.codigo().equals(codigo));
    }
}
