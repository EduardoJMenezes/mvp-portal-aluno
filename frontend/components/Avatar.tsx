"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { ALTURA, ALTURA_DO_RETRATO, LARGURA, pincelar, pincelarCarteira, type Pincelada, type Pose, type Visual } from "@/lib/avatar";

/**
 * A pintura num canvas do tamanho do desenho, ampliado pelo CSS sem borrar. Não é SVG porque cada
 * avatar tem mais de mil pinceladas, e a sala mostra 24.
 */
type Recorte = { x: number; y: number; l: number; a: number };

function Desenho({ pinceladas, recorte, escala, className, titulo }: { pinceladas: Pincelada[]; recorte: Recorte; escala: number; className?: string; titulo?: string }) {
  const { x, y, l, a } = recorte;
  const tela = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = tela.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, l, a);
    for (const p of pinceladas) {
      if (p.y >= y + a) break; // vêm de cima para baixo
      ctx.fillStyle = p.cor;
      ctx.fillRect(p.x - x, p.y - y, p.w, 1);
    }
  }, [pinceladas, x, y, l, a]);
  return (
    <canvas
      ref={tela}
      width={l}
      height={a}
      style={{ width: l * escala, height: a * escala, imageRendering: "pixelated" }}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      className={`block shrink-0 ${className ?? ""}`}
    />
  );
}

const INTEIRO: Recorte = { x: 0, y: 0, l: LARGURA, a: ALTURA };
const RETRATO: Recorte = { ...INTEIRO, a: ALTURA_DO_RETRATO };
const ROSTO_DE_PERTO: Recorte = { x: 12, y: 13, l: 40, a: 24 }; // em pé

/**
 * O avatar do aluno, em pixel art de 64 x 96. `pose`: sentado à mesa (a sala) ou em pé (o
 * guarda-roupa). `soCabeca`: só o retrato, para listas.
 * `soRosto`: dos olhos ao queixo, para escolher os traços (sempre em pé). `escala` multiplica os pixels: use número
 * inteiro, para todos ficarem do mesmo tamanho. `apagado`: ele está em outra aba, aparece mais claro.
 */
export function Avatar({ visual, escala = 1, pose = "sentado", soCabeca = false, soRosto = false, apagado = false, className = "", titulo }: { visual: Visual; escala?: number; pose?: Pose; soCabeca?: boolean; soRosto?: boolean; apagado?: boolean; className?: string; titulo?: string }) {
  const pinceladas = useMemo(() => pincelar(visual, soRosto ? "em-pe" : pose), [visual, pose, soRosto]);
  return (
    <Desenho
      pinceladas={pinceladas}
      recorte={soRosto ? ROSTO_DE_PERTO : soCabeca ? RETRATO : INTEIRO}
      escala={escala}
      titulo={titulo}
      className={`${apagado ? "opacity-45 grayscale-[60%]" : ""} ${className}`}
    />
  );
}

const CARTEIRA = pincelarCarteira();

/** A carteira vazia: a mesma mesa e a cadeira, no tamanho do avatar sentado. */
export function CarteiraVazia({ escala = 1 }: { escala?: number }) {
  return <Desenho pinceladas={CARTEIRA} recorte={INTEIRO} escala={escala} />;
}
