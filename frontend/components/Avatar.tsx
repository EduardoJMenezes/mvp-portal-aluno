"use client";

import { useMemo } from "react";
import { ALTURA, LARGURA, pincelar, type Pose, type Visual } from "@/lib/avatar";

/** Até onde vai a cabeça (com chapéu e cabelo), para o retrato da lista de membros. */
const ALTURA_DA_CABECA = 26;

/**
 * O avatar do aluno, em pixel art de 32 x 48. `pose`: sentado à mesa (a sala) ou em pé (o
 * guarda-roupa). `soCabeca`: só o retrato, para listas. `escala` multiplica os pixels; o SVG fica
 * nítido em qualquer tamanho (`crispEdges`). `apagado`: ele está em outra aba, aparece mais claro.
 */
export function Avatar({ visual, escala = 3, pose = "sentado", soCabeca = false, apagado = false, className = "", titulo }: { visual: Visual; escala?: number; pose?: Pose; soCabeca?: boolean; apagado?: boolean; className?: string; titulo?: string }) {
  const pinceladas = useMemo(() => pincelar(visual, pose), [visual, pose]);
  const altura = soCabeca ? ALTURA_DA_CABECA : ALTURA;
  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${altura}`}
      width={LARGURA * escala}
      height={altura * escala}
      shapeRendering="crispEdges"
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      className={`${apagado ? "opacity-45 grayscale-[60%]" : ""} ${className}`}
    >
      {pinceladas
        .filter((p) => p.y < altura)
        .map((p, i) => (
          <rect key={i} x={p.x} y={p.y} width={p.w} height={1} fill={p.cor} />
        ))}
    </svg>
  );
}
