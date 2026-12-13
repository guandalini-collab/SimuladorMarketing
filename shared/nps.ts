/**
 * NPS na escala do mercado brasileiro, aprovado pelo professor em 13/12/2026.
 * Só turmas novas (turmaComNpsDoMercado, shared/regrasTurma.ts).
 *
 * NPS = média do setor + (satisfação − 50) × 1,6, entre −100 e +100.
 * Satisfação 50 é a da oferta de valor equivalente ao preço: essa empresa fica
 * com a média real do setor (antes ficava com zero).
 *
 * Médias [Prática de mercado]: NPS Benchmarking 2026, Opinion Box e Meio &
 * Mensagem (18/05/2026), 590 mil avaliações, 642 marcas, 50 segmentos:
 * Informática e Eletrônicos 68; Produtos para Pet 61; Farmácias 61.
 * Suplementos não têm segmento próprio: Farmácias é aproximação.
 * A inclinação de 1,6 é parâmetro do modelo [Sem literatura].
 */
export const NPS_MEDIO_SETOR: Readonly<Record<string, number>> = {
  eletronicos: 68,
  saude: 61,
  pets: 61,
};

/** Menor e maior média entre os 50 segmentos da mesma pesquisa. */
export const NPS_MENOR_SEGMENTO = 30;
export const NPS_MAIOR_SEGMENTO = 75;

export const INCLINACAO_NPS = 1.6;

/** Sem `setorId` (turmas anteriores) ou sem média do setor, o ponto de partida é zero. */
export function calcularNps(satisfacao: number, setorId?: string | null): number {
  const base = (setorId && NPS_MEDIO_SETOR[setorId]) || 0;
  return Math.max(-100, Math.min(100, base + (satisfacao - 50) * INCLINACAO_NPS));
}

/** Faixa da tela de Insights, com os limites da própria pesquisa. */
export function faixaDoNps(nps: number, setorId: string): "excelente" | "bom" | "regular" | "baixo" {
  if (nps >= NPS_MAIOR_SEGMENTO) return "excelente";
  if (nps >= (NPS_MEDIO_SETOR[setorId] ?? NPS_MAIOR_SEGMENTO)) return "bom";
  return nps >= NPS_MENOR_SEGMENTO ? "regular" : "baixo";
}
