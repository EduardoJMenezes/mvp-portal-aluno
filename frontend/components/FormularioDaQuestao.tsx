"use client";

// O formulário da questão, inteiro: enunciado, alternativas com gabarito e comentário de cada uma,
// dificuldade, assunto, vídeo de resolução e resolução comentada, mais a prévia de como o aluno
// vê. É o mesmo no editor do banco e no modal de "Escrever questão nova" de um simulado: questão
// criada por um caminho não pode nascer com menos campos que pelo outro.

import { ImagePlus } from "lucide-react";
import { useId, useMemo, useRef, useState, type ClipboardEvent, type Dispatch, type Ref, type SetStateAction, type TextareaHTMLAttributes } from "react";
import { CampoDeVideo, type VideoNoCampo } from "@/components/CampoDeVideo";
import { Botao, BotaoIcone, Campo, Cartao, Etiqueta } from "@/components/ui";
import { api, type Assunto } from "@/lib/api";
import { DIFICULDADE, LETRAS } from "@/lib/rotulos";
import { alternarItem, entraNaSoma, ITENS } from "@/lib/somatoria";
import { TextoFormatado } from "@/lib/texto";
import { gabaritoParaLer, ITENS_VF, julgamentoDo, julgar, sequenciaEscrita } from "@/lib/verdadeiroFalso";
import { BotoesVF } from "./VerdadeiroFalso";

export type Formulario = {
  enunciado: string;
  /** Somatória: `alternativas` e `comentarios` vão pelo item ("01", "02"…), e `gabarito` é a soma ("15"). */
  somatoria: boolean;
  /** Verdadeiro ou falso: vão pelo número ("1", "2"…), e `gabarito` é a sequência; ver `gabaritoDo`. */
  verdadeiroFalso?: boolean;
  alternativas: Record<string, string>;
  /** Por letra: o que o aluno lê se marcar aquela alternativa. */
  comentarios: Record<string, string>;
  gabarito: string;
  dificuldade: string;
  assunto: string;
  subassunto: string;
  vimeo_id: string;
  resolucao_comentada: string;
  imagem_pendente: boolean;
};

export const VAZIO: Formulario = {
  enunciado: "",
  somatoria: false,
  alternativas: { A: "", B: "", C: "", D: "", E: "" },
  comentarios: { A: "", B: "", C: "", D: "", E: "" },
  gabarito: "",
  dificuldade: "MEDIA",
  assunto: "",
  subassunto: "",
  vimeo_id: "",
  resolucao_comentada: "",
  imagem_pendente: false,
};

// Os rótulos do tipo da questão: as letras, o valor de cada item da somatória, ou o número do item no V ou F.
export const rotulosDo = (form: Formulario): readonly string[] => (form.verdadeiroFalso ? ITENS_VF : form.somatoria ? ITENS : LETRAS);
const deItens = (form: Formulario) => form.somatoria || !!form.verdadeiroFalso;

const preenchida = (form: Formulario, rotulo: string) => !!form.alternativas[rotulo]?.trim();
const ultimoItem = (form: Formulario) => rotulosDo(form).findLastIndex((i) => preenchida(form, i));

/** O gabarito que vai para o backend. No V ou F, só o dos itens escritos: o do item apagado sai junto. */
export const gabaritoDo = (form: Formulario) => (form.verdadeiroFalso ? form.gabarito.slice(0, ultimoItem(form) + 1) : form.gabarito);

/**
 * O que vai para o backend. A E é opcional: vazia, a questão vai de A a D. Na somatória e no V ou F, os itens
 * até o último escrito. `original`: na edição, o item do fim que foi apagado vai em branco, que é
 * como o backend sabe que ele saiu.
 */
export const alternativasPreenchidas = (form: Formulario, original?: Formulario): Record<string, string> =>
  deItens(form)
    ? Object.fromEntries(rotulosDo(form).filter((i, n) => n <= ultimoItem(form) || (original && preenchida(original, i))).map((i) => [i, form.alternativas[i] ?? ""]))
    : Object.fromEntries(LETRAS.filter((l) => l !== "E" || preenchida(form, l)).map((l) => [l, form.alternativas[l] ?? ""]));

// Comentário só vale em alternativa que existe: a E em branco não leva o dela.
export const comentariosPreenchidos = (form: Formulario) =>
  Object.fromEntries(rotulosDo(form).filter((l) => form.alternativas[l]?.trim() && form.comentarios[l]?.trim()).map((l) => [l, form.comentarios[l].trim()]));

/** O que falta para a questão poder ser gravada, em palavras; vazio quando está tudo certo. */
export function faltaNaQuestao(form: Formulario, publicada = false): string {
  if (!form.enunciado.trim()) return "Escreva o enunciado.";
  if (form.verdadeiroFalso) {
    const ultimo = ultimoItem(form);
    if (ultimo < 1) return "Escreva pelo menos os itens 1 e 2.";
    const escritos = ITENS_VF.slice(0, ultimo + 1);
    const vazio = escritos.find((i) => !preenchida(form, i));
    if (vazio) return `O item ${vazio} está em branco: os itens são seguidos, a partir do 1.`;
    const semJulgamento = escritos.find((i) => !julgamentoDo(i, form.gabarito));
    if (semJulgamento) return `Diga se o item ${semJulgamento} é verdadeiro ou falso.`;
    return "";
  }
  if (form.somatoria) {
    const ultimo = ultimoItem(form);
    if (ultimo < 1) return "Escreva pelo menos os itens 01 e 02.";
    const vazio = ITENS.slice(0, ultimo).find((i) => !preenchida(form, i));
    if (vazio) return `O item ${vazio} está em branco: os itens são seguidos, a partir do 01.`;
    if (!form.gabarito) return "Marque os itens corretos.";
    const semTexto = ITENS.find((i) => entraNaSoma(i, form.gabarito) && !preenchida(form, i));
    if (semTexto) return `O item ${semTexto} está marcado como correto, mas está em branco.`;
    return "";
  }
  if (!publicada && LETRAS.some((l) => l !== "E" && !form.alternativas[l]?.trim())) return "Preencha as alternativas de A a D; a E é opcional.";
  if (!form.gabarito) return "Marque o gabarito.";
  if (!form.alternativas[form.gabarito]?.trim()) return `O gabarito é a ${form.gabarito}, mas a alternativa ${form.gabarito} está em branco.`;
  return "";
}

const IMAGENS = "image/png,image/jpeg,image/webp,image/gif";

/**
 * Um texto de questão que aceita figura: pelo botão, ou colando a imagem (Ctrl+V) direto no
 * campo. A imagem sobe na hora e entra no texto como `![](figura:ID)`, no lugar do cursor; a
 * prévia ao lado já a mostra. Ela passa a ser da questão quando a questão é gravada.
 *
 * `emLinha`: a figura fica no meio do texto (alternativa), e o botão é só o ícone, ao lado. Sem
 * isso, ela ganha um parágrafo só dela (enunciado, resolução), e o botão fica embaixo.
 */
function TextoComFigura({
  valor,
  aoMudar,
  onde,
  emLinha = false,
  ref,
  ...resto
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & { valor: string; aoMudar: (valor: string) => void; onde: string; emLinha?: boolean; ref?: Ref<HTMLTextAreaElement> }) {
  const campo = useRef<HTMLTextAreaElement | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function inserir(imagem: File) {
    setErro("");
    setEnviando(true);
    try {
      const { figura_id } = await api.guardarFigura(imagem);
      const el = campo.current;
      const inicio = el ? el.selectionStart : valor.length;
      const fim = el ? el.selectionEnd : inicio;
      const antes = valor.slice(0, inicio);
      const depois = valor.slice(fim);
      const marca = `![](figura:${figura_id})`;
      aoMudar(
        emLinha
          ? antes + marca + depois
          : (antes.trim() ? antes.replace(/\s*$/, "\n\n") : "") + marca + (depois.trim() ? "\n\n" + depois.replace(/^\s*/, "") : ""),
      );
    } catch (ex) {
      setErro((ex as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function colar(e: ClipboardEvent<HTMLTextAreaElement>) {
    const imagem = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (!imagem) return;
    // Colou um print: ele vira figura, em vez de o navegador ignorar.
    e.preventDefault();
    void inserir(imagem);
  }

  const texto = (
    <textarea
      {...resto}
      ref={(el) => {
        campo.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      onPaste={colar}
    />
  );
  const escolher = <input ref={arquivo} type="file" accept={IMAGENS} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void inserir(f); }} />;

  if (emLinha) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">{texto}</div>
          <BotaoIcone rotulo={`Inserir imagem ${onde}`} icone={ImagePlus} ocupado={enviando} onClick={() => arquivo.current?.click()} className="mt-1" />
        </div>
        {escolher}
        {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      {texto}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Botao tamanho="mini" ocupado={enviando} onClick={() => arquivo.current?.click()}>
          <ImagePlus aria-hidden="true" className="size-3.5" />
          Inserir imagem {onde}
        </Botao>
        <span className="text-[13px] text-suave">ou cole a imagem direto no texto (Ctrl+V)</span>
        {erro && <p role="alert" className="basis-full text-[13px] text-erro">{erro}</p>}
      </div>
      {escolher}
    </div>
  );
}

/**
 * Os campos. `publicada`: a questão já está no ar — nela, alternativa em branco é alternativa
 * removida, e nenhuma letra é obrigatória.
 */
export function CamposDaQuestao({
  form,
  setForm,
  assuntos,
  publicada = false,
  podeEscolherTipo = false,
  video,
  setVideo,
  enunciadoRef,
}: {
  form: Formulario;
  setForm: Dispatch<SetStateAction<Formulario>>;
  assuntos: Assunto[];
  publicada?: boolean;
  /** Mostra a escolha do tipo. Só em questão nova que não é de simulado: depois de criada, o tipo não muda. */
  podeEscolherTipo?: boolean;
  /** O que se sabe do vídeo de resolução além do número: título e pasta, para mostrar no campo. */
  video: VideoNoCampo | null;
  setVideo: (video: VideoNoCampo | null) => void;
  enunciadoRef?: Ref<HTMLTextAreaElement>;
}) {
  const grupo = useId();
  const muda = <K extends keyof Formulario>(chave: K, valor: Formulario[K]) => setForm((f) => ({ ...f, [chave]: valor }));
  const assuntoEscolhido = assuntos.find((a) => String(a.id) === form.assunto);
  const opcional = (rotulo: string) => (deItens(form) ? rotulosDo(form).indexOf(rotulo) > 1 : rotulo === "E");
  const certa = (rotulo: string) => (form.somatoria ? entraNaSoma(rotulo, form.gabarito) : form.gabarito === rotulo);
  // Os itens escritos e mais um para continuar; de saída, quatro.
  const visiveis = deItens(form) ? rotulosDo(form).slice(0, Math.max(4, ultimoItem(form) + 2)) : LETRAS;
  const nome = deItens(form) ? "item" : "alternativa";

  /** O que já foi escrito acompanha a troca: a A vira o 01 (ou o 1), a B o 02. O gabarito é marcado de novo. */
  function trocarTipo(tipo: Pick<Formulario, "somatoria" | "verdadeiroFalso">) {
    setForm((f) => {
      const [de, para] = [rotulosDo(f), rotulosDo({ ...f, ...tipo })];
      if (de === para) return f;
      const levar = (textos: Record<string, string>) => Object.fromEntries(para.map((r, n) => [r, textos[de[n] ?? ""] ?? ""]));
      return { ...f, ...tipo, gabarito: "", alternativas: levar(f.alternativas), comentarios: levar(f.comentarios) };
    });
  }

  return (
    <>
    <Cartao className="flex flex-col gap-4 p-5">
      {podeEscolherTipo && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-tinta-2">Tipo da questão</legend>
          {([
            ["Múltipla escolha", { somatoria: false, verdadeiroFalso: false }],
            ["Somatória (01, 02, 04…)", { somatoria: true, verdadeiroFalso: false }],
            ["Verdadeiro ou falso", { somatoria: false, verdadeiroFalso: true }],
          ] as const).map(([rotulo, tipo]) => (
            <label key={rotulo} className="flex cursor-pointer items-center gap-2 text-[15px]">
              <input type="radio" name={`${grupo}-tipo`} checked={form.somatoria === tipo.somatoria && !!form.verdadeiroFalso === tipo.verdadeiroFalso} onChange={() => trocarTipo(tipo)} className="size-4 accent-acento" />
              {rotulo}
            </label>
          ))}
        </fieldset>
      )}
      <Campo rotulo="Enunciado" dica={<>Markdown. Fórmula entre $…$ (química em \ce&#123;…&#125;). Imagem que você ainda não tem: ![](figura:pendente).</>}>
        {(cid) => <TextoComFigura id={cid} ref={enunciadoRef} required rows={8} valor={form.enunciado} aoMudar={(v) => muda("enunciado", v)} onde="no enunciado" className="campo" />}
      </Campo>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-sm font-semibold text-tinta-2">{deItens(form) ? "Itens, gabarito e comentários" : "Alternativas, gabarito e comentários"}</legend>
        {form.verdadeiroFalso ? (
          <p className="-mt-2 text-[13px] text-suave">
            Marque V ou F em cada item: o gabarito é a sequência deles, e o aluno só acerta com todos. O comentário é opcional, e o aluno o lê logo depois de responder.
          </p>
        ) : form.somatoria ? (
          <p className="-mt-2 text-[13px] text-suave">
            Clique no número de cada item correto: o gabarito é a soma deles. O comentário é opcional, e o aluno lê o de cada item que julgou errado, logo depois de responder.
          </p>
        ) : (
        <p className="-mt-2 text-[13px] text-suave">
          Clique na letra para marcar o gabarito. Embaixo de cada alternativa, diga em uma ou duas frases por que o aluno costuma marcá-la e onde está o erro; na correta, por que é ela. O aluno lê o comentário da que marcou, logo depois de responder. É opcional, mas é o que transforma a correção em explicação.
        </p>
        )}
        {visiveis.map((letra) => (
          <div key={letra} className="flex items-start gap-2">
            {form.verdadeiroFalso ? (
              <BotoesVF certo grupo={grupo} item={letra} valor={julgamentoDo(letra, form.gabarito)} aoJulgar={(v) => muda("gabarito", julgar(letra, v, form.gabarito))} />
            ) : (
            <label className={`mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${certa(letra) ? "border-sucesso bg-sucesso text-white" : "border-borda-campo text-tinta-2"}`}>
              <input type={form.somatoria ? "checkbox" : "radio"} name={grupo} value={letra} checked={certa(letra)} onChange={() => muda("gabarito", form.somatoria ? alternarItem(letra, form.gabarito) : letra)} className="sr-only" />
              <span aria-hidden="true">{letra}</span>
              <span className="sr-only">{form.somatoria ? `Item ${letra} é correto` : `Gabarito ${letra}`}</span>
            </label>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <TextoComFigura
                emLinha
                onde={deItens(form) ? `no item ${letra}` : `na alternativa ${letra}`}
                aria-label={`${deItens(form) ? "Item" : "Alternativa"} ${letra}${opcional(letra) ? " (opcional)" : ""}`}
                placeholder={deItens(form) ? (opcional(letra) ? "Opcional: a questão vai até o último item escrito" : undefined) : publicada ? "Em branco, a alternativa sai da questão" : letra === "E" ? "Opcional: em branco, a questão vai de A a D" : undefined}
                required={!opcional(letra) && (deItens(form) || !publicada)}
                rows={2}
                valor={form.alternativas[letra] ?? ""}
                aoMudar={(v) => setForm((f) => ({ ...f, alternativas: { ...f.alternativas, [letra]: v } }))}
                className="campo min-h-0"
              />
              {(publicada || deItens(form) ? form.alternativas[letra]?.trim() : letra !== "E" || form.alternativas.E.trim()) && (
                <textarea
                  aria-label={`Comentário: ${nome} ${letra}`}
                  placeholder={form.verdadeiroFalso ? `Comentário: por que o item ${letra} é verdadeiro ou falso` : form.somatoria ? `Comentário: por que o ${letra} está ${certa(letra) ? "correto" : "errado"}` : form.gabarito === letra ? `Comentário: por que a ${letra} é a correta` : `Comentário: por que alguém marca a ${letra}, e onde está o erro`}
                  rows={1}
                  maxLength={1000}
                  value={form.comentarios[letra] ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, comentarios: { ...f.comentarios, [letra]: e.target.value } }))}
                  className="campo min-h-0 border-borda bg-canvas/60 font-sans text-[14px]"
                />
              )}
            </div>
          </div>
        ))}
        {form.verdadeiroFalso && (
          <p role="status" className="text-[15px] text-tinta-2">
            Gabarito: <strong>{gabaritoDo(form) ? sequenciaEscrita(gabaritoDo(form).replaceAll(".", "–")) : "nenhum item julgado"}</strong>
          </p>
        )}
        {form.somatoria && (
          <p role="status" className="text-[15px] text-tinta-2">
            Gabarito: <strong className="tabular-nums">{form.gabarito || "nenhum item marcado"}</strong>
          </p>
        )}
      </fieldset>
    </Cartao>

    <Cartao className="grid gap-4 p-5 sm:grid-cols-2">
      <Campo rotulo="Dificuldade">
        {(cid) => (
          <select id={cid} value={form.dificuldade} onChange={(e) => muda("dificuldade", e.target.value)} className="campo">
            {Object.entries(DIFICULDADE).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>{rotulo}</option>
            ))}
          </select>
        )}
      </Campo>
      <label className="flex items-center gap-2 self-end pb-2 text-[15px]">
        <input type="checkbox" checked={form.imagem_pendente} onChange={(e) => muda("imagem_pendente", e.target.checked)} className="size-4 accent-acento" />
        Imagem pendente
      </label>
      <Campo rotulo="Assunto">
        {(cid) => (
          <select id={cid} value={form.assunto} onChange={(e) => setForm((f) => ({ ...f, assunto: e.target.value, subassunto: "" }))} className="campo">
            <option value="">Sem classificação</option>
            {assuntos.map((a) => (
              <option key={a.id} value={a.id}>{a.nome}</option>
            ))}
          </select>
        )}
      </Campo>
      <Campo rotulo="Sub-assunto">
        {(cid) => (
          <select id={cid} value={form.subassunto} disabled={!assuntoEscolhido?.subassuntos.length} onChange={(e) => muda("subassunto", e.target.value)} className="campo">
            <option value="">Nenhum</option>
            {assuntoEscolhido?.subassuntos.map((s) => (
              <option key={s.id} value={s.id}>{s.nome}</option>
            ))}
          </select>
        )}
      </Campo>
    </Cartao>

    <Cartao className="flex flex-col gap-4 p-5">
      <CampoDeVideo
        rotulo="Vídeo de resolução"
        dica="O aluno assiste depois de responder. Escolha pelas pastas do Vimeo ou pela busca, e confira antes de usar."
        tituloDaEscolha="Escolher o vídeo de resolução"
        video={form.vimeo_id ? (video?.vimeo_id === form.vimeo_id ? video : { vimeo_id: form.vimeo_id }) : null}
        aoMudar={(v) => {
          setVideo(v);
          muda("vimeo_id", v?.vimeo_id ?? "");
        }}
      />
      <Campo rotulo="Resolução comentada" dica="O aluno vê depois que o simulado fecha — ou, na aula, assim que responde.">
        {(cid) => <TextoComFigura id={cid} rows={5} valor={form.resolucao_comentada} aoMudar={(v) => muda("resolucao_comentada", v)} onde="na resolução" className="campo" />}
      </Campo>
    </Cartao>
    </>
  );
}

export function Previa({ form, soPreenchidas = false }: { form: Formulario; soPreenchidas?: boolean }) {
  const vazia = useMemo(() => !form.enunciado.trim(), [form.enunciado]);
  return (
    <Cartao className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">Como o aluno vê</h2>
        {gabaritoDo(form) && <Etiqueta tom="sucesso">Gabarito {gabaritoParaLer(gabaritoDo(form))}</Etiqueta>}
      </div>
      {vazia ? <p className="text-[15px] text-suave">A prévia aparece enquanto você escreve.</p> : <TextoFormatado texto={form.enunciado} />}
      <ul className="flex flex-col gap-2">
        {rotulosDo(form).filter((letra) => (soPreenchidas || deItens(form) ? form.alternativas[letra]?.trim() : letra !== "E" || form.alternativas.E?.trim())).map((letra) => (
          <li key={letra} className={`flex items-start gap-3 rounded-cartao border px-3 py-2 ${(form.verdadeiroFalso ? julgamentoDo(letra, form.gabarito) === "V" : form.somatoria ? entraNaSoma(letra, form.gabarito) : form.gabarito === letra) ? "border-sucesso-borda bg-sucesso-fundo" : "border-borda"}`}>
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-borda-campo text-xs font-semibold">{form.verdadeiroFalso ? julgamentoDo(letra, form.gabarito) : letra}</span>
            <div className="min-w-0 flex-1">
              <TextoFormatado texto={form.alternativas[letra] || " "} compacto />
              {form.comentarios[letra]?.trim() && <p className="mt-1 border-t border-borda pt-1 text-[13px] text-suave">{form.comentarios[letra]}</p>}
            </div>
          </li>
        ))}
      </ul>
      {form.resolucao_comentada.trim() && (
        <div className="rounded-md bg-lilas p-3">
          <p className="mb-1 text-[13px] font-semibold text-acento-forte">Resolução comentada</p>
          <TextoFormatado texto={form.resolucao_comentada} compacto />
        </div>
      )}
    </Cartao>
  );
}
