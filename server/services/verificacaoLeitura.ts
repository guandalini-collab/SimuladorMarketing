import type { IStorage } from "../storage";
import type { Team, Round, Class } from "@shared/schema";
import { pool } from "../pg-storage";
import { turmaComRegrasDez2026 } from "@shared/regrasTurma";
import type { RelatorioGerencial } from "./relatorioGerencial";

/**
 * Dez/2026 (item 11.4): verificação de leitura do relatório gerencial, no
 * lugar do botão "Li e entendi" da etapa 1 do percurso, só nas turmas criadas
 * a partir de 09/12/2026 (turmaComRegrasDez2026).
 *
 * Base [Lida, na íntegra]:
 * - Gosen e Washbush (2004, Simulation & Gaming 35(2), p. 277 e 289): a
 *   percepção do aluno sobre o que aprendeu e a aprendizagem medida de forma
 *   objetiva são construtos distintos (correlação zero em Gosen e Washbush,
 *   1999); a avaliação deve ser objetiva, ligada a um objetivo explícito,
 *   individual, livre de desejabilidade social, com itens variados e formas
 *   paralelas.
 * - Anderson e Lawton (2009, Simulation & Gaming 40(2), p. 199 e 204): para
 *   saber se o aluno tem o conhecimento básico (reconhecer a informação), o
 *   instrumento adequado são perguntas diretas; percepção só serve para medir
 *   atitude. O desempenho na simulação não é medida de aprendizagem (p. 202).
 * - Faria et al. (2009, Simulation & Gaming 40(4), p. 473 e 483): facilidade
 *   de entender os resultados devolvidos favorece a aprendizagem; o debriefing
 *   acompanha a avaliação de resultados.
 *
 * Como funciona: cada aluno responde a quatro perguntas de múltipla escolha
 * tiradas dos números do relatório gerencial da própria equipe (os mesmos que
 * estão no PDF). As perguntas são montadas pelo servidor, sem IA, a partir de
 * uma semente (aluno, rodada do relatório, tentativa): cada nova tentativa
 * traz outro conjunto (formas paralelas). Ao errar, o aluno vê quais
 * perguntas errou e em que seção do relatório está a informação, sem a
 * resposta. A etapa da equipe é concluída quando um membro acerta as quatro;
 * os demais podem responder também, e o professor vê cada aluno. Não entra
 * na nota.
 */

export const PERGUNTAS_POR_TENTATIVA = 4;

export interface Pergunta {
  id: string;
  texto: string;
  opcoes: string[];
  secao: string;
}
interface PerguntaComGabarito extends Pergunta { correta: number }

// ---------- sorteio com semente ----------
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function gerador(semente: string): () => number {
  let a = hash(semente);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function embaralhar<T>(lista: T[], rnd: () => number): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- formatos iguais aos do PDF (relatorioGerencialPDF.ts) ----------
const br = (v: number, c = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const reais = (v: number) => (Math.round(v) < 0 ? "-" : "") + "R$ " + br(Math.abs(Math.round(v)));
const pct = (v: number, c: number) => (v < 0 ? "-" : "") + br(Math.abs(v), c) + "%";

/** Monta a pergunta com 4 opções: a certa e três distintas, embaralhadas. */
function montar(id: string, texto: string, secao: string, certa: string, distratores: string[], rnd: () => number): PerguntaComGabarito | null {
  const outras = embaralhar(Array.from(new Set(distratores.filter((d) => d !== certa))), rnd).slice(0, 3);
  if (outras.length < 3) return null;
  const opcoes = embaralhar([certa, ...outras], rnd);
  return { id, texto, secao, opcoes, correta: opcoes.indexOf(certa) };
}

function distratoresNumericos(v: number, fmt: (n: number) => string, rnd: () => number, trocaSinal = false): string[] {
  const fatores = embaralhar([0.55, 0.7, 0.82, 1.18, 1.35, 1.6], rnd);
  const lista = fatores.map((f) => fmt(v * f));
  if (trocaSinal && Math.abs(v) > 0) lista.unshift(fmt(-v)); // só no lucro: confere se o aluno viu lucro × prejuízo
  if (v === 0) lista.push(fmt(1), fmt(-1), fmt(2), fmt(5));
  return lista;
}

/** Todas as perguntas possíveis com os números deste relatório. */
function bancoDePerguntas(r: RelatorioGerencial, rnd: () => number): PerguntaComGabarito[] {
  const out: (PerguntaComGabarito | null)[] = [];
  const R = `Rodada ${r.rodada}`;
  const resumo = "Resumo da rodada";
  const linha = (prefixo: string) => r.resumo.linhas.find((l) => l.indicador.startsWith(prefixo));

  const rec = linha("Receita bruta")?.atual;
  if (rec != null) out.push(montar("receita", `Qual foi a receita bruta da ${r.empresa} na ${R}?`, resumo, reais(rec), distratoresNumericos(rec, (n) => reais(Math.abs(n)), rnd), rnd));
  const luc = linha("Lucro antes do IR")?.atual;
  if (luc != null) out.push(montar("lucro", `Qual foi o lucro antes do imposto de renda da ${r.empresa} na ${R}?`, resumo, reais(luc), distratoresNumericos(luc, reais, rnd, true), rnd));
  const part = linha("Participação média")?.atual;
  if (part != null) out.push(montar("participacao", `Qual foi a participação média de mercado da ${r.empresa} na ${R}?`, resumo, pct(part, 2), distratoresNumericos(part, (n) => pct(Math.abs(n), 2), rnd), rnd));
  const usada = linha("Verba de marketing usada")?.atual;
  if (usada != null) out.push(montar("verba-usada", `Que parte da verba de marketing a ${r.empresa} usou na ${R}?`, resumo, pct(usada, 1), distratoresNumericos(usada, (n) => pct(Math.min(100, Math.abs(n)), 1), rnd), rnd));
  const seg = linha("Verba de marketing da rodada seguinte")?.atual;
  if (seg != null) out.push(montar("verba-seguinte", `Qual é a verba de marketing da ${r.empresa} para a rodada seguinte à ${R}?`, resumo, reais(seg), distratoresNumericos(seg, (n) => reais(Math.abs(n)), rnd), rnd));

  const nInc = r.resumo.incoerencias.length;
  out.push(montar("incoerencias", `Quantas incoerências entre as análises e as decisões o resumo da ${R} registra?`, resumo, String(nInc),
    [nInc - 2, nInc - 1, nInc + 1, nInc + 2, nInc + 3].filter((n) => n >= 0).map(String), rnd));

  // Produto com o maior lucro (seção 7), quando há dois ou mais com resultados diferentes.
  const dre = r.dre.filter((d) => d.atual && Number.isFinite(d.atual.resultado));
  if (dre.length >= 2) {
    const ord = [...dre].sort((a, b) => b.atual.resultado - a.atual.resultado);
    if (ord[0].atual.resultado !== ord[1].atual.resultado) {
      const nomes = dre.map((d) => d.produto);
      const opcoes = nomes.length >= 4 ? nomes : [...nomes, ...["Nenhum produto teve lucro", "Todos tiveram o mesmo lucro"].slice(0, 4 - nomes.length)];
      out.push(montar("produto-lucro", `Qual produto da ${r.empresa} teve o maior lucro antes do imposto de renda na ${R}?`, "7 Lucratividade por produto", ord[0].produto, opcoes, rnd));
    }
  }

  // Líder de participação de um produto (seção 5).
  for (const p of r.participacao) {
    if (!p.lider || p.ausente) continue;
    const nomes = Array.from(new Set(p.empresas.map((e) => e.empresa)));
    if (nomes.length < 4) continue;
    out.push(montar(`lider-${p.produto}`, `Qual empresa liderou a participação de mercado em ${p.produto} na ${R}?`, "5 Participação de mercado", p.lider.empresa, nomes, rnd));
    break;
  }

  // Posição na nota da rodada (seção 10).
  if (r.nota?.posicao != null && r.equipesNaTurma >= 4) {
    const pos = r.nota.posicao;
    const todas = Array.from({ length: r.equipesNaTurma }, (_, i) => `${i + 1}º lugar`);
    out.push(montar("posicao-nota", `Em que posição a ${r.empresa} ficou na nota da ${R}, entre as ${r.equipesNaTurma} equipes da turma?`, "10 Nota da rodada", `${pos}º lugar`, todas, rnd));
  }

  return out.filter((x): x is PerguntaComGabarito => !!x);
}

/** As perguntas de uma tentativa (sempre as mesmas para a mesma semente). */
export function perguntasDaTentativa(r: RelatorioGerencial, userId: string, relatorioRoundId: string, tentativa: number): PerguntaComGabarito[] {
  const rnd = gerador(`${userId}|${relatorioRoundId}|${tentativa}`);
  const banco = bancoDePerguntas(r, rnd);
  return embaralhar(banco, rnd).slice(0, PERGUNTAS_POR_TENTATIVA);
}

export function semGabarito(lista: PerguntaComGabarito[]): Pergunta[] {
  return lista.map(({ correta: _c, ...p }) => p);
}

/** Confere as respostas. Devolve os ids das perguntas erradas, com a seção. */
export function corrigir(lista: PerguntaComGabarito[], respostas: Record<string, number>): { acertos: number; erradas: { id: string; texto: string; secao: string }[] } {
  const erradas = lista.filter((p) => respostas[p.id] !== p.correta).map((p) => ({ id: p.id, texto: p.texto, secao: p.secao }));
  return { acertos: lista.length - erradas.length, erradas };
}

// ---------- tabela ----------
export async function garantirTabelaVerificacoesLeitura(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS verificacoes_leitura (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id varchar NOT NULL,
      round_id varchar NOT NULL,
      relatorio_round_id varchar NOT NULL,
      user_id varchar NOT NULL,
      tentativa integer NOT NULL,
      acertos integer NOT NULL,
      total integer NOT NULL,
      aprovado boolean NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      UNIQUE (user_id, relatorio_round_id, tentativa)
    )
  `);
}

export interface Tentativa { userId: string; tentativa: number; acertos: number; total: number; aprovado: boolean; createdAt: string }

export async function tentativasDoAluno(userId: string, relatorioRoundId: string): Promise<Tentativa[]> {
  const { rows } = await pool.query(
    `SELECT user_id, tentativa, acertos, total, aprovado, created_at FROM verificacoes_leitura WHERE user_id = $1 AND relatorio_round_id = $2 ORDER BY tentativa`,
    [userId, relatorioRoundId],
  );
  return rows.map((x: any) => ({ userId: x.user_id, tentativa: x.tentativa, acertos: x.acertos, total: x.total, aprovado: x.aprovado, createdAt: x.created_at }));
}

export async function tentativasDaEquipe(teamId: string, relatorioRoundId: string): Promise<Tentativa[]> {
  const { rows } = await pool.query(
    `SELECT user_id, tentativa, acertos, total, aprovado, created_at FROM verificacoes_leitura WHERE team_id = $1 AND relatorio_round_id = $2 ORDER BY created_at`,
    [teamId, relatorioRoundId],
  );
  return rows.map((x: any) => ({ userId: x.user_id, tentativa: x.tentativa, acertos: x.acertos, total: x.total, aprovado: x.aprovado, createdAt: x.created_at }));
}

/** Grava a tentativa; devolve false se essa tentativa já foi gravada. */
export async function gravarTentativa(t: { teamId: string; roundId: string; relatorioRoundId: string; userId: string; tentativa: number; acertos: number; total: number; aprovado: boolean }): Promise<boolean> {
  const q = await pool.query(
    `INSERT INTO verificacoes_leitura (team_id, round_id, relatorio_round_id, user_id, tentativa, acertos, total, aprovado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (user_id, relatorio_round_id, tentativa) DO NOTHING`,
    [t.teamId, t.roundId, t.relatorioRoundId, t.userId, t.tentativa, t.acertos, t.total, t.aprovado],
  );
  return (q.rowCount ?? 0) > 0;
}

/**
 * Relatório que a equipe deve ler antes da rodada atual: o da última rodada
 * encerrada (não prática) em que a equipe tem resultado. Só nas turmas novas.
 */
export async function relatorioDaVerificacao(storage: IStorage, classData: Class | undefined, team: Team, rodadaAtual: Round | undefined): Promise<Round | null> {
  if (!classData || !turmaComRegrasDez2026(classData)) return null;
  const rodadas = (await storage.getRoundsByClass(team.classId))
    .filter((r) => r.status === "completed" && !r.isPractice && (!rodadaAtual || r.roundNumber < rodadaAtual.roundNumber))
    .sort((a, b) => b.roundNumber - a.roundNumber);
  for (const r of rodadas) {
    if ((await storage.getResultsByRound(r.id)).some((x: any) => x.teamId === team.id)) return r;
  }
  return null;
}

export async function baixouRelatorio(roundId: string, userId: string): Promise<boolean> {
  const q = await pool.query(`SELECT 1 FROM round_access_logs WHERE round_id = $1 AND action = 'relatorio_baixado' AND user_id = $2 LIMIT 1`, [roundId, userId]);
  return (q.rowCount ?? 0) > 0;
}

/** Termos de ciência da turma: uma linha por aluno aprovado em cada relatório. */
export async function aprovacoesDasEquipes(teamIds: string[]): Promise<{ teamId: string; userId: string; relatorioRoundId: string; tentativa: number; createdAt: string }[]> {
  if (teamIds.length === 0) return [];
  const { rows } = await pool.query(
    `SELECT team_id, user_id, relatorio_round_id, tentativa, created_at FROM verificacoes_leitura WHERE aprovado = true AND team_id = ANY($1) ORDER BY created_at DESC`,
    [teamIds],
  );
  return rows.map((x: any) => ({ teamId: x.team_id, userId: x.user_id, relatorioRoundId: x.relatorio_round_id, tentativa: x.tentativa, createdAt: x.created_at }));
}

export async function primeiroDownload(roundId: string, userId: string): Promise<string | null> {
  const q = await pool.query(`SELECT MIN(timestamp) AS em FROM round_access_logs WHERE round_id = $1 AND action = 'relatorio_baixado' AND user_id = $2`, [roundId, userId]);
  return q.rows[0]?.em ?? null;
}
