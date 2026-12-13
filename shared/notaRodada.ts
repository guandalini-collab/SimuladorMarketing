/**
 * Dez/2026 (pendência 14.4): pontuação de 0 a 100 de cada indicador na nota
 * da rodada.
 * - "minmax" (turmas criadas até 08/12/2026): melhor equipe = 100, pior = 0,
 *   demais proporcionalmente entre elas.
 * - "fracao-do-melhor" (turmas criadas a partir de 09/12/2026): melhor equipe
 *   = 100 e as demais recebem a fração do valor da melhor (valor ÷ melhor);
 *   valor zero ou negativo vale 0. Prática de mercado: padrão "best-in-industry"
 *   do Business Strategy Game (McGraw-Hill), descrito em material de cursos
 *   [Prática de mercado, fonte secundária]. Com o mínimo–máximo, poucas equipes
 *   transformavam diferenças pequenas em 0 × 100 (item 14.4); a disparidade
 *   desmotiva as equipes mais fracas (FEKULA; RITCHIE, 2006, p. 176).
 */
export type ModoNotaRelativa = "minmax" | "fracao-do-melhor" | "fracao-com-prejuizo" | "zero-a-zero" | "zero-a-zero-proporcional";

/**
 * "fracao-com-prejuizo" (turmas criadas a partir de 09/12/2026; professor,
 * 09/12/2026): lucro, ROI e margem passam a contar o tamanho do prejuízo.
 * Quando alguma equipe tem valor negativo na rodada, esses três indicadores
 * usam o mínimo–máximo (quem perde menos fica acima de quem perde mais);
 * quando todas têm valor positivo, a fração do melhor. Participação e NPS
 * seguem a fração do melhor. Base: Buzzell, Gale e Sultan (1975, HBR 53(1),
 * 97-106) e Armstrong e Green (2007, Int. J. Business 12(1), 117-136) [Lidas]:
 * participação comprada com prejuízo não deve ser premiada; o lucro é o
 * resultado que o mercado cobra.
 */
/**
 * "zero-a-zero" (turmas criadas a partir de 13/12/2026; aprovado pelo
 * professor em 13/12/2026): lucro, ROI e margem. Quando alguma equipe tem
 * valor negativo, o zero vale 50 pontos: valor positivo vai de 50 a 100
 * (proporcional ao da melhor) e valor negativo vai de 50 a 0 (proporcional à
 * maior perda, que vale 0). Assim, quem perdeu dinheiro nunca passa de 50, e
 * quem perde menos continua acima de quem perde mais. Quando nenhuma equipe
 * tem valor negativo, nada muda: fração do melhor. A escala em 50 é parâmetro
 * do Simula+ [Sem literatura].
 */
const CAMPOS_COM_PREJUIZO = new Set(["profit", "roi", "margin"]);

/** Modo efetivo de um indicador da nota. */
export function modoDoIndicador(modo: ModoNotaRelativa, campo: string): ModoNotaRelativa {
  if (modo === "zero-a-zero-proporcional") modo = "zero-a-zero";
  if (modo !== "fracao-com-prejuizo" && modo !== "zero-a-zero") return modo;
  return CAMPOS_COM_PREJUIZO.has(campo) ? modo : "fracao-do-melhor";
}

export function pontosDoIndicador(valor: number, min: number, max: number, modo: ModoNotaRelativa = "minmax"): number {
  if (modo === "zero-a-zero") {
    if (min < 0) {
      if (max === min) return 50; // uma só equipe, ou todas com a mesma perda: sem comparação
      if (valor >= 0) return max > 0 ? Math.min(100, 50 + (valor / max) * 50) : 50;
      return Math.max(0, 50 * (1 - valor / min));
    }
    modo = "fracao-do-melhor";
  }
  if (modo === "fracao-com-prejuizo") modo = min < 0 ? "minmax" : "fracao-do-melhor";
  if (modo === "fracao-do-melhor") {
    if (!(max > 0) || !(valor > 0)) return 0;
    return Math.min(100, (valor / max) * 100);
  }
  if (max === min) return 50;
  return Math.min(100, Math.max(0, ((valor - min) / (max - min)) * 100));
}

/**
 * "zero-a-zero-proporcional" (turmas criadas a partir de 13/12/2026; aprovado
 * pelo professor em 13/12/2026): igual ao zero-a-zero, e os pontos de
 * participação e de NPS da equipe com prejuízo caem na proporção da perda:
 * × (1 − prejuízo da equipe ÷ maior prejuízo da rodada). Todas com a mesma
 * perda, ou uma só equipe: sem desconto. Base: Buzzell, Gale e Sultan (1975) e
 * Armstrong e Green (2007) [Lidas]: ganhar participação custa rentabilidade no
 * curto prazo. O tamanho do desconto é parâmetro do Simula+ [Sem literatura].
 */
export function fatorPorPrejuizo(campo: string, lucro: number, menorLucro: number, maiorLucro: number, modo: ModoNotaRelativa): number {
  if (modo !== "zero-a-zero-proporcional" || (campo !== "marketShare" && campo !== "nps")) return 1;
  if (!(lucro < 0) || menorLucro === maiorLucro) return 1;
  return Math.max(0, 1 - lucro / menorLucro);
}
