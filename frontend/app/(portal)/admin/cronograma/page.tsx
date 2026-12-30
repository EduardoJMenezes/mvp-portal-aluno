"use client";

import { useId, useState, type FormEvent } from "react";
import { diaCurto, diaDe, DIAS_DA_SEMANA, horaDe, segundaDe, somarDias } from "@/components/Agenda";
import { Modal, useSaida } from "@/components/Camadas";
import { Aviso, Botao, BotaoLink, Campo, Cartao, Estado, Etiqueta, Pagina, TituloDeSecao, useConfirmar, Vazio } from "@/components/ui";
import { api, useDados, type AulaDaSemana, type Cronograma, type HorarioDaTurma, type ModuloDaBiblioteca, type SemanaDoCronograma } from "@/lib/api";
import { dia as dataInteira } from "@/lib/formato";

const DIA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" });

/**
 * O cronograma integrado: o horário de cada turma, uma vez no ano, e um assunto por semana que vale
 * para todas. A agenda e a liberação do conteúdo de cada turma saem daqui.
 */
export default function PaginaDoCronograma() {
  const dados = useDados(async () => {
    const [cronograma, turmas, modulos] = await Promise.all([api.cronograma(), api.turmas(), api.biblioteca()]);
    return { cronograma, turmas: turmas.map((t) => ({ id: t.id, nome: t.nome })), modulos };
  }, []);
  const [turmaAberta, setTurmaAberta] = useState<{ id: number; nome: string } | null>(null);
  const [semanaAberta, setSemanaAberta] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [dialogo, confirmar] = useConfirmar();

  async function executar(acao: () => Promise<unknown>) {
    setErro("");
    try {
      await acao();
      await dados.recarregar();
      return true;
    } catch (ex) {
      setErro((ex as Error).message);
      return false;
    }
  }

  async function tirar(h: HorarioDaTurma) {
    const sim = await confirmar({
      titulo: `Tirar ${h.turma} do cronograma?`,
      texto: "As aulas do cronograma somem da agenda dela, e todo o conteúdo que a turma tem volta a aparecer de uma vez, videoaulas incluídas.",
      confirmar: "Tirar do cronograma",
      perigo: true,
    });
    if (sim) await executar(() => api.tirarHorario(h.turma_id));
  }

  const fechar = () => { setTurmaAberta(null); setSemanaAberta(null); setErro(""); };

  return (
    <Pagina
      titulo="Cronograma"
      legenda="O horário de cada turma e o assunto de cada semana. Um assunto vale para todas as turmas, e o conteúdo abre para cada uma na hora da aula dela."
      acoes={<BotaoLink href="/admin/agenda/">Ver a agenda</BotaoLink>}
    >
      {dialogo}
      {erro && !turmaAberta && !semanaAberta && <Aviso tom="erro">{erro}</Aviso>}
      <Estado {...dados} linhas={4} forma="lista">
        {({ cronograma, turmas, modulos }) => (
          <>
            {cronograma.avisos.map((a) => <Aviso key={a} tom="atencao">{a}</Aviso>)}
            <Turmas cronograma={cronograma} turmas={turmas} aoAbrir={setTurmaAberta} aoTirar={tirar} />
            <Semanas
              cronograma={cronograma}
              aoAbrir={setSemanaAberta}
              aoDesfazer={(turma, semana) => executar(() => api.desfazerAjuste(turma, semana))}
            />
            {cronograma.escondidos.length > 0 && (
              <Aviso titulo={`${cronograma.escondidos.length} ${cronograma.escondidos.length === 1 ? "módulo ainda sem semana" : "módulos ainda sem semana"}`}>
                Os alunos não veem estes módulos até você marcar a semana deles: {cronograma.escondidos.join(", ")}.
              </Aviso>
            )}
            {turmaAberta && (
              <FormularioDoHorario
                key={turmaAberta.id}
                turma={turmaAberta}
                atual={cronograma.horarios.find((h) => h.turma_id === turmaAberta.id)}
                modelo={cronograma.horarios[0]}
                erro={erro}
                aoSalvar={(d) => executar(() => api.definirHorario(turmaAberta.id, d))}
                aoFechar={fechar}
              />
            )}
            {semanaAberta && (
              <FormularioDaSemana
                key={semanaAberta}
                segunda={semanaAberta}
                atual={cronograma.semanas.find((s) => s.semana === semanaAberta)}
                modulos={modulos}
                erro={erro}
                aoSalvar={(d) => executar(() => api.definirSemana(semanaAberta, d))}
                aoFechar={fechar}
              />
            )}
          </>
        )}
      </Estado>
    </Pagina>
  );
}

function Turmas({ cronograma, turmas, aoAbrir, aoTirar }: { cronograma: Cronograma; turmas: { id: number; nome: string }[]; aoAbrir: (t: { id: number; nome: string }) => void; aoTirar: (h: HorarioDaTurma) => void }) {
  const fora = turmas.filter((t) => !cronograma.horarios.some((h) => h.turma_id === t.id));
  return (
    <section className="flex flex-col gap-2" aria-label="Horário das turmas">
      <TituloDeSecao>Horário das turmas</TituloDeSecao>
      <Cartao>
        <ul className="divide-y divide-borda">
          {cronograma.horarios.map((h) => (
            <li key={h.turma_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium text-tinta">
                  {h.turma} <Etiqueta tom={h.recebe_videoaula ? "info" : "neutro"}>{h.recebe_videoaula ? "Videoaula e questões" : "Só questões"}</Etiqueta>
                </span>
                <span className="block text-[13px] tabular-nums text-suave">
                  {DIAS_DA_SEMANA[h.dia - 1]}, {h.inicio} às {h.fim}, de {dataInteira(h.primeira_aula)} a {dataInteira(h.ultima_aula)}
                </span>
              </span>
              <span className="flex gap-1.5">
                <Botao tamanho="mini" onClick={() => aoAbrir({ id: h.turma_id, nome: h.turma })}>Editar</Botao>
                <Botao tamanho="mini" variante="perigo" onClick={() => aoTirar(h)}>Tirar</Botao>
              </span>
            </li>
          ))}
          {fora.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-tinta">{t.nome}</span>
                <span className="block text-[13px] text-suave">Fora do cronograma: vê todo o conteúdo dela, sem esperar semana.</span>
              </span>
              <Botao tamanho="mini" onClick={() => aoAbrir(t)}>Definir horário</Botao>
            </li>
          ))}
          {turmas.length === 0 && <li className="px-4 py-3 text-[15px] text-suave">Crie as turmas em Turmas e alunos.</li>}
        </ul>
      </Cartao>
    </section>
  );
}

/** Todas as semanas do ano letivo, inclusive as vazias: é nelas que se vê o que falta marcar. */
function Semanas({ cronograma, aoAbrir, aoDesfazer }: { cronograma: Cronograma; aoAbrir: (segunda: string) => void; aoDesfazer: (turma: string, semana: string) => Promise<unknown> }) {
  const datas = [...cronograma.horarios.flatMap((h) => [segundaDe(h.primeira_aula), segundaDe(h.ultima_aula)]), ...cronograma.semanas.map((s) => s.semana)].sort();
  if (datas.length === 0) {
    return <Vazio titulo="Comece pelo horário de uma turma">Com o horário e o período das aulas, as semanas do ano aparecem aqui para você marcar os assuntos.</Vazio>;
  }
  const semanas: SemanaDoCronograma[] = [];
  for (let s = datas[0]; s <= datas[datas.length - 1]; s = somarDias(s, 7)) {
    semanas.push(cronograma.semanas.find((x) => x.semana === s) ?? { semana: s, assuntos: [] });
  }
  const atual = segundaDe(diaDe(new Date()));
  return (
    <section className="flex flex-col gap-2" aria-label="Assunto de cada semana">
      <TituloDeSecao>Assunto de cada semana</TituloDeSecao>
      <Cartao>
        <ol className="divide-y divide-borda">
          {semanas.map((s) => (
            <li key={s.semana} className={`flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 ${s.semana === atual ? "bg-lilas" : ""}`}>
              <span className="w-28 shrink-0 text-[13px] tabular-nums text-suave">
                <span className="block font-semibold text-tinta-2">{diaCurto(s.semana)} a {diaCurto(somarDias(s.semana, 6))}</span>
                {s.semana === atual ? "Esta semana" : s.semana.slice(0, 4)}
              </span>
              <span className="min-w-0 flex-1">
                {s.assuntos.length === 0 && <span className="text-[15px] text-suave">Sem assunto</span>}
                {s.assuntos.map((a, i) => (
                  <span key={a.modulo_id ?? a.nome} className="block">
                    <span className="font-medium text-tinta">{a.nome}</span>
                    {i === 0 && <span className="block text-[13px] text-suave">{a.aulas.filter((x) => x.situacao === "NORMAL").map(resumoDaAula).join(" · ")}</span>}
                    {a.aulas.filter((x) => x.situacao !== "NORMAL").map((x) => (
                      <span key={x.turma} className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                        <Etiqueta tom="atencao">{x.situacao === "SEM_AULA" ? `${x.turma} sem aula` : resumoDaAula(x)}</Etiqueta>
                        <Botao tamanho="mini" onClick={() => aoDesfazer(x.turma, s.semana)}>Voltar ao horário normal</Botao>
                      </span>
                    ))}
                  </span>
                ))}
              </span>
              <Botao tamanho="mini" onClick={() => aoAbrir(s.semana)}>{s.assuntos.length ? "Trocar" : "Marcar assunto"}</Botao>
            </li>
          ))}
        </ol>
      </Cartao>
    </section>
  );
}

const resumoDaAula = (a: AulaDaSemana) => `${a.turma}: ${DIA.format(new Date(a.inicio_em))}, ${horaDe(a.inicio_em)}`;

function FormularioDoHorario({ turma, atual, modelo, erro, aoSalvar, aoFechar }: {
  turma: { nome: string };
  atual?: HorarioDaTurma;
  /** Outra turma já marcada: o período do ano costuma ser o mesmo. */
  modelo?: HorarioDaTurma;
  erro: string;
  aoSalvar: (d: Omit<HorarioDaTurma, "turma_id" | "turma">) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const saida = useSaida(aoFechar);
  const idDoFormulario = useId();
  const [dia, setDia] = useState(String(atual?.dia ?? ""));
  const [inicio, setInicio] = useState(atual?.inicio ?? "");
  const [fim, setFim] = useState(atual?.fim ?? "");
  const [primeira, setPrimeira] = useState(atual?.primeira_aula ?? modelo?.primeira_aula ?? "");
  const [ultima, setUltima] = useState(atual?.ultima_aula ?? modelo?.ultima_aula ?? "");
  const [recebe, setRecebe] = useState(atual ? (atual.recebe_videoaula ? "sim" : "nao") : "");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    const ok = await aoSalvar({ dia: Number(dia), inicio, fim, primeira_aula: primeira, ultima_aula: ultima, recebe_videoaula: recebe === "sim" });
    setSalvando(false);
    if (ok) saida.fechar();
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      fechaClicandoFora={false}
      titulo={`Horário de ${turma.nome}`}
      legenda="Vale para o ano todo. As aulas que já aconteceram não mudam."
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form={idDoFormulario} variante="primario" ocupado={salvando}>{salvando ? "Salvando…" : "Salvar"}</Botao>
        </div>
      }
    >
      <form id={idDoFormulario} onSubmit={salvar} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-3" data-foco-inicial>
          <Campo rotulo="Dia da aula">
            {(id) => (
              <select id={id} required value={dia} onChange={(e) => setDia(e.target.value)} className="campo">
                <option value="">Escolha…</option>
                {DIAS_DA_SEMANA.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
              </select>
            )}
          </Campo>
          <Campo rotulo="Começa às">{(id) => <input id={id} type="time" required value={inicio} onChange={(e) => setInicio(e.target.value)} className="campo" />}</Campo>
          <Campo rotulo="Termina às">{(id) => <input id={id} type="time" required value={fim} onChange={(e) => setFim(e.target.value)} className="campo" />}</Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Início das aulas">{(id) => <input id={id} type="date" required value={primeira} onChange={(e) => setPrimeira(e.target.value)} className="campo" />}</Campo>
          <Campo rotulo="Fim das aulas">{(id) => <input id={id} type="date" required value={ultima} onChange={(e) => setUltima(e.target.value)} className="campo" />}</Campo>
        </div>
        <Campo rotulo="O que a turma recebe" dica={atual ? undefined : "Ao salvar, os módulos sem semana marcada ficam escondidos para esta turma."}>
          {(id) => (
            <select id={id} required value={recebe} onChange={(e) => setRecebe(e.target.value)} className="campo">
              <option value="">Escolha…</option>
              <option value="sim">Videoaula e questões (online)</option>
              <option value="nao">Só questões (presencial)</option>
            </select>
          )}
        </Campo>
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </form>
    </Modal>
  );
}

function FormularioDaSemana({ segunda, atual, modulos, erro, aoSalvar, aoFechar }: {
  segunda: string;
  atual?: SemanaDoCronograma;
  modulos: ModuloDaBiblioteca[];
  erro: string;
  aoSalvar: (d: { modulos: number[]; titulo?: string }) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const saida = useSaida(aoFechar);
  const idDoFormulario = useId();
  const [escolhidos, setEscolhidos] = useState<number[]>(atual?.assuntos.flatMap((a) => (a.modulo_id ? [a.modulo_id] : [])) ?? []);
  const [titulo, setTitulo] = useState(atual?.assuntos.find((a) => !a.modulo_id)?.nome ?? "");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    const ok = await aoSalvar({ modulos: escolhidos, titulo: titulo.trim() || undefined });
    setSalvando(false);
    if (ok) saida.fechar();
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      fechaClicandoFora={false}
      titulo={`Semana de ${diaCurto(segunda)} a ${diaCurto(somarDias(segunda, 6))}`}
      legenda="Vale para todas as turmas do cronograma. Sem nada marcado, a semana fica sem aula."
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form={idDoFormulario} variante="primario" ocupado={salvando}>{salvando ? "Salvando…" : "Salvar"}</Botao>
        </div>
      }
    >
      <form id={idDoFormulario} onSubmit={salvar} className="flex flex-col gap-3">
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-tinta-2">Módulos da semana</legend>
          <ul className="max-h-72 divide-y divide-borda overflow-y-auto rounded-campo border border-borda">
            {modulos.map((m) => (
              <li key={m.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-[15px]">
                  <input
                    type="checkbox"
                    className="size-4 accent-acento"
                    checked={escolhidos.includes(m.id)}
                    onChange={() => setEscolhidos(escolhidos.includes(m.id) ? escolhidos.filter((x) => x !== m.id) : [...escolhidos, m.id])}
                  />
                  {m.nome}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Campo rotulo="Aula sem módulo" dica="Opcional, por exemplo: Revisão para o ENEM.">
          {(id) => <input id={id} maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} className="campo" />}
        </Campo>
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </form>
    </Modal>
  );
}
