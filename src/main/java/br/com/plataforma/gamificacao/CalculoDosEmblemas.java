package br.com.plataforma.gamificacao;

import br.com.plataforma.gamificacao.CatalogoDeEmblemas.Nivel;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Quais emblemas o aluno tem agora, sem banco. As regras estão em {@link CatalogoDeEmblemas}; quem
 * grava (e garante que emblema ganho não se perde) é o {@link EmblemasServico}.
 */
public final class CalculoDosEmblemas {

    private CalculoDosEmblemas() {}

    /** Uma linha do capítulo: questão (vale a resposta) ou vídeo/PDF (vale o concluído). */
    public record Linha(int id, boolean questao, Instant criadaEm) {}

    /**
     * Um módulo do aluno. {@code linhas}: o que fecha o capítulo. {@code prazo}: o fim do período
     * dele na agenda (nulo: fora da agenda).
     */
    public record Capitulo(int moduloId, String nome, List<Linha> linhas, Instant prazo) {}

    /** Quanto falta para o emblema do capítulo: o aluno vê o caminho, não a comparação. */
    public record Andamento(int moduloId, String nome, int feitas, int total, Nivel nivel) {}

    public record Resultado(Map<String, Nivel> emblemas, List<Andamento> capitulos) {}

    /**
     * {@code concluidas}: linha → quando o aluno a terminou. {@code acertos}: questão → se a
     * primeira resposta acertou. {@code cumpridas} e {@code recorde}: da ofensiva.
     */
    public static Resultado calcular(Collection<Capitulo> capitulos, Map<Integer, Instant> concluidas,
            Map<Integer, Boolean> acertos, int cumpridas, int recorde) {
        var emblemas = new LinkedHashMap<String, Nivel>();
        var andamentos = new java.util.ArrayList<Andamento>();
        var porCamada = new HashMap<String, java.util.List<Nivel>>();

        for (var c : capitulos) {
            if (c.linhas().isEmpty()) {
                continue;
            }
            var nivel = nivelDo(c, concluidas, acertos);
            var feitas = (int) c.linhas().stream().filter(l -> concluidas.containsKey(l.id())).count();
            andamentos.add(new Andamento(c.moduloId(), c.nome(), feitas, c.linhas().size(), nivel));
            if (nivel != null) {
                emblemas.put(CatalogoDeEmblemas.codigoDoModulo(c.moduloId()), nivel);
                CatalogoDeEmblemas.camadaDo(c.nome())
                        .ifPresent(k -> porCamada.computeIfAbsent(k.letra(), l -> new java.util.ArrayList<>()).add(nivel));
            }
        }

        for (var camada : CatalogoDeEmblemas.CAMADAS) {
            var niveis = porCamada.getOrDefault(camada.letra(), List.of());
            if (niveis.size() >= camada.capitulos()) {
                // O nível da camada é o do capítulo mais fraco.
                emblemas.put(camada.codigo(), niveis.stream().min(Enum::compareTo).orElseThrow());
            }
        }

        for (var marco : CatalogoDeEmblemas.MARCOS) {
            var alcancado = marco.seguidas() ? recorde >= marco.semanas() : cumpridas >= marco.semanas();
            if (alcancado) {
                emblemas.put(marco.codigo(), Nivel.UNICO);
            }
        }
        return new Resultado(emblemas, andamentos);
    }

    /** O nível do capítulo; nulo enquanto ele não fechou. */
    static Nivel nivelDo(Capitulo c, Map<Integer, Instant> concluidas, Map<Integer, Boolean> acertos) {
        var fechado = c.linhas().stream().allMatch(l -> concluidas.containsKey(l.id()));
        // No prazo: o que existia antes do prazo foi terminado até ele (o que chegou depois não conta).
        var noPrazo = c.prazo() == null
                ? fechado
                : c.linhas().stream()
                        .filter(l -> l.criadaEm().isBefore(c.prazo()))
                        .allMatch(l -> {
                            var quando = concluidas.get(l.id());
                            return quando != null && quando.isBefore(c.prazo());
                        })
                        && c.linhas().stream().anyMatch(l -> l.criadaEm().isBefore(c.prazo()));
        if (!noPrazo) {
            return fechado ? Nivel.BRONZE : null;
        }
        var questoes = c.linhas().stream().filter(Linha::questao).toList();
        if (questoes.isEmpty()) {
            return Nivel.PRATA;
        }
        var certas = questoes.stream().filter(q -> Boolean.TRUE.equals(acertos.get(q.id()))).count();
        return certas >= Math.ceil(questoes.size() * CatalogoDeEmblemas.ACERTO_DO_OURO) ? Nivel.OURO : Nivel.PRATA;
    }
}
