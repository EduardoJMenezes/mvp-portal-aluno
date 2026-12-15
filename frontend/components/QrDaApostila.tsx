"use client";

import qrcode from "qrcode-generator";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Modal } from "./Camadas";
import { Aviso, Botao } from "./ui";

// O QR Code que vai impresso na apostila: leva a um capítulo inteiro ou a uma seção dele. O link é
// um código curto nosso (/q/K7P2X), guardado no servidor: renomear o capítulo ou acrescentar coisa
// na seção não muda o QR, e gerar de novo devolve o mesmo. O QR é desenhado aqui, sem serviço de
// fora — um gerador "dinâmico" de terceiros passaria o link pelo domínio dele.

/** Margem branca em volta, em módulos: a norma pede 4 para o leitor achar o QR no papel. */
const MARGEM = 4;

function matriz(texto: string) {
  // Correção "M": aguenta uns 15% do QR sujo ou riscado, sem engordar o desenho.
  const qr = qrcode(0, "M");
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  return { n, escuro: (l: number, c: number) => qr.isDark(l, c) };
}

/** O QR em SVG (vetor): é o que a diagramação quer, escala sem perder nitidez. */
function svgDo(texto: string): string {
  const { n, escuro } = matriz(texto);
  const lado = n + MARGEM * 2;
  let caminho = "";
  for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (escuro(l, c)) caminho += `M${c + MARGEM},${l + MARGEM}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${caminho}" fill="#000"/></svg>`;
}

/** O QR em PNG, grande o bastante para imprimir a 300 dpi com uns 10 cm de lado. */
function pngDo(texto: string): Promise<Blob> {
  const { n, escuro } = matriz(texto);
  const lado = n + MARGEM * 2;
  const escala = Math.ceil(1200 / lado);
  const tela = document.createElement("canvas");
  tela.width = tela.height = lado * escala;
  const ctx = tela.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.fillStyle = "#000";
  for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (escuro(l, c)) ctx.fillRect((c + MARGEM) * escala, (l + MARGEM) * escala, escala, escala);
  return new Promise((ok, falha) => tela.toBlob((b) => (b ? ok(b) : falha(new Error("Não deu para gerar o PNG."))), "image/png"));
}

function baixar(arquivo: Blob, nome: string) {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * O QR Code de um capítulo (sem `secao`) ou de uma seção dele, aberto pelo menu "…" do editor do
 * curso. Pede o código ao abrir; o mesmo destino devolve sempre o mesmo código.
 */
export function QrDaApostila({ modulo, secao, nome, aoFechar }: { modulo: number; secao?: number; nome: string; aoFechar: () => void }) {
  const [aberto, setAberto] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vale = true;
    api.gerarAtalho(modulo, secao).then(
      ({ codigo, endereco_publico }) => vale && setLink(`${endereco_publico ?? window.location.origin}/q/${codigo}`),
      (ex: unknown) => vale && setErro(ex instanceof Error ? ex.message : "Não foi possível gerar o QR."),
    );
    return () => {
      vale = false;
    };
  }, [modulo, secao]);

  const arquivo = `QR ${nome.replace(/[\\/:*?"<>|]/g, "-")}`;
  return (
    <Modal
      tamanho="pequeno"
      aberto={aberto}
      aoFechar={() => setAberto(false)}
      aoSumir={aoFechar}
      titulo="QR Code para a apostila"
      legenda={nome}
      rodape={
        link ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Botao onClick={() => pngDo(link).then((b) => baixar(b, `${arquivo}.png`))}>Baixar PNG</Botao>
            <Botao variante="primario" onClick={() => baixar(new Blob([svgDo(link)], { type: "image/svg+xml" }), `${arquivo}.svg`)}>
              Baixar SVG
            </Botao>
          </div>
        ) : undefined
      }
    >
      {erro ? (
        <Aviso tom="erro">{erro}</Aviso>
      ) : !link ? (
        <div aria-hidden="true" className="mx-auto size-56 animate-pulse rounded-lg bg-canvas" />
      ) : (
        <div className="flex flex-col items-center gap-3">
          <img src={`data:image/svg+xml;utf8,${encodeURIComponent(svgDo(link))}`} alt={`QR Code que leva a ${nome}`} className="size-56 rounded-lg border border-borda" />
          <div className="flex max-w-full items-center gap-2">
            <code className="select-all truncate rounded-campo border border-borda bg-canvas px-2 py-1 font-mono text-[14px] text-tinta">{link}</code>
            <Botao
              tamanho="pequeno"
              onClick={async () => {
                await navigator.clipboard?.writeText(link);
                setCopiado(true);
              }}
            >
              {copiado ? "Copiado" : "Copiar"}
            </Botao>
          </div>
          <p className="text-center text-sm text-suave">
            Este QR não muda: renomear ou acrescentar coisas aqui não pede QR novo. Para a gráfica, use o SVG.
          </p>
        </div>
      )}
    </Modal>
  );
}
