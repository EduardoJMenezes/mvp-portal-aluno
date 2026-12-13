"use client";

import { ChevronDown, Coffee, LogOut, PartyPopper, Play, Target } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Botao } from "@/components/ui";
import { relogio } from "@/lib/formato";
import { MINUTOS_DA_PAUSA, useSala } from "./useSala";

const SEGURAR_MS = 1500;

/** O relógio da tela, de segundo em segundo. */
export function useAgora(ligado: boolean) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ligado) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ligado]);
  return agora;
}

/**
 * Desistir exige segurar o botão (1,5 s), como no Thetawave: ninguém larga a sessão por um toque
 * sem querer. Funciona com o dedo, o mouse e o teclado (segurar Enter ou espaço).
 */
function SegurarParaDesistir({ aoDesistir }: { aoDesistir: () => Promise<void> }) {
  const [segurando, setSegurando] = useState(false);
  const [desistindo, setDesistindo] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function comecar() {
    if (timer.current || desistindo) return;
    setSegurando(true);
    timer.current = setTimeout(async () => {
      timer.current = null;
      setSegurando(false);
      setDesistindo(true);
      try {
        await aoDesistir();
      } finally {
        setDesistindo(false);
      }
    }, SEGURAR_MS);
  }
  function soltar() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSegurando(false);
  }
  useEffect(() => soltar, []);

  return (
    <Botao
      variante="neutro"
      ocupado={desistindo}
      className="relative w-full select-none overflow-hidden [touch-action:none]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        comecar();
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onPointerLeave={soltar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          comecar();
        }
      }}
      onKeyUp={soltar}
      aria-label="Desistir da sessão: segure o botão"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-erro-fundo"
        style={{ width: segurando ? "100%" : "0%", transition: segurando ? `width ${SEGURAR_MS}ms linear` : "width 150ms" }}
      />
      <span className="relative">{segurando ? "Continue segurando…" : "Segure para desistir"}</span>
    </Botao>
  );
}

/**
 * O cronômetro da sessão: o tempo que falta, o objetivo embaixo, recolher e desistir. Depois do
 * fim, comemora e oferece mais uma sessão ou uma pausa. `recolher`: o painel do canto.
 */
export function Cronometro({ recolher }: { recolher?: () => void }) {
  const s = useSala();
  const emPausa = !s.sessao && !s.concluida && s.pausaAte != null;
  const agora = useAgora(!!s.sessao || emPausa);

  if (s.sessao) {
    const fim = new Date(s.sessao.fim_previsto).getTime();
    const inicio = new Date(s.sessao.comecou_em).getTime();
    const falta = Math.max(0, Math.round((fim - agora) / 1000));
    const feito = Math.min(1, Math.max(0, (agora - inicio) / (fim - inicio)));
    return (
      <section aria-label="Sua sessão de estudo" className="flex flex-col gap-2 rounded-cartao border border-borda bg-papel p-3 shadow-sm">
        <p className="text-center font-titulo text-[44px] font-bold leading-none tabular-nums text-tinta" role="timer" aria-live="off">
          {relogio(falta)}
        </p>
        <p className="flex items-center justify-center gap-1.5 text-center text-[14px] text-tinta-2">
          <Target className="size-4 shrink-0 text-acento" aria-hidden="true" />
          <span className="truncate">{s.sessao.objetivo}</span>
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-lilas" role="progressbar" aria-label="Quanto da sessão já passou" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(feito * 100)}>
          <div className="h-full rounded-full bg-acento transition-[width] duration-1000" style={{ width: `${feito * 100}%` }} />
        </div>
        <p className="text-center text-[12px] text-suave">Pode trocar de aba ou de app: o relógio continua.</p>
        <div className="grid gap-2">
          {recolher && (
            <Botao variante="neutro" onClick={recolher} className="w-full">
              <ChevronDown className="size-4" aria-hidden="true" /> Recolher
            </Botao>
          )}
          <SegurarParaDesistir aoDesistir={s.desistir} />
        </div>
      </section>
    );
  }

  if (emPausa) {
    const falta = Math.max(0, Math.round(((s.pausaAte ?? 0) - agora) / 1000));
    return (
      <section aria-label="Pausa" className="flex flex-col gap-2 rounded-cartao border border-borda bg-papel p-3 text-center shadow-sm">
        <p className="flex items-center justify-center gap-1.5 text-[14px] font-semibold text-tinta-2">
          <Coffee className="size-4 text-acento" aria-hidden="true" /> {falta ? "Pausa" : "A pausa acabou"}
        </p>
        {falta > 0 && <p className="font-titulo text-[36px] font-bold leading-none tabular-nums text-tinta">{relogio(falta)}</p>}
        <Botao variante="primario" onClick={s.abrirEntrada} className="w-full">
          <Play className="size-4" aria-hidden="true" /> Começar a próxima sessão
        </Botao>
      </section>
    );
  }

  if (s.concluida) {
    return (
      <section aria-label="Sessão concluída" className="flex flex-col gap-2 rounded-cartao border border-sucesso-borda bg-sucesso-fundo p-3 text-center">
        <p className="flex items-center justify-center gap-1.5 font-titulo text-[17px] font-bold text-sucesso">
          <PartyPopper className="size-5" aria-hidden="true" /> Sessão concluída!
        </p>
        <p className="text-[14px] text-tinta-2">
          {s.concluida.minutos} min de “{s.concluida.objetivo}”. Bom trabalho.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Botao variante="primario" onClick={s.abrirEntrada}>
            <Play className="size-4" aria-hidden="true" /> Mais uma sessão
          </Botao>
          <Botao variante="neutro" onClick={s.pausar}>
            <Coffee className="size-4" aria-hidden="true" /> Pausa de {MINUTOS_DA_PAUSA} min
          </Botao>
        </div>
      </section>
    );
  }

  if (s.naSala) {
    return (
      <section aria-label="De pausa" className="flex flex-col gap-2 rounded-cartao border border-borda bg-papel p-3 text-center shadow-sm">
        <p className="text-[14px] text-tinta-2">Você está no seu lugar, de pausa.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Botao variante="primario" onClick={s.abrirEntrada}>
            <Play className="size-4" aria-hidden="true" /> Começar uma sessão
          </Botao>
          <Botao variante="discreto" onClick={s.sair}>
            <LogOut className="size-4" aria-hidden="true" /> Sair da sala
          </Botao>
        </div>
      </section>
    );
  }

  return null;
}
