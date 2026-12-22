"use client";

import { useState } from "react";

/** A senha de uma página pública, com "Mostrar": o aluno digita uma vez só, então precisa poder ver. */
export function CampoDeSenha({ valor, aoMudar, nova = true, rotulo = nova ? "Crie sua senha" : "Senha" }: { valor: string; aoMudar: (v: string) => void; nova?: boolean; rotulo?: string }) {
  const [mostrar, setMostrar] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor="senha" className="text-sm font-semibold text-tinta-2">{rotulo}</label>
        <button type="button" onClick={() => setMostrar(!mostrar)} className="text-sm font-medium text-acento hover:underline" aria-controls="senha">
          {mostrar ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      <input id="senha" type={mostrar ? "text" : "password"} autoComplete={nova ? "new-password" : "current-password"} required minLength={nova ? 10 : undefined}
        value={valor} onChange={(e) => aoMudar(e.target.value)} className="campo" />
      {nova && <p className="text-[13px] text-suave">Pelo menos 10 caracteres. Evite seu nome e seu e-mail.</p>}
    </div>
  );
}
