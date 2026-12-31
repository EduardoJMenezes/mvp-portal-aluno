// A questão de verdadeiro ou falso: o aluno julga cada item, e a resposta é a sequência ("FVVFF").
// O backend manda os itens pelo número ("1", "2"…). Enquanto falta julgar, o ponto guarda o lugar
// do item em branco ("F.V"): em branco não é falso.

export const ITENS_VF = ["1", "2", "3", "4", "5", "6", "7"] as const;
export type Julgamento = "V" | "F";

/** O gabarito (ou a resposta) é uma sequência de V e F? */
export const eSequencia = (texto: string | null | undefined) => !!texto && /^[VF]{2,}$/.test(texto);

/** Como o item foi julgado nesta sequência; vazio se ainda não foi. */
export const julgamentoDo = (item: string, sequencia: string | null | undefined): Julgamento | "" => {
  const letra = sequencia?.[Number(item) - 1];
  return letra === "V" || letra === "F" ? letra : "";
};

export function julgar(item: string, valor: Julgamento, sequencia: string): string {
  const n = Number(item) - 1;
  const letras = sequencia.padEnd(n + 1, ".").split("");
  letras[n] = valor;
  return letras.join("");
}

export const todosJulgados = (sequencia: string, itens: number) => sequencia.length === itens && eSequencia(sequencia);

/** "FVVFF" como se escreve na prova: "F V V F F". */
export const sequenciaEscrita = (sequencia: string) => sequencia.split("").join(" ");

/** O gabarito como se mostra em etiqueta: a sequência sai espaçada, a letra e a soma como são. */
export const gabaritoParaLer = (gabarito: string) => (eSequencia(gabarito) ? sequenciaEscrita(gabarito) : gabarito);
