// A questão de somatória: os itens valem 01, 02, 04, 08… e a resposta é a soma dos corretos.
// O backend a manda com os itens pelo valor ("01", "02") e o gabarito e a resposta como soma
// ("15"). Cada valor é uma potência de dois, então a soma diz sozinha quais itens entraram.

export const ITENS = ["01", "02", "04", "08", "16", "32", "64"] as const;

export const somaEscrita = (soma: number) => String(soma).padStart(2, "0");

/** O gabarito (ou a resposta) é uma soma, e não uma letra? */
export const eSoma = (texto: string | null | undefined) => !!texto && /^\d+$/.test(texto);

/** O item entrou nesta soma? */
export const entraNaSoma = (item: string, soma: string | number | null | undefined) => (Number(soma || 0) & Number(item)) !== 0;

/** Marca ou desmarca o item; sem nenhum, a resposta volta a ser vazia. */
export function alternarItem(item: string, soma: string): string {
  const nova = Number(soma || 0) ^ Number(item);
  return nova ? somaEscrita(nova) : "";
}

/**
 * As alternativas na ordem da prova. Não dá para confiar na ordem do objeto: o JavaScript põe "16"
 * e "32" na frente de "01", porque só eles têm cara de índice.
 */
export const emOrdem = (alternativas: Record<string, string>): [string, string][] =>
  Object.entries(alternativas).sort(([a], [b]) => (eSoma(a) && eSoma(b) ? Number(a) - Number(b) : a.localeCompare(b)));
