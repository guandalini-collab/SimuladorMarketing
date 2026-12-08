/**
 * Dez/2026 (item 6.3): simulação completa do mercado, só de leitura.
 *
 * Reprocessa uma rodada já encerrada com o mesmo cálculo do fechamento
 * (calcularMercadoCompetitivo) e compara com o que foi gravado. NÃO grava
 * nada: não cria resultados, não altera verba, não altera o estado do
 * mercado. Usa o dólar/IPCA gravados no estado da própria rodada, para que
 * o custo seja o da época, e não o de hoje.
 *
 * Sem regra nova, a simulação deve reproduzir exatamente os resultados
 * gravados. É essa conferência que valida qualquer mudança de regra antes
 * de ela ir ao ar.
 */
import type { IStorage } from "../storage";
import type { Class, Round } from "@shared/schema";
import { pool } from "../pg-storage";
import { calcularMercadoCompetitivo, type EstadoMercado } from "./roundCompletionCompetitive";
import { notaDaRodada } from "./relatorioGerencial";
import { regrasDaVariante, regrasDaTurma, VARIANTES, type VarianteRegra } from "./regrasMotor";

const CAMPOS = ["revenue", "profit", "margin", "marketShare", "roi", "nps"] as const;
type Campo = (typeof CAMPOS)[number];

const r2 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : v == null ? null : Number(v));

export interface LinhaSimulacao {
  teamId: string;
  equipe: string;
  gravado: Record<Campo | "alignmentScore" | "budgetAfter" | "nota", number | null>;
  simulado: Record<Campo | "alignmentScore" | "budgetAfter" | "nota", number | null>;
  produtos: { productId: string; nome: string; gravado: { revenue: number | null; profit: number | null }; simulado: { revenue: number | null; profit: number | null } }[];
  igual: boolean;
}

export interface Simulacao {
  rodada: number;
  roundId: string;
  regra: string;
  /** Variante usada (null = regra em produção) e catálogo disponível. */
  variante: Pick<VarianteRegra, "id" | "nome" | "descricao" | "base"> | null;
  variantes: Pick<VarianteRegra, "id" | "nome" | "descricao" | "base">[];
  custosUsados: EstadoMercado["custos"] | null;
  equipes: LinhaSimulacao[];
  equipesSoGravadas: string[];
  equipesSoSimuladas: string[];
  todasIguais: boolean;
}

const TOL = 0.011; // diferença máxima aceita depois do arredondamento a 2 casas

export async function simularRodada(storage: IStorage, classData: Class, round: Round, varianteId?: string | null): Promise<Simulacao> {
  const { variante, regras } = regrasDaVariante(varianteId, regrasDaTurma(classData));
  if (varianteId && !variante) throw new Error(`Regra alternativa desconhecida: ${varianteId}`);
  const teams = await storage.getTeamsByClass(classData.id);
  const eventos = (await storage.getMarketEventsByRound(round.id)).filter((e) => e.active);
  const { getBulletinByRound } = await import("./marketBulletin");
  const boletim = await getBulletinByRound(round.id);

  const est = await pool.query<{ estado: EstadoMercado }>(`SELECT estado FROM market_states WHERE round_id = $1 LIMIT 1`, [round.id]);
  const custosUsados = est.rows[0]?.estado?.custos ?? null;

  const calc = await calcularMercadoCompetitivo(storage, round, classData, teams, eventos, boletim, {
    simulacao: true,
    custosFixos: custosUsados ?? undefined,
    ...(variante ? { regras } : {}),
  });

  const gravados = await storage.getResultsByRound(round.id);
  const produtosGravados = await storage.getProductResultsByRound(round.id);
  const nome = (id: string) => teams.find((t) => t.id === id)?.name ?? id;
  const nomesProdutos = new Map((await storage.getAllProducts()).map((p: any) => [p.id, p.name as string]));

  const equipes: LinhaSimulacao[] = [];
  for (const [teamId, fin] of Array.from(calc.finais.entries())) {
    const g = gravados.find((x) => x.teamId === teamId) as any;
    const sim: any = fin.comPatrimonio;
    const gravado = Object.fromEntries([...CAMPOS.map((c) => [c, g ? r2(g[c]) : null]), ["alignmentScore", g ? r2(g.alignmentScore) : null], ["budgetAfter", g ? r2(g.budgetAfter) : null]]) as LinhaSimulacao["gravado"];
    const simulado = Object.fromEntries([
      ...CAMPOS.map((c) => [c, r2(sim[c])]),
      ["alignmentScore", fin.melhor.alinhamentoNeutro ? null : r2(fin.melhor.alinhamento.overallScore)],
      ["budgetAfter", r2(fin.budgetAfter)],
    ]) as LinhaSimulacao["simulado"];
    const produtos = fin.lista.map((l) => {
      const pid = l.mix.productId ?? "default";
      const pg = produtosGravados.find((p: any) => p.teamId === teamId && p.productId === pid) as any;
      return {
        productId: pid,
        nome: nomesProdutos.get(pid) ?? (pid === "default" ? "Produto único" : pid),
        gravado: { revenue: pg ? (r2(pg.revenue) as number) : null, profit: pg ? (r2(pg.profit) as number) : null },
        simulado: { revenue: r2(l.kpis.revenue) as number, profit: r2(l.kpis.profit) as number },
      };
    });
    // O banco guarda números com ~7 dígitos de precisão: aceita R$ 1 por R$ 1 milhão (ou 1 centavo).
    const mesmo = (a: number | null, b: number | null) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= Math.max(TOL, Math.abs(a) * 1e-6));
    const igual =
      !!g &&
      (Object.keys(simulado) as (keyof typeof simulado)[]).every((k) => mesmo(gravado[k], simulado[k])) &&
      produtos.every((p) => mesmo(p.gravado.revenue, p.simulado.revenue) && mesmo(p.gravado.profit, p.simulado.profit));
    equipes.push({ teamId, equipe: nome(teamId), gravado, simulado, produtos, igual });
  }

  // Nota da rodada (mesma conta do relatório gerencial), entre as equipes com resultado.
  const linhasGravadas = equipes.filter((e) => e.gravado.revenue !== null).map((e) => e.gravado);
  const linhasSimuladas = equipes.map((e) => e.simulado);
  for (const e of equipes) {
    e.gravado.nota = e.gravado.revenue !== null && linhasGravadas.length > 0 ? r2(notaDaRodada(e.gravado, linhasGravadas, undefined, regrasDaTurma(classData).notaRelativa).total) as number : null;
    e.simulado.nota = r2(notaDaRodada(e.simulado, linhasSimuladas, regras.pesosNota, regras.notaRelativa).total) as number;
    // A nota também entra na comparação (uma regra pode mudar só a nota).
    if (e.igual && e.gravado.nota != null && e.simulado.nota != null && Math.abs(e.gravado.nota - e.simulado.nota) > 0.01) e.igual = false;
  }

  const simuladas = new Set(calc.finais.keys());
  const equipesSoGravadas = gravados.filter((g) => !simuladas.has(g.teamId)).map((g) => nome(g.teamId));
  const equipesSoSimuladas = equipes.filter((e) => !gravados.some((g) => g.teamId === e.teamId)).map((e) => e.equipe);

  return {
    rodada: round.roundNumber,
    roundId: round.id,
    regra: variante ? variante.nome : "atual (sem mudança)",
    variante: variante ? { id: variante.id, nome: variante.nome, descricao: variante.descricao, base: variante.base } : null,
    variantes: VARIANTES.map((v) => ({ id: v.id, nome: v.nome, descricao: v.descricao, base: v.base })),
    custosUsados,
    equipes,
    equipesSoGravadas,
    equipesSoSimuladas,
    todasIguais: equipes.length > 0 && equipes.every((e) => e.igual) && equipesSoGravadas.length === 0 && equipesSoSimuladas.length === 0,
  };
}
