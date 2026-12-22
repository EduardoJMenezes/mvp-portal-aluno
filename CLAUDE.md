# Contexto do projeto

POC (não é produto) que demonstra uma tese: **o professor opera a plataforma
conversando com o Claude**, via MCP, e o que ele aprova aparece na hora para os
alunos certos.

O norte é [docs/MVP-ESPECIFICACAO.md](docs/MVP-ESPECIFICACAO.md), escrito antes
do código. Leia antes de propor qualquer coisa: ele define escopo, prioridades
e o que está deliberadamente **fora** (§20 e §24). As decisões de implementação
estão em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

Projeto **independente**: não tem relação com o `mcp-hub` / `natto-agents` nem
com os outros MCPs da casa. Não puxe convenções deles (token de borda ES256,
catálogo `ia_mcp_server`, portas) — aqui a stack e a autenticação são próprias.

## Duas aplicações, um banco

Desde a migração, `api/` é uma aplicação **Spring Boot** que atende **todas as
tools do MCP**: um endpoint por tool, em `/comandos/<nome>`, e um comando é uma
transação. `mcp/` continua em Python e faz três coisas: serve o **portal**
(aluno, professor, materiais, aulas ao vivo, ainda em SQLAlchemy), hospeda o
**servidor MCP**, e é o **adaptador** que traduz cada tool numa chamada HTTP à
API (`mcp/app/mcp_server/api.py`).

O que ficou de lógica no Python é o que precisa de biblioteca que só existe
lá: o Vimeo (`app/integracoes/vimeo/`), o leitor de .docx (`app/leitor_docx.py`)
e o recorte de figura com Pillow (`app/imagens.py`). Tudo que é **estado**
atravessa a ponte.

* **O adaptador não abre conexão com o banco.** Isso agora é garantido pela
  arquitetura: não há `SessionLocal` em `mcp_server/`. O portal abre, porque o
  portal ainda é o dono daquele código.
* **Dois donos do schema, um validador.** O Python migra por
  `app/migracoes.py`; o Java sobe com `ddl-auto: validate` e Flyway
  `baseline-version: 1` (V1 é o `pg_dump` do schema do Python). Mudou
  `models.py` sem acertar a entidade Java? O deploy da API falha na partida —
  alto, que é o que se quer.
* **Três credenciais, três portas.** `/comandos/**` exige `X-Servico` (token de
  serviço) **e** `X-Operador` (id, com o papel relido no banco a cada chamada);
  `/interno/**` exige só o `X-Servico`, e a credencial de verdade vai no corpo
  (login do GitHub, token Bearer, token do link de envio); o resto é negado.
* **O canal não vai em cabeçalho.** Quem chega pela porta de comandos é o MCP,
  e o Java fixa `Canal.MCP`. Sem campo para mentir, nenhum agente se passa pelo
  professor no navegador para escapar do `exigir_humano_no_portal`.
* **Os testes da ponte sobem a API de verdade** (fixture `api_java` no
  `mcp/tests/conftest.py`, via `API_JAR`). Testar as tools sem ela é testar o
  `httpx`.

O padrão do lado Java está em [docs/PADRAO-JAVA.md](docs/PADRAO-JAVA.md).

```bash
cd api && ./mvnw -B verify          # 116 testes, Postgres por Testcontainers
```

## Regra que não se negocia

> A IA propõe. O humano aprova. O backend publica.

Antes de mexer em `services/publicacao.py`, `services/rascunhos.py` ou na tool
`publicar_rascunho`, entenda as quatro camadas descritas em
[docs/ARQUITETURA.md](docs/ARQUITETURA.md#a-regra-que-sustenta-a-poc-6). Fora a
montagem do curso (abaixo), nenhuma mudança pode abrir um caminho em que questão
ou simulado chegue ao aluno sem aprovação humana gravada em
`drafts.aprovado_por_id`. `mcp/tests/test_publicacao.py`
existe para travar isso — se um teste de lá começar a falhar, o problema é a
mudança, não o teste.

**Montar o curso não pede aprovação (decidido em 17/10/2026).** Vídeo e linha
de aula que o Claude põe num sub-módulo (`importar_videos_como_itens`, a pasta do
Vimeo, `criar_questoes_como_itens`) saem publicados na hora, e a tool devolve o
link do módulo (`conferir_em`) para o professor conferir no portal com a conta
de administrador — é um link para conferir, não para aprovar. A porta é
`PublicacaoServico.publicarLinhas`: a linha de questão sem A-D ou com figura
pendente fica em rascunho, com o motivo, e sai depois pelo "Publicar" do editor
do curso ou por `publicar_rascunho`, que para rascunho de linhas de aula não
pede confirmação. O rascunho fechado assim grava quem operava, com
`aprovado_via = MONTAGEM_DO_CURSO`. A fila "Esperando aprovação" (Admin ›
Rascunhos) saiu do portal junto. Questão e simulado continuam pedindo o ok.

**Um caso à parte, escrito e fechado:** a análise escrita do aluno
(`student_analyses`) não passa por `drafts`. A do simulado só chega a ele quando
o professor libera o resultado da prova (`liberar_resultado_simulado`, com
preview e ok no chat, ou o botão do portal); a geral é só do professor. Quem
escreve é o Claude dele, pelo MCP. Não use isso de precedente para conteúdo do
curso: o porquê está em [docs/ANALISE-DO-ALUNO.md](docs/ANALISE-DO-ALUNO.md).

Duas regras de mesma natureza:

* **Segregação por turma é do backend** (§11). Não resolva no frontend.
* **Autorização é por identidade, não por canal.** O canal só decide o que
  exige um humano de fato (`exigir_humano_no_portal`).

## Comandos

```bash
brew services start postgresql@17

.venv/bin/python -m app.seed --reset      # recria o banco de demonstração
.venv/bin/python -m uvicorn app.main:app --port 8000
.venv/bin/python -m pytest mcp/tests -q

cd frontend && npm run dev                # Next.js em 3000, /api reescrito para o 8000
cd frontend && npm run build              # exporta estático em out/, que o backend serve em /
cd frontend && npm run tipos              # só o TypeScript
```

Ensaio geral dos quatro fluxos do §21, contra o servidor no ar:

```bash
.venv/bin/python scripts/verificar_fluxos.py <token-do-professor>
```

## Convenções

* **Código e comentários em português.** Nomes de domínio em português
  (`Questao`, `Turma`, `rascunho`); nomes de biblioteca ficam como são.
* **Services não conhecem HTTP nem MCP.** Levantam os erros de
  `app/errors.py`; cada borda traduz (status HTTP no REST, `ToolError` no MCP).
* **Mensagem de erro é interface.** O LLM lê e se corrige — por isso os erros
  listam o que existe ("Turma 'X' não existe. Turmas: …") em vez de só falhar.
* **Toda tool precisa de docstring**; ela é a descrição que o modelo lê. Não
  passe `description=` no decorator, senão a docstring é ignorada.
* **Tools em português, aceitando nomes** ("Extensivo 2027", "João"): quem
  chama é um modelo repetindo o que o professor disse, não um sistema com ids.
* **No portal, palavra colorida não é botão.** Tudo que faz alguma coisa usa
  `Botao`/`BotaoLink` de `frontend/components/ui.tsx`, que travam o clique
  repetido sozinhos — sem `void` no `onClick`, senão a trava não liga. O que
  pode continuar texto, e como, está em
  [docs/PADRAO-BOTOES.md](docs/PADRAO-BOTOES.md).

## Armadilhas conhecidas

* **Ordem de montagem em `main.py`.** Quem hospeda é o app do MCP; o FastAPI
  (REST + portal) entra como `Mount("/")` e fica **sempre por último**. Um mount
  em `/` casa com qualquer caminho e encerra o roteamento: com o portal na
  frente, ele sequestra `/mcp` (405 em toda chamada) e também as rotas de OAuth
  que moram na raiz — `/authorize`, `/token`, `/.well-known/...` —, e aí o
  conector do claude.ai recebe HTML onde espera JSON e desiste do servidor. Ver
  [docs/MCP-OAUTH.md](docs/MCP-OAUTH.md). O middleware `BarraFinalDoMcp` existe
  para `/mcp` e `/mcp/` serem a mesma coisa.
* **Duas credenciais, uma identidade.** O MCP aceita token Bearer opaco (Claude
  Code, scripts) e login OAuth no GitHub (claude.ai), via `MultiAuth`. As duas
  terminam nos mesmos claims, e `identidade_da_sessao()` não sabe por qual
  porta a pessoa entrou — mantenha assim. Quem entra pelo GitHub só abre sessão
  se o id numérico da conta estiver em `MCP_OAUTH_OPERADORES`, apontando para o
  e-mail de um ADMIN ou GERENCIADOR que exista no banco.
* **Nada é apagado; tudo é filtrado.** Remoção é `removido_em` preenchido
  (`models.Rastreavel`). A consequência morde em silêncio: consulta sem o
  filtro faz conteúdo removido reaparecer para o aluno. Use `selecionar()` e
  `vivos()` de [services/consultas.py](mcp/app/services/consultas.py) —
  `select()` cru num service de conteúdo é bug, não estilo. E como `unique`
  comum queimaria o nome de um módulo removido para sempre, a unicidade é
  índice parcial (`_vivo()` em `models.py`).
* **`@SQLRestriction` no Java transforma "removido" em "não existe".** É o
  equivalente do `selecionar()` do Python, e tem um preço que morde longe: um
  `@ManyToOne` para entidade filtrada vira um proxy que **estoura**
  (`ObjectNotFoundException`) quando o alvo foi removido — e derruba a listagem
  inteira por causa de uma linha. Onde o domínio já aceita ausência (os campos
  sem `optional = false`), a associação leva `@NotFound(IGNORE)`, e aí removido
  chega como `null`. Duas consequências: o Hibernate passa a buscar **eager**
  (não escreva `fetch = LAZY` junto, ou ele avisa a cada partida), e navegação
  implícita em JPQL (`qa.subassunto.id`) passa a gerar **inner join**, que
  apaga as linhas sem valor — nesses casos escreva `left join` explícito. Ver
  `Rascunho.java` e `AnalyticsServico.etiquetaDaQuestao`.
* **A linha do sub-módulo é vídeo, PDF ou questão.** A questão do acervo entra
  em simulado (`exam_questions`) ou vira linha de aula (`items.questao_id`,
  V10), onde o aluno responde **uma vez** e só então recebe gabarito, resolução
  e vídeo — antes disso eles nem saem do backend (`exercicios/`). A resposta
  fica em `item_answers`, com a alternativa marcada. A questão tem de A a D, e
  a E é opcional: nunca conte "cinco alternativas", use `Questao.completa()`.
  Ver [docs/MODELO-CONTEUDO.md](docs/MODELO-CONTEUDO.md).
* **Módulo é endereço, assunto é etiqueta.** `Modulo` carrega o "K01" e mora
  numa biblioteca: as turmas o **recebem** (`module_classes`), e uma aula pode
  ser só de algumas turmas (`item_classes`) — decisão 0011 do cofre, ver
  [docs/MODELO-CONTEUDO.md](docs/MODELO-CONTEUDO.md). `Assunto` é global e
  **nunca** leva numeração de capítulo — K03 é Estequiometria em 2026 e Tabela
  Periódica em 2025.
* **Editar e remover são diretos; publicar não.** As tools de
  [tools_estrutura.py](mcp/app/mcp_server/tools_estrutura.py) alteram na hora
  e gravam `alterado_por_id`; a confirmação é o preview no chat, escrito na
  descrição de cada uma. Não volte para formulário de confirmação (elicitation):
  o app do Claude responde a ele sozinho, sem mostrar a ninguém. Publicar questão e
  simulado continua exigindo aprovação humana em `drafts.aprovado_por_id`,
  verificada no banco; vídeo e linha de aula, não (montar o curso, acima).
* **Elicitation mudou no protocolo 2026-07-28.** Requisição iniciada pelo
  servidor não existe mais; o canal é `InputRequiredResult` (SEP-2322).
  `publicar_rascunho` implementa os dois caminhos — não simplifique para só um.
  E há um terceiro caso: cliente que não declara a capability `elicitation`
  (o claude.ai, hoje) não mostra nenhum dos dois, e o pedido vira um erro
  genérico na tela. Para ele a tool responde onde aprovar no portal.
* **Tool nova ou descrição mudada não chega sozinha ao claude.ai.** O conector
  guarda a lista de ferramentas de quando foi adicionado, e reconectar não a
  atualiza (só faz `server/discover`): depois do deploy, o professor remove o
  conector e adiciona de novo. Confirme no log, que registra cada chamada: a
  lista nova chegou quando aparece `mcp tools/list [Claude-User]`.
* **`api.vimeo.com` costuma estar bloqueado em rede corporativa.** Ver
  [docs/VIMEO.md](docs/VIMEO.md). Sem token, o backend cai no acervo de
  demonstração embutido, e a POC roda inteira assim.
* **Produção tem curso real: nunca `seed --reset` lá.** Mudança de schema é
  migração leve em [app/migracoes.py](mcp/app/migracoes.py) — `create_all`
  para tabela nova, `ALTER ... IF NOT EXISTS` para o resto, idempotente —, e o
  Dockerfile roda `python -m app.migracoes` antes de subir o servidor a cada
  deploy. Mudou `models.py`? Acrescente a alteração ao fim de `ALTERACOES`.
* **O importador de .docx não chama modelo nenhum.** O servidor lê o arquivo
  por regras ([leitor_docx.py](mcp/app/leitor_docx.py)) e cria o
  rascunho; o julgamento — revisar, completar questão pelos blocos, sugerir
  assunto — fica com o Claude na conversa, dentro da assinatura. As figuras em
  formato antigo (EMF, WMF) são convertidas pelo LibreOffice que o Dockerfile
  instala; sem ele (máquina local), elas viram `figura:pendente` e a importação
  segue. Nos prints, o servidor nem lê: o Claude transcreve e aponta o
  retângulo de cada figura, e `recortar_figura` recorta do print original — o
  retângulo vale na escala de `ver_prints`, que cabe no limite de imagem do
  modelo. Não confie no retângulo nem na conferência do Claude: em print
  pequeno ele corta o desenho e aceita; quem garante a figura inteira é a
  extensão até a faixa em branco. Ver [docs/IMPORTADOR-SIMULADO.md](docs/IMPORTADOR-SIMULADO.md).
* **Material é PDF no Postgres, servido em faixas de bytes.** A coluna é
  `EXTERNAL` (sem compressão) para o `substring` devolver um pedaço do arquivo
  sem ler o resto — é o que faz uma apostila de 323 páginas abrir na página 180.
  O leitor usa o pdf.js só para desenhar: a marcação do aluno é camada SVG
  nossa, em coordenadas relativas, porque o editor embutido do pdf.js grava
  dentro do arquivo e ao reabrir vira desenho fixo. Ver
  [docs/MATERIAIS.md](docs/MATERIAIS.md).
* **A árvore do curso é pedida por toda aba, de minuto em minuto.** O custo de
  `/api/aluno/conteudo` não pode crescer com o curso: `EstruturaServico.ramos`
  traz sub-módulos e linhas em duas consultas e o `default_batch_fetch_size`
  carrega o resto em lote. Repositório chamado dentro de laço por módulo ou por
  linha é a regressão — ela já custou 176 consultas e 324 ms por pedido —, e o
  `CustoDoConteudoTest` existe para travar isso. Medido em 08/10/2026 com 400
  alunos ao mesmo tempo: zero erro, árvore em 27 ms de servidor, teto perto de
  680 pedidos por segundo. A conta do Railway é memória, não CPU: o heap tem
  teto (`JAVA_TOOL_OPTIONS` no Dockerfile). Medições e método em
  [docs/CARGA.md](docs/CARGA.md).
* **O acerto do aluno é gravado na resposta, não calculado na leitura.**
  `exam_answers.correta` e `item_answers.correta` nascem quando ele responde, e
  nota, posição e desempenho por assunto são somados delas. Quem muda o
  gabarito de uma questão precisa regravar esse campo — é o que
  `QuestoesServico.registrarCorrecao` faz. Questão publicada se corrige mesmo
  com simulado aberto, em silêncio para o aluno; ver
  [docs/MODELO-SIMULADO.md](docs/MODELO-SIMULADO.md#corrigir-questão-com-a-prova-aberta).
* **A escrita idêntica repetida em seguida não roda de novo.** Em `/api/**`, o
  `FiltroDaRepeticao` devolve a resposta da primeira (cabeçalho `X-Repetida`)
  quando o mesmo pedido da mesma pessoa chega enquanto o primeiro roda, ou até
  2 s depois de ele dar certo sem nenhuma outra escrita no meio. Consequência
  para quem testa na mão ou por script: mandar o mesmo `POST` duas vezes
  seguidas mostra a resposta guardada, não a regra de negócio recusando. Nos
  testes Java a janela é zero (`BaseDeComando`). Mora em memória, e isso só
  vale com uma instância. Ver [docs/PADRAO-BOTOES.md](docs/PADRAO-BOTOES.md).
* **Fechar o simulado não solta o resultado.** O aluno só vê nota, gabarito,
  gráficos e análise quando o professor libera (`exams.resultado_liberado_em`),
  depois de o Claude dele escrever as análises. A pergunta "o aluno já pode
  ver?" tem um dono só, `SimuladosServico.resultadoSaiu`: resultado, histórico
  e desempenho por assunto passam por ela. Conferir `Situacao.ENCERRADO`
  sozinho na visão do aluno é o bug — entrega o resultado antes da hora. E a
  plataforma não chama modelo: `AnaliseServico` monta o resumo e guarda o
  texto; escrever é do Claude do professor.
* **Simulado: o relógio entra como parâmetro.** Os services de
  [simulados.py](mcp/app/services/simulados.py) recebem `agora`; não há job
  de entrega automática — a tentativa vencida é consolidada na próxima consulta.
  O resultado só sai depois do fechamento e de o professor liberar, e quem
  recusa é o backend. Ver
  [docs/MODELO-SIMULADO.md](docs/MODELO-SIMULADO.md).

* **Em 2027 o pagamento é fora daqui.** O aluno entra por um link de cadastro da
  turma ou pela importação da
  lista de quem pagou (`ConvitesServico`), sempre com nome, e-mail e CPF: conta de
  aluno só nasce ali, inclusive no "Cadastrar aluno"; o checkout
  do Asaas (`vendas/`) continua no código, parado. Os links não ficam no banco:
  são assinados com o `JWT_SECRET`, então trocar o segredo mata todos os que já
  foram enviados. O link de acesso leva o hash da senha atual na assinatura e
  por isso serve uma vez só.

## Nunca

* Commitar `.env` — ele carrega o token do Vimeo e o segredo do JWT.
* Guardar token em claro no banco: `api_tokens` guarda só o hash (SHA-256).
* Fazer o MCP falar direto com o banco. Ele passa pelos services, como o REST.
