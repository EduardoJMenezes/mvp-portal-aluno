"use client";

import { Download, FileSpreadsheet, MessageCircle } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Modal, useSaida } from "@/components/Camadas";
import { Aviso, Botao, BotaoLink, Campo, Etiqueta, type Tom } from "@/components/ui";
import { api, type AlunoImportado, type Turma } from "@/lib/api";
import { linkDeAcesso, mensagemDeAcesso } from "@/lib/convites";
import { mascaraCpf } from "@/lib/cpf";
import { plural } from "@/lib/formato";
import { interpretar, lerArquivo, lerTexto, numeroDoWhatsApp, paraCsv } from "@/lib/planilha";

// Três momentos no mesmo modal: trazer a lista, conferir quem entra, e mandar o link de cada um.

const SITUACAO: Record<AlunoImportado["situacao"], { rotulo: string; tom: Tom }> = {
  NOVO: { rotulo: "Conta criada", tom: "sucesso" },
  JA_TINHA_CONTA: { rotulo: "Já tinha conta, entrou na turma", tom: "info" },
  JA_ESTAVA: { rotulo: "Já estava cadastrado", tom: "neutro" },
  ERRO: { rotulo: "Ficou de fora", tom: "erro" },
};

export function ImportarAlunos({ turmas, marcadas = [], aoImportar, aoFechar }: { turmas: Turma[]; marcadas?: number[]; aoImportar: () => void; aoFechar: () => void }) {
  const [linhas, setLinhas] = useState<string[][]>([]);
  const [colado, setColado] = useState("");
  const [arquivo, setArquivo] = useState("");
  const [fora, setFora] = useState<Set<number>>(new Set());
  const [escolhidas, setEscolhidas] = useState<number[]>(marcadas);
  const [resultado, setResultado] = useState<AlunoImportado[] | null>(null);
  const [copiado, setCopiado] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const saida = useSaida(aoFechar);

  const lista = useMemo(() => interpretar(linhas), [linhas]);
  const vao = lista.filter((a, i) => !a.problema && !fora.has(i));
  const incompletas = lista.filter((a) => a.problema).length;
  const naoPagos = lista.filter((a) => a.naoPago).length;
  const telefones = useMemo(() => new Map(lista.map((a) => [a.email, numeroDoWhatsApp(a.telefone)])), [lista]);

  function trazer(novas: string[][], deOnde: string) {
    const lidas = interpretar(novas);
    setLinhas(novas);
    setArquivo(deOnde);
    setFora(new Set(lidas.flatMap((a, i) => (a.naoPago ? [i] : []))));
    setErro(lidas.length || !novas.length ? "" : "Não achei nenhum e-mail nesta lista. Ela precisa ter nome, e-mail e CPF de cada aluno.");
  }

  async function abrir(f?: File) {
    if (!f) return;
    try {
      setColado("");
      trazer(await lerArquivo(f), f.name);
    } catch (ex) {
      trazer([], "");
      setErro(ex instanceof Error && ex.message.includes(".") ? ex.message : "Não consegui ler este arquivo. Salve como .csv ou cole as linhas aqui.");
    }
  }

  async function importar() {
    setSalvando(true);
    setErro("");
    try {
      setResultado(await api.importarAlunos(vao.map(({ nome, email, cpf }) => ({ nome, email, cpf })), escolhidas));
      aoImportar();
    } catch (ex) {
      setErro((ex as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  async function copiar(chave: string, texto: string) {
    await navigator.clipboard?.writeText(texto);
    setCopiado(chave);
  }

  const comLink = resultado?.filter((r) => r.acesso) ?? [];

  function baixar() {
    const url = URL.createObjectURL(paraCsv([["Nome", "E-mail", "Link de acesso"], ...comLink.map((r) => [r.nome, r.email, linkDeAcesso(r.acesso!)])]));
    const a = document.createElement("a");
    a.href = url;
    a.download = "links-de-acesso.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      fechaClicandoFora={false}
      tamanho="grande"
      titulo={resultado ? "Lista importada" : "Importar alunos"}
      legenda={resultado ? "Mande a cada um o link dele: por ele o aluno cria a própria senha e já entra." : "Preencha a planilha modelo, ou traga a da plataforma de pagamento. Nome, e-mail e CPF são obrigatórios. Importar de novo a mesma lista não duplica ninguém."}
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          {resultado ? (
            <Botao variante="primario" onClick={saida.fechar}>Concluir</Botao>
          ) : (
            <>
              <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
              <Botao variante="primario" disabled={!vao.length} ocupado={salvando} onClick={importar}>
                {salvando ? "Importando…" : vao.length ? `Importar ${plural(vao.length, "aluno")}` : "Importar"}
              </Botao>
            </>
          )}
        </div>
      }
    >
      {resultado ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(SITUACAO) as AlunoImportado["situacao"][]).map((s) => {
              const n = resultado.filter((r) => r.situacao === s).length;
              return n ? <Etiqueta key={s} tom={SITUACAO[s].tom}>{n} · {SITUACAO[s].rotulo}</Etiqueta> : null;
            })}
          </div>
          {comLink.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Botao tamanho="pequeno" onClick={() => copiar("todos", comLink.map((r) => [r.nome, r.email, linkDeAcesso(r.acesso!)].join("\t")).join("\n"))}>
                {copiado === "todos" ? "Copiados" : "Copiar todos os links"}
              </Botao>
              <Botao tamanho="pequeno" onClick={baixar}>Baixar planilha com os links</Botao>
              <span className="text-[13px] text-suave">Cada link vale 30 dias e serve uma vez.</span>
            </div>
          )}
          <ul className="flex flex-col divide-y divide-borda">
            {resultado.map((r, i) => {
              const fone = telefones.get(r.email);
              return (
                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate font-medium text-tinta">{r.nome || "Sem nome"}</p>
                    <p className="truncate text-[13px] text-suave">{r.email}</p>
                  </div>
                  <Etiqueta tom={SITUACAO[r.situacao].tom}>{r.motivo ?? SITUACAO[r.situacao].rotulo}</Etiqueta>
                  {r.acesso && (
                    <div className="flex gap-1.5">
                      <Botao tamanho="mini" onClick={() => copiar(r.email, mensagemDeAcesso(r.nome, r.acesso!))}>{copiado === r.email ? "Copiada" : "Copiar mensagem"}</Botao>
                      {fone && (
                        <BotaoLink tamanho="mini" href={`https://wa.me/${fone}?text=${encodeURIComponent(mensagemDeAcesso(r.nome, r.acesso))}`}>
                          <MessageCircle aria-hidden="true" className="size-3.5" /> WhatsApp
                        </BotaoLink>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void abrir(e.dataTransfer.files[0]); }}>
            <input ref={entrada} type="file" accept=".xlsx,.csv,.txt,.tsv" className="hidden" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ""; }} />
            <Botao variante="secundario" onClick={() => entrada.current?.click()}>
              <FileSpreadsheet aria-hidden="true" className="size-4" /> {arquivo ? "Trocar planilha" : "Escolher planilha"}
            </Botao>
            <a href="/modelo-alunos.xlsx" download="modelo-alunos.xlsx" className="inline-flex items-center gap-1.5 text-[15px] font-medium text-acento hover:underline">
              <Download aria-hidden="true" className="size-4" /> Baixar planilha modelo
            </a>
            {arquivo && <span className="text-[13px] text-suave">{arquivo}</span>}
          </div>
          {!arquivo && (
            <Campo rotulo="Ou cole a lista" dica="Um aluno por linha, com nome, e-mail e CPF. Dá para copiar direto do Excel ou do Google Planilhas.">
              {(id) => (
                <textarea id={id} rows={5} className="campo font-mono text-sm" value={colado} placeholder={"Maria Silva, maria@email.com, 000.000.000-00\nJoão Souza, joao@email.com, 000.000.000-00"}
                  onChange={(e) => { setColado(e.target.value); trazer(lerTexto(e.target.value), ""); }} />
              )}
            </Campo>
          )}

          {turmas.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold text-tinta">Entram em qual turma?</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {turmas.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-[15px] text-tinta">
                    <input type="checkbox" className="size-4 accent-acento" checked={escolhidas.includes(t.id)}
                      onChange={(e) => setEscolhidas((a) => (e.target.checked ? [...a, t.id] : a.filter((x) => x !== t.id)))} />
                    {t.nome}
                  </label>
                ))}
              </div>
              {lista.length > 0 && !escolhidas.length && <p className="text-[13px] text-atencao">Sem turma, a conta é criada, mas o aluno ainda não vê nenhum curso.</p>}
            </fieldset>
          )}

          {lista.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="font-sans text-sm font-semibold text-tinta">Confira: {vao.length} de {plural(lista.length, "aluno")}</h3>
              {naoPagos > 0 && <Aviso tom="atencao">{plural(naoPagos, "linha está", "linhas estão")} com pagamento não concluído ou devolvido e {naoPagos === 1 ? "veio desmarcada" : "vieram desmarcadas"}.</Aviso>}
              {incompletas > 0 && <Aviso tom="atencao">{plural(incompletas, "linha não entra", "linhas não entram")} porque {incompletas === 1 ? "tem" : "têm"} dado faltando ou errado. Corrija na planilha e escolha de novo.</Aviso>}
              <ul className="max-h-72 divide-y divide-borda overflow-y-auto rounded-campo border border-borda">
                {lista.map((a, i) => (
                  <li key={i}>
                    <label className={`flex items-center ${a.problema ? "" : "cursor-pointer"} gap-3 px-3 py-2`}>
                      <input type="checkbox" className="size-4 shrink-0 accent-acento" checked={!a.problema && !fora.has(i)} disabled={!!a.problema}
                        onChange={(e) => setFora((atual) => { const n = new Set(atual); if (e.target.checked) n.delete(i); else n.add(i); return n; })} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] text-tinta">{a.nome || "Sem nome"}</span>
                        <span className="block truncate text-[13px] text-suave">{a.email}{a.cpf && ` · ${mascaraCpf(a.cpf)}`}</span>
                      </span>
                      {a.problema && <Etiqueta tom="erro">{a.problema}</Etiqueta>}
                      {a.status && <Etiqueta tom={a.naoPago ? "atencao" : "neutro"}>{a.status}</Etiqueta>}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {erro && <Aviso tom="erro">{erro}</Aviso>}
        </div>
      )}
    </Modal>
  );
}
