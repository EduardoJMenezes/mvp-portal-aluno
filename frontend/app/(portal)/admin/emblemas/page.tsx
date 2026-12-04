"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Medalha } from "@/components/Emblema";
import { Botao, BotaoIcone, Cartao, Estado, Etiqueta, Pagina, TituloDeSecao } from "@/components/ui";
import { api, useDados, type EmblemaDoCatalogo, type TipoDeEmblema } from "@/lib/api";

const TITULO: Record<TipoDeEmblema, { titulo: string; legenda: string }> = {
  CAPITULO: { titulo: "Capítulos", legenda: "Um por módulo. Bronze: fechou. Prata: no prazo da agenda. Ouro: no prazo e com 80% de acerto." },
  CAMADA: { titulo: "Camadas", legenda: "Fechou todos os capítulos da camada. O nível é o do capítulo mais fraco." },
  OFENSIVA: { titulo: "Ofensiva", legenda: "A primeira semana cumprida e os marcos de semanas seguidas." },
};

/** Lê a imagem, recorta no centro em quadrado e reduz para 512 px: o banco guarda pouco. */
async function quadrado(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  const lado = Math.min(imagem.width, imagem.height);
  const tela = document.createElement("canvas");
  tela.width = tela.height = Math.min(512, lado);
  tela.getContext("2d")!.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, tela.width, tela.height);
  return new Promise((ok, falha) => tela.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível ler a imagem."))), "image/png"));
}

function Linha({ e, aoMudar }: { e: EmblemaDoCatalogo; aoMudar: () => Promise<void> }) {
  const campo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState("");
  return (
    <Cartao como="li" className="flex items-center gap-4 p-4">
      <Medalha emblema={e} nivel={e.tipo === "OFENSIVA" ? "UNICO" : "OURO"} tamanho="normal" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-tinta">{e.nome}</p>
        <p className="text-[13px] text-suave">{e.descricao}</p>
        <div className="mt-1">{e.arte_versao ? <Etiqueta tom="sucesso">Com arte</Etiqueta> : <Etiqueta>Desenho do portal</Etiqueta>}</div>
        {erro && <p role="alert" className="mt-1 text-[13px] text-erro">{erro}</p>}
      </div>
      <input
        ref={campo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label={`Arte de ${e.nome}`}
        onChange={async (ev) => {
          const arquivo = ev.target.files?.[0];
          ev.target.value = "";
          if (!arquivo) return;
          setErro("");
          try {
            await api.subirArteDoEmblema(e.codigo, await quadrado(arquivo));
            await aoMudar();
          } catch (ex) {
            setErro(ex instanceof Error ? ex.message : "Não foi possível subir a arte.");
          }
        }}
      />
      <Botao tamanho="pequeno" onClick={() => campo.current?.click()}>
        <ImageUp className="size-4" aria-hidden="true" /> {e.arte_versao ? "Trocar arte" : "Subir arte"}
      </Botao>
      {e.arte_versao && (
        <BotaoIcone
          rotulo={`Tirar a arte de ${e.nome}`}
          icone={Trash2}
          variante="perigo"
          onClick={async () => {
            await api.tirarArteDoEmblema(e.codigo);
            await aoMudar();
          }}
        />
      )}
    </Cartao>
  );
}

/** As artes dos emblemas. Sem arte, o portal desenha o emblema com o ícone do capítulo. */
export default function Emblemas() {
  const dados = useDados(() => api.catalogoDeEmblemas(), []);
  return (
    <Pagina
      titulo="Emblemas"
      legenda={
        <>
          A moldura (bronze, prata, ouro) é do portal; a arte vai no miolo, recortada em círculo. Os prompts para gerar cada arte estão em
          docs/EMBLEMAS.md, no repositório.
        </>
      }
    >
      <Estado {...dados} linhas={4}>
        {(lista) => (
          <>
            {(["CAPITULO", "CAMADA", "OFENSIVA"] as TipoDeEmblema[]).map((tipo) => {
              const doTipo = lista.filter((e) => e.tipo === tipo);
              if (!doTipo.length) return null;
              return (
                <section key={tipo} className="flex flex-col gap-3">
                  <TituloDeSecao>{TITULO[tipo].titulo}</TituloDeSecao>
                  <p className="-mt-1 text-[14px] text-suave">{TITULO[tipo].legenda}</p>
                  <ul className="flex flex-col gap-2">
                    {doTipo.map((e) => (
                      <Linha key={e.codigo} e={e} aoMudar={dados.recarregar} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </>
        )}
      </Estado>
    </Pagina>
  );
}
