/**
 * Pendências 13, 18 e 25 (professor, 09/12/2026): as partes da análise da
 * rodada que o líder distribui entre os membros. Cada membro recebe pelo
 * menos uma parte; só quem recebeu a parte pode gravá-la; a equipe só envia a
 * decisão depois que todas as partes foram entregues na rodada.
 *
 * Base [Lida]: Johnson e Johnson (2009), Educational Researcher 38(5),
 * p. 365-379: interdependência de papéis e de tarefa ("a tarefa pode ser
 * dividida para que cada membro seja responsável por uma parte", p. 367) e
 * responsabilidade individual (o desempenho de cada membro é avaliado e
 * devolvido a ele e ao grupo; a ociosidade social some quando fica claro
 * quanto cada membro contribui, p. 368).
 */
export const PARTES_DA_RODADA = [
  { id: "swot", nome: "Análise SWOT" },
  { id: "porter", nome: "5 Forças de Porter" },
  { id: "pestel", nome: "Análise PESTEL" },
  { id: "segmentacao", nome: "Segmentação de mercado" },
  { id: "posicionamento", nome: "Posicionamento dos produtos" },
] as const;

export type ParteDaRodada = (typeof PARTES_DA_RODADA)[number]["id"];

export function nomeDaParte(id: string): string {
  return PARTES_DA_RODADA.find((p) => p.id === id)?.nome ?? id;
}

export interface FuncaoDaParte {
  parte: ParteDaRodada;
  userId: string;
  nome: string;
  entregueEm: string | null;
}

export interface FuncoesDaRodada {
  ativo: boolean;
  definidas: boolean;
  souLider: boolean;
  meuUserId: string | null;
  membros: { userId: string; nome: string }[];
  funcoes: FuncaoDaParte[];
}
