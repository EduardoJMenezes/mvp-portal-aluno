"use client";

import { CircleHelp, FileText, RotateCcw, SquarePlay, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { animacoesLigadas } from "@/lib/feedback";
import type { LinhaParaRevisar, Recomendacao } from "@/lib/api";
import { plural, porcento } from "@/lib/formato";
import { VideoSobDemanda } from "./Player";
import { Cartao, Etiqueta, TituloDeSecao } from "./ui";

/**
 * O anel de acerto. Ao abrir, enche do zero e o número conta junto (0,9 s, desacelerando no fim):
 * é o momento do resultado, então ganha a animação expressiva. Sem animação, já abre cheio.
 */
export function Anel({ percentual, tamanho = 112 }: { percentual: number; tamanho?: number }) {
  const [mostrado, setMostrado] = useState(0);
  const numero = useContagem(mostrado);

  useEffect(() => {
    // Um quadro depois de montar: o navegador pinta o zero e a transição do --pct acontece.
    const id = requestAnimationFrame(() => setMostrado(percentual));
    return () => cancelAnimationFrame(id);
  }, [percentual]);

  return (
    <div
      role="img"
      aria-label={`${porcento(percentual)} de acerto`}
      className="anel-enche relative shrink-0 rounded-full"
      style={{ width: tamanho, height: tamanho, "--pct": mostrado, background: "conic-gradient(var(--color-acento) calc(var(--pct) * 3.6deg), var(--color-lilas) 0)" } as CSSProperties}
    >
      <div className="absolute inset-[10px] flex items-center justify-center rounded-full bg-papel">
        <span aria-hidden="true" className="text-2xl font-semibold tabular-nums text-tinta">{porcento(Math.round(numero))}</span>
      </div>
    </div>
  );
}

/** Um número que chega contando até o valor (ease-out), no tempo do anel. Sem animação, salta direto. */
export function useContagem(alvo: number, duracao = 900): number {
  const [valor, setValor] = useState(alvo);
  const de = useRef(0);

  useEffect(() => {
    if (!animacoesLigadas()) {
      de.current = alvo;
      setValor(alvo);
      return;
    }
    const inicio = performance.now();
    const origem = de.current;
    let id = 0;
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const suave = 1 - Math.pow(1 - t, 3);
      const v = origem + (alvo - origem) * suave;
      de.current = v;
      setValor(v);
      if (t < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, duracao]);

  return valor;
}

/** O que há no curso do aluno sobre o ponto fraco, na ordem em que vale a pena: estudar, praticar, rever. */
const GRUPOS: { tipo: LinhaParaRevisar["tipo"]; titulo: string; Icone: LucideIcon }[] = [
  { tipo: "VIDEO", titulo: "Assista", Icone: SquarePlay },
  { tipo: "PDF", titulo: "Leia", Icone: FileText },
  { tipo: "QUESTAO", titulo: "Pratique: questões que você ainda não fez", Icone: CircleHelp },
  { tipo: "ERRO", titulo: "Reveja a resolução das que errou", Icone: RotateCcw },
];

/** O material de um ponto: o que há no curso do aluno (assistir, ler, praticar, rever) e os outros vídeos do acervo. */
export function MaterialParaRevisar({ t }: { t: Recomendacao }) {
  return (
    <>
      {GRUPOS.map((grupo) => {
        const linhas = (t.no_curso ?? []).filter((l) => l.tipo === grupo.tipo);
        if (!linhas.length) return null;
        const Icone = grupo.Icone;
        return (
          <div key={grupo.tipo} className="flex flex-col gap-1">
            <p className="text-[13px] font-semibold text-tinta-2">{grupo.titulo}</p>
            <ul className="flex flex-col">
              {linhas.map((l) => (
                <li key={l.item_id}>
                  <Link href={`/curso/aula/?modulo=${l.modulo_id}&item=${l.item_id}`} className="group flex items-center gap-2.5 rounded-campo px-2 py-1.5 text-[15px] hover:bg-canvas">
                    <Icone aria-hidden="true" className="size-4 shrink-0 text-acento" strokeWidth={2} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-tinta group-hover:text-acento-forte">{l.nome}</span>
                      <span className="block truncate text-[13px] text-suave">{l.modulo}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {t.videos.length > 0 && (
        <div className="flex flex-col gap-2">
          {(t.no_curso?.length ?? 0) > 0 && <p className="text-[13px] font-semibold text-tinta-2">Outros vídeos sobre isso</p>}
          {t.videos.map((v) => (
            <VideoSobDemanda key={v.id} video={v} />
          ))}
        </div>
      )}
      {t.videos.length === 0 && !t.no_curso?.length && <p className="text-sm text-suave">Ainda sem material sobre este assunto.</p>}
    </>
  );
}

/** `semTitulo`: quando a aba em que ele está já se chama "Onde revisar". */
export function OndeRevisar({ analise, legenda = "Os assuntos em que você mais errou e os vídeos que explicam cada um.", semTitulo = false }: { analise: Recomendacao[]; legenda?: string; semTitulo?: boolean }) {
  return (
    <section className="flex flex-col gap-3" aria-label={semTitulo ? "Onde revisar" : undefined} aria-labelledby={semTitulo ? undefined : "titulo-revisar"}>
      {!semTitulo && (
        <TituloDeSecao>
          <span id="titulo-revisar">Onde revisar</span>
        </TituloDeSecao>
      )}
      <p className={`${semTitulo ? "" : "-mt-1 "}text-[15px] text-suave`}>{legenda}</p>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {analise.map((t) => (
          <Cartao key={t.topico} como="li" className="flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-tinta">{t.topico}</h3>
              <Etiqueta tom="erro">{plural(t.erros, "erro")}</Etiqueta>
            </div>
            <MaterialParaRevisar t={t} />
          </Cartao>
        ))}
      </ul>
    </section>
  );
}
