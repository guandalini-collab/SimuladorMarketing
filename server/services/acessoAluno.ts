/** Pendência 21: acesso do aluno depois da última rodada (shared/acessoAposFim.ts). */
import type { IStorage } from "../storage";
import { pool } from "../pg-storage";
import { situacaoGeral, situacaoNaTurma, type SituacaoAcesso } from "@shared/acessoAposFim";

const VALIDADE_MS = 60_000;
const cache = new Map<string, { em: number; valor: SituacaoAcesso }>();

export async function situacaoDoAluno(storage: IStorage, userId: string, semCache = false): Promise<SituacaoAcesso> {
  const guardado = cache.get(userId);
  if (!semCache && guardado && Date.now() - guardado.em < VALIDADE_MS) return guardado.valor;
  const user = await storage.getUser(userId);
  let valor: SituacaoAcesso = { fase: "jogo" };
  if (user?.role === "equipe") {
    const { rows } = await pool.query(`SELECT DISTINCT class_id FROM class_students WHERE student_id = $1`, [userId]);
    const lista: SituacaoAcesso[] = [];
    for (const { class_id } of rows) {
      const turma = await storage.getClass(class_id);
      if (turma) lista.push(situacaoNaTurma(turma, await storage.getRoundsByClass(class_id), new Date()));
    }
    valor = situacaoGeral(lista);
  }
  if (cache.size > 5000) cache.clear();
  cache.set(userId, { em: Date.now(), valor });
  return valor;
}

export const dataBR = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function mensagemEncerrado(s: { turma: string; ate: Date }): string {
  return `O acesso à turma ${s.turma} foi encerrado em ${dataBR(s.ate)}, ao fim do período de consulta. Em caso de dúvida, fale com o professor.`;
}

/** Gravações aceitas no período de consulta. */
export const GRAVACOES_NA_CONSULTA = [
  /^\/api\/auth\//,
  /^\/api\/termo-compromisso$/,
  /^\/api\/onboarding\//,
  /^\/api\/annual-review\//,
  /^\/api\/classes\/[^/]+\/log-access$/,
  /^\/api\/team\/comunicados\//,
  /^\/api\/student\/join-class$/,
];
