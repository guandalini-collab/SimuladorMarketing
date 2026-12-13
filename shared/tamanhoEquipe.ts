import { turmaComFuncoesNaEquipe } from "./regrasTurma";

// Tamanho das equipes. O máximo é travado no servidor (ninguém entra numa
// equipe cheia); fora do tamanho, a ABERTURA de qualquer rodada da turma fica
// travada (nem pelo botão nem pelo agendamento).
//  - Turmas criadas até 12/12/2026: de 3 a 5 alunos (pedido de out/2026).
//  - Turmas criadas a partir de 13/12/2026 e DEMO (pendências 18 e 26, decisão
//    do professor em 13/12/2026): 3 alunos. Só o professor autoriza, equipe por
//    equipe, 4 alunos ou 1 aluno sozinho. Regra de condução da disciplina
//    [Sem literatura para o número].
export const TAMANHO_PADRAO = 3;
export const TAMANHOS_AUTORIZAVEIS = [1, 4] as const;

type Turma = { createdAt?: Date | string | null; name?: string | null } | null | undefined;
interface EquipeComTamanho { name: string; memberIds?: string[] | null; tamanhoAutorizado?: number | null }

export function turmaComEquipesDeTres(turma: Turma): boolean {
  return turmaComFuncoesNaEquipe(turma);
}

/** Números de alunos aceitos nesta equipe, em ordem crescente. */
export function tamanhosPermitidos(equipe: { tamanhoAutorizado?: number | null } | null | undefined, turma: Turma): number[] {
  if (!turmaComEquipesDeTres(turma)) return [3, 4, 5];
  const extra = equipe?.tamanhoAutorizado;
  return extra && (TAMANHOS_AUTORIZAVEIS as readonly number[]).includes(extra) ? [TAMANHO_PADRAO, extra].sort((a, b) => a - b) : [TAMANHO_PADRAO];
}

export function maximoDaEquipe(equipe: { tamanhoAutorizado?: number | null } | null | undefined, turma: Turma): number {
  return Math.max(...tamanhosPermitidos(equipe, turma));
}

export function equipeNoTamanho(equipe: { memberIds?: string[] | null; tamanhoAutorizado?: number | null }, turma: Turma): boolean {
  return tamanhosPermitidos(equipe, turma).includes(equipe.memberIds?.length ?? 0);
}

/** "3 alunos", "1 ou 3 alunos", "3 ou 4 alunos" ou "de 3 a 5 alunos". */
export function textoDoTamanho(equipe: { tamanhoAutorizado?: number | null } | null | undefined, turma: Turma): string {
  const t = tamanhosPermitidos(equipe, turma);
  return t.length > 2 ? `de ${t[0]} a ${t[t.length - 1]} alunos` : `${t.join(" ou ")} alunos`;
}

export interface EquipeForaDoTamanho {
  nome: string;
  alunos: number;
  precisa: string;
}

export function equipesForaDoTamanho(teams: EquipeComTamanho[], turma: Turma): EquipeForaDoTamanho[] {
  return teams
    .filter((t) => !equipeNoTamanho(t, turma))
    .map((t) => ({ nome: t.name, alunos: t.memberIds?.length ?? 0, precisa: textoDoTamanho(t, turma) }));
}

export function mensagemEquipesForaDoTamanho(lista: EquipeForaDoTamanho[], turma: Turma): string {
  const itens = lista.map((e) => `"${e.nome}" (${e.alunos} ${e.alunos === 1 ? "aluno" : "alunos"}; precisa de ${e.precisa})`).join(", ");
  const excecao = turmaComEquipesDeTres(turma) ? " Equipe de 4 alunos ou de 1 aluno só com a autorização do professor." : "";
  return `A rodada não pode abrir: toda equipe precisa ter ${textoDoTamanho(null, turma)}.${excecao} Fora desse tamanho: ${itens}.`;
}
