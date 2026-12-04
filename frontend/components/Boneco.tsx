"use client";

import { useMemo } from "react";
import { ALTURA, LARGURA, pincelar, type Visual } from "@/lib/avatar";

/**
 * O boneco do aluno à mesa, em pixel art. `escala` multiplica os 32 x 24 pixels; o SVG fica nítido
 * em qualquer tamanho (`crispEdges`). `apagado`: ele saiu da aba, aparece mais claro.
 */
export function Boneco({ visual, escala = 3, apagado = false, className = "", titulo }: { visual: Visual; escala?: number; apagado?: boolean; className?: string; titulo?: string }) {
  const pinceladas = useMemo(() => pincelar(visual), [visual]);
  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      width={LARGURA * escala}
      height={ALTURA * escala}
      shapeRendering="crispEdges"
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      className={`${apagado ? "opacity-45 grayscale-[60%]" : ""} ${className}`}
    >
      {pinceladas.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={1} fill={p.cor} />
      ))}
    </svg>
  );
}
