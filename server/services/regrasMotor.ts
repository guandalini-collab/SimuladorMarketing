/**
 * Dez/2026 (item 6.3, etapa 4): regras do motor que podem ser trocadas na
 * simulação do mercado, para comparar "regra de hoje" × "regra nova" na mesma
 * rodada, sem gravar nada.
 *
 * REGRAS_ATUAIS reproduz exatamente o cálculo em produção. Uma variante só
 * troca os parâmetros que declara; o resto continua igual. Uma variante só
 * entra no catálogo quando está registrada nas pendências, com a base dela.
 * Estar no catálogo NÃO põe a regra em produção: o fechamento das rodadas
 * continua usando REGRAS_ATUAIS.
 */

export interface PesosNota {
  profit: number;
  roi: number;
  marketShare: number;
  nps: number;
  margin: number;
  alignment: number;
}

export interface RegrasMotor {
  /** Parte do alinhamento que vem do preenchimento das análises (strategicAlignment.ts, calculateOverallScore). */
  pesoPreenchimentoAlinhamento: number;
  /** Pesos da nota da rodada (relatorioGerencial.ts, notaDaRodada). */
  pesosNota: PesosNota;
}

export const REGRAS_ATUAIS: RegrasMotor = {
  pesoPreenchimentoAlinhamento: 0.3,
  pesosNota: { profit: 0.25, roi: 0.2, marketShare: 0.15, nps: 0.15, margin: 0.15, alignment: 0.1 },
};

export interface VarianteRegra {
  id: string;
  nome: string;
  descricao: string;
  /** Onde a variante foi registrada e qual a base dela. */
  base: string;
  regras: Partial<RegrasMotor>;
}

export const VARIANTES: VarianteRegra[] = [
  {
    id: "alinhamento-sem-preenchimento",
    nome: "Alinhamento sem a parte de preenchimento",
    descricao:
      "O alinhamento passa a vir só da coerência entre as decisões e as análises (SWOT, 5 Forças, BCG, PESTEL e Segmentação). Hoje 30% dele vem do preenchimento das análises, que fica perto do máximo quando as análises são entregues prontas.",
    base: "Pendência 6 (10/11/2026) e complemento de 07/12/2026. O peso de 30% é parâmetro do simulador [Sem literatura].",
    regras: { pesoPreenchimentoAlinhamento: 0 },
  },
];

export function regrasDaVariante(id: string | null | undefined): { variante: VarianteRegra | null; regras: RegrasMotor } {
  const variante = id ? VARIANTES.find((v) => v.id === id) ?? null : null;
  return {
    variante,
    regras: {
      ...REGRAS_ATUAIS,
      ...(variante?.regras ?? {}),
      pesosNota: { ...REGRAS_ATUAIS.pesosNota, ...(variante?.regras.pesosNota ?? {}) },
    },
  };
}
