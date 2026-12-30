package br.com.plataforma.comandos;

import br.com.plataforma.agenda.CronogramaServico;
import br.com.plataforma.agenda.CronogramaServico.Horario;
import br.com.plataforma.agenda.CronogramaServico.Quadro;
import br.com.plataforma.agenda.CronogramaServico.Semana;
import br.com.plataforma.catalogo.CatalogoServico;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.estrutura.EstruturaServico;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * O cronograma integrado pelo chat. Tudo que grava começa como simulação: sem {@code gravar}, a
 * resposta é o quadro de como ficaria, e nada muda.
 */
@RestController
@RequestMapping("/comandos")
public class CronogramaComandos {

    private static final List<String> DIAS = List.of("seg", "ter", "qua", "qui", "sex", "sab", "dom");

    private final CronogramaServico cronograma;
    private final CatalogoServico catalogo;
    private final EstruturaServico estrutura;

    public CronogramaComandos(CronogramaServico cronograma, CatalogoServico catalogo, EstruturaServico estrutura) {
        this.cronograma = cronograma;
        this.catalogo = catalogo;
        this.estrutura = estrutura;
    }

    @PostMapping("/ver_cronograma")
    public Quadro ver(@AuthenticationPrincipal Identidade ident) {
        return cronograma.ver(ident);
    }

    public record HorarioDaTurma(
            @NotBlank(message = "é obrigatória: o nome da turma") String turma,
            String dia, String inicio, String fim, String primeiraAula, String ultimaAula,
            Boolean recebeVideoaula, Boolean tirar, Boolean gravar) {}

    @PostMapping("/definir_horario_da_turma")
    public Quadro definirHorario(@AuthenticationPrincipal Identidade ident, @Valid @RequestBody HorarioDaTurma p) {
        var turma = catalogo.resolverTurma(p.turma());
        var gravar = Boolean.TRUE.equals(p.gravar());
        if (Boolean.TRUE.equals(p.tirar())) {
            return cronograma.tirarHorario(ident, turma, gravar, Instant.now());
        }
        // Presencial ou online muda o que o aluno recebe: não se adivinha.
        if (p.recebeVideoaula() == null) {
            throw new RegraDeNegocio("Diga se %s recebe a videoaula: sim para a turma online, não para a presencial."
                    .formatted(turma.getNome()));
        }
        return cronograma.definirHorario(ident, turma, new Horario(dia(p.dia()),
                ler(p.inicio(), LocalTime::parse, "a hora como '09:00'"), ler(p.fim(), LocalTime::parse, "a hora como '11:30'"),
                data(p.primeiraAula()), data(p.ultimaAula()), p.recebeVideoaula()), gravar, Instant.now());
    }

    public record SemanaPedida(String semana, List<String> modulos, String titulo) {}

    public record DefinirCronograma(
            @NotEmpty(message = "é obrigatória: a lista de semanas") List<SemanaPedida> semanas, Boolean gravar) {}

    @PostMapping("/definir_cronograma")
    public Quadro definir(@AuthenticationPrincipal Identidade ident, @Valid @RequestBody DefinirCronograma p) {
        var semanas = p.semanas().stream().map(s -> new Semana(data(s.semana()), s.modulos() == null ? null
                : s.modulos().stream().map(m -> estrutura.resolverModulo(null, m)).toList(), s.titulo())).toList();
        return cronograma.definirSemanas(ident, semanas, Boolean.TRUE.equals(p.gravar()), Instant.now());
    }

    public record DesfazerAjuste(
            @NotBlank(message = "é obrigatória: o nome da turma") String turma,
            @NotBlank(message = "é obrigatória: um dia da semana do ajuste") String semana, Boolean gravar) {}

    @PostMapping("/desfazer_ajuste_da_turma")
    public Quadro desfazer(@AuthenticationPrincipal Identidade ident, @Valid @RequestBody DesfazerAjuste p) {
        return cronograma.desfazerAjuste(ident, catalogo.resolverTurma(p.turma()), data(p.semana()),
                Boolean.TRUE.equals(p.gravar()), Instant.now());
    }

    private static Integer dia(String texto) {
        var limpo = texto == null ? "" : texto.strip().toLowerCase(Locale.ROOT).replace('á', 'a');
        var i = limpo.length() < 3 ? -1 : DIAS.indexOf(limpo.substring(0, 3));
        if (i < 0) {
            throw new RegraDeNegocio("Diga o dia da aula por extenso: segunda, terça, quarta, quinta, sexta, sábado ou domingo.");
        }
        return i + 1;
    }

    private static LocalDate data(String texto) {
        return ler(texto, LocalDate::parse, "a data como '2027-01-25'");
    }

    private static <T> T ler(String texto, Function<String, T> leitor, String exemplo) {
        try {
            return texto == null || texto.isBlank() ? null : leitor.apply(texto.strip());
        } catch (DateTimeParseException e) {
            throw new RegraDeNegocio("Não entendi '%s': escreva %s.".formatted(texto, exemplo));
        }
    }
}
