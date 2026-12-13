/**
 * CLV (valor do cliente ao longo do tempo), pendência 6A, aprovada pelo
 * professor em 13/12/2026. Fora da nota. Só turmas novas (turmaComClv).
 *
 * CLV = m × r ÷ (1 + i − r) (Kotler; Keller, 2019, p. 147-148; Kumar;
 * Reinartz, 2018, eq. 6.8, p. 114): m = margem de contribuição por unidade;
 * r = fidelidade do modelo; i = taxa anual convertida ao prazo de recompra.
 * Mede só as compras futuras (sem a primeira) e pode ser negativo (Kumar;
 * Reinartz, 2018, p. 332).
 */

/** Meio da faixa de 10% a 20% de Kotler e Keller (2019, p. 147). */
export const TAXA_ANUAL_CLV = 0.15;
export const RETENCAO_MAXIMA_CLV = 0.9;

const MES = 1 / 12;

/**
 * Prazo de recompra em anos, por categoria. Fontes, datas e limites em
 * docs-claude/projeto/claude/proposta-clv.md e no Manual do Professor (antes da 11.8).
 * Caminha não tem fonte: fica fora da tabela e o CLV não é calculado.
 * Ômega 3 (60 cápsulas, 2 a 3 por dia) e probiótico (30 cápsulas, 1 por dia):
 * duração da embalagem pela instrução dos fabricantes (farmácias on-line, 13/12/2026).
 */
export const PRAZO_RECOMPRA_ANOS: Readonly<Record<string, number>> = {
  smartphone: 3.1,
  tablet: 4,
  notebook: 5,
  smartwatch: 2.5,
  "vitamina-c": MES,
  "whey-protein": MES,
  "omega-3": MES,
  probiotico: MES,
  "racao-premium": MES,
  petisco: MES,
  "brinquedo-pet": 3 * MES,
};

/** CLV em reais, ou null quando não há prazo de recompra ou venda na rodada. */
export function calcularClv(categoriaId: string, margemContribuicao: number, unidades: number, fidelidade: number): number | null {
  const anos = PRAZO_RECOMPRA_ANOS[categoriaId];
  if (!anos || !(unidades > 0)) return null;
  const r = Math.min(RETENCAO_MAXIMA_CLV, Math.max(0, fidelidade / 100));
  const i = Math.pow(1 + TAXA_ANUAL_CLV, anos) - 1;
  return ((margemContribuicao / unidades) * r) / (1 + i - r);
}
