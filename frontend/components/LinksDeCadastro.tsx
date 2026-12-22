"use client";

import { useState } from "react";
import { Modal, useSaida } from "@/components/Camadas";
import { Aviso, Botao, Campo, Cartao, Estado, Etiqueta, Revelar, useConfirmar } from "@/components/ui";
import { api, useDados, type LinkDaTurma, type Turma } from "@/lib/api";
import { linkDeAcesso, linkDeCadastro, mensagemDeAcesso } from "@/lib/convites";
import { dataCurta, plural } from "@/lib/formato";

/** O link que se manda a quem pagou: a pessoa preenche nome, e-mail e senha, e já entra na turma. */
export function LinksDeCadastro({ turmas, turma, aoFechar }: { turmas: Turma[]; turma?: number; aoFechar: () => void }) {
  const links = useDados(() => api.linksDeCadastro());
  const [escolhida, setEscolhida] = useState(turma ?? turmas[0]?.id ?? 0);
  const [dias, setDias] = useState("30");
  const [limite, setLimite] = useState("");
  const [copiado, setCopiado] = useState(0);
  const [erro, setErro] = useState("");
  const [dialogo, confirmar] = useConfirmar();
  const saida = useSaida(aoFechar);

  async function copiar(l: LinkDaTurma) {
    await navigator.clipboard?.writeText(linkDeCadastro(l.token));
    setCopiado(l.id);
  }

  async function criar() {
    setErro("");
    try {
      await api.criarLinkDeCadastro({ turma: escolhida, dias: dias ? Number(dias) : null, limite: limite ? Number(limite) : null });
      setLimite("");
      setCopiado(0);
      await links.recarregar();
    } catch (ex) {
      setErro((ex as Error).message);
    }
  }

  async function encerrar(l: LinkDaTurma) {
    const sim = await confirmar({
      titulo: `Encerrar o link da ${l.turma}?`,
      texto: "Ninguém mais se cadastra por ele, e ele não volta: para receber mais gente, crie outro. Quem já entrou continua na turma.",
      confirmar: "Encerrar link",
      perigo: true,
    });
    if (!sim) return;
    setErro("");
    try {
      await api.encerrarLinkDeCadastro(l.id);
      await links.recarregar();
    } catch (ex) {
      setErro((ex as Error).message);
    }
  }

  return (
    <Modal {...saida} aoFechar={saida.fechar} tamanho="medio" titulo="Link de cadastro" legenda="Mande para quem pagou. O aluno preenche nome, e-mail e senha, e já entra na turma.">
      {dialogo}
      <div className="flex flex-col gap-5">
        {turmas.length === 0 ? (
          <Aviso tom="info">Crie uma turma primeiro: o link leva o aluno para dentro dela.</Aviso>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Turma">
                {(id) => (
                  <select id={id} className="campo" value={escolhida} onChange={(e) => setEscolhida(Number(e.target.value))}>
                    {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </select>
                )}
              </Campo>
              <Campo rotulo="Vale por">
                {(id) => (
                  <select id={id} className="campo" value={dias} onChange={(e) => setDias(e.target.value)}>
                    <option value="1">1 dia</option>
                    <option value="7">7 dias</option>
                    <option value="30">30 dias</option>
                    <option value="">Sem prazo</option>
                  </select>
                )}
              </Campo>
              <Campo rotulo="Máximo de alunos">
                {(id) => <input id={id} type="number" min={1} inputMode="numeric" className="campo" placeholder="Sem limite" value={limite} onChange={(e) => setLimite(e.target.value)} />}
              </Campo>
            </div>
            <Botao variante="primario" className="w-fit" onClick={criar}>Criar link</Botao>
            <p className="text-[13px] text-suave">Quem tiver o link entra sem pagar. Mande só a quem já pagou, e confira abaixo quem entrou.</p>
          </div>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Estado {...links} linhas={2}>
          {(lista) => (
            <ul className="flex flex-col gap-3">
              {lista.map((l) => (
                <LinkCriado key={l.id} l={l} copiado={copiado === l.id} aoCopiar={() => copiar(l)} aoEncerrar={() => encerrar(l)} />
              ))}
            </ul>
          )}
        </Estado>
      </div>
    </Modal>
  );
}

function LinkCriado({ l, copiado, aoCopiar, aoEncerrar }: { l: LinkDaTurma; copiado: boolean; aoCopiar: () => Promise<void>; aoEncerrar: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Cartao como="li" className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-tinta">{l.turma}</span>
        {!l.aberto && <Etiqueta tom="atencao">{l.limite != null && l.usos >= l.limite ? "Limite atingido" : "Vencido"}</Etiqueta>}
        <span className="text-[13px] text-suave">
          {l.usos}{l.limite != null ? ` de ${l.limite}` : ""} {l.usos === 1 && l.limite == null ? "aluno entrou" : "alunos entraram"} · {l.expira_em ? `até ${dataCurta(l.expira_em)}` : "sem prazo"}
        </span>
      </div>
      <code className="truncate rounded bg-canvas px-2 py-1 text-[13px] text-tinta-2">{linkDeCadastro(l.token)}</code>
      <div className="flex flex-wrap items-center gap-2">
        <Botao tamanho="pequeno" variante="secundario" disabled={!l.aberto} onClick={aoCopiar}>{copiado ? "Copiado" : "Copiar link"}</Botao>
        <Botao tamanho="pequeno" variante="perigo" onClick={aoEncerrar}>Encerrar</Botao>
        {l.entraram.length > 0 && <Revelar aberto={aberto} aoAlternar={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver quem entrou"}</Revelar>}
      </div>
      {aberto && (
        <ul className="max-h-48 overflow-y-auto border-t border-borda pt-2 text-[13px] text-tinta-2" aria-label={plural(l.entraram.length, "aluno")}>
          {l.entraram.map((a) => <li key={a.email} className="py-0.5">{a.nome} <span className="text-suave">· {a.email}</span></li>)}
        </ul>
      )}
    </Cartao>
  );
}

/** O link de um aluno que já existe: para o primeiro acesso ou para quem esqueceu a senha. */
export function LinkDeAcesso({ acesso, aoFechar }: { acesso: { nome: string; email: string; token: string }; aoFechar: () => void }) {
  const saida = useSaida(aoFechar);
  const [copiado, setCopiado] = useState("");
  const copiar = async (qual: string, texto: string) => {
    await navigator.clipboard?.writeText(texto);
    setCopiado(qual);
  };
  return (
    <Modal {...saida} aoFechar={saida.fechar} tamanho="medio" titulo={`Link de acesso de ${acesso.nome}`} legenda="Por ele o aluno cria a própria senha e já entra. Vale 30 dias e serve uma vez.">
      <div className="flex flex-col gap-3" data-foco-inicial>
        <p className="select-all break-words rounded-campo border border-borda bg-canvas p-3 text-[15px] text-tinta">{mensagemDeAcesso(acesso.nome, acesso.token)}</p>
        <div className="flex flex-wrap gap-2">
          <Botao variante="primario" onClick={() => copiar("mensagem", mensagemDeAcesso(acesso.nome, acesso.token))}>{copiado === "mensagem" ? "Copiada" : "Copiar mensagem"}</Botao>
          <Botao onClick={() => copiar("link", linkDeAcesso(acesso.token))}>{copiado === "link" ? "Copiado" : "Copiar só o link"}</Botao>
        </div>
        <p className="text-[13px] text-suave">Mande só para {acesso.email}: quem abrir este link define a senha da conta. Se ele já tem uma senha, ela vale até criar a nova.</p>
      </div>
    </Modal>
  );
}
