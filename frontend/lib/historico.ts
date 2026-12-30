"use client";

// O voltar do celular, tratado como o aluno espera: com algo aberto por cima, fecha o que está
// aberto; ao voltar para uma tela, devolve o ponto em que ele estava.

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

type EstadoDoHistorico = { camadas?: string[] } | null;
const camadas = () => (window.history.state as EstadoDoHistorico)?.camadas ?? [];

/** Volta um passo no histórico e espera ele acontecer (o navegador faz isso depois, não na hora). */
function voltarUmPasso(): Promise<void> {
  return new Promise((pronto) => {
    window.addEventListener("popstate", () => pronto(), { once: true });
    window.history.back();
  });
}

/**
 * Enquanto `ativo`, o voltar do navegador chama `aoVoltar` em vez de sair da tela. Para isso ocupa
 * um passo no histórico, com o mesmo endereço; o passo sai quando `ativo` acaba. Podem existir
 * vários ao mesmo tempo (a confirmação por cima da prova): o voltar tira só o de cima.
 *
 * `id`: o nome do passo, sempre o mesmo, para reconhecê-lo depois de a página recarregar.
 *
 * `rearmar`: ocupa o passo de novo, para quem voltou e escolheu ficar.
 * `soltar`: tira o passo agora e avisa quando saiu; quem vai navegar em seguida espera por ele.
 */
export function useVoltar(id: string, ativo: boolean, aoVoltar: () => void) {
  const acao = useRef(aoVoltar);
  useEffect(() => {
    acao.current = aoVoltar;
  });
  const ocupado = useRef(false);
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rearmar = useCallback(() => {
    ocupado.current = true;
    // O estado do Next vai junto: sem ele, o voltar recarregaria a página inteira. Quem já está no
    // passo (a página recarregou, ou ele voltou para cá) não ocupa outro.
    if (!camadas().includes(id)) window.history.pushState({ ...window.history.state, camadas: [...camadas(), id] }, "");
  }, [id]);

  const soltar = useCallback(async () => {
    if (!ocupado.current) return;
    ocupado.current = false;
    // Quem navegou por um link já está em outro passo: não há o que tirar.
    if (camadas().at(-1) === id) await voltarUmPasso();
  }, [id]);

  useEffect(() => {
    if (!ativo) return;
    // Remontagem na mesma hora (modo estrito do desenvolvimento): o passo continua o mesmo.
    if (saida.current) clearTimeout(saida.current);
    rearmar();
    const aoMudar = () => {
      if (!ocupado.current || camadas().includes(id)) return;
      ocupado.current = false;
      acao.current();
    };
    window.addEventListener("popstate", aoMudar);
    return () => {
      window.removeEventListener("popstate", aoMudar);
      saida.current = setTimeout(() => void soltar(), 0);
    };
  }, [ativo, id, rearmar, soltar]);

  return { rearmar, soltar };
}

// --- o ponto em que ele estava -------------------------------------------------

const CHAVE = "rolagem:";
/** Quanto esperar os dados da tela chegarem, e quanto segurar o ponto depois de alcançado. */
const ESPERA_MS = 4000;
const FIRMA_MS = 600;

/** Caminho e busca, escritos sempre do mesmo jeito: o Next e o navegador diferem na barra e nos acentos. */
const endereco = (caminho: string, busca: string) => `${caminho.replace(/\/?$/, "/")}${busca ? `?${new URLSearchParams(busca)}` : ""}`;
const enderecoAtual = () => endereco(window.location.pathname, window.location.search);
// A tela de onde ele veio por um link. Depois de um voltar não se sabe, e fica nula.
let anterior: string | null = null;

/** O aluno acabou de vir desta tela, por um link? */
export function veioDe(href: string) {
  const [caminho, busca = ""] = href.split("?");
  return anterior === endereco(caminho, busca);
}

/**
 * Ao voltar, o navegador tenta rolar antes de os dados chegarem, com a página ainda curta, e o aluno
 * cai no topo. Aqui o ponto de cada endereço fica guardado e é devolvido quando a página cresce.
 * Mora na moldura do portal, uma vez só.
 */
export function GuardaDaRolagem() {
  const caminho = usePathname();
  const busca = useSearchParams().toString();
  const tela = useRef<string | null>(null);
  const voltando = useRef(false);
  const passos = useRef(0);
  const trocouEm = useRef(0);

  useEffect(() => {
    // Do Next, e não do navegador: este efeito pode rodar antes de o endereço mudar na barra.
    const agora = endereco(caminho, busca);
    const total = window.history.length;
    if (tela.current && tela.current !== agora) {
      // Tela que só redireciona (o capítulo de uma seção só) toma o lugar da outra sem somar passo:
      // a anterior continua sendo a de antes dela. No teto do navegador (50) não dá para saber.
      if (voltando.current || total >= 50) anterior = null;
      else if (total !== passos.current) anterior = tela.current;
    }
    if (tela.current !== agora) trocouEm.current = performance.now();
    tela.current = agora;
    passos.current = total;
    voltando.current = false;
  }, [caminho, busca]);

  useEffect(() => {
    let quadro = 0;
    let devolvendo = false;

    const parar = () => {
      cancelAnimationFrame(quadro);
      devolvendo = false;
    };
    const guardar = () => {
      if (!devolvendo) sessionStorage.setItem(CHAVE + enderecoAtual(), String(Math.round(window.scrollY)));
    };
    const aoVoltar = (e: PopStateEvent) => {
      // O Next também ouve o voltar e troca a tela na hora: conforme o navegador, isso acontece antes
      // ou depois daqui. Se já trocou, foi dentro deste mesmo evento.
      const jaTrocou = trocouEm.current >= e.timeStamp;
      // Mesmo endereço: foi só uma camada que fechou, a página não saiu do lugar.
      if (!jaTrocou && enderecoAtual() === tela.current) return;
      if (jaTrocou) anterior = null;
      else voltando.current = true;
      parar();
      const ponto = Number(sessionStorage.getItem(CHAVE + enderecoAtual())) || 0;
      if (!ponto) return;
      devolvendo = true;
      const comecou = performance.now();
      let alcancou = 0;
      const tentar = (t: number) => {
        // Só depois de a tela trocar: até lá quem está na frente ainda é a outra.
        if (enderecoAtual() === tela.current) {
          // A página pode ter ficado mais curta do que era: vai até onde der.
          const maximo = document.documentElement.scrollHeight - window.innerHeight;
          const alvo = Math.max(0, Math.min(ponto, maximo));
          if (Math.abs(window.scrollY - alvo) > 1) window.scrollTo({ top: alvo, behavior: "instant" });
          if (maximo >= ponto) alcancou ||= t;
        }
        if (alcancou ? t - alcancou > FIRMA_MS : t - comecou > ESPERA_MS) return parar();
        quadro = requestAnimationFrame(tentar);
      };
      quadro = requestAnimationFrame(tentar);
    };

    window.addEventListener("scroll", guardar, { passive: true });
    window.addEventListener("popstate", aoVoltar);
    // Ele mexeu na tela: quem manda é o dedo.
    const gestos = ["touchstart", "wheel", "keydown", "pointerdown"] as const;
    gestos.forEach((g) => window.addEventListener(g, parar, { passive: true }));
    return () => {
      parar();
      window.removeEventListener("scroll", guardar);
      window.removeEventListener("popstate", aoVoltar);
      gestos.forEach((g) => window.removeEventListener(g, parar));
    };
  }, []);

  return null;
}
