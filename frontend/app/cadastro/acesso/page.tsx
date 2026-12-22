"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CampoDeSenha } from "@/components/CampoDeSenha";
import { Moldura } from "@/components/Moldura";
import { Aviso, Botao, BotaoLink, Carregando, Formulario } from "@/components/ui";
import { api, useDados } from "@/lib/api";

// O link pessoal do aluno que a equipe cadastrou ou importou: /cadastro/acesso/?c=<token>. A conta
// já existe; aqui ele só cria a senha.

export default function PaginaDeAcesso() {
  return (
    <Suspense>
      <Acesso />
    </Suspense>
  );
}

function Acesso() {
  const token = useSearchParams().get("c") ?? "";
  const dono = useDados(() => (token ? api.donoDoAcesso(token) : Promise.reject(new Error("Este link está incompleto. Copie-o inteiro, como você recebeu."))), [token]);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");

  async function enviar() {
    setErro("");
    try {
      await api.criarSenhaPeloLink(token, senha);
      window.location.assign("/");
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível criar a senha.");
    }
  }

  return (
    <Moldura>
      {dono.carregando ? (
        <Carregando linhas={2} />
      ) : (
        <div className="rounded-cartao border border-borda bg-papel p-6 shadow-suave sm:p-7">
          {dono.erro || !dono.dados ? (
            <>
              <h1 className="text-xl font-semibold text-tinta">Link indisponível</h1>
              <p className="mt-1 text-[15px] text-suave">{dono.erro}</p>
              <BotaoLink variante="primario" href="/entrar/" className="mt-5 w-full">Entrar</BotaoLink>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold text-tinta">Oi, {dono.dados.nome.split(" ")[0]}!</h1>
              <p className="mt-1 text-[15px] text-suave">
                Sua conta está pronta. Crie a senha para entrar. Seu login é <strong className="break-words text-tinta">{dono.dados.email}</strong>.
              </p>
              <Formulario onSubmit={enviar} className="mt-5 flex flex-col gap-4">
                <input type="hidden" name="username" autoComplete="username" value={dono.dados.email} readOnly />
                <CampoDeSenha valor={senha} aoMudar={setSenha} />
                {erro && <Aviso tom="erro">{erro}</Aviso>}
                <Botao type="submit" variante="primario" className="w-full">Criar senha e entrar</Botao>
              </Formulario>
            </>
          )}
        </div>
      )}
    </Moldura>
  );
}
