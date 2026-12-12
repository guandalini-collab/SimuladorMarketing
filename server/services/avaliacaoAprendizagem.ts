/**
 * Pendência 12 (rubrica aprovada pelo professor em 12/12/2026;
 * docs-claude/projeto/claude/proposta-rubrica-pendencia-12.md).
 * Avaliação da aprendizagem de 0 a 10 por equipe, calculada a partir dos
 * relatórios das rodadas encerradas, e nota individual com desconto pelo
 * índice de engajamento (registro de acessos). É uma nota SUGERIDA ao
 * professor, que pode fixar outra; nada aqui altera resultados ou notas
 * de rodada. Os textos descrevem só o fato medido, sem dizer o que fazer.
 * Parâmetros: decisão do professor [Sem literatura].
 */
import type { IStorage } from "../storage";
import type { Class, Round } from "@shared/schema";
import { pool } from "../pg-storage";

export interface CriterioAvaliado {
  chave: string;
  nome: string;
  peso: number;
  pontos: number;
  /** Fato medido, em linguagem do aluno, sem dica de decisão. */
  texto: string;
}

export interface AlunoAvaliado {
  userId: string;
  nome: string;
  engajamento: number;
  fator: number;
  nota: number;
}

export interface EquipeAvaliada {
  equipeId: string;
  equipe: string;
  notaCalculada: number;
  notaFixada: number | null;
  nota: number;
  criterios: CriterioAvaliado[];
  alunos: AlunoAvaliado[];
}

export interface AvaliacaoDaTurma {
  rodadas: number[];
  equipes: EquipeAvaliada[];
  aviso: string | null;
}

const limita = (x: number) => Math.max(0, Math.min(1, x));
const uma = (x: number) => Math.round(x * 10) / 10;
const fmt = (x: number, c = 1) => x.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });

/** Faixas do índice de engajamento (decisão do professor, 08/12/2026). */
export function fatorDoEngajamento(e: number): number {
  if (e >= 0.65) return 1;
  if (e >= 0.55) return 0.9;
  if (e >= 0.4) return 0.8;
  if (e >= 0.25) return 0.65;
  if (e >= 0.1) return 0.5;
  return 0;
}

export async function ensureAvaliacaoTable(): Promise<void> {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS avaliacao_fixada (
        class_id varchar NOT NULL,
        team_id varchar NOT NULL,
        nota numeric NOT NULL,
        fixada_por varchar NOT NULL,
        fixada_em timestamp NOT NULL DEFAULT now(),
        PRIMARY KEY (class_id, team_id)
      )`);
    console.log(`[BOOT] Tabela "avaliacao_fixada" ok (criada ou já existente).`);
  } catch (e) {
    console.log(`[BOOT] Falha ao garantir a tabela "avaliacao_fixada": ${e}`);
  }
}

export async function fixarNota(classId: string, teamId: string, nota: number | null, userId: string): Promise<void> {
  if (nota === null) {
    await pool.query(`DELETE FROM avaliacao_fixada WHERE class_id = $1 AND team_id = $2`, [classId, teamId]);
    return;
  }
  await pool.query(
    `INSERT INTO avaliacao_fixada (class_id, team_id, nota, fixada_por) VALUES ($1, $2, $3, $4)
     ON CONFLICT (class_id, team_id) DO UPDATE SET nota = EXCLUDED.nota, fixada_por = EXCLUDED.fixada_por, fixada_em = now()`,
    [classId, teamId, nota, userId],
  );
}

interface LinhaRodada {
  enviou: boolean;
  lucro: number;
  participacao: number;
  produtos: number;
  alertas: number;
  alinhamento: number | null;
  comunicacao: Map<string, number>;
  comunicacaoBaixa: string[];
}

export async function avaliarTurma(storage: IStorage, classData: Class): Promise<AvaliacaoDaTurma> {
  const todas: Round[] = (await storage.getRoundsByClass(classData.id)) as Round[];
  const encerradas = todas.filter((r: any) => r.status === "completed").sort((a, b) => a.roundNumber - b.roundNumber);
  const rodadas = encerradas.map((r) => r.roundNumber);
  const teams = await storage.getTeamsByClass(classData.id);
  if (encerradas.length < 2) {
    return { rodadas, equipes: [], aviso: "A avaliação precisa de pelo menos duas rodadas encerradas." };
  }

  const { montarRelatorioDaRodada } = await import("./relatorioProfessor");
  const porEquipe = new Map<string, LinhaRodada[]>();
  for (const round of encerradas) {
    const rel = await montarRelatorioDaRodada(storage, classData, round);
    for (const e of rel.equipes) {
      const com = new Map<string, number>();
      const baixa: string[] = [];
      let alertas = 0;
      for (const p of e.produtos) {
        com.set(p.nome, Number(p.comunicacao) || 0);
        const al = p.diagnosticos.filter((d) => d.tipo === "alerta");
        alertas += al.length;
        if (al.some((d) => /Comunicação muito baixa|Nenhum investimento em comunicação/i.test(d.titulo))) baixa.push(p.nome);
      }
      const tit = e.diagnosticosEquipe.map((d) => d.titulo).find((t) => /Alinhamento estratégico/i.test(t));
      const alin = tit ? Number((tit.match(/(\d+)\s*de\s*100/) || [])[1]) : NaN;
      const lista = porEquipe.get(e.equipeId) ?? [];
      lista.push({
        enviou: e.enviou,
        lucro: Number(e.resultado) || 0,
        participacao: Number(e.participacaoMedia) || 0,
        produtos: e.produtos.length,
        alertas,
        alinhamento: Number.isFinite(alin) ? alin : null,
        comunicacao: com,
        comunicacaoBaixa: baixa,
      });
      porEquipe.set(e.equipeId, lista);
    }
  }

  // Engajamento por aluno (rodadas encerradas).
  const logs: any[] = await storage.getRoundAccessLogs(classData.id);
  const N = rodadas.length;
  const conj = new Set(rodadas);
  const acessos = new Map<string, { any: Set<number>; rel: Set<number>; dash: Set<number>; str: Set<number>; dec: Set<number> }>();
  for (const l of logs) {
    if (l.userRole && l.userRole !== "equipe") continue;
    if (!conj.has(l.roundNumber)) continue;
    const u = acessos.get(l.userId) ?? { any: new Set(), rel: new Set(), dash: new Set(), str: new Set(), dec: new Set() };
    const r = l.roundNumber;
    u.any.add(r);
    if (l.action === "relatorio_baixado") u.rel.add(r);
    if (l.action === "dashboard_access") u.dash.add(r);
    if (l.action === "strategy_access") u.str.add(r);
    if (/^marketing_mix_product|^segmentation_b2c_saved/.test(String(l.action))) u.dec.add(r);
    acessos.set(l.userId, u);
  }
  const engajamento = (id: string) => {
    const u = acessos.get(id);
    if (!u) return 0;
    return 0.2 * u.any.size / N + 0.25 * u.rel.size / N + 0.25 * (u.dash.size + u.str.size) / (2 * N) + 0.3 * u.dec.size / N;
  };

  const fixadas = new Map<string, number>();
  try {
    const r = await pool.query(`SELECT team_id, nota FROM avaliacao_fixada WHERE class_id = $1`, [classData.id]);
    for (const row of r.rows) fixadas.set(row.team_id, Number(row.nota));
  } catch { /* tabela ainda não criada */ }

  const meio = Math.ceil(N / 2);
  const equipes: EquipeAvaliada[] = [];
  for (const team of teams) {
    const R = porEquipe.get(team.id);
    if (!R || R.length !== N) continue;
    const criterios: CriterioAvaliado[] = [];

    // 1. Reação ao prejuízo (1,6)
    let oc = 0, ok = 0;
    for (let i = 0; i < N - 1; i++) if (R[i].enviou && R[i].lucro < 0) { oc++; if (R[i + 1].lucro > R[i].lucro) ok++; }
    criterios.push({
      chave: "prejuizo", nome: "Reação ao prejuízo", peso: 1.6, pontos: 1.6 * (oc ? ok / oc : 1),
      texto: oc ? `Em ${oc} rodada(s) com prejuízo, o resultado melhorou na rodada seguinte em ${ok}.` : "A equipe não teve prejuízo seguido de nova rodada.",
    });

    // 2. Reação ao alerta de comunicação (1,2)
    let oc2 = 0, ok2 = 0;
    for (let i = 0; i < N - 1; i++) for (const p of R[i].comunicacaoBaixa) {
      if (!R[i + 1].comunicacao.has(p)) continue;
      oc2++;
      if ((R[i + 1].comunicacao.get(p) ?? 0) > (R[i].comunicacao.get(p) ?? 0)) ok2++;
    }
    criterios.push({
      chave: "comunicacao", nome: "Reação ao alerta de comunicação", peso: 1.2, pontos: 1.2 * (oc2 ? ok2 / oc2 : 1),
      texto: oc2 ? `O relatório apontou comunicação baixa ${oc2} vez(es); na rodada seguinte, o investimento no produto aumentou em ${ok2}.` : "O relatório não apontou comunicação baixa seguida de nova rodada.",
    });

    // 3. Redução dos alertas por produto (1,2)
    const porProduto = (x: LinhaRodada) => (x.produtos ? x.alertas / x.produtos : 0);
    const media = (xs: LinhaRodada[]) => xs.reduce((s, x) => s + porProduto(x), 0) / Math.max(1, xs.length);
    const A1 = media(R.slice(0, meio)), A2 = media(R.slice(meio));
    const razao = A1 > 0 ? A2 / A1 : A2 > 0 ? 2 : 0;
    criterios.push({
      chave: "alertas", nome: "Redução dos alertas por produto", peso: 1.2, pontos: 1.2 * limita(1.5 - razao),
      texto: `Alertas por produto: ${fmt(A1)} na média das Rodadas ${rodadas[0]} a ${rodadas[meio - 1]} e ${fmt(A2)} na média das Rodadas ${rodadas[meio]} a ${rodadas[N - 1]}.`,
    });

    // 4. Demonstrou que sabe acertar (1,0)
    const comLucro = R.filter((x) => x.enviou && x.lucro > 0).length;
    criterios.push({
      chave: "acertos", nome: "Demonstrou que sabe acertar", peso: 1.0, pontos: limita(comLucro / (N / 2)),
      texto: `A equipe teve lucro em ${comLucro} de ${N} rodadas.`,
    });

    // 5. Evolução (2,0)
    const P1 = R.slice(0, meio).reduce((s, x) => s + x.participacao, 0) / meio;
    const P2 = R.slice(meio).reduce((s, x) => s + x.participacao, 0) / (N - meio);
    const evo = P1 > 0 ? limita(0.5 + (P2 - P1) / P1) : P2 > 0 ? 1 : 0;
    criterios.push({
      chave: "evolucao", nome: "Evolução", peso: 2.0, pontos: 2 * evo,
      texto: `Participação de mercado média: ${fmt(P1)}% nas Rodadas ${rodadas[0]} a ${rodadas[meio - 1]} e ${fmt(P2)}% nas Rodadas ${rodadas[meio]} a ${rodadas[N - 1]}.`,
    });

    // 6. Participação (2,0)
    const membros: string[] = (team as any).memberIds ?? [];
    const engs = membros.map((id) => engajamento(id));
    const em = engs.length ? engs.reduce((s, x) => s + x, 0) / engs.length : 0;
    criterios.push({
      chave: "participacao", nome: "Participação", peso: 2.0, pontos: 2 * limita(em / 0.65),
      texto: `Índice médio de engajamento dos membros: ${fmt(em, 2)} (de 0 a 1), pelo registro de acessos ao sistema.`,
    });

    // 7. Coerência (1,0)
    const alins = R.map((x) => x.alinhamento).filter((x): x is number => x !== null);
    const am = alins.length ? alins.reduce((s, x) => s + x, 0) / alins.length : 0;
    criterios.push({
      chave: "coerencia", nome: "Coerência", peso: 1.0, pontos: limita((am - 80) / 20),
      texto: alins.length ? `Alinhamento estratégico médio: ${fmt(am, 0)} de 100.` : "Sem alinhamento estratégico registrado.",
    });

    for (const c of criterios) c.pontos = Math.round(c.pontos * 100) / 100;
    const notaCalculada = uma(criterios.reduce((s, c) => s + c.pontos, 0));
    const notaFixada = fixadas.has(team.id) ? fixadas.get(team.id)! : null;
    const nota = notaFixada ?? notaCalculada;

    const alunos: AlunoAvaliado[] = [];
    for (let i = 0; i < membros.length; i++) {
      const u: any = await storage.getUser(membros[i]);
      const e = engs[i];
      const fator = fatorDoEngajamento(e);
      alunos.push({ userId: membros[i], nome: u?.name ?? "—", engajamento: Math.round(e * 100) / 100, fator, nota: uma(nota * fator) });
    }
    alunos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    equipes.push({ equipeId: team.id, equipe: team.name, notaCalculada, notaFixada, nota, criterios, alunos });
  }
  equipes.sort((a, b) => a.equipe.localeCompare(b.equipe, "pt-BR"));
  return { rodadas, equipes, aviso: null };
}
