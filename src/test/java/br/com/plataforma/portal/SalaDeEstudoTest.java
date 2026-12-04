package br.com.plataforma.portal;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.sala.SalaServico;
import com.jayway.jsonpath.JsonPath;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** A sala de estudo: presença, chat, reações e as três camadas da moderação. */
class SalaDeEstudoTest extends BaseDoPortal {

    @Autowired SalaServico sala;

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

    @Test
    void quemPerguntaEstaNaSalaEQuemSaiSome() throws Exception {
        get("/api/sala?presente=true&atividade=SIMULADO", carla).andExpect(status().isOk());
        get("/api/sala?presente=true&atividade=AULA", ALUNO)
                .andExpect(jsonPath("$.presentes.length()").value(2))
                .andExpect(jsonPath("$.presentes[0].nome").value("Carla L."))
                .andExpect(jsonPath("$.presentes[0].atividade").value("SIMULADO"))
                .andExpect(jsonPath("$.presentes[1].voce").value(true))
                .andExpect(jsonPath("$.voce.pode_escrever").value(true));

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
        get("/api/admin/sala", ADMIN)
                .andExpect(jsonPath("$.silenciados[0].nome").value("Carla Mendes Lima"))
                .andExpect(jsonPath("$.presentes").value(1));

        delete("/api/admin/sala/silenciados/" + carla, ADMIN).andExpect(status().isOk());
        escrever(carla, "voltei");

        post("/api/admin/sala/silenciados", "{\"usuario_id\": %d}".formatted(ADMIN), ADMIN)
                .andExpect(status().isBadRequest());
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
