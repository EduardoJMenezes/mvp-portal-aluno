"use client";

import { useId, useState, type FormEvent } from "react";
import { Modal, useSaida } from "@/components/Camadas";
import { VerPdf } from "@/components/PreviaDoPdf";
import { Aviso, Botao, BotaoLink, Campo, Cartao, Estado, Etiqueta, Pagina, TituloDeSecao, Vazio, useConfirmar } from "@/components/ui";
import { EditarCategoria, categoriasDe } from "@/components/Categoria";
import { api, useDados, type Material } from "@/lib/api";
import { emBrasilia, tamanhoDoArquivo } from "@/lib/formato";

export default function MateriaisDoProfessor() {
  const lista = useDados(() => api.materiaisDoProfessor());
  const turmas = useDados(() => api.turmas());
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const padrao = useDados(() => api.padraoDosMateriais());
  const [vendoMarca, setVendoMarca] = useState<Material | null>(null);
  const [dialogo, confirmar] = useConfirmar();

  async function executar(acao: () => Promise<unknown>) {
    setErro("");
    try {
      await acao();
      await lista.recarregar();
      return true;
    } catch (ex) {
      setErro((ex as Error).message);
      return false;
    }
  }

  async function remover(m: Material) {
    const sim = await confirmar({
      titulo: `Remover "${m.titulo}"?`,
      texto: "O material some da tela dos alunos. O que eles já riscaram continua guardado, caso você o restaure depois.",
      confirmar: "Remover material",
      perigo: true,
    });
    if (sim) void executar(() => api.removerMaterial(m.material_id));
  }

  return (
    <Pagina
      titulo="Materiais"
      legenda="PDF que o aluno lê e risca dentro do portal. Ele não baixa o arquivo: cada página sai do servidor com a sessão dele aberta."
      acoes={<Botao variante="primario" onClick={() => setEnviando(true)}>Enviar material</Botao>}
    >
      {dialogo}
      {/* Enviar abre num modal: a lista dos materiais é o que fica na página. */}
      {enviando && (
        <Enviar
          turmas={turmas.dados?.map((t) => t.nome) ?? []}
          erro={erro}
          marcaDeInicio={padrao.dados?.marca_dagua ?? false}
          aoEnviar={(arquivo, titulo, marca) => executar(() => api.enviarMaterial(arquivo, titulo, [], [], marca))}
          aoFechar={() => { setEnviando(false); setErro(""); }}
        />
      )}
      {vendoMarca && <VerPdf material={vendoMarca} exemplo aoFechar={() => setVendoMarca(null)} />}
      {erro && !enviando && <Aviso tom="erro">{erro}</Aviso>}

      {padrao.dados && (
        <MarcaNosNovos
          ligada={padrao.dados.marca_dagua}
          aoMudar={(ligada) => executar(async () => {
            await api.mudarPadraoDosMateriais(ligada);
            await padrao.recarregar();
          })}
        />
      )}

      <Estado {...lista} linhas={3} forma="lista">
        {(materiais) =>
          materiais.length === 0 ? (
            <Vazio titulo="Nenhum material enviado">Mande o primeiro PDF em &quot;Enviar material&quot;.</Vazio>
          ) : (
            <ul className="flex flex-col gap-3">
              {materiais.map((m) => (
                <Cartao key={m.material_id} como="li" className="flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        {m.status === "PUBLICADO" ? (
                          <Etiqueta tom="sucesso">Publicado</Etiqueta>
                        ) : m.usos?.length ? (
                          <Etiqueta tom="info">Nas aulas</Etiqueta>
                        ) : (
                          <Etiqueta tom="atencao">Rascunho</Etiqueta>
                        )}
                        {m.marca_dagua && <Etiqueta tom="info">Com marca d&apos;água</Etiqueta>}
                        <EditarCategoria
                          valor={m.categoria}
                          sugestoes={categoriasDe(materiais)}
                          aoSalvar={(categoria) => executar(() => api.editarMaterial(m.material_id, { categoria }))}
                        />
                        <span className="text-[13px] text-suave">{tamanhoDoArquivo(m.tamanho)} · enviado {emBrasilia(m.criado_em)}</span>
                      </div>
                      <p className="text-lg font-semibold text-tinta">{m.titulo}</p>
                      <p className="text-[13px] text-suave">
                        {m.turmas.length ? m.turmas.join(", ") : "Nenhuma turma"}
                        {m.alunos.length > 0 && ` · ${m.alunos.map((a) => a.nome).join(", ")}`}
                      </p>
                      {m.usos?.length ? (
                        <p className="text-[13px] text-suave">
                          Anexado em {m.usos.join(" · ")}. Quem vê essas aulas abre o PDF, mesmo sem publicar aqui.
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <BotaoLink tamanho="pequeno" href={`/materiais/ler/?id=${m.material_id}`}>Abrir</BotaoLink>
                      <Botao
                        tamanho="pequeno"
                        variante={m.status === "PUBLICADO" ? "neutro" : "primario"}
                        onClick={() =>
                          executar(() =>
                            api.editarMaterial(m.material_id, { status: m.status === "PUBLICADO" ? "RASCUNHO" : "PUBLICADO" }),
                          )
                        }
                      >
                        {m.status === "PUBLICADO" ? "Tirar do ar" : "Publicar"}
                      </Botao>
                      <Botao tamanho="pequeno" variante="perigo" onClick={() => remover(m)}>
                        Remover
                      </Botao>
                    </div>
                  </div>
                  <MarcaDoMaterial material={m} aoMudar={() => lista.recarregar()} aoVer={() => setVendoMarca(m)} />
                  <QuemAlcanca
                    material={m}
                    turmas={turmas.dados?.map((t) => t.nome) ?? []}
                    aoSalvar={(t, alunos) => executar(() => api.editarMaterial(m.material_id, { turmas: t, alunos }))}
                  />
                </Cartao>
              ))}
            </ul>
          )
        }
      </Estado>
    </Pagina>
  );
}

/** Liga e desliga num material. A recusa (PDF com senha) aparece aqui, junto do botão. */
function MarcaDoMaterial({ material: m, aoMudar, aoVer }: { material: Material; aoMudar: () => Promise<unknown>; aoVer: () => void }) {
  const [erro, setErro] = useState("");

  async function mudar() {
    setErro("");
    try {
      await api.marcaDaguaDoMaterial(m.material_id, !m.marca_dagua);
      await aoMudar();
    } catch (ex) {
      setErro((ex as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-borda pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Botao tamanho="pequeno" onClick={mudar}>{m.marca_dagua ? "Tirar marca d'água" : "Pôr marca d'água"}</Botao>
        {m.marca_dagua && <Botao tamanho="pequeno" onClick={aoVer}>Ver como fica</Botao>}
        <span className="text-[13px] text-suave">
          {m.marca_dagua
            ? "Cada aluno abre o PDF com os dados dele. Você continua vendo o original."
            : "Hoje o aluno abre o PDF sem os dados dele."}
        </span>
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** O padrão dos próximos envios. O que já está na lista muda no próprio material. */
function MarcaNosNovos({ ligada, aoMudar }: { ligada: boolean; aoMudar: (ligada: boolean) => Promise<boolean> }) {
  const [salvando, setSalvando] = useState(false);
  return (
    <Cartao className="flex flex-col gap-2 p-5">
      <label className="flex w-fit cursor-pointer items-center gap-2.5 font-semibold text-tinta">
        <input
          type="checkbox"
          className="size-4"
          checked={ligada}
          disabled={salvando}
          onChange={async (e) => {
            setSalvando(true);
            await aoMudar(e.target.checked);
            setSalvando(false);
          }}
        />
        Pôr marca d&apos;água nos próximos PDFs que eu enviar
      </label>
      <p className="text-[13px] text-suave">
        O nome, o e-mail e parte do CPF do aluno saem bem claros, na diagonal, em todas as páginas. Quem não tem CPF no
        cadastro leva só o nome e o e-mail. Os materiais que já estão na lista não mudam: ligue em cada um.
      </p>
      <p className="text-[13px] text-suave">
        Não recebem marca: vídeos, imagens das questões, a apostila impressa e PDF que pede senha para abrir. A marca
        mostra de quem é a cópia, mas não impede uma foto da tela, e quem entende de PDF consegue apagá-la.
      </p>
    </Cartao>
  );
}

function Enviar({
  turmas,
  erro,
  marcaDeInicio,
  aoEnviar,
  aoFechar,
}: {
  turmas: string[];
  /** O que o servidor recusou: aparece dentro do modal. */
  erro: string;
  marcaDeInicio: boolean;
  aoEnviar: (arquivo: File, titulo: string, marca: boolean) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [titulo, setTitulo] = useState("");
  const [marca, setMarca] = useState(marcaDeInicio);
  const [enviando, setEnviando] = useState(false);
  const saida = useSaida(aoFechar);
  const idDoFormulario = useId();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!arquivo) return;
    setEnviando(true);
    const ok = await aoEnviar(arquivo, titulo.trim() || arquivo.name.replace(/\.pdf$/i, ""), marca);
    setEnviando(false);
    if (ok) saida.fechar();
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !enviando && saida.fechar()}
      tamanho="medio"
      titulo="Enviar material"
      legenda={`PDF de até 60 MB. Entra como rascunho: escolha as turmas ou os alunos e publique quando quiser.${turmas.length === 0 ? " Cadastre uma turma antes, senão não há para quem publicar." : ""}`}
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={enviando}>Cancelar</Botao>
          <Botao type="submit" form={idDoFormulario} variante="primario" disabled={!arquivo} ocupado={enviando}>{enviando ? "Enviando…" : "Enviar"}</Botao>
        </div>
      }
    >
      <form id={idDoFormulario} onSubmit={enviar} className="flex flex-col gap-4">
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-cartao border-2 border-dashed border-borda bg-canvas px-6 py-8 text-center hover:border-suave">
          <span className="font-semibold text-tinta">{arquivo ? arquivo.name : "Escolha o PDF"}</span>
          <span className="text-sm text-suave">{arquivo ? tamanhoDoArquivo(arquivo.size) : "Apostila, lista de exercícios, gabarito"}</span>
          <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        <Campo rotulo="Título" dica="Vazio usa o nome do arquivo.">
          {(id) => <input id={id} maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} className="campo" />}
        </Campo>
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-tinta-2">
          <input type="checkbox" checked={marca} onChange={(e) => setMarca(e.target.checked)} />
          Pôr marca d&apos;água com os dados do aluno
        </label>
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </form>
    </Modal>
  );
}

function QuemAlcanca({
  material,
  turmas,
  aoSalvar,
}: {
  material: Material;
  turmas: string[];
  aoSalvar: (turmas: string[], alunos: string[]) => Promise<boolean>;
}) {
  const [escolhidas, setEscolhidas] = useState(material.turmas);
  const [avulsos, setAvulsos] = useState(material.alunos.map((a) => a.email).join(", "));
  const [salvando, setSalvando] = useState(false);

  const mudou =
    [...escolhidas].sort().join("|") !== [...material.turmas].sort().join("|") ||
    avulsos.trim() !== material.alunos.map((a) => a.email).join(", ");

  async function salvar() {
    setSalvando(true);
    await aoSalvar(
      escolhidas,
      avulsos
        .split(/[,;\n]/)
        .map((a) => a.trim())
        .filter(Boolean),
    );
    setSalvando(false);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-borda pt-3">
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-tinta-2">Quem alcança</legend>
        <div className="flex flex-wrap gap-2">
          {turmas.map((nome) => {
            const marcada = escolhidas.includes(nome);
            return (
              <label
                key={nome}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[15px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${
                  marcada ? "border-acento bg-lilas text-acento-forte" : "border-borda bg-papel"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={marcada}
                  onChange={() => setEscolhidas((atual) => (marcada ? atual.filter((n) => n !== nome) : [...atual, nome]))}
                />
                {nome}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-2">
        <Campo rotulo="Alunos avulsos" dica="E-mails separados por vírgula. É por aqui que um material vai para uma pessoa só." className="min-w-64 flex-1">
          {(id) => <input id={id} value={avulsos} onChange={(e) => setAvulsos(e.target.value)} placeholder="aluno@escola.com" className="campo" />}
        </Campo>
        <Botao tamanho="pequeno" variante="secundario" disabled={!mudou} ocupado={salvando} onClick={() => salvar()} className="mb-6">
          {salvando ? "Salvando…" : "Salvar acesso"}
        </Botao>
      </div>
    </div>
  );
}
