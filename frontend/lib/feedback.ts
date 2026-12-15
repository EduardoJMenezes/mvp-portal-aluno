"use client";

import { useSyncExternalStore } from "react";

// O retorno do portal ao que o aluno faz: som, vibração e a chave das animações. Tudo
// do navegador, sem biblioteca. As preferências ficam no aparelho (localStorage):
// - Sons nasce DESLIGADO: muito aluno estuda em sala, no ônibus, com alguém do lado.
// - Animações nasce LIGADA, mas obedece ao "reduzir movimento" do sistema; a chave
//   aqui desliga mesmo com o sistema permitindo (data-animacoes no <html>, ver globals.css).

export type Preferencias = { sons: boolean; animacoes: boolean };

const CHAVE = "preferencias-de-retorno";
const PADRAO: Preferencias = { sons: false, animacoes: true };
const ouvintes = new Set<() => void>();
let guardadas: Preferencias | null = null;

function ler(): Preferencias {
  if (guardadas) return guardadas;
  try {
    guardadas = { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) ?? "{}") };
  } catch {
    guardadas = PADRAO;
  }
  return guardadas!;
}

/** Aplica a chave das animações no <html>: chamada na carga e a cada troca. */
export function aplicarPreferencias() {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.animacoes = ler().animacoes ? "ligadas" : "desligadas";
}

export function mudarPreferencias(novas: Partial<Preferencias>) {
  guardadas = { ...ler(), ...novas };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(guardadas));
  } catch {
    // Aba anônima sem armazenamento: vale até fechar.
  }
  aplicarPreferencias();
  ouvintes.forEach((o) => o());
}

export function usePreferencias(): Preferencias {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    ler,
    () => PADRAO,
  );
}

/** Movimento liberado: a chave do portal e o "reduzir movimento" do sistema. */
export function animacoesLigadas(): boolean {
  if (typeof window === "undefined") return false;
  return ler().animacoes && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// --- som -------------------------------------------------------------------------------
// Tons curtos sintetizados (Web Audio): nada para baixar, e o volume fica baixo de propósito.

let contexto: AudioContext | null = null;

function tocarNotas(notas: { f: number; em: number; dur: number; tipo?: OscillatorType; vol?: number }[]) {
  if (!ler().sons || typeof window === "undefined") return;
  try {
    contexto ??= new AudioContext();
    if (contexto.state === "suspended") void contexto.resume();
    const t0 = contexto.currentTime + 0.01;
    for (const n of notas) {
      const osc = contexto.createOscillator();
      const ganho = contexto.createGain();
      osc.type = n.tipo ?? "sine";
      osc.frequency.value = n.f;
      const inicio = t0 + n.em;
      ganho.gain.setValueAtTime(0, inicio);
      ganho.gain.linearRampToValueAtTime(n.vol ?? 0.12, inicio + 0.012);
      ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + n.dur);
      osc.connect(ganho).connect(contexto.destination);
      osc.start(inicio);
      osc.stop(inicio + n.dur + 0.02);
    }
  } catch {
    // Navegador sem Web Audio: segue em silêncio.
  }
}

function vibrar(padrao: number | number[]) {
  if (!ler().sons) return;
  try {
    navigator.vibrate?.(padrao);
  } catch {
    // Sem vibração (desktop, iPhone): nada a fazer.
  }
}

/**
 * Os momentos, em escada: quanto mais frequente, mais discreto.
 * - acerto: duas notas subindo (a cada questão);
 * - erro: uma nota grave e curta, sem buzina (errar faz parte);
 * - marco: arpejo de três notas (sequência, aula concluída, bloco terminado).
 */
export const retorno = {
  acerto() {
    tocarNotas([
      { f: 660, em: 0, dur: 0.12 },
      { f: 990, em: 0.08, dur: 0.2 },
    ]);
    vibrar(18);
  },
  erro() {
    tocarNotas([{ f: 220, em: 0, dur: 0.18, tipo: "triangle", vol: 0.09 }]);
    vibrar([10, 40, 10]);
  },
  marco() {
    tocarNotas([
      { f: 523, em: 0, dur: 0.16 },
      { f: 659, em: 0.09, dur: 0.16 },
      { f: 784, em: 0.18, dur: 0.32 },
    ]);
    vibrar([20, 50, 30]);
  },
};

// --- sequência de acertos -----------------------------------------------------------------
// Conta acertos seguidos nesta visita (sessionStorage): fechou a aba, recomeça. Não vai ao
// servidor nem a ranking: é só o "tô pegando o jeito" da hora.

const CHAVE_SEQUENCIA = "acertos-seguidos";

export function anotarResposta(correta: boolean): number {
  try {
    const atual = correta ? Number(sessionStorage.getItem(CHAVE_SEQUENCIA) ?? 0) + 1 : 0;
    sessionStorage.setItem(CHAVE_SEQUENCIA, String(atual));
    return atual;
  } catch {
    return correta ? 1 : 0;
  }
}
