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

/**
 * O emblema de cada arquivo, pelo código no começo do nome ("CAP-19 K01.png", "camada-k.png").
 * O código mais longo ganha, para "OFENSIVA-1" não pegar o arquivo do "OFENSIVA-16".
 */
function emblemaDoArquivo(nome: string, lista: EmblemaDoCatalogo[]) {
  const n = nome.toUpperCase();
  return [...lista]
    .sort((a, b) => b.codigo.length - a.codigo.length)
    .find((e) => n.startsWith(e.codigo.toUpperCase()) && !/[0-9A-Z]/.test(n.charAt(e.codigo.length)));
}

/** Escolhe vários arquivos de uma vez e sobe cada um no emblema que o nome dele aponta. */
function SubirVarias({ lista, aoMudar }: { lista: EmblemaDoCatalogo[]; aoMudar: () => Promise<void> }) {
  const campo = useRef<HTMLInputElement>(null);
  const [andamento, setAndamento] = useState("");
  const [relatorio, setRelatorio] = useState<{ subiram: string[]; semEmblema: string[]; falharam: string[] } | null>(null);
  const codigos = lista.map((e) => e.codigo);
  return (
    <Cartao className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-tinta">Subir várias artes de uma vez</p>
          <p className="text-[13px] text-suave">
            Comece o nome de cada arquivo pelo código do emblema, como “{codigos.find((c) => c.startsWith("CAP-")) ?? "CAP-19"} K01.png”, “CAMADA-K.png” ou
            “OFENSIVA-4 Faísca.png”, e escolha todos juntos.
          </p>
        </div>
        <input
          ref={campo}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label="Artes de vários emblemas"
          onChange={async (ev) => {
            const arquivos = [...(ev.target.files ?? [])];
            ev.target.value = "";
            if (!arquivos.length) return;
            const r = { subiram: [] as string[], semEmblema: [] as string[], falharam: [] as string[] };
            setRelatorio(null);
            for (const [i, arquivo] of arquivos.entries()) {
              setAndamento(`Subindo ${i + 1} de ${arquivos.length}…`);
              const e = emblemaDoArquivo(arquivo.name, lista);
              if (!e) {
                r.semEmblema.push(arquivo.name);
                continue;
              }
              try {
                await api.subirArteDoEmblema(e.codigo, await quadrado(arquivo));
                r.subiram.push(e.nome);
              } catch (ex) {
                r.falharam.push(`${arquivo.name}: ${ex instanceof Error ? ex.message : "não subiu"}`);
              }
            }
            setAndamento("");
            setRelatorio(r);
            await aoMudar();
          }}
        />
        <Botao variante="primario" tamanho="pequeno" ocupado={!!andamento} onClick={() => campo.current?.click()}>
          <ImageUp className="size-4" aria-hidden="true" /> {andamento || "Escolher arquivos"}
        </Botao>
      </div>
      {relatorio && (
        <div role="status" className="flex flex-col gap-1 text-[14px]">
          <p className="text-sucesso">
            {relatorio.subiram.length} {relatorio.subiram.length === 1 ? "arte subiu" : "artes subiram"}.
          </p>
          {relatorio.semEmblema.length > 0 && (
            <p className="text-erro">
              Sem emblema com esse código no começo do nome: {relatorio.semEmblema.join(", ")}. Códigos que existem: {codigos.join(", ")}.
            </p>
          )}
          {relatorio.falharam.map((f) => (
            <p key={f} className="text-erro">
              {f}
            </p>
          ))}
        </div>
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
            <SubirVarias lista={lista} aoMudar={dados.recarregar} />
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
