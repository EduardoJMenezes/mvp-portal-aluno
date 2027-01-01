# Emblemas, avatar e sala de estudo

Gamificação, etapa 5 (decidida com o Eduardo em 03/12/2026). A etapa 4 é a
ofensiva semanal (`gamificacao/CalculoDaOfensiva.java`).

## Os emblemas

| Tipo | Código | Como se ganha |
|---|---|---|
| Capítulo | `CAP-<id do módulo>` | Fechar tudo o que conta para a ofensiva no módulo (sem nada marcado, todas as linhas publicadas) |
| Camada | `CAMADA-K` … `CAMADA-P` | Fechar todos os capítulos da camada (K tem 5, L 4, M 4, N 5, O 3, P 3) |
| Ofensiva | `OFENSIVA-1`, `-4`, `-8`, `-16`, `-32` | A primeira semana cumprida; depois, recordes de semanas seguidas |

O emblema do capítulo tem três níveis. É o mesmo emblema, com outra moldura:

* **Bronze**: fechou depois do prazo da agenda.
* **Prata**: fechou no prazo. Sem o capítulo na agenda, fechar já é prata.
* **Ouro**: fechou no prazo e acertou 80% das questões na primeira resposta.

A camada fica com o nível do capítulo mais fraco. Emblema ganho fica gravado
(`emblemas_do_aluno`) e só sobe de nível: conteúdo posto depois no capítulo, ou
uma semana perdida, não tira nada de ninguém.

O capítulo é o **módulo**, não o código "K01". O K01 de 2026 (Dispersões) e o
de 2027 (O átomo) são emblemas diferentes. A camada sai da letra do código no
nome do módulo.

## O guarda-roupa

Cada semana cumprida da ofensiva libera uma peça do avatar. Conta o total de
semanas cumpridas, não a sequência: perder uma semana não tira nada.

| Semana | Peça | | Semana | Peça |
|---|---|---|---|---|
| 1 | Jaleco | | 10 | Jaqueta |
| 2 | Óculos de proteção | | 12 | Boné |
| 3 | Béquer borbulhando | | 14 | Luminária |
| 4 | Moletom | | 15 | Óculos escuros |
| 5 | Fone de ouvido | | 18 | Balão volumétrico |
| 6 | Plantinha | | 20 | Cartola de cientista |
| 7 | Óculos redondos | | 24 | Gato de estimação |
| 8 | Gorro | | 28 | Capelo de formatura |
| 9 | Caneca de café | | | |

Cada peça tem duas **edições**, a mesma peça com outra paleta e um detalhe a
mais:

* **Veterano** (azul-marinho e dourado, estrela): para quem está há muito
  tempo estudando, 12 semanas cumpridas depois de ganhar a peça.
* **Chama** (laranja, chamas): para quem fez a mais, um recorde de semanas
  seguidas de 6, ou o número da semana da peça, o que for maior.

As regras estão em `GuardaRoupa.java` e o desenho em `frontend/lib/avatar.ts`.
Peça nova entra nos dois, com o mesmo id.

### O desenho do avatar

Pixel art de 64 x 96, de frente, no estilo streetwear (escolhido pelo Eduardo em
31/12/2026, entre três propostas). Três partes:

* `scripts/avatar/*.py` — os desenhos, um arquivo por assunto: `corpo`, `cabelos`,
  `rosto`, `roupas`, `oculos`, `chapeus`, `objetos`. Os pincéis e as paletas ficam em `base`.
* `frontend/lib/avatar-desenho.ts` — gerado por `python -B scripts/avatar/gerar.py`
  (Python 3.10+ com Pillow). Não edite à mão.
* `frontend/lib/avatar.ts` — junta as camadas e troca as cores. `Avatar.tsx` pinta
  num canvas.

Pele, cabelo e camiseta usam cores marcadas (`PELE`, `CABELO`, `MALHA`), que o
portal troca pela escolha do aluno; o resto tem cor fixa. Cada peça recebe a
edição e pode ter detalhe próprio: Veterano em azul-marinho e dourado, Chama em
laranja com fogo. Chapéu informa a linha em que o cabelo volta a aparecer, e tem
de servir em todo cabelo.

O rosto é montado em partes (olhos, sobrancelha, boca, barba, brinco e detalhe, mais
a cor dos olhos e o batom), todas livres desde o primeiro dia e sem separar por
gênero: qualquer aluno usa qualquer uma. Parte vazia é o rosto padrão, e por isso o
avatar salvo antes delas continua igual. Opção nova entra em `rosto.py`, em `ROSTO`
(`avatar.ts`) e em `GuardaRoupa.java`, com o mesmo id.

Duas poses: `sentado` (na sala, com o objeto em cima da mesa) e `em-pe` (no
guarda-roupa, objeto no chão ao lado). A lista de membros usa só a cabeça
(`soCabeca`). Use `escala` inteira, para os pixels saírem do mesmo tamanho.

O desenho foi feito com o Codex (`codex exec`, na assinatura do ChatGPT) e a
skill [Wet Pixels](https://github.com/DeadInternetStudios/wet-pixels), que é
ferramenta de desenho: nada dela entra no portal.
O fundo da sala é o laboratório do Rodrigo, também em pixel art:
`python -B scripts/sala/gerar.py` grava `frontend/components/sala/parede.png`
(1024 px, centrada: os 312 px do meio são o que o celular mostra) e `piso.png`, um
ladrilho de hexágonos que se repete. Referências ao curso: o Rodrigo, o bordão na
lousa, o Q, as apostilas de K a Q, o pôster "O curso é um átomo", a camisa e a caixa
de apostilas. Objeto novo entra como função em `gerar.py` e é chamado em `montar`.

Não há pose de costas nem de lado: na sala ninguém anda e todo lugar olha
para a frente.

## A sala de estudo

* Uma sala para o curso todo, com 24 lugares numerados. Cada aluno ocupa um
  lugar com o avatar e até 3 emblemas expostos.
* **Entrar é começar uma sessão** (13/12/2026), como no Thetawave: o aluno
  escolhe quanto tempo (25, 50, 90 ou de 10 a 180 min), escreve o objetivo
  (até 60 caracteres, passa pelo mesmo filtro do chat) e escolhe um lugar livre
  no mapa. O objetivo aparece num balão em cima do avatar e na aba "Na sala",
  junto do tempo estudado na semana. Quem a equipe silenciou continua
  estudando, mas o objetivo dele não aparece para os colegas.
* Durante a sessão: cronômetro regressivo com o objetivo embaixo, "Recolher" e
  "Segure para desistir" (1,5 s, com o dedo, o mouse ou o teclado). No fim,
  "Mais uma sessão" ou "Pausa de 5 min". Desistir deixa o aluno no lugar, de
  pausa; "Sair da sala" encerra a sessão e vaga o lugar.
* **O relógio é do servidor** (`SessoesDaSala.java`, tabela `sala_sessoes`).
  Trocar de aba ou de app não para nada. Conta do começo até o último sinal
  do aluno, limitado ao fim previsto: quem some e volta tem o buraco contado;
  quem some de vez conta até o último sinal (a sessão cai 12 h depois do fim).
  Com a sessão correndo, quem para de dar sinal continua sentado, "em outra
  aba", até o fim dela.
* **Ranking** de horas em sessão: "Esta semana" (segunda a domingo, a semana
  da ofensiva) e "Geral". Top 10, e quem está fora vê só a própria linha.
* O status sai sozinho da tela em que o aluno está: na aula do K02, no
  capítulo, lendo material, fazendo simulado.
* A sala mora no `AppShell`, num painel no canto da tela. O aluno abre a aula e
  continua na sala, sem segunda aba. Na prova de simulado o painel some.
* A conversa usa pergunta de tempos em tempos (4 s com o painel aberto, 20 s
  fechado), sem WebSocket. Presença e histórico recente moram em memória, o que
  só vale com uma instância (como o `FiltroDaRepeticao`).
* A moderação tem três camadas:
  1. O filtro (`Moderacao.java`) recusa palavrão, link, e-mail, telefone e @ de
     rede social antes de a mensagem existir.
  2. Três denúncias de alunos escondem a mensagem até a equipe olhar.
  3. A equipe remove a mensagem, devolve, ou silencia o aluno por 24 h ou até
     liberar. Faz isso pelo próprio chat ou em Turmas › Sala de estudo.
* Nada se apaga: a mensagem removida fica no banco com quem removeu.

## As artes: prompts para o ChatGPT

O portal põe a moldura (bronze, prata, ouro) e recorta a arte em círculo. A
arte é só o miolo. Suba em **Curso › Emblemas**: o portal recorta em quadrado e
reduz para 512 px. Sem arte, o portal desenha o emblema com o ícone do capítulo.

### O estilo (cole antes de cada pedido)

> Ilustração para um emblema de conquista de uma plataforma de estudos de
> química para vestibular. Formato quadrado, 1024 x 1024. Estilo ilustração
> flat moderna com leve volume e textura suave, contornos limpos, cores
> vibrantes mas não neon. Paleta base: azul royal (#2060D0), lilás (#8B6CF0),
> amarelo-ouro (#F6B400), com um toque da cor do tema. Fundo de cor sólida
> suave (lilás bem claro, #E8EFFF) preenchendo todo o quadrado. Um único objeto
> central, grande, ocupando uns 65% da imagem, centralizado (a imagem será
> recortada em círculo). Sem texto, sem letras, sem números, sem moldura, sem
> borda. Alegre e com cara de conquista de jogo.

Gere todas na mesma conversa e peça "mesmo estilo das anteriores", para a
coleção sair com a mesma cara.

### Camada K (2027)

| Emblema | Pedido depois do estilo |
|---|---|
| K01 · O átomo: da alquimia a Rutherford | Uma folha de ouro finíssima sendo atravessada por pequenas partículas alfa brilhantes, com um núcleo minúsculo e reluzente no centro e órbitas tênues ao redor; ao fundo, discreto, um frasco de alquimista. |
| K02 · O átomo: de Bohr ao atual | Um átomo com órbitas circulares de Bohr em camadas concêntricas e um elétron saltando de uma órbita para outra, soltando um fóton colorido como um pequeno arco-íris. |
| K03 · Tabela periódica | Uma tabela periódica estilizada em blocos coloridos (bloco s, p, d, f em cores diferentes), em perspectiva leve, com um dos quadradinhos se destacando e brilhando. |
| K04 · Ligações químicas | Duas esferas-átomo unidas por uma ligação brilhante, como dois ímãs se atraindo; ao redor, uma molécula de água em forma de V com nuvens de elétrons suaves. |
| K05 · Química orgânica e hidrocarbonetos | Um anel benzênico hexagonal reluzente, com uma cadeia de carbonos em zigue-zague saindo dele e uma pequena gota de petróleo dourada embaixo. |

### Camadas (o emblema de fechar a camada inteira)

| Emblema | Pedido depois do estilo |
|---|---|
| Selo do Átomo (camada K) | Um troféu em forma de átomo, com núcleo dourado e três órbitas elípticas, sobre um pedestal pequeno; raios de luz saindo de trás. Mais imponente que os emblemas de capítulo. |
| Selo do Mol (camada L) | Uma balança de laboratório dourada equilibrando um béquer e uma pilha de esferas, com o símbolo do mol sugerido apenas por formas (sem letras); raios de luz atrás. |
| Selo das Funções (camada M) | Quatro frascos coloridos (ácido, base, sal, óxido) em leque, com uma pilha elétrica e um símbolo de radiação estilizado sem texto; raios de luz atrás. |
| Selo da Energia (camada N) | Uma chama azul saindo de um bico de Bunsen, um termômetro e um relógio de velocidade, juntos como um brasão; raios de luz atrás. |
| Selo do Equilíbrio (camada O) | Uma gangorra dourada em equilíbrio perfeito com moléculas dos dois lados e setas duplas curvas ao redor; raios de luz atrás. |
| Selo dos Polímeros (camada P) | Uma longa corrente de elos-molécula enrolada em espiral, como um colar brilhante, com uma folha verde ao lado (macromoléculas naturais); raios de luz atrás. |

### Ofensiva

| Emblema | Pedido depois do estilo |
|---|---|
| Primeira reação (1 semana) | Um tubo de ensaio com um líquido lilás começando a borbulhar, com uma pequena faísca saindo da boca. |
| Faísca (4 seguidas) | Uma faísca amarela e laranja estourando, com estrelinhas, como o acender de um fósforo. |
| Combustão (8 seguidas) | Uma chama laranja viva e forte, com brasas subindo. |
| Chama azul (16 seguidas) | Uma chama azul intensa e estável, de combustão completa, saindo de um bico de Bunsen, com brilho ciano. |
| Plasma (32 seguidas) | Uma esfera de plasma violeta e rosa com raios elétricos, como uma bola de plasma de museu de ciências, muito brilhante. |

### Os outros capítulos de 2027

Quando o L01 em diante forem cadastrados, use o mesmo estilo e descreva um
objeto que represente o capítulo. Um por capítulo, sem texto. O sumário de
29/11/2026 tem a lista: L01 Estados físicos e separação de misturas, L02
Cálculos químicos e gases, L03 Estequiometria, L04 Nox e redox, M01 Funções
inorgânicas, M02 Funções orgânicas, M03 Eletroquímica, M04 Radioatividade, N01
Dispersões, N02 Coligativas, N03 Propriedades físicas dos orgânicos, N04
Termoquímica, N05 Cinética, O01 Equilíbrio molecular, O02 Equilíbrio iônico,
O03 Isomeria, P01 Reações orgânicas, P02 Polímeros, P03 Macromoléculas
naturais.
