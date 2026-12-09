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

/** Modo da nota relativa da turma (shared/notaRodada.ts). */
export function modoNotaDaTurma(classData: { createdAt?: Date | string | null } | null | undefined): "minmax" | "fracao-com-prejuizo" {
  return turmaComRegrasDez2026(classData) ? "fracao-com-prejuizo" : "minmax";
}
