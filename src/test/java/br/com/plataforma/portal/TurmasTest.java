package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Excluir turma e mudar aluno de turma, pelo portal. Aluno e turma existem um sem o outro: excluir
 * a turma não mexe em aluno (por isso só sai a vazia), e mudar de turma é um passo só.
 */
class TurmasTest extends BaseDoPortal {

    @BeforeEach
    void senhas() {
        comSenhas(); // o aluno entra na turma 10, Extensivo 2027; a 11, Intensivo 2027, fica vazia
    }

    @Test
    void turmaVaziaSaiSemApagarELiberaONome() throws Exception {
        delete("/api/admin/turmas/Intensivo 2027", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(11))
                .andExpect(jsonPath("$.nome").value("Intensivo 2027"));

        get("/api/admin/turmas", ADMIN)
                .andExpect(jsonPath("$[*].nome").value(Matchers.contains("Extensivo 2027")));
        // Nada é apagado: a linha fica, marcada.
        assertThat(contar("classes WHERE id = 11 AND removido_em IS NOT NULL")).isEqualTo(1);
        // Para o resto do sistema ela não existe mais, e o nome fica livre.
        delete("/api/admin/turmas/11", ADMIN).andExpect(status().isNotFound());
        post("/api/admin/turmas", "{\"nome\": \"Intensivo 2027\"}", ADMIN).andExpect(status().isOk());
    }

    @Test
    void turmaComAlunoNaoSaiEDizQuantos() throws Exception {
        delete("/api/admin/turmas/10", ADMIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(Matchers.startsWith("A turma Extensivo 2027 tem 1 aluno.")));
        get("/api/admin/turmas", ADMIN).andExpect(jsonPath("$.length()").value(2));

        matricular(criarUsuario("Clara", "clara@teste.invalid", SENHA, "ALUNO", false), 10);
        delete("/api/admin/turmas/10", ADMIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(Matchers.startsWith("A turma Extensivo 2027 tem 2 alunos.")));
    }

    @Test
    void turmaQueUmPlanoNoArVendeNaoSai() throws Exception {
        var plano = jdbc.queryForObject("""
                INSERT INTO planos (nome, link, tipo, preco_centavos) VALUES ('Intensivo', 'intensivo', 'UNICO', 50000)
                RETURNING id""", Integer.class);
        jdbc.update("INSERT INTO plano_turmas (plano_id, turma_id) VALUES (?, 11)", plano);

        delete("/api/admin/turmas/11", ADMIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(Matchers.containsString("à venda no plano 'Intensivo'")));

        // Plano fora do ar não vende: a turma sai, e some da lista do plano.
        jdbc.update("UPDATE planos SET ativo = false WHERE id = ?", plano);
        delete("/api/admin/turmas/11", ADMIN).andExpect(status().isOk());
    }

    /** Os módulos recebidos são ligação: continuam na biblioteca e nas outras turmas. */
    @Test
    void oQueATurmaRecebiaContinuaNasOutras() throws Exception {
        comando("criar_modulo", "{\"turma\": \"Extensivo 2027\", \"nome\": \"K01\"}").andExpect(status().isOk());
        var sub = jdbc.queryForObject("SELECT min(id) FROM submodules", Integer.class);
        criarItem(sub, criarVideo("111111", "Aula 1"), "Aula 1", 1, "PUBLICADO");
        comando("atribuir_turmas", """
                {"modulo": "K01", "turmas": ["Extensivo 2027", "Intensivo 2027"]}""").andExpect(status().isOk());

        delete("/api/admin/turmas/Intensivo 2027", ADMIN).andExpect(status().isOk());

        get("/api/aluno/conteudo", ALUNO).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].turma").value("Extensivo 2027"))
                .andExpect(jsonPath("$[0].modulos[0].nome").value("K01"));
        get("/api/admin/turmas", ADMIN).andExpect(jsonPath("$[0].modulos").value(1));
        // A ligação fica no banco: restaurar a turma a devolve inteira.
        assertThat(contar("module_classes WHERE turma_id = 11")).isEqualTo(1);
    }

    @Test
    void soOperadorExcluiTurma() throws Exception {
        delete("/api/admin/turmas/11", ALUNO).andExpect(status().isForbidden());
        assertThat(contar("classes WHERE removido_em IS NULL")).isEqualTo(2);
    }

    @Test
    void mudarDeTurmaEUmPassoSoEDeixaAAntigaVazia() throws Exception {
        var matricula = jdbc.queryForObject("SELECT id FROM enrollments WHERE usuario_id = ?", Integer.class, ALUNO);

        post("/api/admin/turmas/10/alunos/" + ALUNO + "/transferencia", "{\"para\": 11}", ADMIN)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aluno").value("Aluno Bruno"))
                .andExpect(jsonPath("$.de").value("Extensivo 2027"))
                .andExpect(jsonPath("$.para").value("Intensivo 2027"));

        assertThat(contas.turmasDoAluno(ALUNO)).containsExactly(11);
        // É a mesma matrícula, noutra turma: o pedido que a deu, se houver, vai junto.
        assertThat(jdbc.queryForObject("SELECT turma_id FROM enrollments WHERE id = ?", Integer.class, matricula))
                .isEqualTo(11);
        // A turma de onde ele saiu ficou vazia e já pode ser excluída.
        delete("/api/admin/turmas/10", ADMIN).andExpect(status().isOk());
    }

    @Test
    void mudarDeTurmaRecusaOQueNaoFazSentidoSemMexerEmNada() throws Exception {
        var rota = "/api/admin/turmas/10/alunos/" + ALUNO + "/transferencia";
        post(rota, "{\"para\": 10}", ADMIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Escolha uma turma diferente de Extensivo 2027 para mudar Aluno Bruno."));

        post("/api/admin/turmas/11/alunos/" + ALUNO + "/transferencia", "{\"para\": 10}", ADMIN)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Aluno Bruno não está em Intensivo 2027. Turmas dele: Extensivo 2027."));

        matricular(ALUNO, 11);
        post(rota, "{\"para\": 11}", ADMIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(Matchers.startsWith("Aluno Bruno já está em Intensivo 2027.")));
        assertThat(contas.turmasDoAluno(ALUNO)).containsExactlyInAnyOrder(10, 11);

        post(rota, "{}", ADMIN).andExpect(status().isUnprocessableContent());
        post(rota, "{\"para\": 99}", ADMIN).andExpect(status().isNotFound());
        post(rota, "{\"para\": 11}", ALUNO).andExpect(status().isForbidden());
    }
}
