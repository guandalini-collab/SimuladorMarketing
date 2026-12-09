import type { IStorage } from "../storage";
import type { Round } from "@shared/schema";

/**
 * Dez/2026 (itens 10 e 16, decisão do professor de 19/11 e 07/12/2026):
 * janela entre rodadas nas turmas novas (análises feitas pelas equipes).
 * Assim que a rodada fecha, o jogo não reabre por inteiro: até sábado às
 * 23h59 (horário de Brasília) a equipe pode escrever SWOT, 5 Forças e PESTEL
 * da rodada seguinte, que já precisa estar criada e bloqueada (agendada pelo
 * professor). As decisões do mix e o envio só abrem com a rodada, na aula.
 * Segmentação e posicionamento competitivo ficam para depois (item 16:
 * decisão do professor e desenho da ferramenta pendentes).
 * Base: [Sem literatura] — regra de condução da disciplina.
 */

const OFFSET_BRT_MS = 3 * 60 * 60 * 1000; // Brasil sem horário de verão desde 2019

/** Sábado às 23h59min59s (Brasília) da semana do fechamento (o próprio dia, se for sábado). */
export function fimDaJanela(fechamento: Date): Date {
  const local = new Date(fechamento.getTime() - OFFSET_BRT_MS); // relógio de Brasília em campos UTC
  const dias = (6 - local.getUTCDay() + 7) % 7;
  const fimLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + dias, 23, 59, 59, 999);
  return new Date(fimLocal + OFFSET_BRT_MS);
}

/** rodadaFechada = 0 e ate = null: janela inicial, antes da Rodada 1 (vai até a abertura). */
export interface Janela { round: Round; rodadaFechada: number; ate: Date | null }

/** A janela aberta agora para a turma, ou null. */
export async function janelaAberta(storage: IStorage, classId: string, agora = new Date()): Promise<Janela | null> {
  const { turmaComAnalisesDasEquipes } = await import("./analisesDaIA");
  if (!(await turmaComAnalisesDasEquipes(storage, classId))) return null;
  const rodadas = await storage.getRoundsByClass(classId);
  if (rodadas.some((r) => r.status === "active")) return null;
  const fechada = rodadas
    .filter((r) => r.status === "completed" && r.endedAt)
    .sort((a, b) => b.roundNumber - a.roundNumber)[0];
  // Professor (09/12/2026): antes da Rodada 1 a equipe precisa da tela aberta
  // para preparar as primeiras análises e a segmentação; vale até a abertura.
  if (!rodadas.some((r) => r.status === "completed")) {
    const primeira = rodadas.find((r) => r.roundNumber === 1 && r.status === "locked");
    return primeira ? { round: primeira, rodadaFechada: 0, ate: null } : null;
  }
  if (!fechada || fechada.isLastRound) return null;
  const proxima = rodadas.find((r) => r.roundNumber === fechada.roundNumber + 1 && r.status === "locked");
  if (!proxima) return null;
  const ate = fimDaJanela(new Date(fechada.endedAt!));
  if (agora > ate) return null;
  return { round: proxima, rodadaFechada: fechada.roundNumber, ate };
}

// A herança das análises para a rodada da janela é feita uma vez por
// processo (a função de herança só cria o que falta; repetir não estraga).
const herdadas = new Set<string>();
export async function herdarParaAJanela(storage: IStorage, janela: Janela): Promise<void> {
  if (herdadas.has(janela.round.id)) return;
  herdadas.add(janela.round.id);
  try {
    const { carryForwardStrategyAnalyses } = await import("./strategyCarryForward");
    await carryForwardStrategyAnalyses(storage, janela.round.id);
    // BCG da rodada seguinte, com o mercado da rodada que fechou (a mesma
    // conta da preparação da rodada, que a refaz 180 minutos antes da aula).
    const classData = await storage.getClass(janela.round.classId);
    // Antes da Rodada 1 não há mercado para a BCG; ela sai na preparação da rodada.
    if (classData && janela.rodadaFechada > 0) {
      const { calcularBcgDaEquipe, produtosDaRodada } = await import("./analisesDaIA");
      const produtos = await produtosDaRodada(storage, classData, janela.round);
      for (const team of await storage.getTeamsByClass(classData.id)) {
        if ((await storage.getBcgAnalyses(team.id, janela.round.id)).length > 0) continue;
        try { await calcularBcgDaEquipe(storage, classData, janela.round, team, produtos); }
        catch (e) { console.error(`[JANELA] Falha ao calcular a BCG de ${team.name}:`, e); }
      }
    }
  } catch (e) {
    herdadas.delete(janela.round.id);
    console.error("[JANELA] Falha ao herdar as análises para a janela:", e);
  }
}

/** A equipe pode gravar SWOT, 5 Forças e PESTEL nesta rodada? */
export async function rodadaAceitaAnalises(storage: IStorage, round: Round): Promise<boolean> {
  if (round.status === "active") return true;
  const janela = await janelaAberta(storage, round.classId);
  return !!janela && janela.round.id === round.id;
}
