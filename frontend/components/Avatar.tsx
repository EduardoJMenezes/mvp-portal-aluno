"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { ALTURA, ALTURA_DO_RETRATO, LARGURA, pincelar, pincelarCarteira, type Pincelada, type Pose, type Visual } from "@/lib/avatar";

/**
 * A pintura num canvas do tamanho do desenho, ampliado pelo CSS sem borrar. Não é SVG porque cada
 * avatar tem mais de mil pinceladas, e a sala mostra 24.
 */
function Desenho({ pinceladas, altura, escala, className, titulo }: { pinceladas: Pincelada[]; altura: number; escala: number; className?: string; titulo?: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = tela.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, LARGURA, altura);
    for (const p of pinceladas) {
      if (p.y >= altura) break; // vêm de cima para baixo
      ctx.fillStyle = p.cor;
      ctx.fillRect(p.x, p.y, p.w, 1);
    }
  }, [pinceladas, altura]);
  return (
    <canvas
      ref={tela}
      width={LARGURA}
      height={altura}
      style={{ width: LARGURA * escala, height: altura * escala, imageRendering: "pixelated" }}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      className={`block shrink-0 ${className ?? ""}`}
    />
  );
}

/**
 * O avatar do aluno, em pixel art de 64 x 96. `pose`: sentado à mesa (a sala) ou em pé (o
 * guarda-roupa). `soCabeca`: só o retrato, para listas. `escala` multiplica os pixels: use número
 * inteiro, para todos ficarem do mesmo tamanho. `apagado`: ele está em outra aba, aparece mais claro.
 */
export function Avatar({ visual, escala = 1, pose = "sentado", soCabeca = false, apagado = false, className = "", titulo }: { visual: Visual; escala?: number; pose?: Pose; soCabeca?: boolean; apagado?: boolean; className?: string; titulo?: string }) {
  const pinceladas = useMemo(() => pincelar(visual, pose), [visual, pose]);
  return (
    <Desenho
      pinceladas={pinceladas}
      altura={soCabeca ? ALTURA_DO_RETRATO : ALTURA}
      escala={escala}
      titulo={titulo}
      className={`${apagado ? "opacity-45 grayscale-[60%]" : ""} ${className}`}
    />
  );
}

const CARTEIRA = pincelarCarteira();

/** A carteira vazia: a mesma mesa e a cadeira, no tamanho do avatar sentado. */
export function CarteiraVazia({ escala = 1 }: { escala?: number }) {
  return <Desenho pinceladas={CARTEIRA} altura={ALTURA} escala={escala} />;
}
