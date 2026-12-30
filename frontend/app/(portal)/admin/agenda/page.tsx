"use client";

import { useId, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { chaveDoEvento, diaCurto, diaDe, DIAS_DA_SEMANA, horaDe, passaPor, segundaDe, SemanaDaAgenda, somarDias } from "@/components/Agenda";
import { Modal, useSaida } from "@/components/Camadas";
import { CampoCategoria, categoriasDe } from "@/components/Categoria";
import { Aviso, Botao, BotaoIcone, BotaoLink, Campo, Cartao, Estado, Etiqueta, Pagina, TituloDeSecao, useConfirmar } from "@/components/ui";
import { api, useDados, type EventoDaAgenda, type TipoDeLigacao } from "@/lib/api";
import { paraCampoDataHora } from "@/lib/formato";

type Opcao = { id: number; nome: string };
type Opcoes = Record<TipoDeLigacao, Opcao[]>;

const TIPOS: { valor: TipoDeLigacao | ""; rotulo: string }[] = [
  { valor: "", rotulo: "Nada (só um aviso)" },
  { valor: "AULA", rotulo: "Uma aula" },
  { valor: "MODULO", rotulo: "Um módulo inteiro" },
  { valor: "AULA_AO_VIVO", rotulo: "Uma aula ao vivo" },
  { valor: "SIMULADO", rotulo: "Um simulado" },
];

/**
 * A agenda (decisão 0012): eventos por turma, que levam o aluno ao conteúdo ligado. A aula ou o
 * módulo ligado fica escondido para aquelas turmas até a hora do evento.
 */
export default function AgendaDoProfessor() {
  const [turma, setTurma] = useState("");
  const dados = useDados(async () => {
    const [eventos, turmas, biblioteca, aulas, simulados] = await Promise.all([
      api.agendaDoProfessor(turma || undefined), api.turmas(), api.bibliotecaArvore(), api.aulasDoProfessor(), api.simuladosDoProfessor(),
    ]);
    const opcoes: Opcoes = {
      AULA: biblioteca.flatMap((m) => m.submodulos.flatMap((s) => s.itens.map((i) => ({ id: i.id, nome: `${m.nome} › ${s.nome} › ${i.nome}` })))),
      MODULO: biblioteca.map((m) => ({ id: m.id, nome: m.nome })),
      AULA_AO_VIVO: aulas.map((a) => ({ id: a.aula_id, nome: a.titulo })),
      SIMULADO: simulados.map((s) => ({ id: s.simulado_id, nome: s.titulo })),
    };
    return { eventos, turmas: turmas.map((t) => t.nome), opcoes };
  }, [turma]);
  /** O dia do evento novo ("" sem dia escolhido), ou nulo com o formulário fechado. */
  const [novo, setNovo] = useState<string | null>(null);
  const hoje = diaDe(new Date());
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [semana, setSemana] = useState(segundaDe(hoje));
  const [editando, setEditando] = useState<number | null>(null);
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

  async function remover(e: EventoDaAgenda) {
    if (e.evento_id === null) return;
    const id = e.evento_id;
    const sim = await confirmar({
      titulo: `Tirar "${e.titulo}" da agenda?`,
      texto: e.origem === "CRONOGRAMA"
        ? `${e.turmas.join(", ")} fica sem esta aula na semana. As outras turmas não mudam, e as questões do assunto abrem na hora em que a aula seria.`
        : e.destino
        ? `Se "${e.destino.nome}" estava esperando este evento para aparecer, ele volta a aparecer normalmente para ${e.turmas.join(", ")}.`
        : "O evento some da agenda das turmas dele.",
      confirmar: "Tirar da agenda",
      perigo: true,
    });
    if (sim) await executar(() => api.removerEvento(id));
  }

  const emEdicao = editando === null ? undefined : dados.dados?.eventos.find((e) => e.evento_id === editando);
  // Com o modal aberto, o erro aparece dentro dele; o do alto da página é o de tirar um evento.
  const noModal = novo !== null || !!emEdicao;

  return (
    <Pagina
      titulo="Agenda"
      legenda="O ano inteiro, com as aulas do cronograma, as aulas ao vivo e os simulados. Clique num dia para ver a semana dele."
      acoes={<><BotaoLink href="/admin/cronograma/">Cronograma</BotaoLink><Botao variante="primario" onClick={() => setNovo("")}>Novo evento</Botao></>}
    >
      {dialogo}
      {erro && !noModal && <Aviso tom="erro">{erro}</Aviso>}
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="filtro-turma" className="text-sm font-semibold text-tinta-2">Turma</label>
        <select id="filtro-turma" value={turma} onChange={(e) => setTurma(e.target.value)} className="campo w-auto">
          <option value="">Todas</option>
          {dados.dados?.turmas.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      {/* O evento, novo ou em edição, abre num modal: a agenda atrás não sai do lugar. */}
      {novo !== null && dados.dados && (
        <FormularioDoEvento
          dia={novo}
          turmas={dados.dados.turmas}
          opcoes={dados.dados.opcoes}
          categorias={categoriasDe(dados.dados.eventos)}
          erro={erro}
          aoSalvar={(d) => executar(() => api.criarEvento(d))}
          aoFechar={() => { setNovo(null); setErro(""); }}
        />
      )}
      {emEdicao && dados.dados && (
        <FormularioDoEvento
          key={emEdicao.evento_id}
          evento={emEdicao}
          turmas={dados.dados.turmas}
          opcoes={dados.dados.opcoes}
          categorias={categoriasDe(dados.dados.eventos)}
          erro={erro}
          aoSalvar={(d) => executar(() => api.editarEvento(emEdicao.evento_id!, d))}
          aoFechar={() => { setEditando(null); setErro(""); }}
        />
      )}
      <Estado {...dados} linhas={4} forma="lista">
        {({ eventos }) => (
          <>
            <MesDaAgenda comTurma={!turma} mes={mes} semana={semana} eventos={eventos} aoTrocarMes={setMes} aoEscolher={(d) => { setSemana(segundaDe(d)); setMes(d.slice(0, 7)); }} />
            <TituloDeSecao acao={<Botao tamanho="pequeno" onClick={() => setNovo(semana)}>Novo evento nesta semana</Botao>}>
              Semana de {diaCurto(semana)} a {diaCurto(somarDias(semana, 6))}
            </TituloDeSecao>
            <SemanaDaAgenda
              segunda={semana}
              eventos={eventos.filter((e) => DIAS_DA_SEMANA.some((_, i) => passaPor(e, somarDias(semana, i)))).map((e) => ({ ...e, liberado: true }))}
              acoes={(e) => (
                <span className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto">
                  <span className="text-[13px] text-suave">{e.turmas.join(", ")}</span>
                  {e.ajustado && <Etiqueta tom="atencao">Fora do horário da turma</Etiqueta>}
                  {e.evento_id !== null && (
                    <span className="flex gap-1.5">
                      <Botao tamanho="mini" onClick={() => setEditando(e.evento_id)}>Editar</Botao>
                      <Botao tamanho="mini" variante="perigo" onClick={() => remover(e)}>Tirar</Botao>
                    </span>
                  )}
                </span>
              )}
            />
          </>
        )}
      </Estado>
    </Pagina>
  );
}

const MES = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });

/** O calendário do mês. No celular, cada dia mostra só quantas coisas tem; a lista vem embaixo. */
function MesDaAgenda({ comTurma, mes, semana, eventos, aoTrocarMes, aoEscolher }: { /** Vendo todas juntas, cada aula diz de que turma é. */ comTurma: boolean; mes: string; semana: string; eventos: EventoDaAgenda[]; aoTrocarMes: (mes: string) => void; aoEscolher: (dia: string) => void }) {
  const hoje = diaDe(new Date());
  const primeiro = segundaDe(`${mes}-01`);
  const ultimo = somarDias(`${somarDias(`${mes}-01`, 31).slice(0, 7)}-01`, -1);
  const dias: string[] = [];
  for (let d = primeiro; d <= ultimo || dias.length % 7 !== 0; d = somarDias(d, 1)) dias.push(d);
  const nome = MES.format(new Date(`${mes}-15T12:00:00Z`));
  return (
    <Cartao className="p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <BotaoIcone rotulo="Mês anterior" icone={ChevronLeft} onClick={() => aoTrocarMes(somarDias(`${mes}-01`, -1).slice(0, 7))} />
        <h2 aria-live="polite" className="text-[17px] font-bold text-tinta">{nome.charAt(0).toUpperCase() + nome.slice(1)}</h2>
        <BotaoIcone rotulo="Próximo mês" icone={ChevronRight} onClick={() => aoTrocarMes(somarDias(`${mes}-01`, 31).slice(0, 7))} />
      </div>
      <div className="grid grid-cols-7 gap-1">
        {DIAS_DA_SEMANA.map((d) => (
          <span key={d} className="pb-1 text-center text-xs font-semibold text-suave">{d.slice(0, 3)}</span>
        ))}
        {dias.map((d) => {
          const doDia = eventos.filter((e) => passaPor(e, d));
          return (
            <button
              key={d}
              type="button"
              onClick={() => aoEscolher(d)}
              aria-label={`${diaCurto(d)}, ${doDia.length === 0 ? "nada marcado" : doDia.map((e) => e.titulo).join(", ")}`}
              className={`flex min-h-12 min-w-0 flex-col gap-0.5 rounded-campo border p-1 text-left align-top hover:border-acento sm:min-h-24 sm:p-1.5 ${segundaDe(d) === semana ? "bg-lilas" : "bg-papel"} ${d === hoje ? "border-acento" : "border-borda"} ${d.slice(0, 7) === mes ? "" : "opacity-50"}`}
            >
              <span className={`text-xs tabular-nums ${d === hoje ? "font-bold text-acento" : "text-tinta-2"}`}>{Number(d.slice(8))}</span>
              {doDia.length > 0 && <span className="self-center rounded-full bg-acento px-1.5 text-xs font-semibold text-papel sm:hidden">{doDia.length}</span>}
              {doDia.slice(0, 3).map((e) => (
                <span key={chaveDoEvento(e)} className="hidden w-full truncate text-xs text-tinta sm:block">
                  <span className="tabular-nums text-suave">{horaDe(e.inicio_em)}</span> {comTurma && e.turmas.length > 0 && <b className="font-semibold">{e.turmas.length > 2 ? `${e.turmas.length} turmas` : e.turmas.join(", ")} </b>}{e.titulo}
                </span>
              ))}
              {doDia.length > 3 && <span className="hidden text-xs text-suave sm:block">mais {doDia.length - 3}</span>}
            </button>
          );
        })}
      </div>
    </Cartao>
  );
}

function FormularioDoEvento({
  dia,
  evento,
  turmas,
  opcoes,
  categorias,
  erro,
  aoSalvar,
  aoFechar,
}: {
  /** O dia já escolhido no calendário. */
  dia?: string;
  evento?: EventoDaAgenda;
  turmas: string[];
  opcoes: Opcoes;
  categorias: string[];
  /** O que o servidor recusou: aparece dentro do modal. */
  erro: string;
  aoSalvar: (d: Parameters<typeof api.criarEvento>[0]) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const saida = useSaida(aoFechar);
  // A aula do cronograma já tem turma e assunto: aqui se muda só o horário e o texto.
  const doCronograma = evento?.origem === "CRONOGRAMA";
  const idDoFormulario = useId();
  const [titulo, setTitulo] = useState(evento?.titulo ?? "");
  const [inicio, setInicio] = useState(evento ? paraCampoDataHora(evento.inicio_em) : dia ? `${dia}T09:00` : "");
  const [fim, setFim] = useState(paraCampoDataHora(evento?.fim_em));
  const [categoria, setCategoria] = useState(evento?.categoria ?? "");
  const [descricao, setDescricao] = useState(evento?.descricao ?? "");
  const [escolhidas, setEscolhidas] = useState<string[]>(evento?.turmas ?? []);
  const [tipo, setTipo] = useState<TipoDeLigacao | "">(evento?.destino?.tipo ?? "");
  const [alvo, setAlvo] = useState(evento?.destino ? String(evento.destino.id) : "");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    // O campo é hora local; o backend guarda com fuso. A conversão é do navegador.
    const ok = await aoSalvar({
      titulo: titulo.trim(),
      inicio_em: new Date(inicio).toISOString(),
      fim_em: fim ? new Date(fim).toISOString() : null,
      categoria: categoria.trim(),
      descricao: descricao.trim(),
      turmas: escolhidas,
      ligacao: tipo ? { tipo, id: Number(alvo) } : { tipo: "NENHUMA" },
    });
    setSalvando(false);
    if (ok) saida.fechar();
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      fechaClicandoFora={false}
      tamanho="grande"
      titulo={evento ? "Editar evento" : "Novo evento"}
      legenda={doCronograma ? "A mudança vale só para esta turma, nesta semana." : "Vale para as turmas marcadas. Ligado a uma aula ou módulo, leva o aluno até lá."}
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form={idDoFormulario} variante="primario" disabled={!titulo.trim() || !inicio || !escolhidas.length || (!!tipo && !alvo)} ocupado={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Botao>
        </div>
      }
    >
      <form id={idDoFormulario} onSubmit={salvar} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]" data-foco-inicial>
          <Campo rotulo="Título">
            {(id) => <input id={id} required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="K03 - Estequiometria" className="campo" />}
          </Campo>
          <Campo rotulo="Começa em">
            {(id) => <input id={id} type="datetime-local" required value={inicio} onChange={(e) => setInicio(e.target.value)} className="campo" />}
          </Campo>
          <Campo rotulo="Termina em" dica="Opcional. Em outro dia, vira período, como Recesso.">
            {(id) => <input id={id} type="datetime-local" value={fim} onChange={(e) => setFim(e.target.value)} className="campo" />}
          </Campo>
        </div>
        {evento && doCronograma && (
          <Aviso>Esta aula vem do cronograma. Aqui muda só o horário dela em {evento.turmas[0]}; o assunto da semana se troca no cronograma.</Aviso>
        )}
        <fieldset hidden={doCronograma}>
          <legend className="mb-1.5 text-sm font-semibold text-tinta-2">Turmas</legend>
          <div className="flex flex-wrap gap-2">
            <Botao tamanho="pequeno" onClick={() => setEscolhidas(escolhidas.length === turmas.length ? [] : turmas)}>
              {escolhidas.length === turmas.length ? "Nenhuma" : "Todas"}
            </Botao>
            {turmas.map((nome) => {
              const marcada = escolhidas.includes(nome);
              return (
                <label
                  key={nome}
                  className={`flex cursor-pointer items-center rounded-full border px-3.5 py-1.5 text-[15px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${
                    marcada ? "border-acento bg-lilas text-acento-forte" : "border-borda bg-papel"
                  }`}
                >
                  <input type="checkbox" className="sr-only" checked={marcada} onChange={() => setEscolhidas(marcada ? escolhidas.filter((t) => t !== nome) : [...escolhidas, nome])} />
                  {nome}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div hidden={doCronograma} className={doCronograma ? undefined : "grid gap-3 sm:grid-cols-[1fr_2fr]"}>
          <Campo rotulo="Leva a">
            {(id) => (
              <select id={id} value={tipo} onChange={(e) => { setTipo(e.target.value as TipoDeLigacao | ""); setAlvo(""); }} className="campo">
                {TIPOS.map((t) => (
                  <option key={t.valor} value={t.valor}>{t.rotulo}</option>
                ))}
              </select>
            )}
          </Campo>
          {tipo && (
            <Campo rotulo="Qual" dica={tipo === "AULA" || tipo === "MODULO" ? "Fica escondido para estas turmas até a hora do evento." : undefined}>
              {(id) => (
                <select id={id} required value={alvo} onChange={(e) => setAlvo(e.target.value)} className="campo">
                  <option value="">Escolha…</option>
                  {opcoes[tipo].map((o) => (
                    <option key={o.id} value={o.id}>{o.nome}</option>
                  ))}
                </select>
              )}
            </Campo>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <Campo rotulo="Categoria" dica="Ex.: Aula, Simulado, Feriado.">
            {(id) => <CampoCategoria id={id} valor={categoria} aoMudar={setCategoria} sugestoes={categorias} />}
          </Campo>
          <Campo rotulo="Descrição" dica="Opcional; aparece para o aluno.">
            {(id) => <input id={id} maxLength={2000} value={descricao} onChange={(e) => setDescricao(e.target.value)} className="campo" />}
          </Campo>
        </div>
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </form>
    </Modal>
  );
}
