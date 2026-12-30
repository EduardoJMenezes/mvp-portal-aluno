package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.agenda.CronogramaServico;
import br.com.plataforma.comum.Relogio;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** O cronograma integrado: horário por turma, um assunto por semana para todas. */
class CronogramaTest extends BaseDoPortal {

    private static final LocalDate ESTA = CronogramaServico.segundaDe(LocalDate.now(Relogio.BRASILIA));

    private int alunoPresencial;
    private int k01;
    private int k02;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        alunoPresencial = criarUsuario("Carla", "carla@teste.invalid", SENHA, "ALUNO", false);
        matricular(alunoPresencial, 11);
        k01 = capitulo("K01");
        k02 = capitulo("K02");
    }

    /** Um capítulo com uma videoaula e uma questão, que só a turma online recebe por enquanto. */
    private int capitulo(String nome) throws Exception {
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "%s", "submodulos": ["Aulas", "Questões"],
                 "ofensiva": ["Aulas", "Questões"]}""".formatted(nome)).andExpect(status().isOk());
        var modulo = idDo("modules", nome);
        var aulas = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Aulas' AND modulo_id = ?", Integer.class, modulo);
        var questoes = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Questões' AND modulo_id = ?", Integer.class, modulo);
        criarItem(aulas, criarVideo(nome, nome), "Aula " + nome, 1, "PUBLICADO");
        jdbc.update("INSERT INTO items (submodulo_id, questao_id, nome, ordem, status) VALUES (?, ?, ?, 1, 'PUBLICADO')",
                questoes, criarQuestao("Q " + nome, "A", "FACIL", "PUBLICADO"), "Questão " + nome);
        return modulo;
    }

    private void horario(String turma, int dia, boolean video) throws Exception {
        put("/api/admin/cronograma/turmas/" + turma, """
                {"dia": %d, "inicio": "00:00", "fim": "02:30", "primeira_aula": "%s", "ultima_aula": "%s",
                 "recebe_videoaula": %s}""".formatted(dia, ESTA.minusWeeks(10), ESTA.plusWeeks(40), video), ADMIN)
                .andExpect(status().isOk());
    }

    private void semana(LocalDate semana, int... modulos) throws Exception {
        put("/api/admin/cronograma/semanas/" + semana, "{\"modulos\": %s}".formatted(java.util.Arrays.toString(modulos)), ADMIN)
                .andExpect(status().isOk());
    }

    private void duasTurmas() throws Exception {
        horario("Extensivo 2027", 1, true);
        horario("Intensivo 2027", 1, false);
    }

    private List<String> linhasQueVe(int aluno) throws Exception {
        return JsonPath.read(get("/api/aluno/conteudo", aluno).andReturn().getResponse().getContentAsString(), "$..itens[*].nome");
    }

    private int eventoDe(int turma, LocalDate semana) {
        return jdbc.queryForObject("""
                SELECT e.id FROM agenda_events e JOIN schedule_weeks w ON w.id = e.cronograma_id
                 WHERE e.cronograma_turma_id = ? AND w.semana = ? AND w.removido_em IS NULL""", Integer.class, turma, semana);
    }

    @Test
    void umaSemanaValeParaTodasEAPresencialRecebeSoAsQuestoes() throws Exception {
        duasTurmas();
        // Com horário e sem semana marcada, o curso espera escondido.
        assertThat(linhasQueVe(ALUNO)).isEmpty();

        semana(ESTA, k01);
        semana(ESTA.plusWeeks(1), k02);

        assertThat(linhasQueVe(ALUNO)).containsExactly("Aula K01", "Questão K01");
        // O módulo chegou à presencial sozinho, sem a videoaula.
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K01");
        // A videoaula que entrar depois também não aparece para ela.
        var aulas = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Aulas' AND modulo_id = ?", Integer.class, k01);
        criarItem(aulas, criarVideo("extra", "extra"), "Aula extra", 2, "PUBLICADO");
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K01");
        assertThat(linhasQueVe(ALUNO)).contains("Aula extra");

        // A agenda mostra a semana atual e não a que vem.
        get("/api/aluno/agenda", alunoPresencial)
                .andExpect(jsonPath("$[*].titulo").value(Matchers.contains("K01")))
                .andExpect(jsonPath("$[0].origem").value("CRONOGRAMA"));
        // A meta da semana não cobra dela a videoaula que ela não tem.
        get("/api/aluno/ofensiva", alunoPresencial)
                .andExpect(jsonPath("$.da_semana[0].aulas").value(0))
                .andExpect(jsonPath("$.da_semana[0].questoes").value(1));
    }

    @Test
    void aAulaSoSaiNaHoraDaTurmaMasJaApareceNaAgendaDaSemana() throws Exception {
        horario("Extensivo 2027", 7, true);
        semana(ESTA, k01);
        jdbc.update("UPDATE class_timetables SET inicio = '23:58', fim = '23:59'");
        semana(ESTA, k01);

        assertThat(linhasQueVe(ALUNO)).isEmpty();
        get("/api/aluno/agenda", ALUNO).andExpect(jsonPath("$[0].titulo").value("K01"))
                .andExpect(jsonPath("$[0].liberado").value(false));
    }

    @Test
    void trocarAOrdemValeParaTodasEASemanaVaziaEsconde() throws Exception {
        duasTurmas();
        semana(ESTA, k01);
        semana(ESTA, k02);
        assertThat(linhasQueVe(ALUNO)).containsExactly("Aula K02", "Questão K02");
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K02");

        semana(ESTA);
        assertThat(linhasQueVe(ALUNO)).isEmpty();
        // E volta, sem duplicar.
        semana(ESTA, k01, k02);
        assertThat(contar("agenda_events WHERE removido_em IS NULL")).isEqualTo(4);
        get("/api/admin/cronograma", ADMIN).andExpect(jsonPath("$.escondidos").isEmpty());
    }

    @Test
    void oAjusteDeUmaTurmaSobreviveAoRecalculoESeDesfaz() throws Exception {
        duasTurmas();
        semana(ESTA.plusWeeks(1), k01);
        var daPresencial = eventoDe(11, ESTA.plusWeeks(1));
        var ontem = Instant.now().minusSeconds(3600).toString();
        patch("/api/admin/agenda/" + daPresencial, "{\"inicio_em\": \"%s\"}".formatted(ontem), ADMIN).andExpect(status().isOk());

        horario("Intensivo 2027", 3, false);
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K01");
        assertThat(linhasQueVe(ALUNO)).isEmpty();
        get("/api/admin/cronograma", ADMIN)
                .andExpect(jsonPath("$.semanas[0].assuntos[0].aulas[?(@.situacao == 'AJUSTADA')].turma").value("Intensivo 2027"));

        delete("/api/admin/cronograma/turmas/Intensivo 2027/ajustes/" + ESTA.plusWeeks(1), ADMIN).andExpect(status().isOk());
        assertThat(linhasQueVe(alunoPresencial)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT extract(isodow FROM inicio_em AT TIME ZONE 'America/Sao_Paulo')::int FROM agenda_events WHERE id = ?",
                Integer.class, daPresencial)).isEqualTo(3);

        // O assunto não se troca por aqui.
        patch("/api/admin/agenda/" + daPresencial, "{\"turmas\": [\"Extensivo 2027\"]}", ADMIN).andExpect(status().isBadRequest());
    }

    @Test
    void feriadoSemReposicaoTiraAAulaMasNaoPrendeAsQuestoes() throws Exception {
        duasTurmas();
        semana(ESTA, k01);
        delete("/api/admin/agenda/" + eventoDe(11, ESTA), ADMIN).andExpect(status().isOk());
        semana(ESTA.plusWeeks(1), k02);

        get("/api/aluno/agenda", alunoPresencial).andExpect(jsonPath("$").isEmpty());
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K01");
        get("/api/admin/cronograma", ADMIN)
                .andExpect(jsonPath("$.semanas[0].assuntos[0].aulas[?(@.situacao == 'SEM_AULA')].turma").value("Intensivo 2027"));
    }

    @Test
    void mudarOHorarioNaoReescreveAAulaQueJaAconteceu() throws Exception {
        horario("Extensivo 2027", 1, true);
        semana(ESTA.minusWeeks(2), k01);
        semana(ESTA.plusWeeks(2), k02);
        horario("Extensivo 2027", 4, true);

        var dias = jdbc.queryForList("""
                SELECT extract(isodow FROM inicio_em AT TIME ZONE 'America/Sao_Paulo')::int FROM agenda_events ORDER BY inicio_em""",
                Integer.class);
        assertThat(dias).containsExactly(1, 4);
    }

    @Test
    void moduloEmDuasSemanasSeguidasEUmPeriodoSoNaMeta() throws Exception {
        horario("Extensivo 2027", 1, true);
        semana(ESTA, k01);
        semana(ESTA.plusWeeks(1), k01);
        get("/api/aluno/ofensiva", ALUNO)
                .andExpect(jsonPath("$.da_semana.length()").value(1))
                .andExpect(jsonPath("$.da_semana[0].ultima_semana").value(ESTA.plusWeeks(1).toString()));
    }

    @Test
    void tirarOHorarioDevolveOCursoInteiro() throws Exception {
        duasTurmas();
        semana(ESTA, k01);
        delete("/api/admin/cronograma/turmas/Extensivo 2027", ADMIN).andExpect(status().isOk());
        assertThat(linhasQueVe(ALUNO)).hasSize(4);
        get("/api/aluno/agenda", ALUNO).andExpect(jsonPath("$").isEmpty());
        assertThat(linhasQueVe(alunoPresencial)).containsExactly("Questão K01");
    }

    @Test
    void aAulaAoVivoEOSimuladoEntramNaAgendaSozinhos() throws Exception {
        jdbc.update("""
                INSERT INTO live_classes (id, titulo, inicio_em, minutos, status, gravar, publicar_gravacao, criado_por_id)
                VALUES (900, 'Live', now() - interval '1 hour', 60, 'PUBLICADO', false, false, 1), (901, 'Rascunho', now(), 60, 'RASCUNHO', false, false, 1)""");
        jdbc.update("INSERT INTO live_class_classes (aula_id, turma_id) VALUES (900, 10), (901, 10)");
        criarSimuladoAberto("SIM 1", 10, criarQuestao("x", "A", "FACIL", "PUBLICADO"));

        get("/api/aluno/agenda", ALUNO)
                .andExpect(jsonPath("$[*].titulo").value(Matchers.contains("SIM 1", "Live")))
                .andExpect(jsonPath("$[1].destino.tipo").value("AULA_AO_VIVO"));
        get("/api/aluno/agenda", alunoPresencial).andExpect(jsonPath("$").isEmpty());
        get("/api/admin/agenda", ADMIN).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void peloChatSimulaAntesEGravaDepois() throws Exception {
        var pedido = """
                {"turma": "Intensivo 2027", "dia": "sábado", "inicio": "09:00", "fim": "11:30",
                 "primeira_aula": "2027-01-25", "ultima_aula": "2027-11-30", "recebe_videoaula": false, "gravar": %s}""";
        comando("definir_horario_da_turma", pedido.formatted(false)).andExpect(status().isOk())
                .andExpect(jsonPath("$.gravado").value(false)).andExpect(jsonPath("$.horarios[0].dia").value(6));
        assertThat(contar("class_timetables")).isZero();
        comando("definir_horario_da_turma", pedido.formatted(true)).andExpect(jsonPath("$.gravado").value(true));

        var semanas = """
                {"semanas": [{"semana": "2027-01-27", "modulos": ["K01", "K02"]},
                             {"semana": "2027-12-06", "titulo": "Revisão"}], "gravar": %s}""";
        comando("definir_cronograma", semanas.formatted(false)).andExpect(status().isOk())
                .andExpect(jsonPath("$.semanas[0].semana").value("2027-01-25"))
                .andExpect(jsonPath("$.semanas[0].assuntos[1].aulas[0].inicio_em").value(Matchers.startsWith("2027-01-30T09:00")))
                .andExpect(jsonPath("$.avisos[0]").value(Matchers.containsString("2027-12-06")));
        assertThat(contar("schedule_weeks") + contar("agenda_events")).isZero();
        comando("definir_cronograma", semanas.formatted(true)).andExpect(status().isOk());
        assertThat(contar("agenda_events")).isEqualTo(2);
        comando("ver_cronograma", "{}").andExpect(jsonPath("$.semanas.length()").value(2));

        comando("definir_horario_da_turma", "{\"turma\": \"Intensivo 2027\", \"dia\": \"segunda\"}").andExpect(status().isBadRequest());
        get("/api/admin/cronograma", ALUNO).andExpect(status().isForbidden());
    }
}
