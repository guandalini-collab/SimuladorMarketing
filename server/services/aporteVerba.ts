/**
 * Dez/2026 (item 11.1, opção C; turmas criadas a partir de 09/12/2026):
 * pedido de aporte de verba do departamento de marketing à empresa.
 *
 * Decisão do professor (08/12/2026): a equipe pede aporte justificando por que
 * a verba não basta; a diretoria (o sistema) decide se concede e define as
 * condições ANTES de a equipe receber o dinheiro. O desenho foi delegado ao
 * Claude. Regras (decisão pedagógica declarada; parâmetros [Sem literatura],
 * exceto a taxa de juros):
 * - quem pede: o líder, com rodada valendo aberta; um pedido por rodada;
 * - justificativa obrigatória (ao menos 80 caracteres) e destino do dinheiro;
 * - negado se ainda há aporte anterior sendo devolvido;
 * - teto: 40% da verba inicial da equipe; acima disso, a diretoria oferece o teto;
 * - condições: o aporte é um adiantamento da verba, devolvido em 4 parcelas
 *   iguais descontadas das 4 próximas verbas (a partir do fechamento da
 *   rodada do pedido). Se o caixa da empresa estiver negativo no pedido, a
 *   empresa toma o dinheiro emprestado: juros pela Selic meta (13,75% a.a.,
 *   BCB/SGS 432, 08/12/2026), convertida para a semana, sobre o saldo, como
 *   despesa financeira da empresa, e o saldo aparece em financiamentos no
 *   balanço até a quitação;
 * - a equipe vê a proposta e aceita ou recusa; só ao aceitar a verba aumenta.
 * Base do enquadramento: controle do plano anual e ação corretiva (Kotler;
 * Keller, 2019, p. 746) [Lida]; custo da dívida (Assaf Neto, 2014, cap. 21)
 * [Lida]. Teto, parcelas e tamanho mínimo da justificativa: parâmetros do
 * simulador.
 */
import { pool } from "../pg-storage";
import type { ResultCoreMetrics } from "../utils/consolidateKpis";

export const APORTE_TETO_PCT_VERBA_INICIAL = 0.4;
export const APORTE_PARCELAS = 4;
export const APORTE_JUSTIFICATIVA_MIN = 80;
export const SELIC_META_AA = 13.75; // % a.a., BCB/SGS 432, 08/12/2026
export const JURO_SEMANAL = Math.pow(1 + SELIC_META_AA / 100, 1 / 52) - 1;
export const DESTINOS_APORTE: Record<string, string> = {
  midias: "Mídias (comunicação)",
  canais: "Canais de distribuição",
  cobertura: "Cobertura geográfica",
  produtos: "Produtos novos na rodada",
  outro: "Outro destino",
};

export type StatusAporte = "proposto" | "aceito" | "recusado-pela-equipe" | "negado";

export interface Aporte {
  id: string;
  teamId: string;
  classId: string;
  roundId: string;
  roundNumber: number;
  valorPedido: number;
  valorOferecido: number;
  destinos: string[];
  justificativa: string;
  status: StatusAporte;
  motivo: string;
  financiado: boolean;
  createdAt: string;
  decididoEm: string | null;
}

export async function garantirTabelaAportes(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS aportes_verba (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id varchar NOT NULL,
      class_id varchar NOT NULL,
      round_id varchar NOT NULL,
      round_number integer NOT NULL,
      valor_pedido real NOT NULL,
      valor_oferecido real NOT NULL DEFAULT 0,
      destinos text[] NOT NULL DEFAULT ARRAY[]::text[],
      justificativa text NOT NULL,
      status text NOT NULL,
      motivo text NOT NULL DEFAULT '',
      financiado boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now(),
      decidido_em timestamp
    )`);
  await pool.query(`CREATE INDEX IF NOT EXISTS aportes_verba_team_idx ON aportes_verba (team_id)`);
}

function linha(r: any): Aporte {
  return {
    id: r.id, teamId: r.team_id, classId: r.class_id, roundId: r.round_id, roundNumber: r.round_number,
    valorPedido: Number(r.valor_pedido), valorOferecido: Number(r.valor_oferecido), destinos: r.destinos ?? [],
    justificativa: r.justificativa, status: r.status, motivo: r.motivo, financiado: !!r.financiado,
    createdAt: r.created_at, decididoEm: r.decidido_em,
  };
}

export async function aportesDaEquipe(teamId: string): Promise<Aporte[]> {
  const r = await pool.query(`SELECT * FROM aportes_verba WHERE team_id = $1 ORDER BY created_at`, [teamId]);
  return r.rows.map(linha);
}

export async function aportesDaTurma(classId: string): Promise<Aporte[]> {
  const r = await pool.query(`SELECT * FROM aportes_verba WHERE class_id = $1 ORDER BY round_number, created_at`, [classId]);
  return r.rows.map(linha);
}

/** Parcela, juros e saldo de um aporte aceito no fechamento da rodada `rodada`. */
export function situacaoNoFechamento(a: Pick<Aporte, "valorOferecido" | "roundNumber" | "financiado">, rodada: number) {
  const k = rodada - a.roundNumber; // 0 = fechamento da rodada do pedido
  if (k < 0 || k >= APORTE_PARCELAS) return { parcela: 0, juros: 0, saldoDepois: 0 };
  const parcela = a.valorOferecido / APORTE_PARCELAS;
  const saldoAntes = a.valorOferecido - k * parcela;
  return { parcela, juros: a.financiado ? saldoAntes * JURO_SEMANAL : 0, saldoDepois: saldoAntes - parcela };
}

/** Totais de todos os aportes aceitos da equipe no fechamento de uma rodada. */
export function efeitoDosAportes(aportes: Aporte[], rodada: number) {
  let parcela = 0, juros = 0, saldo = 0;
  for (const a of aportes) {
    if (a.status !== "aceito") continue;
    const s = situacaoNoFechamento(a, rodada);
    parcela += s.parcela; juros += s.juros; saldo += s.saldoDepois;
  }
  return { parcela, juros, saldo };
}

/** Aporte aceito ainda sendo devolvido na rodada `rodada` (antes do fechamento dela). */
export function temAporteEmAberto(aportes: Aporte[], rodada: number): boolean {
  return aportes.some((a) => a.status === "aceito" && rodada - a.roundNumber < APORTE_PARCELAS);
}

/** Decisão da diretoria (pura). */
export function decidirAporte(p: {
  valor: number; destinos: string[]; justificativa: string; verbaInicial: number;
  aportes: Aporte[]; rodada: number; roundId: string;
}): { status: "proposto" | "negado"; valorOferecido: number; motivo: string } {
  if (p.aportes.some((a) => a.roundId === p.roundId && a.status !== "recusado-pela-equipe")) {
    return { status: "negado", valorOferecido: 0, motivo: "A equipe já fez um pedido de aporte nesta rodada." };
  }
  if (temAporteEmAberto(p.aportes, p.rodada)) {
    return { status: "negado", valorOferecido: 0, motivo: "Ainda há um aporte anterior sendo devolvido. A diretoria só analisa um novo pedido depois da última parcela." };
  }
  const teto = Math.round(p.verbaInicial * APORTE_TETO_PCT_VERBA_INICIAL);
  if (p.valor > teto) {
    return { status: "proposto", valorOferecido: teto, motivo: `O valor pedido passa do limite da diretoria (40% da verba inicial). A diretoria oferece ${teto.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.` };
  }
  return { status: "proposto", valorOferecido: Math.round(p.valor), motivo: "Pedido dentro do limite da diretoria." };
}

/** Validação do pedido (antes da decisão). */
export function validarPedido(valor: unknown, destinos: unknown, justificativa: unknown): string | null {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) return "Informe o valor do aporte.";
  if (!Array.isArray(destinos) || destinos.length === 0 || destinos.some((d) => typeof d !== "string" || !(d in DESTINOS_APORTE))) return "Marque em que o dinheiro será usado.";
  if (typeof justificativa !== "string" || justificativa.trim().length < APORTE_JUSTIFICATIVA_MIN) return `Explique por que a verba atual não basta (ao menos ${APORTE_JUSTIFICATIVA_MIN} caracteres).`;
  return null;
}

export async function registrarPedido(d: {
  teamId: string; classId: string; roundId: string; roundNumber: number; valorPedido: number; valorOferecido: number;
  destinos: string[]; justificativa: string; status: StatusAporte; motivo: string; financiado: boolean;
}): Promise<Aporte> {
  const r = await pool.query(
    `INSERT INTO aportes_verba (team_id, class_id, round_id, round_number, valor_pedido, valor_oferecido, destinos, justificativa, status, motivo, financiado, decidido_em)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, CASE WHEN $9 = 'negado' THEN now() ELSE NULL END) RETURNING *`,
    [d.teamId, d.classId, d.roundId, d.roundNumber, d.valorPedido, d.valorOferecido, d.destinos, d.justificativa.trim(), d.status, d.motivo, d.financiado],
  );
  return linha(r.rows[0]);
}

/** Muda "proposto" para "aceito" ou "recusado-pela-equipe" (só uma vez). */
export async function responderProposta(id: string, teamId: string, aceitar: boolean): Promise<Aporte | null> {
  const r = await pool.query(
    `UPDATE aportes_verba SET status = $3, decidido_em = now() WHERE id = $1 AND team_id = $2 AND status = 'proposto' RETURNING *`,
    [id, teamId, aceitar ? "aceito" : "recusado-pela-equipe"],
  );
  return r.rows[0] ? linha(r.rows[0]) : null;
}

/**
 * Aplica parcelas e juros no resultado consolidado da equipe, antes do
 * patrimônio (applyEquityCarryover). Juros: despesa financeira (reduz o
 * lucro e o IR); saldo: financiamentos de longo prazo.
 */
export function aplicarAportesNoResultado(k: ResultCoreMetrics, efeito: { juros: number; saldo: number }, aliquotaIr: number): ResultCoreMetrics {
  if (efeito.juros <= 0 && efeito.saldo <= 0) return k;
  const j = efeito.juros;
  const lair = (k.lair ?? 0) - j;
  const irCsll = lair > 0 ? Math.min(k.irCsll ?? 0, lair * aliquotaIr) : 0;
  const lucroLiquido = lair - irCsll;
  const costs = (k.costs ?? 0) + j;
  const profit = (k.profit ?? 0) - j;
  const receita = k.revenue ?? 0;
  const financiamentosLP = (k.financiamentosLP ?? 0) + efeito.saldo;
  return {
    ...k,
    despesasFinanc: (k.despesasFinanc ?? 0) + j,
    lair, irCsll, lucroLiquido, costs, profit,
    margin: receita > 0 ? (profit / receita) * 100 : 0,
    roi: costs > 0 ? (profit / costs) * 100 : 0,
    obrigFiscais: irCsll,
    passivoCirculante: (k.passivoCirculante ?? 0) - (k.irCsll ?? 0) + irCsll,
    financiamentosLP,
    passivoNaoCirculante: (k.passivoNaoCirculante ?? 0) + efeito.saldo,
  };
}
