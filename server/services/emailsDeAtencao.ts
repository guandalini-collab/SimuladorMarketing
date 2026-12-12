/**
 * Pendência 22 (decisões do professor, 12/2026): no fechamento da rodada, o
 * sistema prepara um e-mail de atenção para cada equipe com prejuízo ou com
 * queda de participação de mercado. Nada é enviado sem a aprovação do
 * professor no painel. O texto traz só fatos e números e o convite a ler o
 * relatório e o Manual — nunca dica de decisão.
 * A fila é calculada a partir dos resultados gravados (nada a processar no
 * encerramento); só o envio ou o descarte fica registrado.
 */
import type { IStorage } from "../storage";
import type { Class } from "@shared/schema";
import { pool } from "../pg-storage";

export interface EmailDeAtencao {
  teamId: string;
  equipe: string;
  integrantes: string[];
  motivos: string[];
  assunto: string;
  mensagem: string;
  situacao: "pendente" | "enviado" | "descartado";
  em: string | null;
}
export interface FilaDeAtencao { roundId: string | null; rodada: number | null; emails: EmailDeAtencao[] }

export async function ensureEmailsAtencaoTable(): Promise<void> {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS emails_atencao (
        round_id varchar NOT NULL,
        team_id varchar NOT NULL,
        situacao text NOT NULL,
        em timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (round_id, team_id)
      )`);
    console.log(`[BOOT] Tabela "emails_atencao" ok (criada ou já existente).`);
  } catch (e) {
    console.log(`[BOOT] Falha ao garantir a tabela "emails_atencao": ${e}`);
  }
}

const reais = (v: number) => "R$ " + Math.abs(Math.round(v)).toLocaleString("pt-BR");
const pct = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";

/** Motivos do e-mail, com os números gravados. Lista vazia = não há e-mail. */
export function motivosDeAtencao(
  atual: { rodada: number; lucro: number; participacao: number },
  anterior: { rodada: number; participacao: number } | null,
): string[] {
  const motivos: string[] = [];
  if (atual.lucro < 0) motivos.push(`Prejuízo de ${reais(atual.lucro)} na Rodada ${atual.rodada} (antes do imposto).`);
  // Compara o que é exibido (uma casa), para não avisar de queda invisível.
  if (anterior && Math.round(atual.participacao * 10) < Math.round(anterior.participacao * 10)) {
    motivos.push(`Participação média de mercado: de ${pct(anterior.participacao)} na Rodada ${anterior.rodada} para ${pct(atual.participacao)} na Rodada ${atual.rodada}.`);
  }
  return motivos;
}

export async function filaDeAtencao(storage: IStorage, classData: Class): Promise<FilaDeAtencao> {
  const encerradas = (await storage.getRoundsByClass(classData.id))
    .filter((r) => r.status === "completed" && !r.isPractice)
    .sort((a, b) => b.roundNumber - a.roundNumber);
  const round = encerradas[0];
  if (!round) return { roundId: null, rodada: null, emails: [] };
  const anterior = encerradas[1];
  const resAtual: any[] = await storage.getResultsByRound(round.id);
  const resAnterior: any[] = anterior ? await storage.getResultsByRound(anterior.id) : [];
  const { rows } = await pool.query(`SELECT team_id, situacao, em FROM emails_atencao WHERE round_id = $1`, [round.id]);
  const registro = new Map(rows.map((r: any) => [r.team_id, r]));

  const emails: EmailDeAtencao[] = [];
  for (const team of await storage.getTeamsByClass(classData.id)) {
    const a = resAtual.find((r) => r.teamId === team.id);
    if (!a) continue;
    const b = resAnterior.find((r) => r.teamId === team.id);
    const motivos = motivosDeAtencao(
      { rodada: round.roundNumber, lucro: Number(a.profit) || 0, participacao: Number(a.marketShare) || 0 },
      b && anterior ? { rodada: anterior.roundNumber, participacao: Number(b.marketShare) || 0 } : null,
    );
    if (motivos.length === 0) continue;
    const integrantes: string[] = [];
    for (const id of team.memberIds ?? []) {
      const u = await storage.getUser(id);
      if (u?.name) integrantes.push(u.name.trim());
    }
    integrantes.sort((x, y) => x.localeCompare(y, "pt-BR"));
    const reg: any = registro.get(team.id);
    // Evita "Equipe Equipe X" quando a própria equipe já se chama "Equipe …".
    const nomeDaEquipe = /^equipe\b/i.test(team.name.trim()) ? team.name.trim() : `Equipe ${team.name.trim()}`;
    emails.push({
      teamId: team.id,
      equipe: team.name,
      integrantes,
      motivos,
      assunto: `Resultado da Rodada ${round.roundNumber} — ${nomeDaEquipe}`,
      mensagem: [
        nomeDaEquipe,
        `Integrantes: ${integrantes.join(", ")}`,
        "",
        `A Rodada ${round.roundNumber} foi encerrada com os seguintes resultados da empresa:`,
        ...motivos.map((m) => `• ${m}`),
        "",
        "O relatório gerencial da rodada está disponível no Simula+, em Relatórios gerenciais, com a demonstração do resultado e o diagnóstico por produto. Os conceitos usados no relatório estão explicados no Manual do Aluno.",
        "",
        "Peço que todos os integrantes leiam o relatório.",
      ].join("\n"),
      situacao: reg?.situacao ?? "pendente",
      em: reg?.em ? new Date(reg.em).toISOString() : null,
    });
  }
  return { roundId: round.id, rodada: round.roundNumber, emails };
}

/** Reserva o item; false se outro clique já o resolveu (evita e-mail em dobro). */
export async function reservar(roundId: string, teamId: string, situacao: "enviado" | "descartado"): Promise<boolean> {
  const r = await pool.query(
    `INSERT INTO emails_atencao (round_id, team_id, situacao) VALUES ($1, $2, $3) ON CONFLICT (round_id, team_id) DO NOTHING`,
    [roundId, teamId, situacao],
  );
  return r.rowCount === 1;
}
export async function liberar(roundId: string, teamId: string): Promise<void> {
  await pool.query(`DELETE FROM emails_atencao WHERE round_id = $1 AND team_id = $2`, [roundId, teamId]);
}
