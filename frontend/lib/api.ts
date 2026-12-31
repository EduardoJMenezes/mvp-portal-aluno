"use client";

// Cliente da API. A sessão viaja no cookie httpOnly que o backend grava no
// login: aqui não há token, e o JavaScript nunca o vê.

import { useCallback, useEffect, useState } from "react";
import type { Edicao, Lugar, Visual } from "./avatar";

const TEMPO_LIMITE_MS = 15_000;

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Frase para a tela a partir da resposta: o `detail` do backend já vem em
// português; sem ele, a frase sai do status, nunca do texto do proxy.
async function mensagemDeErro(resposta: Response): Promise<string> {
  const corpo: unknown = await resposta.json().catch(() => null);
  const detail = corpo && typeof corpo === "object" ? (corpo as { detail?: unknown }).detail : undefined;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const campos = detail
      .map((e) => (Array.isArray(e?.loc) ? String(e.loc[e.loc.length - 1]) : ""))
      .filter(Boolean);
    return campos.length ? `Campos inválidos: ${[...new Set(campos)].join(", ")}.` : "Dados inválidos.";
  }
  if (resposta.status === 429) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (resposta.status >= 502 && resposta.status <= 504)
    return `Servidor indisponível no momento (HTTP ${resposta.status}). Tente de novo em alguns segundos.`;
  if (resposta.status >= 500) return `Erro interno no servidor (HTTP ${resposta.status}). Tente de novo em instantes.`;
  return `Falha na requisição (HTTP ${resposta.status}).`;
}

// Rotas que respondem 401 como parte do próprio fluxo, sem mandar para o login.
const SEM_REDIRECIONAR = ["/login", "/demo/entrar", "/conta/senha", "/eu"];

type Opcoes = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit };

export async function pedir<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { json, headers, ...resto } = opcoes;
  const cabecalhos: Record<string, string> = { ...(headers as Record<string, string>) };
  let body = opcoes.body;
  if (json !== undefined) {
    cabecalhos["content-type"] = "application/json";
    body = JSON.stringify(json);
  }

  let resposta: Response;
  try {
    resposta = await fetch(`/api${caminho}`, {
      ...resto,
      body,
      headers: cabecalhos,
      credentials: "same-origin",
      signal: resto.signal ?? AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (ex) {
    if (ex instanceof DOMException && ex.name === "TimeoutError")
      throw new ErroApi(0, "O servidor demorou demais para responder. Tente de novo.");
    if (ex instanceof DOMException && ex.name === "AbortError") throw new ErroApi(0, "Requisição cancelada.");
    throw new ErroApi(0, "Não foi possível falar com o servidor. Verifique a conexão e tente de novo.");
  }

  if (!resposta.ok) {
    const mensagem = await mensagemDeErro(resposta);
    if (typeof window !== "undefined") {
      if (resposta.status === 401 && !SEM_REDIRECIONAR.includes(caminho)) {
        const volta = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.assign(`/entrar/?volta=${volta}`);
      } else if (resposta.status === 403 && mensagem.startsWith("Troque a senha temporária") && !window.location.pathname.startsWith("/conta")) {
        // Já na "Minha conta", mandar para lá de novo recarregaria a página sem parar.
        window.location.assign("/conta/?trocar=1");
      }
    }
    throw new ErroApi(resposta.status, mensagem);
  }
  return (await resposta.json()) as T;
}

/** Carrega na montagem e quando as dependências mudam; `recarregar` para depois de uma ação. */
export function useDados<T>(carregar: () => Promise<T>, dependencias: unknown[] = [], aCadaSegundos?: number) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const executar = useCallback(carregar, dependencias);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      setDados(await executar());
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível carregar.");
    } finally {
      setCarregando(false);
    }
  }, [executar]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // Recarga silenciosa: sem esqueleto de carregando, e erro de rede passageiro não apaga a tela.
  useEffect(() => {
    if (!aCadaSegundos) return;
    const id = setInterval(() => void executar().then(setDados, () => {}), aCadaSegundos * 1000);
    return () => clearInterval(id);
  }, [executar, aCadaSegundos]);

  return { dados, erro, carregando, recarregar, setDados };
}

/**
 * Abre o endereço numa aba nova. A aba abre agora, no clique, e recebe o endereço quando ele
 * chega: se esperarmos a resposta para abrir, o navegador trata como pop-up e barra.
 */
export async function abrirEmNovaAba(pedirEndereco: () => Promise<{ url: string }>) {
  const aba = window.open("", "_blank");
  try {
    const { url } = await pedirEndereco();
    if (aba) aba.location.href = url;
    else window.location.href = url;
  } catch (ex) {
    aba?.close();
    throw ex;
  }
}

// --- tipos -------------------------------------------------------------------

export type Papel = "ADMIN" | "GERENCIADOR" | "ALUNO";
export type StatusConteudo = "RASCUNHO" | "PUBLICADO";
export type Situacao = "RASCUNHO" | "AGENDADO" | "ABERTO" | "ENCERRADO";

export type Usuario = {
  id: number;
  nome: string;
  email: string;
  papel: Papel;
  turmas: string[];
  trocar_senha: boolean;
  /** O professor vendo o portal como um aluno desta turma (a prévia do aluno). */
  previa?: { turma_id: number; turma: string } | null;
};

export type Video = {
  id: number;
  titulo: string;
  bloqueado: boolean;
  motivo?: string;
  vimeo_id?: string;
  embed_url?: string | null;
  thumbnail_url?: string | null;
  duracao_segundos?: number | null;
};

/** `turmas`: vazia é "toda turma do módulo"; com nomes, a aula é só delas (decisão 0011). */
/** O PDF que uma aula leva (decisão 0013); abre no leitor de materiais. */
export type MaterialLigado = { material_id: number; titulo: string };
/**
 * A questão da linha. O professor recebe o começo do enunciado (`resumo`); o aluno, se já
 * respondeu e se acertou — o enunciado vem quando ele abre a linha.
 */
export type QuestaoDaLinha = { questao_id: number; resumo?: string; status?: StatusConteudo; respondida?: boolean; correta?: boolean | null };
/**
 * Sem `video_id`, a linha é só o PDF de `material` ou a `questao` que o aluno responde ali.
 * `concluido` só vem para o aluno: ele já assistiu o vídeo, abriu o PDF ou respondeu a questão.
 */
/** O assunto de um conteúdo, com os ids: é o que a linha do curso mostra e troca. */
export type EtiquetaDaLinha = { assunto_id: number; assunto: string; subassunto_id?: number | null; subassunto?: string | null };

/**
 * `assuntos`: o assunto do que há na linha (a questão, o vídeo ou o PDF). É do conteúdo, não da linha;
 * hoje é um só, mas vem em lista porque a ligação aceita vários.
 */
export type ItemCurso = { id: number; nome: string; ordem: number; status: StatusConteudo; video_id: number | null; vimeo_id?: string | null; embed_url?: string | null; duracao_segundos?: number | null; assuntos?: EtiquetaDaLinha[]; video?: Video | null; turmas?: string[]; material?: MaterialLigado | null; questao?: QuestaoDaLinha | null; concluido?: boolean };

/** Aula assistida. `posicao_segundos`: de onde o vídeo continua. */
export type ProgressoDoItem = { item_id: number; concluido: boolean; posicao_segundos: number };
export type AlunoNoProgresso = { id: number; nome: string; email: string; concluidos: number; total: number; ultima_atividade: string | null };
export type ProgressoDaTurma = { turma_id: number; turma: string; total: number; alunos: AlunoNoProgresso[] };
export type ItemDoProgresso = {
  id: number;
  nome: string;
  tipo: "VIDEO" | "PDF" | "QUESTAO";
  concluido: boolean;
  concluido_em: string | null;
  posicao_segundos: number | null;
  duracao_segundos: number | null;
  correta: boolean | null;
};
export type ProgressoDoAluno = {
  aluno_id: number;
  aluno: string;
  ultima_atividade: string | null;
  turmas: {
    turma_id: number;
    turma: string;
    concluidos: number;
    total: number;
    modulos: { id: number; nome: string; concluidos: number; total: number; submodulos: { nome: string; itens: ItemDoProgresso[] }[] }[];
  }[];
};
/** A questão da aula. Gabarito e resolução só chegam depois da resposta (ou para o professor). */
export type Exercicio = {
  item_id: number;
  nome: string;
  questao_id: number;
  enunciado: string;
  /** Somatória: as alternativas são os itens ("01", "02", "04"…), e `marcada` e `gabarito`, somas ("15"). */
  somatoria: boolean;
  /** Verdadeiro ou falso: itens pelo número ("1", "2"…), e `marcada` e `gabarito`, sequências ("FVVFF"). */
  verdadeiro_falso: boolean;
  alternativas: Record<string, string>;
  respondida: boolean;
  marcada: string | null;
  correta: boolean | null;
  respondido_em: string | null;
  gabarito: string | null;
  resolucao_comentada: string | null;
  resolucao: Video | null;
  /** Por letra: por que a alternativa está certa ou errada. Só chega depois da resposta. */
  comentarios?: Record<string, string>;
  /** A correção espera a última questão do sub-módulo; `faltam` diz quantas ainda faltam (0: já saiu). */
  gabarito_no_fim: boolean;
  faltam: number | null;
};
/** A análise de quem terminou as questões de uma seção. Rasa de propósito: a profunda é do professor. */
export type LigacaoDaAnalise = { item_id: number; secao_id: number; nome: string };
/** `turma_acertou`: % dos colegas (ele fora) que acertaram; nulo se nenhum respondeu. */
export type QuestaoDaAnalise = { item_id: number; nome: string; correta: boolean; assunto: string | null; subassunto: string | null; turma_acertou: number | null; colegas: number };
export type AnaliseDaSecao = {
  modulo_id: number;
  modulo: string;
  secao_id: number;
  secao: string;
  /** Respondeu todas e a correção saiu; antes disso só `faltam` vem preenchido. */
  pronta: boolean;
  faltam: number;
  acertos: number;
  total: number;
  percentual: number;
  questoes: QuestaoDaAnalise[];
  por_assunto: { assunto: string; acertos: number; questoes: number; percentual: number; media_da_turma: number; alunos_na_media: number }[];
  sobre_os_acertos: string | null;
  sobre_os_erros: string | null;
  /** As erradas, da que a turma mais acertou para a que menos acertou. */
  erros: QuestaoDaAnalise[];
  /** Só do lado bom ("entre os 25% melhores", "acima da metade"); nulo no resto. */
  posicao: string | null;
  /** Os próximos passos: três no máximo. */
  para_estudar: { ponto: string; questoes: LigacaoDaAnalise[]; videos: LigacaoDaAnalise[] }[];
};
/** Aula ao vivo agendada no sub-módulo, enquanto a gravação não chegou. ENCERRADA aqui é "processando". */
export type AulaNoCurso = { aula_id: number; titulo: string; inicio_em: string; minutos: number; estado: Aula["estado"]; abre_em: string; material?: MaterialLigado | null };
/** `gabarito_no_fim`: a correção das questões daqui só sai depois da última. */
export type SubModulo = { id: number; nome: string; tipo: string; ordem: number; itens: ItemCurso[]; aulas?: AulaNoCurso[]; gabarito_no_fim?: boolean; conta_para_ofensiva?: boolean };

/** `turmas`: as que recebem o módulo, que mora numa biblioteca (decisão 0011). Só o professor recebe. */
/**
 * `icone` e `foto_versao` são a capa do cartão: com foto, vale a foto; sem as duas, o portal
 * escolhe o ícone pelo nome (lib/icones.ts).
 */
export type Modulo = { id: number; nome: string; ordem: number; categoria?: string | null; turma: string; turmas?: string[]; submodulos: SubModulo[]; icone?: string | null; foto_versao?: number | null };
export type ModuloDaBiblioteca = { id: number; nome: string; ordem: number; categoria?: string | null; turmas: string[] };
export type ConteudoDaTurma = { turma: string; turma_id: number; modulos: Modulo[] };

/** A categoria livre de cada feature (decisão 0009): o botão do menu recorta a feature por ela. */
export type ComCategoria = { categoria?: string | null };

/** O filtro do botão casa com a categoria do item. Sem filtro, casa com tudo. */
export function casaCategoria(filtro: string | null | undefined, categoria: string | null | undefined) {
  return !filtro?.trim() || filtro.trim().toLowerCase() === (categoria ?? "").toLowerCase();
}

export type Funcionalidade = "CURSO" | "AULAS" | "SIMULADOS" | "MATERIAIS" | "AGENDA";

/** O que um evento da agenda abre (decisão 0012). `modulo_id` vem junto da aula, que abre no módulo. */
export type TipoDeLigacao = "AULA" | "MODULO" | "AULA_AO_VIVO" | "SIMULADO";
export type DestinoDoEvento = { tipo: TipoDeLigacao; id: number; modulo_id?: number | null; nome: string };
export type EventoDaAgenda = {
  /** Nulo na aula ao vivo e no simulado, que entram na agenda sozinhos e mudam na tela deles. */
  evento_id: number | null;
  titulo: string;
  descricao?: string | null;
  inicio_em: string;
  fim_em?: string | null;
  categoria?: string | null;
  turmas: string[];
  destino?: DestinoDoEvento | null;
  /** A hora do evento já passou: o conteúdo ligado já saiu. */
  liberado: boolean;
  origem: "AGENDA" | "CRONOGRAMA" | "AULA_AO_VIVO" | "SIMULADO";
  /** Do cronograma, mas com horário só desta turma. */
  ajustado: boolean;
};

/** O cronograma integrado: o horário de cada turma e um assunto por semana, que vale para todas. */
export type HorarioDaTurma = { turma_id: number; turma: string; dia: number; inicio: string; fim: string; primeira_aula: string; ultima_aula: string; recebe_videoaula: boolean };
export type AulaDaSemana = { turma: string; inicio_em: string; fim_em?: string | null; situacao: "NORMAL" | "AJUSTADA" | "SEM_AULA" };
export type AssuntoDaSemana = { modulo_id?: number | null; nome: string; aulas: AulaDaSemana[] };
export type SemanaDoCronograma = { semana: string; assuntos: AssuntoDaSemana[] };
export type Cronograma = { horarios: HorarioDaTurma[]; semanas: SemanaDoCronograma[]; escondidos: string[]; avisos: string[] };
export type DadosDoEvento = {
  titulo?: string;
  descricao?: string;
  inicio_em?: string;
  fim_em?: string | null;
  categoria?: string;
  turmas?: string[];
  ligacao?: { tipo: TipoDeLigacao | "NENHUMA"; id?: number | null };
};
export type BotaoDoMenu = { rotulo: string; funcionalidade: Funcionalidade; categoria?: string | null };
/** AGORA: aula no ar dentro do destino do botão. EM_BREVE: a sala já abriu (15 min antes). */
export type BotaoDoAluno = BotaoDoMenu & { ao_vivo?: "AGORA" | "EM_BREVE" | null };
export type MenuDaTurma = { turma_id: number; turma: string; padrao: boolean; botoes: BotaoDoMenu[] };

export type Turma = {
  id: number;
  nome: string;
  alunos: number;
  modulos: number;
  itens_publicados: number;
  itens_em_rascunho?: number;
};

export type SimuladoResumo = {
  simulado_id: number;
  titulo: string;
  status: StatusConteudo;
  situacao: Situacao;
  turmas: string[];
  abre_em: string | null;
  fecha_em: string | null;
  duracao_minutos: number | null;
  total_questoes: number;
  tentativas?: number;
  minha_prova?: { iniciada: boolean; entregue: boolean; prazo_em: string | null };
  resultado_disponivel?: boolean;
  categoria?: string | null;
  /** Para o professor: quando ele liberou o resultado aos alunos. Nulo: ainda não liberou. */
  resultado_liberado_em?: string | null;
};

export type QuestaoDaProva = {
  ordem: number;
  questao_id: number;
  enunciado: string;
  alternativas: Record<string, string>;
  marcada?: string | null;
};

export type Prova = SimuladoResumo & {
  estado: "AGENDADO" | "EM_ANDAMENTO" | "ENTREGUE" | "ENCERRADO";
  prazo_em?: string;
  segundos_restantes?: number;
  questoes?: QuestaoDaProva[];
  entregue_automaticamente?: boolean;
  resultado_em?: string;
  /** O simulado fechou, o aluno fez a prova e o professor ainda não liberou o resultado. */
  aguardando_resultado?: boolean | null;
};

/**
 * Uma linha do curso do próprio aluno que trata do ponto fraco: `VIDEO` e `PDF` para estudar,
 * `QUESTAO` para uma que ele ainda não respondeu, `ERRO` para uma que respondeu e errou.
 */
export type LinhaParaRevisar = { tipo: "VIDEO" | "PDF" | "QUESTAO" | "ERRO"; item_id: number; modulo_id: number; modulo: string; nome: string };
/** `no_curso`: o que há sobre o tópico no curso do aluno; `videos`: os demais vídeos do acervo. */
/** `assunto_id` e `subassunto_id` (nulo: é do assunto) só vêm na devolutiva do aluno, para a tela ligar o material ao assunto. */
export type Recomendacao = { topico: string; erros: number; videos: Video[]; no_curso?: LinhaParaRevisar[]; assunto_id?: number | null; subassunto_id?: number | null };

/**
 * A devolutiva por assunto, juntando questão de aula e de simulado. `percentual` é o acerto cru;
 * `ajustado` é o mesmo puxado para a média de quem respondeu, tanto mais quanto menos respostas
 * houver — é ele que ordena e que define o `nivel`.
 */
export type NivelNoAssunto = "ATENCAO" | "DESENVOLVENDO" | "BEM";
export type LinhaDaDevolutiva = {
  id: number;
  nome: string;
  respostas: number;
  acertos: number;
  percentual: number;
  ajustado: number;
  nivel: NivelNoAssunto;
  da_aula: number;
  de_simulado: number;
};
export type AssuntoNaDevolutiva = LinhaDaDevolutiva & { subassuntos: LinhaDaDevolutiva[] };
export type Devolutiva = {
  respostas: number;
  acertos: number;
  percentual: number | null;
  sem_assunto: number;
  questoes_sem_assunto: number;
  assuntos: AssuntoNaDevolutiva[];
  onde_revisar: Recomendacao[];
};
/** A análise escrita do aluno. Os blocos sem o que dizer vêm nulos. */
export type TextoDaAnalise = { ponto_principal: string; padroes: string | null; melhorou: string | null; proximos_passos: string | null; escrita_em: string };
/** `simulado` nulo: é a análise geral, que só o professor vê. `oculta` só vale na do simulado. */
export type AnaliseParaOProfessor = {
  aluno_id: number;
  aluno: string;
  simulado: string | null;
  analise: TextoDaAnalise | null;
  oculta: boolean;
  escrita_por: string | null;
  anteriores: TextoDaAnalise[];
};
export type AlunoNoSimulado = {
  aluno_id: number;
  aluno: string;
  posicao: number;
  acertos: number;
  em_branco: number;
  percentual: number;
  entregue_automaticamente: boolean;
  tem_analise: boolean;
  analise_oculta: boolean;
};
/** `erro_mais_comum`: a alternativa errada mais marcada, com o que o professor comentou nela. */
export type QuestaoMaisErrada = {
  ordem: number;
  questao_id: number;
  enunciado: string;
  assunto: string | null;
  subassunto: string | null;
  gabarito: string;
  percentual_acerto: number;
  em_branco: number;
  erro_mais_comum: string | null;
  quantos_marcaram: number | null;
  comentario_do_erro: string | null;
};
/** O simulado depois da prova, para o professor. */
export type VisaoDoSimulado = {
  simulado_id: number;
  titulo: string;
  situacao: Situacao;
  resultado_liberado_em: string | null;
  matriculados: number;
  participantes: number;
  media: number | null;
  com_analise: number;
  questoes: number;
  questoes_sem_comentario: number;
  por_assunto: { assunto: string; questoes: number; percentual: number }[];
  mais_erradas: QuestaoMaisErrada[];
  alunos: AlunoNoSimulado[];
};
/**
 * A leitura é sobre o que ele respondeu: `nivel` e `acerto_no_que_respondeu` saem só das questões em
 * que marcou alguma coisa, e são nulos no assunto em que não marcou nenhuma. `colegas`: o acerto
 * dos colegas de turma nas mesmas questões, também sobre o que responderam; nulo se nenhum respondeu.
 */
export type AssuntoNoPanorama = {
  id: number;
  nome: string;
  respostas: number;
  acertos: number;
  em_branco: number;
  percentual: number;
  nivel: NivelNoAssunto | null;
  /** As que ele marcou, e o acerto só sobre elas (nulo se não marcou nenhuma). */
  respondidas: number;
  acerto_no_que_respondeu: number | null;
  colegas: number | null;
  subassuntos: { id: number; nome: string; respostas: number; respondidas: number; acertos: number; em_branco: number; percentual: number; acerto_no_que_respondeu: number | null; nivel: NivelNoAssunto | null }[];
};
/** Uma prova entregue. `encerrado` falso: ainda está aberta, e média e posição são parciais. */
export type SimuladoNoPanorama = {
  simulado_id: number;
  titulo: string;
  fechou_em: string | null;
  encerrado: boolean;
  acertos: number;
  erros: number;
  em_branco: number;
  total: number;
  percentual: number;
  media: number;
  posicao: number;
  participantes: number;
};
/** Os números por trás da análise geral. `erros`: marcou errado; `em_branco`: não marcou, em prova entregue. */
export type Panorama = {
  aluno_id: number;
  aluno: string;
  turmas: string[];
  respostas: number;
  acertos: number;
  erros: number;
  em_branco: number;
  percentual: number | null;
  /** O acerto só sobre o que ele marcou: é a leitura do que ele sabe. */
  acerto_no_que_respondeu: number | null;
  da_aula: number;
  de_simulado: number;
  colegas: number;
  por_assunto: AssuntoNoPanorama[];
  simulados: SimuladoNoPanorama[];
  curso: {
    concluidos: number;
    total: number;
    videos_vistos: number;
    videos: number;
    materiais_lidos: number;
    materiais: number;
    questoes_respondidas: number;
    questoes: number;
    questoes_certas: number;
    ultima_atividade: string | null;
  };
  analise_geral_em: string | null;
  /** Quantas respostas chegaram depois da análise geral que está valendo; nulo sem análise. */
  respostas_novas: number | null;
};
/** Um aluno da plataforma, com ou sem turma, e o que ele já fez. `ultima_atividade`: nula se nunca fez nada. */
export type AlunoNaBusca = {
  id: number;
  nome: string;
  email: string;
  turmas: string[];
  analise_geral_em: string | null;
  cadastrado_em: string | null;
  ultima_atividade: string | null;
  aulas_concluidas: number;
  questoes_respondidas: number;
  simulados_feitos: number;
  /** Ainda não trocou a senha que recebeu. */
  senha_temporaria: boolean;
};
export type ResultadoLiberado = { simulado: string; liberado_agora: boolean; liberado_em: string; participantes: number; com_analise: number; sem_analise: number };
export type QuestaoDaAulaNaTurma = {
  item_id: number;
  item: string;
  modulo: string;
  questao_id: number;
  resumo: string;
  topico: string | null;
  gabarito: string | null;
  respostas: number;
  acertos: number;
  percentual: number;
  distribuicao: Record<string, number>;
};
export type DevolutivaDaTurma = { turma_id: number; turma: string; alunos: number; responderam: number; geral: Devolutiva; questoes_da_aula: QuestaoDaAulaNaTurma[] };

export type Resultado = {
  simulado_id: number;
  titulo: string;
  acertos: number;
  total: number;
  percentual: number;
  em_branco: number;
  entregue_automaticamente: boolean;
  posicao: number;
  participantes: number;
  questoes: (QuestaoDaProva & {
    marcada: string | null;
    em_branco: boolean;
    gabarito: string;
    correta: boolean;
    resolucao_comentada: string | null;
    resolucao: Video | null;
    comentarios?: Record<string, string>;
  })[];
  analise: Recomendacao[];
  /** O acerto do aluno em cada assunto da prova, ao lado da média de quem fez. */
  por_assunto: AssuntoNoSimulado[];
  /** A análise que o Claude do professor escreveu para ele; nula se não há. */
  analise_escrita: TextoDaAnalise | null;
  /** Só quando é o professor abrindo o resultado de um aluno: de quem é, e se a análise está oculta para ele. */
  aluno_id?: number | null;
  aluno?: string | null;
  analise_oculta?: boolean | null;
};
export type AssuntoNoSimulado = { assunto: string; questoes: number; acertos: number; percentual: number; media_da_turma: number };

export type Historico = {
  simulados: {
    simulado_id: number;
    titulo: string;
    fechou_em: string | null;
    acertos: number;
    total: number;
    percentual: number;
    posicao: number;
    participantes: number;
  }[];
  topicos: Recomendacao[];
};

export type Classificacao = { assunto: string; subassunto: string | null };

export type RascunhoResumo = {
  rascunho_id: number;
  tipo: "ITENS" | "QUESTOES" | "SIMULADO";
  status: StatusConteudo;
  resumo: string;
  turma: string | null;
  modulo: string | null;
  submodulo: string | null;
  criado_por: string;
  origem: string;
  criado_em: string;
  aprovado_por: string | null;
  aprovado_via: string | null;
  publicado_em: string | null;
};

export type Rascunho = RascunhoResumo & {
  itens: { item_id: number; nome: string; ordem: number; status: StatusConteudo; video: { vimeo_id: string; titulo: string } | null; assuntos: Classificacao[]; questao_id: number | null }[];
  questoes: {
    questao_id: number;
    enunciado: string;
    alternativas: Record<string, string>;
    gabarito: string | null;
    completa: boolean;
    resolucao_comentada: string | null;
    comentarios?: Record<string, string>;
    dificuldade: string;
    classificacao: Classificacao[];
    imagem_pendente: boolean;
    video: { vimeo_id: string; titulo: string } | null;
  }[];
  simulado?: {
    simulado_id: number;
    titulo: string;
    turmas: string[];
    abre_em: string | null;
    fecha_em: string | null;
    duracao_minutos: number | null;
    questoes: { ordem: number; questao_id: number; nova: boolean; enunciado: string; gabarito: string; imagem_pendente: boolean; resolucao: string | null; aulas?: string[] }[];
    pendencias_para_publicar: string[];
    /** Não impedem publicar: hoje, as questões da prova que também estão em aula. */
    avisos?: string[];
  };
  publicado: boolean;
  aviso: string;
};

export type Questao = {
  questao_id: number;
  enunciado: string;
  alternativas: Record<string, string>;
  dificuldade: string;
  status: StatusConteudo;
  classificacao: Classificacao[];
  imagem_pendente: boolean;
  video_resolucao_id: number | null;
  gabarito?: string;
  /** Onde a questão está no curso ("K01 › Questões da apostila › Q04"): lá o gabarito sai para quem responde. */
  aulas?: string[];
};

/** Uma questão lida de um .docx. `incompleta`: o leitor não achou enunciado, alternativa ou gabarito. */
export type QuestaoDoDocx = { numero: number | null; enunciado: string; alternativas: Record<string, string>; gabarito: string | null; resolucao_comentada: string | null; avisos: string[]; incompleta: boolean };
export type DocxLido = { arquivo: string | null; titulo: string | null; avisos: string[]; questoes: QuestaoDoDocx[] };

export type QuestaoDetalhada = Questao & {
  resolucao_comentada: string | null;
  /** Por letra: o que o aluno lê se marcar aquela alternativa. */
  comentarios?: Record<string, string>;
  figuras: { figura_id: number; parte: string }[];
  resolucao: { vimeo_id: string; titulo: string } | null;
  simulados: { simulado_id: number; titulo: string; situacao: Situacao }[];
  /** Quantas vezes a questão já foi respondida, em simulado e em aula. */
  respostas: number;
  /** As correções feitas depois de publicada. `antes`: como o aluno a lia até ali. */
  historico: { quando: string; quem: string; resumo: string; antes: string }[];
};

export type SimuladoDoProfessor = SimuladoResumo & {
  rascunho_id: number | null;
  questoes: {
    ordem: number;
    questao_id: number;
    enunciado: string;
    alternativas: Record<string, string>;
    gabarito: string;
    imagem_pendente: boolean;
    resolucao_comentada: string | null;
    resolucao: string | null;
    aulas?: string[];
  }[];
  pendencias_para_publicar: string[];
};

export type Estatisticas = {
  simulado: string;
  simulado_id: number;
  turmas: string[];
  situacao: Situacao;
  parcial: boolean;
  alunos_matriculados: number;
  alunos_responderam: number;
  encontrou_dados: boolean;
  mensagem?: string;
  media_percentual?: number;
  por_questao?: {
    ordem: number;
    questao_id: number;
    enunciado: string;
    topico: string | null;
    gabarito: string;
    acertos: number;
    em_branco: number;
    percentual_acerto: number;
    distribuicao: Record<string, number>;
  }[];
  por_aluno?: { aluno: string; acertos: number; total: number; percentual: number; entregue: boolean }[];
  maior_dificuldade?: { questao_id: number; topico: string | null; enunciado: string; percentual_acerto: number } | null;
};

export type Ranking = {
  simulado_id: number;
  titulo: string;
  situacao: Situacao;
  parcial: boolean;
  participantes: number;
  ranking: { posicao: number; aluno: string; turmas: string[]; acertos: number; total: number; percentual: number; entregue_automaticamente: boolean }[];
};

export type Desempenho = {
  aluno: string;
  encontrou_dados: boolean;
  mensagem?: string;
  simulado?: string;
  simulado_id?: number;
  turmas?: string[];
  situacao?: Situacao;
  entregue?: boolean;
  entregue_automaticamente?: boolean;
  acertos?: number;
  em_branco?: number;
  total_questoes?: number;
  percentual?: number;
  questoes?: { ordem: number; questao_id: number; enunciado: string; topico: string | null; marcada: string | null; gabarito: string; correta: boolean }[];
  erros_por_topico?: [string, number][];
  recomendacoes?: Recomendacao[];
};

export type Assunto = { id: number; nome: string; subassuntos: { id: number; nome: string }[] };

/** Aula ao vivo. O endereço da sala nunca vem em listagem: nasce no clique. */
export type Aula = {
  aula_id: number;
  titulo: string;
  descricao: string | null;
  inicio_em: string;
  minutos: number;
  status: StatusConteudo;
  /** AGUARDANDO: a porta abriu e o professor ainda não iniciou. ABERTA: a sala está no ar. */
  estado: "RASCUNHO" | "AGENDADA" | "AGUARDANDO" | "ABERTA" | "ENCERRADA";
  abre_em: string;
  grava: boolean;
  tem_sala: boolean;
  turmas: string[];
  alunos: { id: number; nome: string; email: string }[];
  gravacao_item_id: number | null;
  /** Só para o professor: para onde a gravação vai, em que pé ela está e quem esteve lá. */
  submodulo_id: number | null;
  gravacao: string | null;
  presentes: { nome: string; entrou_em: string; saiu_em: string | null }[];
  /** A gravação no curso, já publicada. */
  assistir: { modulo_id: number; item_id: number } | null;
  categoria?: string | null;
  /** A gravação da aula sem capítulo: toca na própria tela de Lives. */
  video?: Video | null;
  /** O PDF da aula; para o aluno, só depois de liberado. */
  material?: MaterialLigado | null;
  /** O PDF só aparece a partir de 00h do dia da aula. */
  material_no_dia?: boolean;
};

export type Material = {
  material_id: number;
  titulo: string;
  arquivo: string | null;
  tamanho: number;
  status: StatusConteudo;
  turmas: string[];
  alunos: { id: number; nome: string; email: string }[];
  criado_em: string | null;
  publicado_em: string | null;
  paginas_anotadas?: number;
  categoria?: string | null;
  /** Só para o professor: as aulas onde o PDF está anexado. */
  usos?: string[];
  /** O aluno recebe o PDF com o nome, o e-mail e parte do CPF dele em todas as páginas. */
  marca_dagua?: boolean;
};

/** Um traço do aluno, em coordenadas relativas à página (0 a 1). */
export type Traco =
  | { t: "caneta" | "marcatexto"; cor: string; larg: number; p: [number, number, number][] }
  | { t: "texto"; cor: string; x: number; y: number; tam: number; txt: string };

export type PaginaAnotada = { v: number; tracos: Traco[] };
export type Anotacoes = { material_id: number; paginas: Record<string, PaginaAnotada> };

/** O link de cadastro de uma turma. `aberto` falso: venceu ou bateu no limite. */
export type LinkDaTurma = {
  id: number;
  turma_id: number;
  turma: string;
  token: string;
  aberto: boolean;
  usos: number;
  limite: number | null;
  expira_em: string | null;
  criado_em: string;
  entraram: { nome: string; email: string }[];
};
/** `acesso`: o token do link em que o aluno cria a senha; nulo para quem já tem a dele. */
export type AlunoImportado = {
  nome: string;
  email: string;
  situacao: "NOVO" | "JA_TINHA_CONTA" | "JA_ESTAVA" | "ERRO";
  motivo: string | null;
  acesso: string | null;
};

export type Aluno = { id: number; nome: string; email: string; senha_temporaria: boolean; criado_em: string | null };

export type TokenMcp = { id: number; nome: string; criado_em: string | null; ultimo_uso_em: string | null; revogado: boolean };

/** O que a publicação de linhas de aula fez: quantas saíram e quais ficaram em rascunho, com o motivo. */
export type Montagem = { publicadas: number; retidas: { item_id: number; nome: string; motivo: string }[] };

export type PastaVimeo = { id: string; nome: string; dentro_de: string | null; videos: number | null; videos_com_subpastas: number | null; tem_subpasta: boolean; pai_id?: string | null };
/** Um vídeo da pasta, na ordem em que entraria no curso. `avisos`: o que impediria o aluno de assistir. */
export type VideoDaPasta = { vimeo_id: string; titulo: string; duracao_segundos: number | null; url: string | null; embed_url: string | null; thumbnail_url: string | null; avisos: string[] };
/** `pasta_id`: a pasta em que o vídeo mora no Vimeo, quando ele está em alguma. */
export type VideoVimeo = { id: string; titulo: string; url?: string | null; thumbnail_url?: string | null; duracao_segundos?: number | null; embed_url?: string | null; pasta?: string | null; pasta_id?: string | null };



const q = (parametros: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) if (valor !== undefined && valor !== null && valor !== "") p.set(chave, String(valor));
  const texto = p.toString();
  return texto ? `?${texto}` : "";
};
const seg = encodeURIComponent;

// --- chamadas ----------------------------------------------------------------

// --- vendas ---------------------------------------------------------------------

export type TipoDePlano = "MENSAL" | "UNICO";

/** Uma linha da tabela de preços do pagamento único. a_partir_de null: desde já. */
export type PrecoDoPlano = {
  a_partir_de: string | null;
  pix_centavos: number | null;
  /** Total no cartão; a parcela é o total dividido pelas parcelas. */
  cartao_centavos: number | null;
  cartao_parcelas: number;
};

export type PlanoDeVenda = {
  plano_id: number;
  nome: string;
  link: string;
  tipo: TipoDePlano;
  preco_centavos: number;
  parcelas_max: number;
  /** Só na assinatura mensal: quantas cobranças faz. null é até o aluno cancelar. */
  mensalidades: number | null;
  acesso_ate: string | null;
  ativo: boolean;
  turmas: string[];
  alunos_com_acesso: number;
  matricula_centavos: number | null;
  matricula_parcelas_max: number;
  a_venda_ate: string | null;
  precos: PrecoDoPlano[];
};

export type DadosDoPlano = Partial<{
  nome: string;
  link: string;
  tipo: TipoDePlano;
  preco_centavos: number;
  parcelas_max: number;
  /** 0 tira o limite. */
  mensalidades: number;
  acesso_ate: string | null;
  turmas: string[];
  ativo: boolean;
  /** 0 tira a matrícula. */
  matricula_centavos: number;
  matricula_parcelas_max: number;
  /** "" tira o prazo. */
  a_venda_ate: string;
  precos: PrecoDoPlano[];
}>;

export type StatusDoPedido = "AGUARDANDO" | "PAGO" | "ATRASADO" | "CANCELADO" | "REEMBOLSADO" | "EXPIRADO";

export type PedidoDeVenda = {
  pedido_id: number;
  criado_em: string;
  nome: string;
  email: string;
  plano: string;
  valor_centavos: number;
  status: StatusDoPedido;
  pago_em: string | null;
  acesso_ate: string | null;
  acesso_liberado: boolean;
  forma: FormaDoPedido | null;
  curso_centavos: number | null;
  cartao_parcelas: number | null;
  matricula_centavos: number | null;
  matricula_paga_em: string | null;
  celular: string | null;
  endereco: string | null;
  termos_versao: string | null;
  envio1_em: string | null;
  envio2_em: string | null;
};

export type FormaDoPedido = "MENSAL" | "PIX" | "CARTAO";

export type PlanoPublico = {
  nome: string;
  link: string;
  tipo: TipoDePlano;
  preco_centavos: number;
  parcelas_max: number;
  mensalidades: number | null;
  acesso_ate: string | null;
  turmas: { nome: string; modulos: number; aulas: number }[];
  matricula_centavos: number | null;
  matricula_parcelas_max: number;
  /** Pagamento único: a linha da tabela que vale hoje. */
  pix_centavos: number | null;
  cartao_centavos: number | null;
  cartao_parcelas: number | null;
  /** Até quando o preço de hoje vale; null: não muda. */
  preco_vale_ate: string | null;
  a_venda_ate: string | null;
  termos_versao: string;
};

export type SituacaoDoPedido = {
  status: StatusDoPedido;
  plano: string;
  email: string;
  pode_criar_senha: boolean;
  ja_tinha_conta: boolean;
  forma: FormaDoPedido | null;
  matricula_paga: boolean;
  /** Cartão: matrícula paga, falta abrir o pagamento do curso. */
  falta_pagar_curso: boolean;
  curso_centavos: number | null;
  cartao_parcelas: number | null;
};

/** REPARAVEL: a semana passou sem a meta, mas até o fim da quarta seguinte ainda se recupera. */
export type SituacaoDaSemana = "CUMPRIDA" | "EM_ANDAMENTO" | "REPARAVEL" | "PERDIDA" | "SEM_META";

/** Um módulo na meta da semana: o período vem da agenda, o prazo é o fim do último domingo. */
export type AndamentoDaOfensiva = {
  modulo_id: number;
  modulo: string;
  primeira_semana: string;
  ultima_semana: string;
  prazo: string;
  aulas: number;
  aulas_feitas: number;
  questoes: number;
  questoes_feitas: number;
  situacao: SituacaoDaSemana;
  /** Até quando a semana não cumprida se recupera (meia-noite de quinta). */
  prazo_do_reparo: string;
  /** Cumprida dentro do reparo. */
  reparada: boolean;
};

/** A ofensiva semanal do aluno e o top 5 do curso. Fora do top, a posição dele não vem. */
export type Ofensiva = {
  atual: number;
  recorde: number;
  cumpridas: number;
  esta_semana: string;
  situacao_da_semana: SituacaoDaSemana;
  da_semana: AndamentoDaOfensiva[];
  ultimas_semanas: { segunda: string; situacao: SituacaoDaSemana }[];
  top: { posicao: number; aluno_id: number; nome: string; semanas: number; voce: boolean }[];
  no_top: boolean;
};

// --- emblemas, avatar e sala de estudo ------------------------------------------------------------

export type TipoDeEmblema = "CAPITULO" | "CAMADA" | "OFENSIVA";
export type NivelDoEmblema = "BRONZE" | "PRATA" | "OURO" | "UNICO";

/** O que basta para desenhar um emblema: a arte que o professor subiu ou o desenho do portal. */
export type DesenhoDoEmblema = {
  codigo: string;
  tipo: TipoDeEmblema;
  nome: string;
  modulo_id?: number | null;
  icone?: string | null;
  camada?: string | null;
  arte_versao?: number | null;
};

export type Emblema = DesenhoDoEmblema & { descricao: string; nivel: NivelDoEmblema; conquistado_em: string; novo: boolean };
export type MetaDeEmblema = DesenhoDoEmblema & { como_ganhar: string; feitas: number; total: number };
export type EmblemaNaVitrine = DesenhoDoEmblema & { nivel: NivelDoEmblema };
export type EmblemaDoCatalogo = DesenhoDoEmblema & { descricao: string };

export type PecaDoGuardaRoupa = {
  id: string;
  lugar: Lugar;
  nome: string;
  semanas: number;
  liberada: boolean;
  edicoes: { edicao: Exclude<Edicao, "PADRAO">; liberada: boolean; como_ganhar: string }[];
};

export type AvatarDoAluno = { visual: Visual; vitrine: string[] };

export type Conquistas = {
  cumpridas: number;
  recorde: number;
  emblemas: Emblema[];
  proximos: MetaDeEmblema[];
  guarda_roupa: PecaDoGuardaRoupa[];
  avatar: AvatarDoAluno;
  proxima_peca: string | null;
};

export type AtividadeNaSala = "AULA" | "CAPITULO" | "LEITURA" | "SIMULADO" | "SALA" | "NAVEGANDO";

export type NaMesa = {
  usuario_id: number;
  nome: string;
  equipe: boolean;
  atividade: AtividadeNaSala;
  detalhe: string | null;
  ausente: boolean;
  voce: boolean;
  visual: Visual | null;
  vitrine: EmblemaNaVitrine[];
  /** De 1 a `Sala.lugares`. */
  lugar: number;
  /** O da sessão aberta; nulo na pausa entre uma sessão e outra. */
  objetivo: string | null;
  fim_previsto: string | null;
  segundos_na_semana: number;
};

/** A sessão de estudo, como um Pomodoro: o relógio é do servidor e corre com a aba escondida. */
export type SessaoDaSala = {
  id: number;
  objetivo: string;
  lugar: number;
  minutos: number;
  comecou_em: string;
  fim_previsto: string;
};

export type PeriodoDoRanking = "SEMANA" | "GERAL";

export type NoRankingDaSala = { posicao: number; usuario_id: number; nome: string; segundos: number; voce: boolean };

/** O top 10 e, para quem está fora dele, só a própria linha. */
/** `evolucao`: só na semana, o aluno contra ele mesmo (segundos desta semana e da semana passada inteira). */
export type RankingDaSala = { periodo: PeriodoDoRanking; desde: string | null; top: NoRankingDaSala[]; voce: NoRankingDaSala | null; evolucao: { esta_semana: number; semana_passada: number } | null };

export type MensagemDaSala = {
  id: number;
  autor_id: number;
  autor: string;
  equipe: boolean;
  texto: string;
  criada_em: string;
  reacoes: { codigo: string; total: number; minha: boolean }[];
  minha: boolean;
  denunciei: boolean;
  oculta: boolean;
};

export type Sala = {
  presentes: NaMesa[];
  mensagens: MensagemDaSala[];
  voce: {
    pode_escrever: boolean;
    silenciado: boolean;
    silenciado_ate: string | null;
    equipe: boolean;
    /** Nulo: ele não está sentado (entra escolhendo tempo, objetivo e lugar). */
    lugar: number | null;
    /** A aberta; nula na pausa. */
    sessao: SessaoDaSala | null;
  };
  reacoes: string[];
  lugares: number;
};

export type ModeracaoDaSala = {
  denunciadas: { mensagem_id: number; autor_id: number; autor: string; texto: string; criada_em: string; denuncias: number; oculta: boolean }[];
  silenciados: { usuario_id: number; nome: string; ate: string | null; motivo: string | null; por: string; desde: string }[];
  presentes: number;
};

export const api = {
  // vendas: professor
  planosDeVenda: () => pedir<PlanoDeVenda[]>("/admin/vendas/planos"),
  criarPlano: (dados: DadosDoPlano) => pedir<PlanoDeVenda>("/admin/vendas/planos", { method: "POST", json: dados }),
  editarPlano: (id: number, dados: DadosDoPlano) =>
    pedir<PlanoDeVenda>(`/admin/vendas/planos/${id}`, { method: "PATCH", json: dados }),
  pedidosDeVenda: () => pedir<PedidoDeVenda[]>("/admin/vendas/pedidos"),
  marcarEnvio: (pedido: number, envio: 1 | 2, enviado: boolean) =>
    pedir<PedidoDeVenda>(`/admin/vendas/pedidos/${pedido}/envio`, { method: "PATCH", json: { envio, enviado } }),
  // vendas: público
  planoPublico: (link: string) => pedir<PlanoPublico>(`/vendas/planos/${encodeURIComponent(link)}`),
  comprar: (
    link: string,
    dados: {
      nome: string;
      email: string;
      cpf: string;
      celular?: string;
      cep: string;
      numero: string;
      complemento?: string;
      forma?: "PIX" | "CARTAO";
      aceite_termos: boolean;
    },
  ) =>
    pedir<{ checkout: string }>(`/vendas/planos/${encodeURIComponent(link)}/comprar`, { method: "POST", json: dados }),
  situacaoDoPedido: (token: string) => pedir<SituacaoDoPedido>(`/vendas/pedidos/${encodeURIComponent(token)}`),
  pagarCurso: (token: string) =>
    pedir<{ checkout: string }>(`/vendas/pedidos/${encodeURIComponent(token)}/curso`, { method: "POST" }),
  criarSenhaDoPedido: (token: string, senha: string) =>
    pedir<{ entrou: boolean }>(`/vendas/pedidos/${encodeURIComponent(token)}/senha`, { method: "POST", json: { senha } }),

  // cadastro público: a credencial é o link
  turmaDoLink: (token: string) => pedir<{ turma: string }>(`/cadastro/${encodeURIComponent(token)}`),
  /** `entrou` falso: já existe conta com o e-mail, e falta a senha dela. */
  cadastrarPeloLink: (token: string, dados: { nome: string; email: string; cpf: string; senha: string; ja_tenho_conta: boolean }) =>
    pedir<{ entrou: boolean }>(`/cadastro/${encodeURIComponent(token)}`, { method: "POST", json: dados }),
  donoDoAcesso: (token: string) => pedir<{ nome: string; email: string }>(`/cadastro/acesso/${encodeURIComponent(token)}`),
  criarSenhaPeloLink: (token: string, senha: string) =>
    pedir<{ entrou: boolean }>(`/cadastro/acesso/${encodeURIComponent(token)}`, { method: "POST", json: { senha } }),

  saude: () => pedir<{ ok: boolean; banco: string; vimeo: string; mcp: string | null; mcp_oauth: "github" | "token-bearer"; modo_demo: boolean }>("/saude"),

  // sessão
  sessaoConfig:() => pedir<{ modo_demo: boolean; contas_demo: { nome: string; email: string; papel: Papel; turmas: string[] }[] }>("/sessao/config"),
  entrar: (email: string, senha: string) => pedir<{ usuario: Usuario }>("/login", { method: "POST", json: { email, senha } }),
  entrarDemo: (email: string) => pedir<{ usuario: Usuario }>("/demo/entrar", { method: "POST", json: { email } }),
  sair: () => pedir<{ saiu: boolean }>("/logout", { method: "POST" }),
  eu: () => pedir<Usuario>("/eu"),
  entrarNaPrevia: (turma: string) => pedir<{ turma_id: number; turma: string }>("/admin/previa", { method: "POST", json: { turma } }),
  sairDaPrevia: () => pedir<{ turma_id: null }>("/admin/previa", { method: "DELETE" }),
  trocarSenha: (senha_atual: string, nova_senha: string) =>
    pedir<{ usuario: Usuario }>("/conta/senha", { method: "POST", json: { senha_atual, nova_senha } }),

  // aluno
  conteudo: () => pedir<ConteudoDaTurma[]>("/aluno/conteudo"),
  ofensiva: () => pedir<Ofensiva>("/aluno/ofensiva"),
  conquistas: () => pedir<Conquistas>("/aluno/conquistas"),
  conquistasVistas: () => pedir<{ ok: boolean }>("/aluno/conquistas/vistas", { method: "POST" }),
  vestir: (visual: Visual, vitrine: string[]) => pedir<AvatarDoAluno>("/aluno/avatar", { method: "PUT", json: { visual, vitrine } }),

  // sala de estudo
  sala: (q: { presente: boolean; atividade?: AtividadeNaSala; modulo?: number | null; ausente?: boolean }) => {
    const p = new URLSearchParams({ presente: String(q.presente) });
    if (q.atividade) p.set("atividade", q.atividade);
    if (q.modulo) p.set("modulo", String(q.modulo));
    if (q.ausente) p.set("ausente", "true");
    return pedir<Sala>(`/sala?${p}`);
  },
  sairDaSala: () => pedir<{ ok: boolean }>("/sala/sair", { method: "POST" }),
  comecarSessao: (s: { minutos: number; objetivo: string; lugar: number; atividade?: AtividadeNaSala; modulo?: number | null }) =>
    pedir<SessaoDaSala>("/sala/sessao", { method: "POST", json: s }),
  desistirDaSessao: () => pedir<{ ok: boolean }>("/sala/sessao/desistir", { method: "POST" }),
  rankingDaSala: (periodo: PeriodoDoRanking) => pedir<RankingDaSala>(`/sala/ranking?periodo=${periodo}`),
  escreverNaSala: (texto: string) => pedir<MensagemDaSala>("/sala/mensagens", { method: "POST", json: { texto } }),
  reagir: (mensagem: number, reacao: string) => pedir<{ ok: boolean }>(`/sala/mensagens/${mensagem}/reacoes`, { method: "POST", json: { reacao } }),
  denunciar: (mensagem: number) => pedir<{ ok: boolean }>(`/sala/mensagens/${mensagem}/denuncia`, { method: "POST" }),
  moderacaoDaSala: () => pedir<ModeracaoDaSala>("/admin/sala"),
  removerDaSala: (mensagem: number) => pedir<{ ok: boolean }>(`/admin/sala/mensagens/${mensagem}`, { method: "DELETE" }),
  devolverNaSala: (mensagem: number) => pedir<{ ok: boolean }>(`/admin/sala/mensagens/${mensagem}/devolver`, { method: "POST" }),
  silenciar: (usuario_id: number, horas: number | null, motivo?: string) =>
    pedir<{ ok: boolean }>("/admin/sala/silenciados", { method: "POST", json: { usuario_id, horas, motivo } }),
  liberarNaSala: (usuario: number) => pedir<{ ok: boolean }>(`/admin/sala/silenciados/${usuario}`, { method: "DELETE" }),

  // emblemas: arte que o professor sobe
  catalogoDeEmblemas: () => pedir<EmblemaDoCatalogo[]>("/admin/emblemas"),
  subirArteDoEmblema: (codigo: string, arquivo: Blob) => {
    const corpo = new FormData();
    corpo.append("arquivo", arquivo, "arte.png");
    return pedir<{ codigo: string; arte_versao: number }>(`/admin/emblemas/${codigo}/arte`, { method: "POST", body: corpo, signal: AbortSignal.timeout(60_000) });
  },
  tirarArteDoEmblema: (codigo: string) => pedir<{ codigo: string }>(`/admin/emblemas/${codigo}/arte`, { method: "DELETE" }),
  questaoDaAula: (item: number) => pedir<Exercicio>(`/aluno/itens/${item}/questao`),
  progressoDoItem: (item: number) => pedir<ProgressoDoItem>(`/aluno/itens/${item}/progresso`),
  /** O aviso do player: onde o aluno está. Perto do fim, o backend conclui o vídeo sozinho. */
  registrarProgresso: (item: number, posicao_segundos: number, duracao_segundos: number) =>
    pedir<ProgressoDoItem>(`/aluno/itens/${item}/progresso`, { method: "POST", json: { posicao_segundos, duracao_segundos } }),
  marcarConcluido: (item: number, concluido: boolean) =>
    pedir<ProgressoDoItem>(`/aluno/itens/${item}/concluido`, { method: "PUT", json: { concluido } }),
  analiseDaSecao: (secao: number) => pedir<AnaliseDaSecao>(`/aluno/submodulos/${secao}/analise`),
  responderNaAula: (item: number, alternativa: string) =>
    pedir<Exercicio>(`/aluno/itens/${item}/responder`, { method: "POST", json: { alternativa } }),
  simulados: () => pedir<SimuladoResumo[]>("/aluno/simulados"),
  prova: (id: number) => pedir<Prova>(`/aluno/simulados/${id}`),
  responder: (id: number, questao_id: number, alternativa: string) =>
    pedir<{ registrado: boolean; respondidas: number; total: number; segundos_restantes: number }>(`/aluno/simulados/${id}/responder`, {
      method: "POST",
      json: { questao_id, alternativa },
    }),
  entregar: (id: number) => pedir<{ mensagem: string; resultado_em: string }>(`/aluno/simulados/${id}/entregar`, { method: "POST" }),
  resultado: (id: number) => pedir<Resultado>(`/aluno/simulados/${id}/resultado`),
  historico: () => pedir<Historico>("/aluno/desempenho"),
  minhaDevolutiva: () => pedir<Devolutiva>("/aluno/desempenho/assuntos"),

  // materiais
  materiais: () => pedir<Material[]>("/aluno/materiais"),
  menu: () => pedir<BotaoDoAluno[]>("/aluno/menu"),
  agenda: () => pedir<EventoDaAgenda[]>("/aluno/agenda"),

  // aulas ao vivo
  aulas: () => pedir<Aula[]>("/aluno/aulas"),
  entrarNaAula: (id: number) =>
    pedir<{ aula_id: number; titulo: string; url: string }>(`/aluno/aulas/${id}/entrar`, { method: "POST" }),
  /** O PDF sai daqui, em faixas de bytes e só com a sessão aberta. */
  // `exemplo` mostra ao professor a marca d'água de um aluno inventado; para o aluno não muda nada.
  enderecoDoMaterial: (id: number, exemplo = false) => `/api/aluno/materiais/${id}/arquivo${exemplo ? "?exemplo=true" : ""}`,
  anotacoes: (id: number) => pedir<Anotacoes>(`/aluno/materiais/${id}/anotacoes`),
  salvarAnotacao: (id: number, pagina: number, tracos: Traco[]) =>
    pedir<{ material_id: number; pagina: number; tracos: number }>(
      `/aluno/materiais/${id}/anotacoes/${pagina}`,
      { method: "PUT", json: { tracos } },
    ),

  // envio pelo link (sem login)
  envio: (token: string) =>
    pedir<{ situacao: "AGUARDANDO" | "RECEBIDO" | "EXPIRADO"; formato: "docx" | "prints"; titulo: string | null; turmas: string[]; pedido_por: string; expira_em: string }>(
      `/importacoes/${seg(token)}`,
    ),
  enviarDocx: (token: string, arquivo: File) => enviarArquivos(`/importacoes/${seg(token)}/arquivo`, "arquivo", [arquivo]),
  enviarPrints: (token: string, prints: File[]) => enviarArquivos(`/importacoes/${seg(token)}/prints`, "arquivos", prints),

  // professor: consulta
  turmas: () => pedir<Turma[]>("/admin/turmas"),
  agendaDoProfessor: (turma?: string) => pedir<EventoDaAgenda[]>(`/admin/agenda${q({ turma })}`),
  criarEvento: (dados: DadosDoEvento) => pedir<EventoDaAgenda>("/admin/agenda", { method: "POST", json: dados }),
  editarEvento: (id: number, dados: DadosDoEvento) => pedir<EventoDaAgenda>(`/admin/agenda/${id}`, { method: "PATCH", json: dados }),
  removerEvento: (id: number) => pedir<{ evento_id: number; titulo: string }>(`/admin/agenda/${id}`, { method: "DELETE" }),
  cronograma: () => pedir<Cronograma>("/admin/cronograma"),
  definirHorario: (turma: number, dados: Omit<HorarioDaTurma, "turma_id" | "turma">) =>
    pedir<Cronograma>(`/admin/cronograma/turmas/${turma}`, { method: "PUT", json: dados }),
  tirarHorario: (turma: number) => pedir<Cronograma>(`/admin/cronograma/turmas/${turma}`, { method: "DELETE" }),
  definirSemana: (semana: string, dados: { modulos: number[]; titulo?: string }) =>
    pedir<Cronograma>(`/admin/cronograma/semanas/${semana}`, { method: "PUT", json: dados }),
  desfazerAjuste: (turma: string, semana: string) =>
    pedir<Cronograma>(`/admin/cronograma/turmas/${encodeURIComponent(turma)}/ajustes/${semana}`, { method: "DELETE" }),
  biblioteca: () => pedir<ModuloDaBiblioteca[]>("/admin/biblioteca"),
  bibliotecaArvore: () => pedir<Modulo[]>("/admin/biblioteca/arvore"),
  turmasDoModulo: (modulo: number, turmas: string[]) =>
    pedir<ModuloDaBiblioteca>(`/admin/modulos/${modulo}/turmas`, { method: "PUT", json: { turmas } }),
  turmasDoItem: (item: number, turmas: string[]) =>
    pedir<{ item_id: number; turmas: string[] }>(`/admin/itens/${item}/turmas`, { method: "PUT", json: { turmas } }),
  copiarModulos: (turma: number, de: number) =>
    pedir<{ de: string; para: string; modulos: number; itens: number }>(`/admin/turmas/${turma}/modulos/copiar`, { method: "POST", json: { de: String(de) } }),
  /** O código fixo do QR da apostila: do capítulo, ou de uma seção dele. Gerar de novo devolve o mesmo. */
  gerarAtalho: (modulo: number, secao?: number) =>
    pedir<{ codigo: string; endereco_publico: string | null }>("/admin/atalhos", { method: "POST", json: { modulo, secao: secao ?? null } }),
  menuDaTurma: (turma: number) => pedir<MenuDaTurma>(`/admin/turmas/${turma}/menu`),
  definirMenu: (turma: number, botoes: BotaoDoMenu[]) =>
    pedir<MenuDaTurma>(`/admin/turmas/${turma}/menu`, { method: "PUT", json: { botoes } }),
  copiarMenu: (turma: number, de: number) =>
    pedir<MenuDaTurma>(`/admin/turmas/${turma}/menu/copiar`, { method: "POST", json: { de: String(de) } }),
  modulos: (turma: string | number) => pedir<Modulo[]>(`/admin/modulos${q({ turma })}`),
  assuntos: () => pedir<Assunto[]>("/admin/assuntos"),
  /** `ordem: "assunto"`: agrupada por assunto e sub-assunto, para quem está escolhendo questões. */
  questoes: (filtro: { assunto?: string; subassunto?: string; status?: string; dificuldade?: string; busca?: string; ordem?: "assunto" | "recentes"; limite?: number; offset?: number }) =>
    pedir<Questao[]>(`/admin/questoes${q(filtro)}`),
  desempenho: (aluno: string | number, simulado?: string | number) =>
    pedir<Desempenho>(`/admin/alunos/${seg(String(aluno))}/desempenho${q({ simulado })}`),

  progressoDaTurma: (turma: number) => pedir<ProgressoDaTurma>(`/admin/turmas/${turma}/progresso`),
  progressoDoAluno: (aluno: string | number) => pedir<ProgressoDoAluno>(`/admin/alunos/${seg(String(aluno))}/progresso`),
  devolutivaDoAluno: (aluno: string | number) => pedir<Devolutiva>(`/admin/alunos/${seg(String(aluno))}/assuntos`),
  devolutivaDaTurma: (turma: number) => pedir<DevolutivaDaTurma>(`/admin/turmas/${turma}/devolutiva`),
  alunos: (busca?: string) => pedir<AlunoNaBusca[]>(`/admin/alunos${q({ busca })}`),
  panorama: (aluno: string | number) => pedir<Panorama>(`/admin/alunos/${seg(String(aluno))}/panorama`),
  analiseDoAluno: (aluno: string | number, simulado?: number) =>
    pedir<AnaliseParaOProfessor>(`/admin/alunos/${seg(String(aluno))}/analise${q({ simulado })}`),
  ocultarAnalise: (aluno: string | number, simulado: number, oculta: boolean) =>
    pedir<AnaliseParaOProfessor>(`/admin/alunos/${seg(String(aluno))}/analise/visibilidade`, { method: "POST", json: { simulado: String(simulado), oculta } }),
  visaoDoSimulado: (simulado: number) => pedir<VisaoDoSimulado>(`/admin/simulados/${simulado}/analise`),
  resultadoDoAluno: (simulado: number, aluno: number) => pedir<Resultado>(`/admin/simulados/${simulado}/alunos/${aluno}/resultado`),
  liberarResultado: (simulado: number) => pedir<ResultadoLiberado>(`/admin/simulados/${simulado}/resultado/liberar`, { method: "POST" }),

  // turmas e alunos
  criarTurma: (nome: string) => pedir<{ id: number; nome: string }>("/admin/turmas", { method: "POST", json: { nome } }),
  editarTurma: (turma: number, dados: { nome?: string }) =>
    pedir<{ id: number; nome: string }>(`/admin/turmas/${turma}`, { method: "PATCH", json: dados }),
  /** Só a turma sem aluno sai; com aluno ou à venda num plano, o erro diz por quê. */
  removerTurma: (turma: number) => pedir<{ id: number; nome: string }>(`/admin/turmas/${turma}`, { method: "DELETE" }),
  alunosDaTurma: (turma: number) => pedir<{ turma_id: number; turma: string; alunos: Aluno[] }>(`/admin/turmas/${turma}/alunos`),
  /** Põe na turma um aluno que já existe. */
  matricular: (turma: number, email: string) =>
    pedir<{ turma: string; aluno: Aluno }>(`/admin/turmas/${turma}/alunos`, { method: "POST", json: { email } }),
  /** Cadastra um ou vários; quem já tem conta só entra na turma. */
  importarAlunos: (alunos: { nome: string; email: string; cpf: string }[], turmas: number[]) =>
    pedir<AlunoImportado[]>("/admin/alunos/importacao", { method: "POST", json: { alunos, turmas } }),
  /** O link em que o aluno cria a própria senha. */
  linkDeAcesso: (aluno: number) => pedir<{ nome: string; email: string; token: string }>(`/admin/alunos/${aluno}/acesso`, { method: "POST" }),
  linksDeCadastro: () => pedir<LinkDaTurma[]>("/admin/convites"),
  criarLinkDeCadastro: (dados: { turma: number; dias: number | null; limite: number | null }) =>
    pedir<LinkDaTurma>("/admin/convites", { method: "POST", json: dados }),
  encerrarLinkDeCadastro: (id: number) => pedir<{ encerrado: boolean }>(`/admin/convites/${id}`, { method: "DELETE" }),
  desmatricular: (turma: number, aluno: number) => pedir<{ removido: boolean }>(`/admin/turmas/${turma}/alunos/${aluno}`, { method: "DELETE" }),
  /** Tira de uma turma e põe noutra, num passo só. */
  mudarDeTurma: (de: number, aluno: number, para: number) =>
    pedir<{ aluno: string; de: string; para: string }>(`/admin/turmas/${de}/alunos/${aluno}/transferencia`, { method: "POST", json: { para } }),
  redefinirSenha: (aluno: number) => pedir<{ aluno: Aluno; senha_temporaria: string }>(`/admin/alunos/${aluno}/senha`, { method: "POST" }),

  // curso
  /** `ofensiva`: quais desses sub-módulos contam para a ofensiva semanal (nenhum, se vazio). */
  criarModulo: (turma: number | string, nome: string, submodulos?: string[], categoria?: string, icone?: string, ofensiva?: string[]) =>
    pedir<{ modulo_id: number }>(`/admin/turmas/${turma}/modulos`, { method: "POST", json: { nome, submodulos, categoria, icone, ofensiva } }),
  /** `icone`: um nome do catálogo, ou "automatico". Escolher ícone tira a foto. */
  editarModulo: (turma: number | string, modulo: number, dados: { nome?: string; ordem?: number; categoria?: string; icone?: string }) =>
    pedir(`/admin/turmas/${turma}/modulos/${modulo}`, { method: "PATCH", json: dados }),
  fotoDoModulo: (modulo: number, foto: Blob) => {
    const corpo = new FormData();
    corpo.append("arquivo", foto, "capa.jpg");
    return pedir<{ modulo_id: number; icone: string | null; foto_versao: number | null }>(`/admin/modulos/${modulo}/foto`, { method: "POST", body: corpo });
  },
  removerModulo: (turma: number | string, modulo: number) =>
    pedir<{ itens_publicados_que_somem_da_tela: number }>(`/admin/turmas/${turma}/modulos/${modulo}`, { method: "DELETE" }),
  criarSubmodulo: (turma: number | string, modulo: number, nome: string) =>
    pedir(`/admin/turmas/${turma}/modulos/${modulo}/submodulos`, { method: "POST", json: { nome } }),
  definirOfensiva: (submodulo: number, conta: boolean) =>
    pedir<{ submodulo_id: number; conta_para_ofensiva: boolean }>(`/admin/submodulos/${submodulo}/ofensiva`, { method: "PUT", json: { conta } }),
  renomearSubmodulo: (submodulo: number, nome: string) =>
    pedir<{ submodulo_id: number; nome: string }>(`/admin/submodulos/${submodulo}`, { method: "PATCH", json: { nome } }),
  /** As três ordens da tela de montar o curso: a fila como ficou, de cima para baixo, numa chamada só. */
  ordemDosModulos: (ids: number[]) => pedir(`/admin/biblioteca/ordem`, { method: "PUT", json: { ids } }),
  ordemDosSubmodulos: (modulo: number, ids: number[]) => pedir(`/admin/modulos/${modulo}/submodulos/ordem`, { method: "PUT", json: { ids } }),
  ordemDosItens: (submodulo: number, ids: number[]) => pedir(`/admin/submodulos/${submodulo}/itens/ordem`, { method: "PUT", json: { ids } }),
  removerSubmodulo: (turma: number | string, modulo: number, submodulo: number) =>
    pedir(`/admin/turmas/${turma}/modulos/${modulo}/submodulos/${submodulo}`, { method: "DELETE" }),
  editarItem: (turma: number | string, modulo: number, submodulo: number, item: number, dados: { nome?: string; ordem?: number; mover_para_submodulo?: string }) =>
    pedir(`/admin/turmas/${turma}/modulos/${modulo}/submodulos/${submodulo}/itens/${item}`, { method: "PATCH", json: dados }),
  removerItem: (turma: number | string, modulo: number, submodulo: number, item: number) =>
    pedir(`/admin/turmas/${turma}/modulos/${modulo}/submodulos/${submodulo}/itens/${item}`, { method: "DELETE" }),
  adicionarVideos: (turma: number | string, modulo: number, submodulo: number, videos: { vimeo_id: string; titulo?: string; embed_url?: string | null; nome?: string; url?: string | null; thumbnail_url?: string | null; duracao_segundos?: number | null; pasta?: string }[]) =>
    pedir<{ rascunho: Rascunho; erros: string[]; aviso: string }>(`/admin/turmas/${turma}/modulos/${modulo}/submodulos/${submodulo}/itens`, { method: "POST", json: { videos } }),
  classificar: (turma: number | string, modulo: number, submodulo: number, dados: { assunto: string; subassunto?: string; itens?: string }) =>
    pedir<{ videos_classificados: string[] }>(`/admin/turmas/${turma}/modulos/${modulo}/submodulos/${submodulo}/classificacao`, { method: "POST", json: dados }),
  /** O assunto do conteúdo da linha. `assunto` vazio tira. */
  assuntoDoItem: (item: number, dados: { assunto: string; subassunto?: string }) =>
    pedir<{ item_id: number; nome: string; assuntos: EtiquetaDaLinha[] }>(`/admin/itens/${item}/assunto`, { method: "PUT", json: dados }),
  assuntoDoSubmodulo: (submodulo: number, dados: { assunto: string; subassunto?: string; itens?: string; so_sem_assunto?: boolean }) =>
    pedir<{ classificadas: number; puladas: number; assunto: string; subassunto?: string | null }>(`/admin/submodulos/${submodulo}/assunto`, { method: "POST", json: dados }),
  assuntoDoModulo: (modulo: number, dados: { assunto: string; subassunto?: string; so_sem_assunto?: boolean }) =>
    pedir<{ classificadas: number; puladas: number; assunto: string; subassunto?: string | null }>(`/admin/modulos/${modulo}/assunto`, { method: "POST", json: dados }),

  // assuntos
  cadastrarAssunto: (nome: string, subassuntos?: string[]) => pedir("/admin/assuntos", { method: "POST", json: { nome, subassuntos } }),
  editarAssunto: (assunto: number, nome: string) => pedir(`/admin/assuntos/${assunto}`, { method: "PATCH", json: { nome } }),
  removerAssunto: (assunto: number) =>
    pedir<{ videos_que_perdem_a_etiqueta: number; questoes_que_perdem_a_etiqueta: number }>(`/admin/assuntos/${assunto}`, { method: "DELETE" }),
  editarSubassunto: (assunto: number, sub: number, nome: string) =>
    pedir(`/admin/assuntos/${assunto}/subassuntos/${sub}`, { method: "PATCH", json: { nome } }),
  removerSubassunto: (assunto: number, sub: number) => pedir(`/admin/assuntos/${assunto}/subassuntos/${sub}`, { method: "DELETE" }),

  // questões
  questao: (id: number) => pedir<QuestaoDetalhada>(`/admin/questoes/${id}`),
  criarQuestao: (dados: Record<string, unknown>) => pedir<Rascunho>("/admin/questoes", { method: "POST", json: dados }),
  editarQuestao: (id: number, dados: Record<string, unknown>) =>
    pedir<QuestaoDetalhada>(`/admin/questoes/${id}`, { method: "PATCH", json: dados }),
  /** Tira do rascunho a questão que o professor conferiu no Banco de questões. */
  publicarQuestao: (id: number) => pedir<QuestaoDetalhada>(`/admin/questoes/${id}/publicacao`, { method: "POST" }),
  /** Várias de uma vez. A que não pode sair (imagem pendente, é de simulado em rascunho) volta em `recusadas`, com o motivo. */
  publicarQuestoes: (ids: number[]) =>
    pedir<{ publicadas: number[]; recusadas: { questao_id: number; motivo: string }[] }>("/admin/questoes/publicacao", { method: "POST", json: { questoes: ids } }),
  removerQuestao: (id: number) => pedir(`/admin/questoes/${id}`, { method: "DELETE" }),
  /**
   * Várias questões novas de uma vez no Banco de questões, num rascunho só. Com `publicar`, as que
   * não têm imagem pendente já saem publicadas; as outras ficam em rascunho.
   */
  importarQuestoes: (questoes: unknown[], arquivo: string | null, publicar: boolean) =>
    pedir<{ rascunho_id: number; questoes: number[]; publicadas: number; em_rascunho: number; com_imagem_pendente: number }>(
      "/admin/questoes/lote",
      { method: "POST", json: { questoes, arquivo: arquivo || undefined, publicar } },
    ),
  /** As questões de um .docx, lidas para conferir na tela (do simulado ou do banco). Nada é criado no servidor além das figuras. */
  lerDocxDoSimulado: (arquivo: File) => {
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    return pedir<DocxLido>("/admin/simulados/docx", { method: "POST", body: corpo });
  },
  /** A imagem inserida num texto de questão: sobe solta e devolve o id que o texto cita. */
  guardarFigura: (arquivo: File) => {
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    return pedir<{ figura_id: number; tipo: string; bytes: number }>("/admin/figuras", { method: "POST", body: corpo });
  },
  anexarFigura: (id: number, arquivo: File, parte: string, alternativa?: string) => {
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    corpo.append("parte", parte);
    if (alternativa) corpo.append("alternativa", alternativa);
    return pedir<{ figura_id: number; imagem_pendente: boolean }>(`/admin/questoes/${id}/figuras`, { method: "POST", body: corpo });
  },

  // simulados
  simuladosDoProfessor: (turma?: string) => pedir<SimuladoResumo[]>(`/admin/simulados${q({ turma })}`),
  simulado: (id: number) => pedir<SimuladoDoProfessor>(`/admin/simulados/${id}`),
  criarSimulado: (dados: Record<string, unknown>) => pedir<Rascunho>("/admin/simulados", { method: "POST", json: dados }),
  /** Aprova e publica o simulado em rascunho, pela página dele. */
  publicarSimulado: (id: number) => pedir<{ publicado: boolean; mensagem?: string }>(`/admin/simulados/${id}/publicacao`, { method: "POST" }),
  editarSimulado: (id: number, dados: Record<string, unknown>) =>
    pedir<SimuladoResumo>(`/admin/simulados/${id}`, { method: "PATCH", json: dados }),
  removerSimulado: (id: number) => pedir<{ questoes_novas_removidas: number }>(`/admin/simulados/${id}`, { method: "DELETE" }),
  estatisticas: (id: number) => pedir<Estatisticas>(`/admin/simulados/${id}/estatisticas`),
  ranking: (id: number) => pedir<Ranking>(`/admin/simulados/${id}/ranking`),

  // vimeo
  pastasVimeo: (busca?: string, limite?: number) => pedir<{ total_no_vimeo: number; mostrando: number; pastas: PastaVimeo[] }>(`/admin/vimeo/pastas${q({ busca, limite })}`),
  videosDaPasta: (pasta: string) => pedir<{ pasta: { id: string; nome: string }; videos: VideoDaPasta[] }>(`/admin/vimeo/pastas/${encodeURIComponent(pasta)}/videos`),
  videosVimeo: (filtro: { pasta?: string; busca?: string; limite?: number }) => pedir<VideoVimeo[]>(`/admin/vimeo/videos${q(filtro)}`),

  // importações

  // materiais do professor
  aulasDoProfessor: () => pedir<Aula[]>("/admin/aulas"),
  agendarAula: (dados: {
    titulo: string;
    inicio_em: string;
    minutos: number;
    descricao?: string;
    gravar?: boolean;
    turmas?: string[];
    alunos?: string[];
    submodulo_id?: number | null;
    categoria?: string;
  }) => pedir<Aula>("/admin/aulas", { method: "POST", json: dados }),
  editarAula: (
    id: number,
    dados: { titulo?: string; inicio_em?: string; minutos?: number; status?: string; turmas?: string[]; alunos?: string[]; categoria?: string },
  ) => pedir<Aula>(`/admin/aulas/${id}`, { method: "PATCH", json: dados }),
  removerAula: (id: number) => pedir<{ aula_id: number; titulo: string }>(`/admin/aulas/${id}`, { method: "DELETE" }),
  colocarVideoNaAula: (id: number, video: string) => pedir<Aula>(`/admin/aulas/${id}/video`, { method: "POST", json: { video } }),
  materialDaAula: (id: number, material: number | null, so_no_dia?: boolean) =>
    pedir<Aula>(`/admin/aulas/${id}/material`, { method: "PUT", json: { material, so_no_dia } }),
  materialDoItem: (item: number, material: number | null) =>
    pedir<{ item_id: number; nome: string; material: MaterialLigado | null }>(`/admin/itens/${item}/material`, { method: "PUT", json: { material } }),
  /** Publica a linha que ficou em rascunho. Se ela ainda não pode ir para a aula, o erro diz por quê. */
  publicarLinha: (item: number) => pedir<Montagem>(`/admin/itens/${item}/publicacao`, { method: "POST" }),
  /** Todas as linhas em rascunho do sub-módulo; as que não podem sair voltam em `retidas`. */
  publicarSubmodulo: (submodulo: number) => pedir<Montagem>(`/admin/submodulos/${submodulo}/publicacao`, { method: "POST" }),
  /** A questão do acervo (`questao_id`) ou uma nova, criada ali: a linha já sai publicada. */
  questaoNoSubmodulo: (submodulo: number, dados: { questao_id?: number; nome?: string; nova?: Record<string, unknown> }) =>
    pedir<ItemCurso>(`/admin/submodulos/${submodulo}/questao`, { method: "POST", json: dados }),
  pdfNoSubmodulo: (submodulo: number, material: number) =>
    pedir<{ item_id: number; nome: string; material: MaterialLigado }>(`/admin/submodulos/${submodulo}/pdf`, { method: "POST", json: { material } }),
  iniciarAula: (id: number) => pedir<{ aula_id: number; url: string }>(`/admin/aulas/${id}/iniciar`, { method: "POST" }),

  materiaisDoProfessor: () => pedir<Material[]>("/admin/materiais"),
  padraoDosMateriais: () => pedir<{ marca_dagua: boolean }>("/admin/materiais/padrao"),
  mudarPadraoDosMateriais: (marca_dagua: boolean) =>
    pedir<{ marca_dagua: boolean }>("/admin/materiais/padrao", { method: "PUT", json: { marca_dagua } }),
  /** Sem dizer se leva marca d'água, o servidor usa o padrão do professor. */
  enviarMaterial: (arquivo: File, titulo: string, turmas: string[], alunos: string[], marcaDagua?: boolean) => {
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    corpo.append("titulo", titulo);
    turmas.forEach((t) => corpo.append("turmas", t));
    alunos.forEach((a) => corpo.append("alunos", a));
    if (marcaDagua !== undefined) corpo.append("marca_dagua", String(marcaDagua));
    // Apostila de 40 MB em rede de escola: o tempo padrão de 15 s não serve.
    return pedir<Material>("/admin/materiais", { method: "POST", body: corpo, signal: AbortSignal.timeout(600_000) });
  },
  editarMaterial: (id: number, dados: { titulo?: string; status?: string; turmas?: string[]; alunos?: string[]; categoria?: string }) =>
    pedir<Material>(`/admin/materiais/${id}`, { method: "PATCH", json: dados }),
  /** Ligar prepara a cópia do PDF na hora: numa apostila grande passa dos 15 s de sempre. */
  marcaDaguaDoMaterial: (id: number, marca_dagua: boolean) =>
    pedir<Material>(`/admin/materiais/${id}`, { method: "PATCH", json: { marca_dagua }, signal: AbortSignal.timeout(300_000) }),
  removerMaterial: (id: number) => pedir<{ material_id: number; titulo: string }>(`/admin/materiais/${id}`, { method: "DELETE" }),

  // tokens do MCP
  tokens: () => pedir<TokenMcp[]>("/admin/tokens"),
  emitirToken: (nome: string) => pedir<TokenMcp & { token: string }>("/admin/tokens", { method: "POST", json: { nome } }),
  revogarToken: (id: number) => pedir<TokenMcp>(`/admin/tokens/${id}`, { method: "DELETE" }),
};

async function enviarArquivos(caminho: string, campo: string, arquivos: File[]) {
  const corpo = new FormData();
  arquivos.forEach((arquivo) => corpo.append(campo, arquivo));
  return pedir<{ mensagem: string; titulo?: string; questoes_lidas?: number; questoes_completas?: number; figuras?: number; prints?: number; importacao_id: number }>(
    caminho,
    { method: "POST", body: corpo, signal: AbortSignal.timeout(120_000) },
  );
}
