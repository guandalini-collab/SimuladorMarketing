/**
 * Pendência 21 (decisão do professor, 12/2026): encerrada a rodada marcada
 * como última, o aluno tem 15 dias só de consulta (baixar relatórios e fazer
 * o fechamento anual); depois, o acesso é bloqueado. Só turmas novas
 * (turmaComFuncoesNaEquipe). [Sem literatura] regra operacional do professor.
 */
import { turmaComFuncoesNaEquipe } from "./regrasTurma";

export const DIAS_DE_CONSULTA = 15;

export type SituacaoAcesso = { fase: "jogo" } | { fase: "consulta" | "encerrado"; turma: string; ate: Date };

interface TurmaMinima { name: string; createdAt?: Date | string | null }
interface RodadaMinima { status: string; isLastRound?: boolean | null; endedAt?: Date | string | null }

export function situacaoNaTurma(turma: TurmaMinima, rodadas: RodadaMinima[], agora: Date): SituacaoAcesso {
  if (!turmaComFuncoesNaEquipe(turma)) return { fase: "jogo" };
  const ultima = rodadas.find((r) => r.isLastRound === true && r.status === "completed");
  // Sem a data de encerramento não há como contar o prazo: não bloqueia.
  if (!ultima?.endedAt) return { fase: "jogo" };
  const ate = new Date(new Date(ultima.endedAt).getTime() + DIAS_DE_CONSULTA * 24 * 3600 * 1000);
  return { fase: agora < ate ? "consulta" : "encerrado", turma: turma.name, ate };
}

/** Aluno em mais de uma turma: vale a situação mais favorável. */
export function situacaoGeral(lista: SituacaoAcesso[]): SituacaoAcesso {
  if (lista.length === 0) return { fase: "jogo" };
  const emJogo = lista.find((s) => s.fase === "jogo");
  if (emJogo) return emJogo;
  const datadas = lista as Extract<SituacaoAcesso, { ate: Date }>[];
  return datadas.reduce((a, b) => (b.ate > a.ate ? b : a));
}
