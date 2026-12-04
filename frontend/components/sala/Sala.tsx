"use client";

import { BookOpen, Coffee, Compass, EyeOff, FileText, Flag, MoreHorizontal, PenLine, PlayCircle, SendHorizontal, SmilePlus, Trash2, Undo2, VolumeX, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Boneco } from "@/components/Boneco";
import { Medalha } from "@/components/Emblema";
import { Botao, BotaoIcone, Formulario, useAcao } from "@/components/ui";
import { api, type AtividadeNaSala, type MensagemDaSala, type NaMesa, type Sala } from "@/lib/api";
import { VISUAL_INICIAL } from "@/lib/avatar";
import { plural } from "@/lib/formato";
import { EMOJI, ROTULO_DA_ATIVIDADE } from "./useSala";

const ICONE: Record<AtividadeNaSala, LucideIcon> = {
  AULA: PlayCircle,
  CAPITULO: BookOpen,
  LEITURA: FileText,
  SIMULADO: PenLine,
  SALA: Coffee,
  NAVEGANDO: Compass,
};

export function frase(m: NaMesa): string {
  if (m.ausente) return "saiu um instantinho";
  const base = ROTULO_DA_ATIVIDADE[m.atividade];
  return m.detalhe && (m.atividade === "AULA" || m.atividade === "CAPITULO") ? `${base} do ${m.detalhe}` : base;
}

// --- o quadro: a sala em pixel art ---------------------------------------------------------------

/** A parede do fundo: janela, estante, a tabela periódica e o relógio. Pixel art em retângulos. */
function Parede() {
  const r = (x: number, y: number, w: number, h: number, cor: string, k?: string) => <rect key={k ?? `${x}-${y}-${w}-${h}-${cor}`} x={x} y={y} width={w} height={h} fill={cor} />;
  const livros = ["#e5484d", "#3b82f6", "#22a06b", "#f5b300", "#8b6cf0", "#ec6fae", "#2b2b38", "#f08c3a"];
  const tabela: React.ReactNode[] = [];
  const cores = ["#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff", "#a0c4ff", "#bdb2ff", "#ffc6ff"];
  for (let c = 0; c < 9; c++)
    for (let l = 0; l < 5; l++) {
      if (l === 0 && c > 0 && c < 8) continue;
      if (l === 1 && c > 1 && c < 6) continue;
      tabela.push(r(70 + c * 3, 7 + l * 3, 2, 2, cores[(c + l) % cores.length], `t${c}-${l}`));
    }
  return (
    <svg viewBox="0 0 128 32" preserveAspectRatio="xMidYMax meet" shapeRendering="crispEdges" aria-hidden="true" className="absolute inset-x-0 bottom-0 h-full w-full">
      {/* janela com céu e nuvem */}
      {r(8, 5, 26, 20, "#2b2140")}
      {r(9, 6, 24, 18, "#9fd3ff")}
      {r(13, 10, 8, 2, "#ffffff")}
      {r(11, 12, 12, 2, "#ffffff")}
      {r(20, 6, 1, 18, "#2b2140")}
      {r(9, 15, 24, 1, "#2b2140")}
      {r(7, 25, 28, 2, "#8a5a37")}
      {/* estante com livros */}
      {r(40, 4, 22, 23, "#8a5a37")}
      {r(41, 5, 20, 21, "#b07a4f")}
      {[0, 1, 2].map((p) => (
        <g key={p}>
          {livros.map((cor, i) => r(42 + i * 2 + (p % 2), 6 + p * 7, 2, 5 - ((i + p) % 2), cor, `l${p}-${i}`))}
          {r(41, 11 + p * 7, 20, 1, "#8a5a37", `p${p}`)}
        </g>
      ))}
      {/* a tabela periódica na parede */}
      {r(68, 5, 31, 19, "#f8f9fb")}
      {r(68, 5, 31, 1, "#2b2140")}
      {r(68, 23, 31, 1, "#2b2140")}
      {r(68, 5, 1, 19, "#2b2140")}
      {r(98, 5, 1, 19, "#2b2140")}
      {tabela}
      {/* relógio */}
      {r(108, 6, 12, 12, "#2b2140")}
      {r(109, 7, 10, 10, "#f8f9fb")}
      {r(113, 8, 2, 5, "#2b2140")}
      {r(114, 12, 3, 1, "#e5484d")}
      {/* vaso de planta no canto */}
      {r(104, 22, 6, 5, "#c8643b")}
      {r(103, 16, 3, 6, "#3fae74")}
      {r(108, 14, 3, 8, "#3fae74")}
      {r(106, 18, 2, 4, "#2d8556")}
    </svg>
  );
}

function Mesa({ m, escala }: { m: NaMesa; escala: number }) {
  const Icone = ICONE[m.atividade];
  const visual = m.visual ?? VISUAL_INICIAL;
  return (
    <li className="flex flex-col items-center gap-1" title={`${m.nome}: ${frase(m)}`}>
      <span
        className={`flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[12px] font-semibold shadow-sm ${
          m.voce ? "bg-acento text-white" : m.equipe ? "bg-atencao-fundo text-atencao" : "bg-papel/95 text-tinta"
        }`}
      >
        <Icone aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="truncate">{m.voce ? "Você" : m.nome}</span>
      </span>
      {m.equipe ? (
        <span className="grid place-items-center rounded-lg bg-atencao-fundo px-3 py-2 text-[12px] font-semibold text-atencao" style={{ width: 32 * escala }}>
          Equipe
        </span>
      ) : (
        <span className="relative">
          <Boneco visual={visual} escala={escala} apagado={m.ausente} />
          {m.ausente && <span aria-hidden="true" className="absolute right-1 top-0 font-titulo text-[13px] font-bold text-suave motion-safe:animate-pulse">z z</span>}
          {m.vitrine.length > 0 && (
            <span className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5">
              {m.vitrine.map((e) => (
                <Medalha key={e.codigo} emblema={e} nivel={e.nivel} tamanho="pino" />
              ))}
            </span>
          )}
        </span>
      )}
      <span className="sr-only">{frase(m)}</span>
    </li>
  );
}

/**
 * A sala vista de frente: a parede do fundo e as mesas de quem está estudando. `compacta`: a do
 * painel, com bonecos menores.
 */
export function QuadroDaSala({ sala, compacta = false }: { sala: Sala | null; compacta?: boolean }) {
  const presentes = sala?.presentes ?? [];
  const estudando = presentes.filter((p) => !p.equipe);
  const escala = compacta ? 2 : 3;
  return (
    <div className="overflow-hidden rounded-cartao border-2 border-[#2b2140] bg-[#f3e9dc]">
      <div className="relative h-16 bg-[#e9dcff] sm:h-24" style={compacta ? { height: 56 } : undefined}>
        <Parede />
      </div>
      <div className="sala-chao px-2 pb-3 pt-2">
        <p className="mb-2 text-center text-[12px] font-semibold text-[#5b4636]">
          {estudando.length ? `${plural(estudando.length, "pessoa estudando", "pessoas estudando")} agora` : "A sala está vazia. Que tal ser a primeira mesa?"}
        </p>
        <ul className={`grid justify-items-center gap-x-1 gap-y-3 ${compacta ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"}`}>
          {presentes.map((m) => (
            <Mesa key={m.usuario_id} m={m} escala={escala} />
          ))}
        </ul>
      </div>
    </div>
  );
}

// --- o chat ---------------------------------------------------------------------------------------

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

/** Um emoji com a contagem: aceso quando a reação é sua; clicar põe ou tira. */
function ChipDeReacao({ emoji, total, minha, rotulo, onClick, desligado }: { emoji: string; total?: number; minha?: boolean; rotulo: string; onClick: () => Promise<unknown>; desligado?: boolean }) {
  const [clicar, rodando] = useAcao(onClick);
  return (
    <button
      type="button"
      disabled={desligado}
      onClick={() => clicar()}
      aria-pressed={total === undefined ? undefined : !!minha}
      aria-label={rotulo}
      aria-busy={rodando || undefined}
      className={`flex items-center gap-1 rounded-full border px-1.5 text-[13px] tabular-nums transition-transform active:scale-95 disabled:cursor-default ${
        minha ? "border-acento bg-lilas text-acento-forte" : "border-borda bg-papel text-tinta hover:bg-lilas"
      }`}
    >
      <span aria-hidden="true" className={total === undefined ? "text-[15px]" : ""}>{emoji}</span>
      {total}
    </button>
  );
}

function Mensagem({ m, reacoes, equipe, aoMudar, podeReagir }: { m: MensagemDaSala; reacoes: string[]; equipe: boolean; aoMudar: () => void; podeReagir: boolean }) {
  const [escolhendo, setEscolhendo] = useState(false);
  const [moderando, setModerando] = useState(false);
  const [erro, setErro] = useState("");

  async function fazer(acao: () => Promise<unknown>) {
    setErro("");
    try {
      await acao();
      aoMudar();
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não deu certo.");
    }
  }
  const motivo = `Mensagem: ${m.texto.slice(0, 120)}`;

  return (
    <li className={`group relative rounded-lg px-2.5 py-1.5 ${m.oculta ? "border border-dashed border-erro-borda bg-erro-fundo" : m.equipe ? "bg-atencao-fundo" : "hover:bg-canvas"}`}>
      <p className="flex items-baseline gap-2 pr-16 text-[13px]">
        <span className={`font-semibold ${m.minha ? "text-acento-forte" : m.equipe ? "text-atencao" : "text-tinta"}`}>{m.minha ? "Você" : m.autor}</span>
        {m.equipe && <span className="text-[11px] font-semibold uppercase tracking-wide text-atencao">equipe</span>}
        <span className="text-[11px] text-suave">{hora(m.criada_em)}</span>
      </p>
      <p className="whitespace-pre-wrap break-words text-[14px] text-tinta">{m.texto}</p>
      {m.oculta && (
        <p className="mt-1 flex items-center gap-1 text-[12px] text-erro">
          <EyeOff className="size-3.5" aria-hidden="true" /> Escondida para os alunos por denúncias.
        </p>
      )}

      {(m.reacoes.length > 0 || escolhendo) && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {m.reacoes.map((r) => (
            <ChipDeReacao
              key={r.codigo}
              emoji={EMOJI[r.codigo]}
              total={r.total}
              minha={r.minha}
              desligado={!podeReagir}
              rotulo={`${EMOJI[r.codigo]} ${r.total}${r.minha ? ", sua reação: clique para tirar" : ""}`}
              onClick={() => fazer(() => api.reagir(m.id, r.codigo))}
            />
          ))}
          {escolhendo &&
            reacoes
              .filter((r) => !m.reacoes.some((x) => x.codigo === r))
              .map((r) => (
                <ChipDeReacao
                  key={r}
                  emoji={EMOJI[r]}
                  rotulo={`Reagir com ${EMOJI[r]}`}
                  onClick={() => {
                    setEscolhendo(false);
                    return fazer(() => api.reagir(m.id, r));
                  }}
                />
              ))}
        </div>
      )}

      {erro && <p role="alert" className="mt-1 text-[12px] text-erro">{erro}</p>}

      {/* As ações aparecem no foco e no passar do mouse: o chat fica limpo para ler. */}
      <div className="absolute right-1 top-1 flex gap-0.5 rounded-lg bg-papel/90 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {podeReagir && <BotaoIcone rotulo="Reagir" icone={SmilePlus} onClick={() => setEscolhendo((v) => !v)} className="size-7" />}
        {!m.minha && !m.equipe && !equipe && podeReagir && (
          <BotaoIcone
            rotulo={m.denunciei ? "Você já denunciou" : "Denunciar mensagem"}
            icone={Flag}
            variante="perigo"
            disabled={m.denunciei}
            onClick={() => fazer(() => api.denunciar(m.id))}
            className="size-7"
          />
        )}
        {equipe && <BotaoIcone rotulo="Moderar" icone={MoreHorizontal} onClick={() => setModerando((v) => !v)} aria-expanded={moderando} className="size-7" />}
      </div>
      {equipe && moderando && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {m.oculta && (
            <Botao tamanho="mini" onClick={() => fazer(() => api.devolverNaSala(m.id))}>
              <Undo2 className="size-3.5" aria-hidden="true" /> Devolver
            </Botao>
          )}
          <Botao tamanho="mini" variante="perigo" onClick={() => fazer(() => api.removerDaSala(m.id))}>
            <Trash2 className="size-3.5" aria-hidden="true" /> Remover
          </Botao>
          {!m.equipe && (
            <>
              <Botao tamanho="mini" onClick={() => fazer(() => api.silenciar(m.autor_id, 24, motivo))}>
                <VolumeX className="size-3.5" aria-hidden="true" /> Silenciar 24 h
              </Botao>
              <Botao tamanho="mini" onClick={() => fazer(() => api.silenciar(m.autor_id, null, motivo))}>
                <VolumeX className="size-3.5" aria-hidden="true" /> Até liberar
              </Botao>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** O chat: as mensagens, as reações e a caixa de escrever. */
export function Chat({ sala, aoMudar, alturaMaxima = "20rem" }: { sala: Sala | null; aoMudar: () => void; alturaMaxima?: string }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const formulario = useRef<HTMLFormElement>(null);
  const lista = useRef<HTMLOListElement>(null);
  const colado = useRef(true);
  const mensagens = sala?.mensagens ?? [];
  const voce = sala?.voce;
  const podeEscrever = !!voce?.pode_escrever;

  // Desce sozinho quando chega mensagem, a não ser que ele tenha subido para ler o que passou.
  useEffect(() => {
    const el = lista.current;
    if (el && colado.current) el.scrollTop = el.scrollHeight;
  }, [mensagens.length, mensagens.at(-1)?.id]);

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    if (!texto.trim()) return;
    setErro("");
    try {
      await api.escreverNaSala(texto);
      setTexto("");
      colado.current = true;
      aoMudar();
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível enviar.");
    }
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <ol
        ref={lista}
        onScroll={(e) => {
          const el = e.currentTarget;
          colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        aria-label="Mensagens da sala"
        aria-live="polite"
        className="flex min-h-24 flex-col gap-0.5 overflow-y-auto pr-1"
        style={{ maxHeight: alturaMaxima }}
      >
        {mensagens.length === 0 && <li className="px-2 py-6 text-center text-[13px] text-suave">Ninguém falou nada ainda. Um "bom estudo" quebra o gelo.</li>}
        {mensagens.map((m) => (
          <Mensagem key={m.id} m={m} reacoes={sala?.reacoes ?? []} equipe={!!voce?.equipe} aoMudar={aoMudar} podeReagir={podeEscrever} />
        ))}
      </ol>
      {voce?.silenciado ? (
        <p className="rounded-lg bg-atencao-fundo px-3 py-2 text-[13px] text-atencao">
          A equipe pausou suas mensagens{voce.silenciado_ate ? ` até ${new Date(voce.silenciado_ate).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}` : ""}. Você continua podendo estudar aqui.
        </p>
      ) : podeEscrever ? (
        <Formulario ref={formulario} onSubmit={enviar} className="flex flex-col gap-1">
          <div className="flex items-end gap-2">
            <label className="sr-only" htmlFor="texto-da-sala">Mensagem para a sala</label>
            <textarea
              id="texto-da-sala"
              rows={1}
              maxLength={280}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  formulario.current?.requestSubmit();
                }
              }}
              placeholder="Escreva para a sala"
              className="min-h-10 flex-1 resize-none text-[14px]"
            />
            <Botao type="submit" variante="primario" disabled={!texto.trim()} aria-label="Enviar" className="size-10 !px-0">
              <SendHorizontal className="size-5" aria-hidden="true" />
            </Botao>
          </div>
          <p className="flex justify-between text-[11px] text-suave">
            <span>Sem link, telefone ou @ de rede social. A sala é de todo o curso.</span>
            <span className="tabular-nums">{texto.length}/280</span>
          </p>
          {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
        </Formulario>
      ) : null}
    </div>
  );
}
