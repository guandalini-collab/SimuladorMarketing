import { pool } from "../pg-storage";
import type { IStorage } from "../storage";
import type { Round, Team } from "@shared/schema";
import { PARTES_DA_RODADA, nomeDaParte, type FuncoesDaRodada, type ParteDaRodada } from "@shared/funcoesEquipe";

/**
 * Pendências 13, 18 e 25 (professor, 09/12/2026): funções da rodada.
 *  - o líder distribui as partes da análise entre os membros (cada membro
 *    recebe pelo menos uma); a distribuição fica fixa na rodada e pode mudar
 *    na rodada seguinte; só uma parte de quem saiu da equipe pode ser
 *    redistribuída;
 *  - só o membro que recebeu a parte pode gravá-la;
 *  - a equipe só envia a decisão depois que cada parte foi entregue (gravada)
 *    na rodada pelo membro responsável. Decidido pelo professor: trava sempre,
 *    sem repasse da parte pelo líder.
 * Equipe de um aluno só: ele recebe todas as partes, sem precisar distribuir.
 * Regra de condução da disciplina [Sem literatura quanto à trava]; a divisão
 * de tarefas e a responsabilidade individual seguem Johnson e Johnson (2009).
 */

export async function ensureFuncoesEquipeTable(): Promise<void> {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS team_round_roles (
        team_id varchar NOT NULL,
        round_id varchar NOT NULL,
        part text NOT NULL,
        user_id varchar NOT NULL,
        assigned_by varchar,
        assigned_at timestamp NOT NULL DEFAULT now(),
        delivered_by varchar,
        delivered_at timestamp,
        PRIMARY KEY (team_id, round_id, part)
      )
    `);
    console.log(`[BOOT] Tabela "team_round_roles" ok (criada ou já existente).`);
  } catch (e) {
    console.log(`[BOOT] Falha ao garantir a tabela "team_round_roles": ${e}`);
  }
}

export async function funcoesAtivas(storage: IStorage, classId: string): Promise<boolean> {
  const classData = await storage.getClass(classId);
  const { turmaComFuncoesNaEquipe } = await import("@shared/regrasTurma");
  if (!classData || !turmaComFuncoesNaEquipe(classData)) return false;
  const { turmaComAnalisesDasEquipes } = await import("./analisesDaIA");
  return turmaComAnalisesDasEquipes(storage, classId);
}

interface Linha { part: string; user_id: string; delivered_at: Date | null }

async function linhas(teamId: string, roundId: string): Promise<Linha[]> {
  const { rows } = await pool.query(
    `SELECT part, user_id, delivered_at FROM team_round_roles WHERE team_id = $1 AND round_id = $2`,
    [teamId, roundId],
  );
  return rows as Linha[];
}

/** Equipe de um aluno só recebe todas as partes automaticamente. */
async function autoDistribuirSeUnico(team: Team, roundId: string): Promise<void> {
  if (team.memberIds.length !== 1) return;
  const unico = team.memberIds[0];
  for (const p of PARTES_DA_RODADA) {
    await pool.query(
      `INSERT INTO team_round_roles (team_id, round_id, part, user_id, assigned_by) VALUES ($1, $2, $3, $4, $4)
       ON CONFLICT (team_id, round_id, part) DO NOTHING`,
      [team.id, roundId, p.id, unico],
    );
  }
}

export async function funcoesDaRodada(storage: IStorage, team: Team, roundId: string, userId: string | null): Promise<FuncoesDaRodada> {
  const ativo = await funcoesAtivas(storage, team.classId);
  const membros = await Promise.all(
    team.memberIds.map(async (id) => ({ userId: id, nome: (await storage.getUser(id))?.name ?? "Aluno" })),
  );
  const base = { ativo, souLider: !!userId && team.leaderId === userId, meuUserId: userId, membros };
  if (!ativo) return { ...base, definidas: false, funcoes: [] };
  await autoDistribuirSeUnico(team, roundId);
  const ls = await linhas(team.id, roundId);
  const nomes = new Map(membros.map((m) => [m.userId, m.nome]));
  const funcoes = PARTES_DA_RODADA.flatMap((p) => {
    const l = ls.find((x) => x.part === p.id);
    if (!l) return [];
    return [{
      parte: p.id as ParteDaRodada,
      userId: l.user_id,
      nome: nomes.get(l.user_id) ?? "Ex-membro da equipe",
      entregueEm: l.delivered_at ? new Date(l.delivered_at).toISOString() : null,
    }];
  });
  const definidas = funcoes.length === PARTES_DA_RODADA.length && funcoes.every((f) => team.memberIds.includes(f.userId));
  return { ...base, definidas, funcoes };
}

/**
 * Grava a distribuição feita pelo líder. Devolve a mensagem de erro, ou null.
 * Já gravada: só a parte de quem saiu da equipe pode mudar.
 */
export async function definirFuncoes(team: Team, roundId: string, leaderId: string, mapa: Record<string, string>): Promise<string | null> {
  for (const p of PARTES_DA_RODADA) {
    const u = mapa[p.id];
    if (!u) return `Escolha o responsável por: ${p.nome}.`;
    if (!team.memberIds.includes(u)) return `O responsável por ${p.nome} não é membro da equipe.`;
  }
  const semParte = team.memberIds.filter((m) => !PARTES_DA_RODADA.some((p) => mapa[p.id] === m));
  if (semParte.length > 0) return "Cada membro da equipe precisa receber pelo menos uma parte.";

  const atuais = await linhas(team.id, roundId);
  for (const l of atuais) {
    const ficou = team.memberIds.includes(l.user_id);
    if (ficou && mapa[l.part] !== l.user_id) {
      return `As funções desta rodada já foram definidas. ${nomeDaParte(l.part)} continua com o mesmo membro; as funções podem mudar na próxima rodada.`;
    }
  }
  for (const p of PARTES_DA_RODADA) {
    const atual = atuais.find((l) => l.part === p.id);
    if (atual && atual.user_id === mapa[p.id]) continue;
    await pool.query(
      `INSERT INTO team_round_roles (team_id, round_id, part, user_id, assigned_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (team_id, round_id, part) DO UPDATE SET user_id = EXCLUDED.user_id, assigned_by = EXCLUDED.assigned_by,
         assigned_at = now(), delivered_by = NULL, delivered_at = NULL`,
      [team.id, roundId, p.id, mapa[p.id], leaderId],
    );
  }
  return null;
}

/**
 * Quem pode gravar a parte. Devolve [status, mensagem] para recusar, ou null.
 * Fora das turmas com funções, vale a regra anterior (só o líder grava).
 */
export async function recusaParte(storage: IStorage, team: Team, roundId: string, userId: string, parte: ParteDaRodada): Promise<[number, string] | null> {
  if (!(await funcoesAtivas(storage, team.classId))) {
    // Mesmas mensagens de recusaSeNaoLider (server/routes.ts).
    if (!team.leaderId) return [403, "A equipe ainda não escolheu o líder. Combinem entre vocês e usem \"Definir como Líder\" na tela da equipe: só o líder envia as decisões."];
    if (team.leaderId !== userId) return [403, "Apenas o líder da equipe pode gravar. Converse com o líder para propor mudanças."];
    return null;
  }
  if (!roundId) return [400, "roundId é obrigatório"];
  await autoDistribuirSeUnico(team, roundId);
  const l = (await linhas(team.id, roundId)).find((x) => x.part === parte);
  if (!l || !team.memberIds.includes(l.user_id)) {
    return [403, "O líder ainda não definiu as funções desta rodada. As funções ficam na tela Ferramentas Estratégicas."];
  }
  if (l.user_id !== userId) return [403, `${nomeDaParte(parte)} é função de outro membro da equipe nesta rodada.`];
  return null;
}

export async function marcarEntrega(team: Team, roundId: string, userId: string, parte: ParteDaRodada): Promise<void> {
  await pool.query(
    `UPDATE team_round_roles SET delivered_by = $4, delivered_at = now() WHERE team_id = $1 AND round_id = $2 AND part = $3 AND user_id = $4`,
    [team.id, roundId, parte, userId],
  );
}

/** Partes sem entrega na rodada, com o nome do responsável (para a trava do envio). */
export async function partesPendentes(storage: IStorage, team: Team, round: Round): Promise<string[] | null> {
  if (!(await funcoesAtivas(storage, team.classId))) return null;
  const f = await funcoesDaRodada(storage, team, round.id, null);
  if (!f.definidas) return ["Definição das funções da rodada (pelo líder)"];
  return f.funcoes.filter((x) => !x.entregueEm).map((x) => `${nomeDaParte(x.parte)} (${x.nome})`);
}
