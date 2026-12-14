/**
 * Dez/2026: regras novas valem só para turmas criadas a partir desta data
 * (00h de 09/12/2026, horário de Brasília). Turmas anteriores continuam com as
 * regras com que começaram (regra de cálculo nunca é retroativa).
 * Usado pelo servidor (server/services/regrasMotor.ts) e pelas telas.
 */
export const INICIO_REGRAS_DEZ2026 = new Date("2026-12-09T03:00:00Z");

export function turmaComRegrasDez2026(classData: { createdAt?: Date | string | null } | null | undefined): boolean {
  const criada = classData?.createdAt ? new Date(classData.createdAt) : null;
  return !!criada && !Number.isNaN(criada.getTime()) && criada.getTime() >= INICIO_REGRAS_DEZ2026.getTime();
}

/**
 * Pendência 27 (regras aprovadas pelo professor em 10/12/2026): mercado por
 * zonas, frete por zona, economia de escala e tipo de produto. Só para turmas
 * criadas a partir de 00h de 10/12/2026 (horário de Brasília).
 */
export const INICIO_MERCADO_ZONAS = new Date("2026-12-10T03:00:00Z");

export function turmaComMercadoPorZonas(classData: { createdAt?: Date | string | null } | null | undefined): boolean {
  const criada = classData?.createdAt ? new Date(classData.createdAt) : null;
  return !!criada && !Number.isNaN(criada.getTime()) && criada.getTime() >= INICIO_MERCADO_ZONAS.getTime();
}

/**
 * Concorrentes com a estrutura real de cada setor (pedido do professor em
 * 10/12/2026). Só para turmas criadas a partir de 00h de 11/12/2026 (Brasília).
 */
export const INICIO_CONCORRENTES_SETOR = new Date("2026-12-11T03:00:00Z");

export function turmaComConcorrentesPorSetor(classData: { createdAt?: Date | string | null } | null | undefined): boolean {
  const criada = classData?.createdAt ? new Date(classData.createdAt) : null;
  return !!criada && !Number.isNaN(criada.getTime()) && criada.getTime() >= INICIO_CONCORRENTES_SETOR.getTime();
}

/**
 * Modo da nota relativa da turma (shared/notaRodada.ts): mínimo–máximo até
 * 08/12/2026; tamanho do prejuízo a partir de 09/12; zero a zero valendo 50
 * pontos em lucro, ROI e margem, com participação e NPS descontados na
 * proporção do prejuízo, a partir de 13/12 e nas turmas DEMO.
 */
export function modoNotaDaTurma(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): "minmax" | "fracao-com-prejuizo" | "zero-a-zero-proporcional" {
  if (turmaComFuncoesNaEquipe(classData)) return "zero-a-zero-proporcional";
  return turmaComRegrasDez2026(classData) ? "fracao-com-prejuizo" : "minmax";
}

/**
 * Pendências 13, 18 e 25 (professor, 09/12/2026): cada membro da equipe com
 * uma função e uma entrega próprias em cada rodada. Só para turmas criadas a
 * partir de 00h de 13/12/2026 (Brasília); nas turmas de demonstração
 * ("DEMO — ") vale já, para o teste.
 */
export const INICIO_FUNCOES_EQUIPE = new Date("2026-12-13T03:00:00Z");

export function turmaComFuncoesNaEquipe(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  if (!classData || !turmaComRegrasDez2026(classData)) return false;
  if (typeof classData.name === "string" && classData.name.startsWith("DEMO — ")) return true;
  const criada = classData.createdAt ? new Date(classData.createdAt) : null;
  return !!criada && !Number.isNaN(criada.getTime()) && criada.getTime() >= INICIO_FUNCOES_EQUIPE.getTime();
}

/**
 * Pendência 28 (professor, 10/12/2026): nota do Simula+ em duas etapas de 50%.
 * Mesma data das funções da rodada: turmas criadas a partir de 13/12/2026 e
 * turmas de demonstração.
 */
export function turmaComNotaEmEtapas(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}

/**
 * Pendência 1 (aprovada em 13/12/2026): garantia, parcelamento, prazo de
 * entrega e desconto da semana (shared/quatroPs.ts). Mesmo corte das demais
 * regras de 13/12 (nenhuma turma real criada desde então) e turmas DEMO.
 */
export function turmaComQuatroPsDetalhados(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}

/**
 * Pendência 6A (aprovada em 13/12/2026): CLV com taxa de desconto e prazo de
 * recompra (shared/clv.ts). Mesmo corte das demais regras de 13/12 e turmas DEMO.
 */
export function turmaComClv(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}

/**
 * NPS a partir da média real do setor (shared/nps.ts), aprovado em 13/12/2026.
 * Mesmo corte das demais regras de 13/12 e turmas DEMO.
 */
export function turmaComNpsDoMercado(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}

/**
 * Linhas de produtos (services/versoesProduto.ts) e alinhamento sem a parte do
 * preenchimento das análises, autorizados em 14/12/2026. Mesmo corte das
 * demais regras de 13/12 (nenhuma turma real criada desde então) e turmas DEMO.
 */
export function turmaComLinhasDeProdutos(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}
export function turmaSemPesoDePreenchimento(classData: { createdAt?: Date | string | null; name?: string | null } | null | undefined): boolean {
  return turmaComFuncoesNaEquipe(classData);
}
