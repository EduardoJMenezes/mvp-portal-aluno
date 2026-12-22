package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** O aluno que pagou fora daqui: link de cadastro da turma, importação da lista e link de acesso. */
class ConvitesTest extends BaseDoPortal {

    private static final String NOVA = "cavalo-bateria-grampo";

    @BeforeEach
    void senhas() {
        comSenhas();
    }

    private static String ler(ResultActions r, String caminho) throws Exception {
        return JsonPath.read(r.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), caminho);
    }

    private String link(String corpo) throws Exception {
        return ler(post("/api/admin/convites", corpo, ADMIN), "$.token");
    }

    private ResultActions publico(String rota, String corpo) throws Exception {
        return mvc.perform(post(rota).contentType(APPLICATION_JSON).content(corpo));
    }

    /** Um CPF válido e sempre o mesmo para cada e-mail. */
    private static String cpfDe(String email) {
        var base = "%09d".formatted(100_000_000 + Math.floorMod(email.toLowerCase().hashCode(), 800_000_000));
        for (var d = 0; d < 100; d++) {
            var cpf = base + "%02d".formatted(d);
            if (br.com.plataforma.contas.Cpf.valido(cpf)) {
                return cpf;
            }
        }
        throw new IllegalStateException(base);
    }

    private ResultActions cadastrar(String token, String nome, String email, String senha, boolean tenho) throws Exception {
        return cadastrar(token, nome, email, cpfDe(email), senha, tenho);
    }

    private ResultActions cadastrar(String token, String nome, String email, String cpf, String senha, boolean tenho)
            throws Exception {
        return publico("/api/cadastro/" + token, """
                {"nome": "%s", "email": "%s", "cpf": "%s", "senha": "%s", "ja_tenho_conta": %s}"""
                .formatted(nome, email, cpf, senha, tenho));
    }

    private int matriculas(String email, int turma) {
        return jdbc.queryForObject("SELECT count(*) FROM enrollments e JOIN users u ON u.id = e.usuario_id"
                + " WHERE u.email = ? AND e.turma_id = ?", Integer.class, email, turma);
    }

    @Test
    void peloLinkOAlunoCriaAContaEEntraNaTurma() throws Exception {
        var token = link("{\"turma\": 10}");
        mvc.perform(get("/api/cadastro/" + token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.turma").value("Extensivo 2027"));

        cadastrar(token, "Dani Souza", "Dani@Teste.invalid", "curta", false).andExpect(status().isBadRequest());
        cadastrar(token, "Dani Souza", "Dani@Teste.invalid", NOVA, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.entrou").value(true)).andExpect(cookie().exists(FiltroDaSessao.COOKIE));
        assertThat(matriculas("dani@teste.invalid", 10)).isEqualTo(1);
        login("dani@teste.invalid", NOVA).andExpect(status().isOk())
                .andExpect(jsonPath("$.usuario.trocar_senha").value(false));

        get("/api/admin/convites", ADMIN).andExpect(jsonPath("$[0].usos").value(1))
                .andExpect(jsonPath("$[0].entraram[0].email").value("dani@teste.invalid"));
    }

    /** O e-mail de alguém não abre a conta dele: só com a senha, e a senha errada conta na trava. */
    @Test
    void quemJaTemContaEntraNaTurmaComASenhaDela() throws Exception {
        var token = link("{\"turma\": 11}");
        cadastrar(token, "Outro", "bruno@teste.invalid", NOVA, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.entrou").value(false)).andExpect(cookie().doesNotExist(FiltroDaSessao.COOKIE));
        cadastrar(token, "", "bruno@teste.invalid", NOVA, true).andExpect(status().isUnauthorized());
        assertThat(matriculas("bruno@teste.invalid", 11)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM login_attempts", Integer.class)).isEqualTo(2);

        cadastrar(token, "", "bruno@teste.invalid", SENHA, true).andExpect(status().isOk())
                .andExpect(jsonPath("$.entrou").value(true));
        // De novo, não duplica nem gasta o link.
        cadastrar(token, "", "bruno@teste.invalid", SENHA, true).andExpect(status().isOk());
        assertThat(matriculas("bruno@teste.invalid", 11)).isEqualTo(1);
        get("/api/admin/convites", ADMIN).andExpect(jsonPath("$[0].usos").value(1));

        cadastrar(token, "", "ana@teste.invalid", SENHA, true).andExpect(status().isBadRequest());
    }

    @Test
    void oLinkAcabaNoLimiteNoPrazoOuQuandoAEquipeEncerra() throws Exception {
        var umSo = link("{\"turma\": 10, \"limite\": 1}");
        cadastrar(umSo, "Um", "um@teste.invalid", NOVA, false).andExpect(status().isOk());
        cadastrar(umSo, "Dois", "dois@teste.invalid", NOVA, false).andExpect(status().isNotFound());

        var vencido = link("{\"turma\": 10, \"dias\": 7}");
        jdbc.update("UPDATE convites SET expira_em = now() - interval '1 hour' WHERE expira_em IS NOT NULL");
        mvc.perform(get("/api/cadastro/" + vencido)).andExpect(status().isNotFound());

        var encerrado = link("{\"turma\": 10}");
        delete("/api/admin/convites/" + encerrado.split("\\.")[0], ADMIN).andExpect(status().isOk());
        cadastrar(encerrado, "Tres", "tres@teste.invalid", NOVA, false).andExpect(status().isNotFound());

        // Assinatura de outro link, ou inventada, não abre nada.
        var valido = link("{\"turma\": 10}");
        mvc.perform(get("/api/cadastro/" + valido.split("\\.")[0] + "." + encerrado.split("\\.")[1]))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/cadastro/999")).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isEqualTo(3);
    }

    @Test
    void importarCriaMatriculaEDizOQueHouveComCadaLinha() throws Exception {
        var lista = """
                {"turmas": [10], "alunos": [
                  {"nome": "Dani Souza", "email": " Dani@Teste.invalid ", "cpf": "529.982.247-25"},
                  {"nome": "Bruno", "email": "bruno@teste.invalid", "cpf": "11144477735"},
                  {"nome": "Dani de novo", "email": "dani@teste.invalid"},
                  {"nome": "Sem arroba", "email": "nada"},
                  {"nome": "", "email": "semnome@teste.invalid"},
                  {"nome": "Ana", "email": "ana@teste.invalid"},
                  {"nome": "Sem CPF", "email": "semcpf@teste.invalid"},
                  {"nome": "CPF errado", "email": "errado@teste.invalid", "cpf": "111.444.777-00"},
                  {"nome": "Mesmo CPF", "email": "mesmo@teste.invalid", "cpf": "52998224725"}]}""";
        var r = post("/api/admin/alunos/importacao", lista, ADMIN)
                .andExpect(jsonPath("$[0].situacao").value("NOVO"))
                .andExpect(jsonPath("$[1].situacao").value("JA_ESTAVA"))
                .andExpect(jsonPath("$[1].acesso").isEmpty())
                .andExpect(jsonPath("$[2].motivo").value("E-mail repetido na lista."))
                .andExpect(jsonPath("$[3].motivo").value("E-mail inválido."))
                .andExpect(jsonPath("$[4].motivo").value("Falta o nome."))
                .andExpect(jsonPath("$[5].motivo").value("É uma conta da equipe."))
                .andExpect(jsonPath("$[6].motivo").value("Falta o CPF."))
                .andExpect(jsonPath("$[7].motivo").value("CPF inválido."))
                .andExpect(jsonPath("$[8].motivo").value("CPF repetido na lista."));
        var acesso = ler(r, "$[0].acesso");
        assertThat(matriculas("dani@teste.invalid", 10)).isEqualTo(1);

        // A mesma lista de novo não duplica; noutra turma, só matricula.
        post("/api/admin/alunos/importacao", lista, ADMIN).andExpect(jsonPath("$[0].situacao").value("JA_ESTAVA"));
        post("/api/admin/alunos/importacao", lista.replace("[10]", "[11]"), ADMIN)
                .andExpect(jsonPath("$[1].situacao").value("JA_TINHA_CONTA"));
        assertThat(matriculas("dani@teste.invalid", 10)).isEqualTo(1);

        // O link de acesso cria a senha uma vez só.
        mvc.perform(get("/api/cadastro/acesso/" + acesso)).andExpect(jsonPath("$.email").value("dani@teste.invalid"));
        publico("/api/cadastro/acesso/" + acesso, "{\"senha\": \"" + NOVA + "\"}").andExpect(status().isOk())
                .andExpect(cookie().exists(FiltroDaSessao.COOKIE));
        publico("/api/cadastro/acesso/" + acesso, "{\"senha\": \"outra-senha-qualquer\"}").andExpect(status().isNotFound());
        login("dani@teste.invalid", NOVA).andExpect(status().isOk());
    }

    @Test
    void oLinkDeAcessoEDeUmAlunoSoESoAEquipeGera() throws Exception {
        var acesso = ler(post("/api/admin/alunos/" + ALUNO + "/acesso", "{}", ADMIN), "$.token");
        // Trocar o id do dono, ou o prazo, quebra a assinatura.
        mvc.perform(get("/api/cadastro/acesso/" + acesso.replaceFirst("^2\\.", "1."))).andExpect(status().isNotFound());
        mvc.perform(get("/api/cadastro/acesso/2.99999999999." + acesso.split("\\.")[2])).andExpect(status().isNotFound());
        // A senha antiga vale até ele criar a nova.
        login("bruno@teste.invalid", SENHA).andExpect(status().isOk());

        post("/api/admin/alunos/" + ADMIN + "/acesso", "{}", ADMIN).andExpect(status().isNotFound());
        post("/api/admin/alunos/" + ALUNO + "/acesso", "{}", ALUNO).andExpect(status().isForbidden());
        post("/api/admin/convites", "{\"turma\": 10}", ALUNO).andExpect(status().isForbidden());
        post("/api/admin/alunos/importacao", "{\"alunos\": []}", ALUNO).andExpect(status().isForbidden());
    }

    /** O CPF é obrigatório, é de uma conta só, e o que já está gravado não é trocado por ninguém. */
    @Test
    void oCpfEObrigatorioEDeUmaContaSo() throws Exception {
        var token = link("{\"turma\": 10}");
        cadastrar(token, "Dani", "dani@teste.invalid", "", NOVA, false).andExpect(status().isUnprocessableContent());
        cadastrar(token, "Dani", "dani@teste.invalid", "12345678900", NOVA, false).andExpect(status().isBadRequest());
        cadastrar(token, "Dani", "dani@teste.invalid", "529.982.247-25", NOVA, false).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT cpf FROM users WHERE email = 'dani@teste.invalid'", String.class))
                .isEqualTo("52998224725");
        cadastrar(token, "Dani 2", "dani2@teste.invalid", "52998224725", NOVA, false).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Este CPF já está em outra conta, com outro e-mail."));

        // Quem se cadastrou antes de o CPF ser pedido ganha o dele ao entrar por um link.
        cadastrar(token, "", "bruno@teste.invalid", "11144477735", SENHA, true).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT cpf FROM users WHERE id = ?", String.class, ALUNO)).isEqualTo("11144477735");
        post("/api/admin/alunos/importacao", """
                {"alunos": [{"nome": "Bruno", "email": "bruno@teste.invalid", "cpf": "52998224725"}]}""", ADMIN)
                .andExpect(jsonPath("$[0].motivo").value("A conta deste e-mail tem outro CPF."));
    }
}
