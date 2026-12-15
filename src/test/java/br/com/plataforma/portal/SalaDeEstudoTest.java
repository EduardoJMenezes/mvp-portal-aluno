package br.com.plataforma.portal;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.sala.SalaServico;
import br.com.plataforma.sala.SessoesDaSala;
import com.jayway.jsonpath.JsonPath;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** A sala de estudo: presença, chat, reações e as três camadas da moderação. */
class SalaDeEstudoTest extends BaseDoPortal {

    @Autowired SalaServico sala;
    @Autowired SessoesDaSala sessoes;

    private int carla;
    private int davi;
    private int eva;

    @BeforeEach
    void cenario() {
        comSenhas();
        sala.esquecerTudo();
        carla = aluno("Carla Mendes Lima", "carla@teste.invalid");
        davi = aluno("Davi Souza", "davi@teste.invalid");
        eva = aluno("Eva Rocha", "eva@teste.invalid");
    }

    private int aluno(String nome, String email) {
        var id = criarUsuario(nome, email, SENHA, "ALUNO", false);
        matricular(id, 10);
        return id;
    }

    private int escrever(int quem, String texto) throws Exception {
        var corpo = post("/api/sala/mensagens", "{\"texto\": \"%s\"}".formatted(texto), quem)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(corpo, "$.id");
    }

    private void entrar(int quem, int lugar, String objetivo) throws Exception {
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"%s\", \"lugar\": %d}".formatted(objetivo, lugar), quem)
                .andExpect(status().isOk());
    }

    @Test
    void quemPerguntaEstaNaSalaEQuemSaiSome() throws Exception {
        // Sem entrar (tempo, objetivo e lugar), perguntar não senta ninguém.
        get("/api/sala?presente=true&atividade=SIMULADO", carla)
                .andExpect(jsonPath("$.presentes").isEmpty())
                .andExpect(jsonPath("$.voce.lugar").doesNotExist())
                .andExpect(jsonPath("$.lugares").value(24));
        entrar(carla, 3, "Estudar estequiometria");
        entrar(ALUNO, 1, "Lista do K02");
        get("/api/sala?presente=true&atividade=SIMULADO", carla).andExpect(status().isOk());
        get("/api/sala?presente=true&atividade=AULA", ALUNO)
                .andExpect(jsonPath("$.presentes.length()").value(2))
                .andExpect(jsonPath("$.presentes[1].nome").value("Carla L."))
                .andExpect(jsonPath("$.presentes[1].atividade").value("SIMULADO"))
                .andExpect(jsonPath("$.presentes[1].lugar").value(3))
                .andExpect(jsonPath("$.presentes[1].objetivo").value("Estudar estequiometria"))
                .andExpect(jsonPath("$.presentes[1].fim_previsto").isNotEmpty())
                .andExpect(jsonPath("$.presentes[0].voce").value(true))
                .andExpect(jsonPath("$.voce.lugar").value(1))
                .andExpect(jsonPath("$.voce.sessao.objetivo").value("Lista do K02"))
                .andExpect(jsonPath("$.voce.sessao.minutos").value(25))
                .andExpect(jsonPath("$.voce.pode_escrever").value(true));

        // O lugar ocupado não se toma.
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"Revisar\", \"lugar\": 3}", davi)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Livres: 2, 4")));

        post("/api/sala/sair", "{}", carla).andExpect(status().isOk());
        get("/api/sala?presente=true", ALUNO).andExpect(jsonPath("$.presentes.length()").value(1));

        // Quem não está matriculado em nada não entra.
        var solto = criarUsuario("Sem Turma", "solto@teste.invalid", SENHA, "ALUNO", false);
        get("/api/sala", solto).andExpect(status().isForbidden());
    }

    @Test
    void conversaComReacao() throws Exception {
        var id = escrever(carla, "Alguém entendeu a 12 do K02?");
        post("/api/sala/mensagens/" + id + "/reacoes", "{\"reacao\": \"fogo\"}", ALUNO).andExpect(status().isOk());

        get("/api/sala", carla)
                .andExpect(jsonPath("$.mensagens[0].texto").value("Alguém entendeu a 12 do K02?"))
                .andExpect(jsonPath("$.mensagens[0].minha").value(true))
                .andExpect(jsonPath("$.mensagens[0].reacoes[0].codigo").value("fogo"))
                .andExpect(jsonPath("$.mensagens[0].reacoes[0].total").value(1))
                .andExpect(jsonPath("$.mensagens[0].reacoes[0].minha").value(false));

        // Clicar de novo desfaz.
        post("/api/sala/mensagens/" + id + "/reacoes", "{\"reacao\": \"fogo\"}", ALUNO).andExpect(status().isOk());
        get("/api/sala", carla).andExpect(jsonPath("$.mensagens[0].reacoes").isEmpty());

        post("/api/sala/mensagens/" + id + "/reacoes", "{\"reacao\": \"caveira\"}", ALUNO)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("joinha")));
    }

    @Test
    void oFiltroEORitmo() throws Exception {
        post("/api/sala/mensagens", "{\"texto\": \"que porra de lista\"}", carla)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Reescreva")));
        post("/api/sala/mensagens", "{\"texto\": \"me chama no 11 98765-4321\"}", carla)
                .andExpect(status().isBadRequest());

        escrever(carla, "bora estudar");
        post("/api/sala/mensagens", "{\"texto\": \"de novo\"}", carla).andExpect(status().isTooManyRequests());
        // O professor não espera.
        escrever(ADMIN, "Bom estudo, pessoal!");
        get("/api/sala", carla).andExpect(jsonPath("$.mensagens[1].equipe").value(true));
    }

    @Test
    void tresDenunciasEscondemEAEquipeDecide() throws Exception {
        var id = escrever(carla, "a lista é muito chata");
        post("/api/sala/mensagens/" + id + "/denuncia", "{}", carla).andExpect(status().isBadRequest());
        post("/api/sala/mensagens/" + id + "/denuncia", "{}", ALUNO).andExpect(status().isOk());
        post("/api/sala/mensagens/" + id + "/denuncia", "{}", davi).andExpect(status().isOk());
        get("/api/sala", eva).andExpect(jsonPath("$.mensagens.length()").value(1));
        post("/api/sala/mensagens/" + id + "/denuncia", "{}", eva).andExpect(status().isOk());

        // Escondida para os alunos; a equipe vê, marcada.
        get("/api/sala", eva).andExpect(jsonPath("$.mensagens").isEmpty());
        get("/api/sala", ADMIN).andExpect(jsonPath("$.mensagens[0].oculta").value(true));
        get("/api/admin/sala", ADMIN)
                .andExpect(jsonPath("$.denunciadas[0].mensagem_id").value(id))
                .andExpect(jsonPath("$.denunciadas[0].denuncias").value(3));

        // A equipe olhou e devolveu.
        post("/api/admin/sala/mensagens/" + id + "/devolver", "{}", ADMIN).andExpect(status().isOk());
        get("/api/sala", eva).andExpect(jsonPath("$.mensagens.length()").value(1));
        get("/api/admin/sala", ADMIN).andExpect(jsonPath("$.denunciadas").isEmpty());

        // E remove de vez, quando é o caso.
        delete("/api/admin/sala/mensagens/" + id, ADMIN).andExpect(status().isOk());
        get("/api/sala", eva).andExpect(jsonPath("$.mensagens").isEmpty());
        delete("/api/admin/sala/mensagens/" + id, ALUNO).andExpect(status().isForbidden());
    }

    @Test
    void aEquipeSilenciaELibera() throws Exception {
        post("/api/admin/sala/silenciados", "{\"usuario_id\": %d, \"horas\": 24, \"motivo\": \"flood\"}".formatted(carla), ADMIN)
                .andExpect(status().isOk());
        post("/api/sala/mensagens", "{\"texto\": \"oi\"}", carla)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("pausou")));
        get("/api/sala?presente=true", carla)
                .andExpect(jsonPath("$.voce.pode_escrever").value(false))
                .andExpect(jsonPath("$.voce.silenciado_ate").isNotEmpty());
        // Silenciada, ela continua estudando, mas o objetivo dela some para os colegas.
        entrar(carla, 2, "Estudar ligações");
        get("/api/sala?presente=true", carla).andExpect(jsonPath("$.presentes[0].objetivo").value("Estudar ligações"));
        get("/api/sala", davi).andExpect(jsonPath("$.presentes[0].objetivo").doesNotExist());
        get("/api/admin/sala", ADMIN)
                .andExpect(jsonPath("$.silenciados[0].nome").value("Carla Mendes Lima"))
                .andExpect(jsonPath("$.presentes").value(1));

        delete("/api/admin/sala/silenciados/" + carla, ADMIN).andExpect(status().isOk());
        escrever(carla, "voltei");

        post("/api/admin/sala/silenciados", "{\"usuario_id\": %d}".formatted(ADMIN), ADMIN)
                .andExpect(status().isBadRequest());
    }

    @Test
    void oObjetivoPassaPeloFiltroEOTempoTemLimite() throws Exception {
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"chama no insta @fulano\", \"lugar\": 1}", carla)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("sala toda")));
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"  \", \"lugar\": 1}", carla)
                .andExpect(status().isBadRequest());
        post("/api/sala/sessao", "{\"minutos\": 300, \"objetivo\": \"Estudar\", \"lugar\": 1}", carla)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("10 a 180")));
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"Estudar\", \"lugar\": 25}", carla)
                .andExpect(status().isBadRequest());
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"Estudar\", \"lugar\": 1}", ADMIN)
                .andExpect(status().isBadRequest());
    }

    @Test
    void desistirDeixaNoLugarDePausaESairVagaOLugar() throws Exception {
        entrar(carla, 5, "Estudar estequiometria");
        post("/api/sala/sessao/desistir", "{}", carla).andExpect(status().isOk());
        get("/api/sala?presente=true", carla)
                .andExpect(jsonPath("$.voce.lugar").value(5))
                .andExpect(jsonPath("$.voce.sessao").doesNotExist())
                .andExpect(jsonPath("$.presentes[0].objetivo").doesNotExist());
        post("/api/sala/sair", "{}", carla).andExpect(status().isOk());
        get("/api/sala?presente=true", carla).andExpect(jsonPath("$.presentes").isEmpty());
        entrar(davi, 5, "Revisar K01");
    }

    @Test
    void oRelogioCorreComAAbaEscondidaESoOSumicoDeVezPerdeTempo() {
        var t0 = java.time.Instant.parse("2026-12-14T13:00:00Z"); // segunda, 10h em Brasília
        // Carla: 50 min, deu sinal no começo e só voltou depois do fim (celular congelou a página).
        sessoes.comecar(carla, 50, "Estudar", 1, t0);
        sessoes.sinal(carla, t0.plusSeconds(60));
        sessoes.sinal(carla, t0.plusSeconds(60 * 70));
        // Davi: 50 min, sumiu aos 20 e não voltou.
        sessoes.comecar(davi, 50, "Estudar", 2, t0);
        sessoes.sinal(davi, t0.plusSeconds(60 * 20));
        // Eva: 50 min, desistiu aos 30.
        sessoes.comecar(eva, 50, "Estudar", 3, t0);
        sessoes.desistir(eva, t0.plusSeconds(60 * 30));

        var depois = t0.plus(java.time.Duration.ofHours(14));
        var tempo = sessoes.segundos(SessoesDaSala.Periodo.SEMANA, java.util.List.of(carla, davi, eva), depois);
        org.assertj.core.api.Assertions.assertThat(tempo).containsEntry(carla, 50L * 60)
                .containsEntry(davi, 20L * 60).containsEntry(eva, 30L * 60);

        var ranking = sessoes.ranking(SessoesDaSala.Periodo.SEMANA, davi, depois);
        org.assertj.core.api.Assertions.assertThat(ranking.top()).extracting(SessoesDaSala.NoRanking::nome)
                .containsExactly("Carla L.", "Eva R.", "Davi S.");
        org.assertj.core.api.Assertions.assertThat(ranking.voce().posicao()).isEqualTo(3);
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForList(
                "SELECT desfecho FROM sala_sessoes WHERE usuario_id = ? ", String.class, davi)).containsExactly("CAIU");

        // A semana seguinte começa do zero; o geral continua somando.
        var semanaQueVem = t0.plus(java.time.Duration.ofDays(7));
        org.assertj.core.api.Assertions.assertThat(sessoes.ranking(SessoesDaSala.Periodo.SEMANA, null, semanaQueVem).top()).isEmpty();
        // O aluno contra ele mesmo: na semana seguinte, a passada traz os 20 min dele, e esta começa em zero.
        org.assertj.core.api.Assertions.assertThat(ranking.evolucao()).isEqualTo(new SessoesDaSala.Evolucao(20L * 60, 0));
        org.assertj.core.api.Assertions.assertThat(sessoes.ranking(SessoesDaSala.Periodo.SEMANA, davi, semanaQueVem).evolucao())
                .isEqualTo(new SessoesDaSala.Evolucao(0, 20L * 60));
        org.assertj.core.api.Assertions.assertThat(sessoes.ranking(SessoesDaSala.Periodo.GERAL, davi, semanaQueVem).evolucao()).isNull();
        org.assertj.core.api.Assertions.assertThat(sessoes.ranking(SessoesDaSala.Periodo.GERAL, null, semanaQueVem).top()).hasSize(3);
    }

    @Test
    void quemSomeComASessaoCorrendoContinuaSentadoEmOutraAba() {
        var t0 = java.time.Instant.parse("2026-12-14T13:00:00Z");
        var c = new br.com.plataforma.comum.Identidade(carla, "Carla Mendes Lima", "carla@teste.invalid",
                br.com.plataforma.comum.Papel.ALUNO, br.com.plataforma.comum.Canal.PORTAL);
        var d = new br.com.plataforma.comum.Identidade(davi, "Davi Souza", "davi@teste.invalid",
                br.com.plataforma.comum.Papel.ALUNO, br.com.plataforma.comum.Canal.PORTAL);
        sala.comecarSessao(c, 25, "Estudar estequiometria", 1, null, null, t0);
        sala.comecarSessao(d, 25, "Revisar", 2, null, null, t0);
        sala.desistir(d, t0.plusSeconds(10));

        // Dez minutos sem sinal: a Carla, com a sessão correndo, segue no lugar, em outra aba; o
        // Davi, de pausa, saiu.
        var depois = sala.agora(d, false, null, null, false, t0.plusSeconds(600));
        org.assertj.core.api.Assertions.assertThat(depois.presentes()).singleElement()
                .satisfies(m -> {
                    org.assertj.core.api.Assertions.assertThat(m.usuarioId()).isEqualTo(carla);
                    org.assertj.core.api.Assertions.assertThat(m.ausente()).isTrue();
                    org.assertj.core.api.Assertions.assertThat(m.objetivo()).isEqualTo("Estudar estequiometria");
                });
        // Passado o fim, ela sai também.
        org.assertj.core.api.Assertions.assertThat(sala.agora(d, false, null, null, false, t0.plusSeconds(1600)).presentes()).isEmpty();
    }

    @Test
    void oRankingMostraOTopEALinhaDeQuemPergunta() throws Exception {
        get("/api/sala/ranking", carla)
                .andExpect(jsonPath("$.periodo").value("SEMANA"))
                .andExpect(jsonPath("$.top").isEmpty())
                .andExpect(jsonPath("$.voce").doesNotExist());
        get("/api/sala/ranking?periodo=GERAL", ADMIN).andExpect(status().isOk());
    }

    @Test
    void quemSoEspiaNaoOcupaMesa() throws Exception {
        escrever(carla, "oi gente");
        // O professor olhando (e a prévia do aluno, no portal) pergunta sem estar presente.
        get("/api/sala", ADMIN)
                .andExpect(jsonPath("$.mensagens[0].texto").value("oi gente"))
                .andExpect(jsonPath("$.presentes", Matchers.hasSize(0)))
                .andExpect(jsonPath("$.voce.equipe").value(true));
    }
}
