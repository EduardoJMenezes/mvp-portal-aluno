"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CampoDeSenha } from "@/components/CampoDeSenha";
import { Moldura } from "@/components/Moldura";
import { Aviso, Botao, BotaoLink, Campo, Carregando, Formulario } from "@/components/ui";
import { api, useDados } from "@/lib/api";
import { cpfValido, mascaraCpf } from "@/lib/cpf";

// O link que a equipe manda a quem pagou: /cadastro/?c=<token>. Um formulário só, e o aluno sai
// dele já dentro da turma.

export default function PaginaDeCadastro() {
  return (
    <Suspense>
      <Cadastro />
    </Suspense>
  );
}

function Cadastro() {
  const token = useSearchParams().get("c") ?? "";
  const link = useDados(() => (token ? api.turmaDoLink(token) : Promise.reject(new Error("Este link está incompleto. Copie-o inteiro, como você recebeu."))), [token]);

  return (
    <Moldura>
      {link.carregando ? (
        <Carregando linhas={2} />
      ) : (
        <div className="rounded-cartao border border-borda bg-papel p-6 shadow-suave sm:p-7">
          {link.erro || !link.dados ? (
            <>
              <h1 className="text-xl font-semibold text-tinta">Link indisponível</h1>
              <p className="mt-1 text-[15px] text-suave">{link.erro}</p>
              <BotaoLink href="/entrar/" className="mt-5 w-full">Já tenho conta: entrar</BotaoLink>
            </>
          ) : (
            <Dados token={token} turma={link.dados.turma} />
          )}
        </div>
      )}
    </Moldura>
  );
}

function Dados({ token, turma }: { token: string; turma: string }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [senha, setSenha] = useState("");
  const [tenhoConta, setTenhoConta] = useState(false);
  const [avisoDeConta, setAvisoDeConta] = useState(false);
  const [erro, setErro] = useState("");

  function trocar(tenho: boolean) {
    setTenhoConta(tenho);
    setAvisoDeConta(false);
    setSenha("");
    setErro("");
  }

  async function enviar() {
    setErro("");
    if (!cpfValido(cpf.replace(/\D/g, ""))) return setErro("CPF inválido. Confira os números.");
    try {
      const { entrou } = await api.cadastrarPeloLink(token, { nome: nome.trim(), email: email.trim(), cpf, senha, ja_tenho_conta: tenhoConta });
      if (entrou) {
        // Recarrega de verdade: a sessão nova chega pelo cookie, e o portal lê quem entrou na abertura.
        window.location.assign("/");
        return;
      }
      trocar(true);
      setAvisoDeConta(true);
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível concluir o cadastro.");
    }
  }

  return (
    <>
      <p className="text-sm font-semibold text-acento">{turma}</p>
      <h1 className="mt-0.5 text-2xl font-semibold text-tinta">{tenhoConta ? "Entre com sua conta" : "Crie sua conta"}</h1>
      <p className="mt-1 text-[15px] text-suave">{tenhoConta ? "A turma nova entra na conta que você já usa." : "Leva um minuto, e você já entra na turma."}</p>
      {avisoDeConta && (
        <Aviso tom="info" className="mt-4">
          Já existe uma conta com este e-mail. Digite a senha dela. Se não lembra ou nunca criou, peça seu link de acesso à equipe do curso.
        </Aviso>
      )}
      <Formulario onSubmit={enviar} className="mt-5 flex flex-col gap-4">
        {!tenhoConta && (
          <Campo rotulo="Nome completo">
            {(id) => <input id={id} className="campo" autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />}
          </Campo>
        )}
        <Campo rotulo="E-mail" dica={tenhoConta ? undefined : "É o seu login na plataforma."}>
          {(id) => <input id={id} type="email" inputMode="email" autoCapitalize="none" spellCheck={false} className="campo" autoComplete="email" required maxLength={180} value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Campo>
        <Campo rotulo="CPF">
          {(id) => <input id={id} inputMode="numeric" className="campo tabular-nums" autoComplete="off" required placeholder="000.000.000-00" value={cpf} onChange={(e) => setCpf(mascaraCpf(e.target.value))} />}
        </Campo>
        <CampoDeSenha key={String(tenhoConta)} valor={senha} aoMudar={setSenha} nova={!tenhoConta} />
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Botao type="submit" variante="primario" className="w-full">{tenhoConta ? "Entrar na turma" : "Criar conta e entrar"}</Botao>
      </Formulario>
      <Botao variante="discreto" className="mt-2 w-full" onClick={() => trocar(!tenhoConta)}>
        {tenhoConta ? "Ainda não tenho conta" : "Já tenho conta"}
      </Botao>
    </>
  );
}
