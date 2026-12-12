/**
 * Pendência 28 (professor, 10/12/2026): a nota do Simula+ é dividida em duas
 * etapas de 50%. Etapa 1: da Rodada 1 até a metade do total de rodadas da
 * turma (arredondada para cima: 6 rodadas → 1 a 3; 7 rodadas → 1 a 4).
 * Etapa 2: as demais. Nota de cada etapa: média das notas das rodadas dela
 * (rodada sem envio vale 0). Nota final: média das duas etapas; enquanto só a
 * Etapa 1 tem rodadas encerradas, a nota final é a da Etapa 1.
 * Regra de condução da disciplina [Sem literatura]; as duas etapas servem de
 * instrumentos de avaliação para o professor (IFFar: mínimo de 2 por semestre
 * no superior; 3 no integrado, o terceiro do professor).
 */
/**
 * Total de rodadas usado na divisão: a rodada marcada como última, quando há
 * uma; senão, o "Total de Rodadas" da turma. Sem isso, uma turma prevista para
 * 10 rodadas e encerrada na 6ª teria etapas de 5 e de 1 rodada, com o mesmo peso.
 */
export function totalDeRodadasDaNota(maxRounds: number | null | undefined, rodadas: { roundNumber: number; isLastRound?: boolean | null }[]): number {
  return rodadas.find((r) => r.isLastRound)?.roundNumber ?? (Number(maxRounds) || 10);
}

export function ultimaRodadaDaEtapa1(totalRodadas: number): number {
  return Math.max(1, Math.ceil((Number(totalRodadas) || 1) / 2));
}

export function etapaDaRodada(roundNumber: number, totalRodadas: number): 1 | 2 {
  return roundNumber <= ultimaRodadaDaEtapa1(totalRodadas) ? 1 : 2;
}

export function rodadasDaEtapa(etapa: 1 | 2, totalRodadas: number): { de: number; ate: number } {
  const meio = ultimaRodadaDaEtapa1(totalRodadas);
  return etapa === 1 ? { de: 1, ate: meio } : { de: meio + 1, ate: Math.max(meio + 1, Number(totalRodadas) || meio + 1) };
}
