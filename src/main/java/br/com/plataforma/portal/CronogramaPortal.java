package br.com.plataforma.portal;

import br.com.plataforma.agenda.CronogramaServico;
import br.com.plataforma.agenda.CronogramaServico.Horario;
import br.com.plataforma.agenda.CronogramaServico.Quadro;
import br.com.plataforma.agenda.CronogramaServico.Semana;
import br.com.plataforma.catalogo.CatalogoServico;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.estrutura.EstruturaServico;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** O cronograma integrado na tela do professor: horário por turma e assunto por semana. */
@RestController
@RequestMapping("/api/admin/cronograma")
public class CronogramaPortal {

    private final CronogramaServico cronograma;
    private final CatalogoServico catalogo;
    private final EstruturaServico estrutura;

    public CronogramaPortal(CronogramaServico cronograma, CatalogoServico catalogo, EstruturaServico estrutura) {
        this.cronograma = cronograma;
        this.catalogo = catalogo;
        this.estrutura = estrutura;
    }

    @GetMapping
    public Quadro ver(@AuthenticationPrincipal Identidade ident) {
        return cronograma.ver(ident);
    }

    @PutMapping("/turmas/{turma}")
    public Quadro definirHorario(@AuthenticationPrincipal Identidade ident, @PathVariable String turma,
            @RequestBody Horario horario) {
        ident.exigirOperador();
        return cronograma.definirHorario(ident, catalogo.resolverTurma(turma), horario, true, Instant.now());
    }

    @DeleteMapping("/turmas/{turma}")
    public Quadro tirarHorario(@AuthenticationPrincipal Identidade ident, @PathVariable String turma) {
        ident.exigirOperador();
        return cronograma.tirarHorario(ident, catalogo.resolverTurma(turma), true, Instant.now());
    }

    public record SemanaIn(List<Integer> modulos, String titulo) {}

    @PutMapping("/semanas/{semana}")
    public Quadro definirSemana(@AuthenticationPrincipal Identidade ident, @PathVariable LocalDate semana,
            @RequestBody SemanaIn d) {
        ident.exigirOperador();
        var modulos = d.modulos() == null ? null : d.modulos().stream().map(id -> estrutura.modulo(id)
                .orElseThrow(() -> new NaoEncontrado("Módulo %d não existe.".formatted(id)))).toList();
        return cronograma.definirSemanas(ident, List.of(new Semana(semana, modulos, d.titulo())), true, Instant.now());
    }

    @DeleteMapping("/turmas/{turma}/ajustes/{semana}")
    public Quadro desfazerAjuste(@AuthenticationPrincipal Identidade ident, @PathVariable String turma,
            @PathVariable LocalDate semana) {
        ident.exigirOperador();
        return cronograma.desfazerAjuste(ident, catalogo.resolverTurma(turma), semana, true, Instant.now());
    }
}
