"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type AtividadeNaSala, type Sala } from "@/lib/api";
import { ehOperador, useUsuario } from "@/lib/sessao";

// A sala de estudo mora no AppShell, que não desmonta quando o aluno navega: é assim que ele entra
// na sala, abre a aula e continua na sala, sem segunda aba. O painel (Doca) e a página /sala leem o
// mesmo estado, e o portal pergunta a sala uma vez só.

const CHAVE = "sala-de-estudo:na-sala";
const CHAVE_DO_PAINEL = "sala-de-estudo:painel-aberto";

/** O que a tela diz sobre o aluno: sai do endereço, sem ele precisar marcar nada. */
export function atividadeDo(caminho: string): AtividadeNaSala {
  if (caminho.startsWith("/curso/aula")) return "AULA";
  if (caminho.startsWith("/curso/capitulo") || caminho.startsWith("/curso/analise")) return "CAPITULO";
  if (caminho.startsWith("/materiais/ler")) return "LEITURA";
  if (caminho.startsWith("/simulados/prova")) return "SIMULADO";
  if (caminho.startsWith("/sala")) return "SALA";
  return "NAVEGANDO";
}

export const ROTULO_DA_ATIVIDADE: Record<AtividadeNaSala, string> = {
  AULA: "na aula",
  CAPITULO: "no capítulo",
  LEITURA: "lendo material",
  SIMULADO: "fazendo simulado",
  SALA: "na sala",
  NAVEGANDO: "pelo portal",
};

export const EMOJI: Record<string, string> = { joinha: "👍", fogo: "🔥", risada: "😂", ideia: "💡", quimica: "🧪", coracao: "💜" };

type Contexto = {
  /** Pode usar a sala: aluno matriculado, professor ou prévia. */
  disponivel: boolean;
  /** Ocupa uma mesa (o professor e a prévia só olham). */
  podeSentar: boolean;
  naSala: boolean;
  entrar: () => void;
  sair: () => void;
  aberta: boolean;
  setAberta: (v: boolean) => void;
  /** A página /sala está na tela: a doca some e a pergunta fica rápida. */
  setNaPagina: (v: boolean) => void;
  sala: Sala | null;
  erro: string;
  naoLidas: number;
  marcarLidas: () => void;
  atualizar: () => Promise<void>;
  /** Na prova, o chat some: simulado não é lugar de conversa. */
  emProva: boolean;
};

const SalaContexto = createContext<Contexto | null>(null);

export function useSala() {
  const c = useContext(SalaContexto);
  if (!c) throw new Error("useSala fora do SalaProvider");
  return c;
}

export function SalaProvider({ children }: { children: ReactNode }) {
  const usuario = useUsuario();
  const operador = ehOperador(usuario);
  const previa = !!usuario.previa;
  const disponivel = !usuario.trocar_senha && (operador || previa || usuario.turmas.length > 0);
  const podeSentar = disponivel && !operador && !previa;
  const caminho = usePathname() ?? "/";
  const atividade = atividadeDo(caminho);
  // O módulo vem do endereço; lido do window para não pedir um Suspense em volta do portal inteiro.
  const [modulo, setModulo] = useState<number | null>(null);
  useEffect(() => {
    setModulo(Number(new URLSearchParams(window.location.search).get("modulo")) || null);
  }, [caminho]);

  const [naSala, setNaSala] = useState(false);
  const [aberta, setAbertaJa] = useState(false);
  const [naPagina, setNaPagina] = useState(false);
  const [sala, setSala] = useState<Sala | null>(null);
  const [erro, setErro] = useState("");
  const [oculto, setOculto] = useState(false);
  const [ultimaLida, setUltimaLida] = useState(0);

  useEffect(() => {
    if (podeSentar) setNaSala(localStorage.getItem(CHAVE) === "1");
    setAbertaJa(sessionStorage.getItem(CHAVE_DO_PAINEL) === "1");
  }, [podeSentar]);

  // O painel aberto continua aberto se a página recarregar (nesta aba só).
  const setAberta = useCallback((v: boolean) => {
    sessionStorage.setItem(CHAVE_DO_PAINEL, v ? "1" : "0");
    setAbertaJa(v);
  }, []);

  useEffect(() => {
    const mudou = () => setOculto(document.hidden);
    document.addEventListener("visibilitychange", mudou);
    return () => document.removeEventListener("visibilitychange", mudou);
  }, []);

  const presente = podeSentar && naSala;
  const parametros = useRef({ presente, atividade, modulo, ausente: oculto });
  parametros.current = { presente, atividade, modulo, ausente: oculto };

  const atualizar = useCallback(async () => {
    try {
      const p = parametros.current;
      setSala(await api.sala({ presente: p.presente, atividade: p.atividade, modulo: p.modulo, ausente: p.ausente }));
      setErro("");
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível falar com a sala.");
    }
  }, []);

  // Quanto mais à vista, mais rápido: aberta, 4 s; sentado com o painel fechado, 20 s (é o sinal de
  // vida); só espiando de longe, 60 s (é para o "7 estudando" do botão).
  const vendo = aberta || naPagina;
  const intervalo = !disponivel ? 0 : vendo ? 4 : presente ? 20 : 60;
  useEffect(() => {
    if (!intervalo) return;
    void atualizar();
    const id = setInterval(() => void atualizar(), intervalo * 1000);
    return () => clearInterval(id);
  }, [intervalo, atualizar]);

  // Trocou de tela ou de aba: a sala sabe na hora, sem esperar a próxima volta.
  useEffect(() => {
    if (presente) void atualizar();
  }, [presente, atividade, modulo, oculto, atualizar]);

  const entrar = useCallback(() => {
    localStorage.setItem(CHAVE, "1");
    setNaSala(true);
  }, []);

  const sair = useCallback(() => {
    localStorage.removeItem(CHAVE);
    setNaSala(false);
    void api.sairDaSala().catch(() => {});
  }, []);

  const ultimaId = sala?.mensagens.at(-1)?.id ?? 0;
  const naoLidas = useMemo(
    () => (sala ? sala.mensagens.filter((m) => m.id > ultimaLida && !m.minha).length : 0),
    [sala, ultimaLida],
  );
  const marcarLidas = useCallback(() => setUltimaLida(ultimaId), [ultimaId]);
  // A primeira leitura não conta como "não lida": é o histórico.
  const primeira = useRef(true);
  useEffect(() => {
    if (sala && primeira.current) {
      primeira.current = false;
      setUltimaLida(ultimaId);
    }
  }, [sala, ultimaId]);
  useEffect(() => {
    if (vendo) setUltimaLida(ultimaId);
  }, [vendo, ultimaId]);

  const valor: Contexto = {
    disponivel,
    podeSentar,
    naSala: presente,
    entrar,
    sair,
    aberta,
    setAberta,
    setNaPagina,
    sala,
    erro,
    naoLidas,
    marcarLidas,
    atualizar,
    emProva: atividade === "SIMULADO",
  };
  return <SalaContexto.Provider value={valor}>{children}</SalaContexto.Provider>;
}
