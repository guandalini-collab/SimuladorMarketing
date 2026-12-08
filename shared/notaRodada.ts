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
export type ModoNotaRelativa = "minmax" | "fracao-do-melhor";

export function pontosDoIndicador(valor: number, min: number, max: number, modo: ModoNotaRelativa = "minmax"): number {
  if (modo === "fracao-do-melhor") {
    if (!(max > 0) || !(valor > 0)) return 0;
    return Math.min(100, (valor / max) * 100);
  }
  if (max === min) return 50;
  return Math.min(100, Math.max(0, ((valor - min) / (max - min)) * 100));
}
