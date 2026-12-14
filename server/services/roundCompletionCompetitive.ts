/**
 * Encerramento da rodada com o motor de mercado competitivo (v3, out/2026).
 * Ver server/simulation/competitiveEngine.ts para as regras de mercado.
 *
 * Diferente do motor V1 (cada equipe calculada sozinha), aqui todas as
 * equipes e os concorrentes simulados disputam o mesmo mercado ao mesmo
 * tempo: primeiro reunimos as decisões de todos, depois calculamos as
 * fatias de cada categoria, e só então gravamos o resultado de cada equipe.
 *
 * O alinhamento estratégico (coerência entre análises e decisões) continua
 * valendo, mas age DENTRO do mercado — multiplica a atratividade da oferta —
 * em vez de reescrever receita e DRE depois do cálculo (o que quebraria a
 * soma de 100% das fatias e a coerência entre unidades, preço e receita).
 */
import { calcularClv } from "@shared/clv";
import { calcularNps } from "@shared/nps";
import type { IStorage } from "../storage";
import type { Class, MarketEvent, MarketingMix, Round, Team } from "@shared/schema";
import { pool } from "../pg-storage";
import { marketSectors } from "../data/marketData";
import { applyEquityCarryover, calculateEventImpact } from "../calculator";
import { consolidateKpis, type ResultCoreMetrics } from "../utils/consolidateKpis";
import { calculateStrategicAlignment } from "./strategicAlignment";
import { categoriaDoProduto, type MarketBulletin } from "./marketBulletin";
import { MARKETPLACES, marketplacesValidos } from "@shared/marketplaces";
import type { RegrasMotor } from "./regrasMotor";
import { identificarSegmento, midiasPorSegmento, segmentosDaCategoria, segmentosDoSetor, setorComSegmentacaoPorProduto, type IdentificacaoSegmento } from "@shared/segmentacao";
import {
  ALIQUOTA_IR_CSLL,
  LEMBRANCA_ZONA_NOVA,
  PARTICIPACAO_RS,
  SEMANAS_NO_ANO,
  calcularCategoria,
  calcularCategoriaPorZonas,
  concorrentesDaTurma,
  custoDistribuicao,
  decisaoConcorrente,
  despesaAdministrativaCalibrada,
  proximaVerba,
  receitaReferencia,
  verbaInicial,
  type ContextoCategoria,
  type DecisaoProduto,
  type EstadoConcorrente,
  type LiderCategoria,
  eficaciaPorRepeticao,
  mesmaCombinacaoDeMidias,
  multiplicadorDeCusto,
  type Oferta,
  type ResultadoCategoria,
  type ResultadoOferta,
  CUSTO_COBERTURA,
  CUSTO_POR_CANAL,
  CUSTO_POR_TIPO_DE_CANAL,
} from "../simulation/competitiveEngine";
import {
  COEFICIENTE_CANAIS,
  COBERTURAS_ZONAS,
  CRESCIMENTO_PRESENCA,
  coberturaMaximaPermitida,
  regioesAtendidas,
  PRESENCA_INICIAL,
  investimentoPorAbrangencia,
  parcelaDaZona,
  percentualFreteReferencia,
  tipoDoProduto,
  zonasDaCobertura,
  type ZonaId,
} from "@shared/zonasMercado";
import { turmaComMercadoPorZonas } from "@shared/regrasTurma";
import { ehSegundaVersao } from "./versoesProduto";

/** Liga/desliga o motor competitivo (rodadas de teste seguem no motor V1). */
export const MOTOR_COMPETITIVO_ATIVO = true;
export const VERSAO_MOTOR = "v3-competitivo";

export function usarMotorCompetitivo(round: Pick<Round, "isPractice">): boolean {
  return MOTOR_COMPETITIVO_ATIVO && round.isPractice !== true;
}

// ---------------------------------------------------------------- estado

export interface EstadoMercado {
  versao: string;
  equipes: Record<string, { verbaInicial: number; produtos: Record<string, { lembranca: number; fidelidade: number; midias?: string[]; semanasMesmasMidias?: number; desconto?: number; lembrancaZonas?: Partial<Record<ZonaId, number>>; presencaZonas?: Partial<Record<ZonaId, number>> }> }>;
  concorrentes: Record<string, Record<string, EstadoConcorrente>>; // categoria -> concorrente -> estado
  /** H4 (nov/2026): dólar e IPCA da semana-base, para o custo do produto acompanhar a economia real. */
  custos?: { cambioBase: number; rodadaBase: number; cambioAtual?: number; ipca12m?: number; multiplicador?: number };
  /** H1 (nov/2026): equipe líder de cada categoria e semanas seguidas na liderança. */
  lideranca?: Record<string, { equipeId: string; rodadas: number }>;
  categorias: {
    categoriaId: string;
    categoriaNome: string;
    precoReferencia: number;
    demandaUnidades: number;
    receitaTotal: number;
    precoMedioPraticado: number;
    ofertas: {
      empresa: string;
      tipo: "equipe" | "concorrente";
      equipeId?: string;
      perfil?: string;
      preco: number;
      unidades: number;
      participacaoValor: number;
      participacaoUnidades: number;
      lembranca: number;
      satisfacao: number;
      qualidade: string;
      /** Dez/2026 (posicionamento percebido): recursos e produto da oferta. Ausentes nos estados antigos. */
      recursos?: string;
      produtoId?: string;
      /** 2 = segunda versão do produto (services/versoesProduto.ts). */
      versao?: number;
      cobertura: string;
      canais: string[];
      comunicacao: number;
    }[];
  }[];
}

export async function estadoAnterior(classId: string, roundNumber: number): Promise<EstadoMercado | null> {
  const r = await pool.query(
    `SELECT estado FROM market_states WHERE class_id = $1 AND round_number < $2 ORDER BY round_number DESC LIMIT 1`,
    [classId, roundNumber],
  );
  return (r.rows[0]?.estado as EstadoMercado) ?? null;
}

async function salvarEstado(round: Round, estado: EstadoMercado): Promise<void> {
  await pool.query(
    `INSERT INTO market_states (round_id, class_id, round_number, estado) VALUES ($1, $2, $3, $4)
     ON CONFLICT (round_id) DO UPDATE SET estado = EXCLUDED.estado, created_at = now()`,
    [round.id, round.classId, round.roundNumber, JSON.stringify(estado)],
  );
}

export async function temEstadoDeMercado(classId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM market_states WHERE class_id = $1 LIMIT 1`, [classId]);
  return (r.rowCount ?? 0) > 0;
}

/**
 * Proteção para turmas já em andamento (zero breaking changes): uma turma que
 * já tem resultados de rodadas valendo calculados pelo motor V1 continua no
 * V1 até o fim, para não trocar as regras (e a verba) no meio do jogo. O motor
 * competitivo vale para turmas que começam do zero — ou que já estão nele.
 * Rodadas de teste não contam (são apagadas em "Iniciar o jogo").
 */
export async function turmaNoMotorCompetitivo(storage: IStorage, classId: string, rodadaAtualId?: string): Promise<boolean> {
  if (await temEstadoDeMercado(classId)) return true;
  const rodadas = await storage.getRoundsByClass(classId);
  for (const r of rodadas) {
    if (r.isPractice) continue;
    // Out/2026 (Grupo B): os resultados da própria rodada em encerramento
    // não contam. Antes, se o primeiro encerramento valendo falhasse no meio
    // (com resultados de parte das equipes gravados), a nova tentativa
    // mandava a turma para o motor antigo.
    if (rodadaAtualId && r.id === rodadaAtualId) continue;
    if ((await storage.getResultsByRound(r.id)).length > 0) return false;
  }
  return true;
}

/** Decide o motor da rodada: competitivo só fora da rodada de teste e em turma elegível. */
export async function rodadaNoMotorCompetitivo(storage: IStorage, round: Pick<Round, "isPractice" | "classId"> & { id?: string }): Promise<boolean> {
  if (!usarMotorCompetitivo(round)) return false;
  return turmaNoMotorCompetitivo(storage, round.classId, round.id);
}

/**
 * Out/2026 (Grupo B): nova tentativa de encerramento depois de uma falha
 * no meio do processamento. Antes, as equipes já processadas eram puladas
 * e tratadas como "não enviou" (verba cortada para o piso), e o mercado era
 * recalculado sem elas. Agora o que a tentativa anterior gravou nesta
 * rodada é desfeito (resultados, resultados por produto, estado do mercado
 * e a verba das equipes volta ao valor de antes da rodada), e o mercado é
 * calculado de novo com todas as equipes.
 */
async function desfazerEncerramentoParcial(storage: IStorage, round: Round, teams: Team[]): Promise<Team[]> {
  const parciais = await pool.query<{ team_id: string; budget_before: number }>(
    `SELECT team_id, budget_before FROM results WHERE round_id = $1`,
    [round.id],
  );
  if (!parciais.rowCount) return teams;
  for (const linha of parciais.rows) {
    await pool.query(`UPDATE teams SET budget = $2 WHERE id = $1`, [linha.team_id, linha.budget_before]);
  }
  await pool.query(`DELETE FROM product_results WHERE round_id = $1`, [round.id]);
  await pool.query(`DELETE FROM results WHERE round_id = $1`, [round.id]);
  await pool.query(`DELETE FROM market_states WHERE round_id = $1`, [round.id]);
  console.warn(`[MOTOR v3] Rodada ${round.id}: encerramento anterior incompleto desfeito (${parciais.rowCount} equipe(s)); recalculando o mercado com todas as equipes.`);
  const atualizadas = await Promise.all(teams.map((t) => storage.getTeam(t.id)));
  return atualizadas.filter((t): t is Team => !!t);
}

// ---------------------------------------------------------------- contexto

export function setorDaTurma(classData: Pick<Class, "sector">) {
  return marketSectors.find((s) => s.id === classData.sector) ?? null;
}

/** Valor semanal de uma categoria na praça (RS), ao preço de referência. */
export function valorSemanalCategoria(classData: Pick<Class, "sector" | "marketSize">): number {
  const setor = setorDaTurma(classData);
  if (!setor) return 0;
  const anual = classData.marketSize && classData.marketSize > 0 ? classData.marketSize : setor.marketSize;
  return (anual * PARTICIPACAO_RS) / SEMANAS_NO_ANO / Math.max(1, setor.categories.length);
}

export function numeroDeConcorrentes(classData: Pick<Class, "numberOfCompetitors">): number {
  const n = classData.numberOfCompetitors ?? 4;
  return Math.min(12, Math.max(1, n > 0 ? n : 4));
}

/** Receita de referência por empresa numa categoria (R$/semana) para a turma. */
export function receitaReferenciaDaTurma(classData: Class, numeroEquipes: number): number {
  return receitaReferencia({
    valorSemanal: valorSemanalCategoria(classData),
    numeroEmpresas: Math.max(1, numeroEquipes) + numeroDeConcorrentes(classData),
  });
}

export function verbaInicialDaTurma(classData: Class, numeroEquipes: number, numeroProdutos: number): number {
  const setor = setorDaTurma(classData);
  if (!setor?.verbaMarketingPct) return 0;
  return verbaInicial(receitaReferenciaDaTurma(classData, numeroEquipes), setor.verbaMarketingPct, numeroProdutos);
}

/**
 * Out/2026: soma o investimento só das mídias ativas na decisão. Decisões
 * salvas antes da correção podiam guardar o valor de uma mídia já
 * desativada; esse valor não é mais cobrado nem conta como investimento.
 */
export function investimentoEmMidias(mix: Pick<MarketingMix, "promotionBudgets" | "promotionMix">): number {
  const budgets = (mix.promotionBudgets as Record<string, number> | null) ?? {};
  const ativas = Array.isArray(mix.promotionMix) ? new Set(mix.promotionMix as string[]) : null;
  return Object.entries(budgets).reduce((s, [id, v]) => (ativas && !ativas.has(id) ? s : s + (Number(v) || 0)), 0);
}

/** E1: orçamento só das mídias ativas (id → R$). */
function orcamentosAtivos(mix: Pick<MarketingMix, "promotionBudgets" | "promotionMix">): Record<string, number> {
  const budgets = (mix.promotionBudgets as Record<string, number> | null) ?? {};
  const ativas = Array.isArray(mix.promotionMix) ? new Set(mix.promotionMix as string[]) : null;
  return Object.fromEntries(Object.entries(budgets).filter(([id]) => !ativas || ativas.has(id)));
}

/**
 * E1 (nov/2026, PARÂMETRO DO MODELO): público de cada concorrente, coerente
 * com o perfil (Alfa premium, Beta popular, Gama intermediário, Delta regional).
 */
const ALVO_DOS_CONCORRENTES: Record<string, { id: string; aderencia: number }> = {
  alfa: { id: "profissional_exigente", aderencia: 0.8 },
  beta: { id: "economico", aderencia: 0.8 },
  gama: { id: "jovem_conectado", aderencia: 0.7 },
  delta: { id: "familia_pratica", aderencia: 0.7 },
};
/** Dez/2026 (PARÂMETRO DO MODELO): o mesmo para os perfis próprios de Pet Care (PERFIS_POR_SETOR). */
const ALVO_DOS_CONCORRENTES_POR_SETOR: Record<string, typeof ALVO_DOS_CONCORRENTES> = {
  pets: {
    alfa: { id: "familia_com_pet", aderencia: 0.7 },
    beta: { id: "tutor_exigente", aderencia: 0.8 },
    gama: { id: "economico", aderencia: 0.8 },
    delta: { id: "familia_com_pet", aderencia: 0.7 },
  },
};

/** Custo da decisão no motor competitivo: comunicação (mídias) + distribuição. */
export function custoDecisaoCompetitiva(mix: Pick<MarketingMix, "promotionBudgets" | "promotionMix" | "distributionChannels" | "distributionCoverage">, receitaRef: number, coberturaPorZonas = false): number {
  const midias = investimentoEmMidias(mix);
  // Mercado por zonas (turmas novas): a cobertura não tem custo fixo; o frete sai das vendas
  // e o custo dos canais cresce com as regiões atendidas (mesma regra do motor).
  const cobertura = mix.distributionCoverage ?? (coberturaPorZonas ? "estadual" : "regional");
  const distribuicao = custoDistribuicao({ canais: mix.distributionChannels ?? [], cobertura }, receitaRef, coberturaPorZonas);
  return midias + distribuicao * (coberturaPorZonas ? regioesAtendidas(cobertura) : 1);
}

const MULT_DEMANDA: Record<string, number> = { retracao: 0.9, estavel: 1.0, aquecida: 1.1 };
const MULT_SENSIBILIDADE: Record<string, number> = { alta: 1.2, normal: 1.0, baixa: 0.85 };

/**
 * Marketplaces escolhidos (regra de dez/2026). Decisão sem a escolha (gravada
 * antes da regra, ou simulação de turma antiga) conta com os quatro.
 */
function marketplacesDaDecisao(mix: MarketingMix): string[] {
  const escolhidos = marketplacesValidos((mix as any).marketplaces).map((m) => m.id);
  return escolhidos.length > 0 ? escolhidos : MARKETPLACES.map((m) => m.id);
}

/**
 * Mercado por zonas na simulação de turma antiga: os níveis gravados eram
 * local, regional (= RS), nacional e internacional.
 */
function coberturaNosNiveisNovos(cobertura: string): string {
  return cobertura === "regional" || cobertura === "local" ? "estadual" : cobertura === "internacional" ? "nacional" : cobertura;
}

function decisaoDaEquipe(mix: MarketingMix, regraMarketplaces: RegrasMotor["marketplaces"] = "canal-unico", converterCobertura = false, comQuatroPs = false): DecisaoProduto {
  const midias = investimentoEmMidias(mix);
  const cobertura = mix.distributionCoverage ?? "regional";
  return {
    qualidade: mix.productQuality,
    recursos: mix.productFeatures,
    posicionamento: mix.brandPositioning,
    estrategiaPreco: mix.priceStrategy,
    preco: mix.priceValue,
    canais: mix.distributionChannels ?? [],
    cobertura: converterCobertura ? coberturaNosNiveisNovos(cobertura) : cobertura,
    investimentoComunicacao: midias,
    ...(regraMarketplaces === "escolha" ? { marketplaces: marketplacesDaDecisao(mix) } : {}),
    ...(comQuatroPs ? { quatroPs: { garantia: mix.garantia, parcelamento: mix.parcelamento, prazoEntrega: mix.prazoEntrega, descontoPromocional: mix.descontoPromocional } } : {}),
  };
}

// ---------------------------------------------------------------- KPIs

function kpisDaOferta(o: ResultadoOferta, categoria: ResultadoCategoria, comClv = false, setorDoNps: string | null = null): ResultCoreMetrics {
  const receitaBruta = o.receitaBruta;
  const impostos = o.tributos;
  const receitaLiquida = receitaBruta - impostos;
  const cpv = o.cpv;
  const lucroBruto = receitaLiquida - cpv;
  const despesasVendas = o.comunicacao + o.distribuicao + (o.comissaoMarketplace ?? 0) + (o.custoGarantia ?? 0) + (o.custoParcelamento ?? 0);
  const despesasAdmin = o.administrativo;
  const ebitda = lucroBruto - despesasVendas - despesasAdmin;
  const lair = ebitda;
  const irCsll = lair > 0 ? lair * ALIQUOTA_IR_CSLL : 0;
  const lucroLiquido = lair - irCsll;
  const costs = impostos + cpv + despesasVendas + despesasAdmin;
  const profit = receitaBruta - costs;

  const fid = o.fidelidade;
  const retencao = Math.min(0.9, fid / 100);
  const novosClientes = Math.max(1, o.unidades * (1 - retencao * 0.5));
  const margemUnitaria = o.preco * (1 - 0.12) - o.custoUnitario;
  const margemContribuicao = receitaLiquida - cpv - o.distribuicao - (o.comissaoMarketplace ?? 0) - (o.custoGarantia ?? 0) - (o.custoParcelamento ?? 0);
  // Turmas novas: CLV (shared/clv.ts). Sem prazo de recompra ou sem venda fica
  // null: sai da média entre os produtos e é gravado como 0 ("não calculado").
  const ltv = comClv
    ? (calcularClv(categoria.categoriaId, margemContribuicao, o.unidades, fid) as number)
    : margemUnitaria / Math.max(0.1, 1 - retencao);
  const cac = o.comunicacao / novosClientes;
  const alcance = Math.max(1, categoria.demandaUnidades * o.lembranca);
  const fornecedores = cpv * 0.3;
  const contasReceber = receitaLiquida * 0.25;

  return {
    revenue: receitaBruta,
    costs,
    profit,
    margin: receitaBruta > 0 ? (profit / receitaBruta) * 100 : 0,
    marketShare: o.participacaoValor,
    roi: costs > 0 ? (profit / costs) * 100 : 0,
    brandPerception: Math.round(o.lembranca * 1000) / 10,
    customerSatisfaction: o.satisfacao,
    customerLoyalty: fid,
    cac,
    ltv,
    taxaConversao: Math.min(100, (o.unidades / alcance) * 100),
    ticketMedio: o.preco,
    razaoLtvCac: cac > 0 ? ltv / cac : 0,
    nps: calcularNps(o.satisfacao, setorDoNps),
    tempoMedioConversao: Math.max(1, 30 - 0.25 * o.satisfacao),
    margemContribuicao,
    receitaBruta,
    receitaLiquida,
    impostos,
    devolucoes: 0,
    descontos: 0,
    cpv,
    lucroBruto,
    despesasVendas,
    despesasAdmin,
    despesasFinanc: 0,
    outrasDespesas: 0,
    ebitda,
    depreciacao: 0,
    lair,
    irCsll,
    lucroLiquido,
    caixa: 0,
    contasReceber,
    estoques: 0,
    ativoCirculante: 0,
    imobilizado: 0,
    intangivel: 0,
    ativoNaoCirculante: 0,
    ativoTotal: 0,
    fornecedores,
    obrigFiscais: irCsll,
    outrasObrig: 0,
    passivoCirculante: fornecedores + irCsll,
    financiamentosLP: 0,
    passivoNaoCirculante: 0,
    capitalSocial: 0,
    lucrosAcumulados: 0,
    patrimonioLiquido: 0,
    passivoPlTotal: 0,
  } as ResultCoreMetrics;
}

const arred = (k: ResultCoreMetrics): ResultCoreMetrics =>
  Object.fromEntries(Object.entries(k).map(([c, v]) => [c, typeof v === "number" ? Math.round(v * 100) / 100 : v])) as ResultCoreMetrics;

// ---------------------------------------------------------------- processamento

/**
 * H1 (nov/2026): equipe de maior participação (em valor) na categoria na
 * semana anterior, com as semanas seguidas em que liderou. Sem semana
 * anterior para a categoria, não há reação.
 */
export function liderDaSemanaAnterior(anterior: EstadoMercado | null, categoriaId: string): LiderCategoria | null {
  const cat = anterior?.categorias?.find((c) => c.categoriaId === categoriaId);
  const equipes = (cat?.ofertas ?? []).filter((o) => o.tipo === "equipe" && o.equipeId && o.preco > 0);
  if (equipes.length === 0) return null;
  const top = equipes.reduce((a, b) => (b.participacaoValor > a.participacaoValor ? b : a));
  const registro = anterior?.lideranca?.[categoriaId];
  const rodadas = registro && registro.equipeId === top.equipeId ? registro.rodadas : 1;
  return { preco: top.preco, qualidade: top.qualidade, comunicacao: top.comunicacao, rodadasSeguidas: rodadas };
}

/**
 * Dez/2026 (item 6.3): o fechamento foi dividido em duas partes, sem mudar
 * nenhuma regra. calcularMercadoCompetitivo só lê o banco e calcula;
 * processarMercadoCompetitivo chama o cálculo e grava. A simulação do
 * professor usa só o cálculo (não grava nada).
 */
export interface OpcoesCalculoMercado {
  /** Simulação: ignora resultados já gravados da rodada (não pula equipes). */
  simulacao?: boolean;
  /** Simulação: usa os custos (dólar/IPCA) gravados no estado da rodada, em vez dos indicadores de hoje. */
  custosFixos?: EstadoMercado["custos"];
  /** Simulação (dez/2026, item 6.3): regras alternativas. Sem valor, vale a regra em produção. */
  regras?: Partial<import("./regrasMotor").RegrasMotor>;
}

/** Mercado por zonas: vendas, frete, lembrança e presença por região de um produto (para o relatório). */
export type ZonasDoProduto = { cobertura: string; frete: number; vendasPorZona: Partial<Record<ZonaId, { unidades: number; receita: number }>>; lembrancaZonas?: Partial<Record<ZonaId, number>>; presencaZonas?: Partial<Record<ZonaId, number>> };

export interface ResultadoFinalEquipe {
  lista: { kpis: ResultCoreMetrics; categoriaId: string; mix: MarketingMix; alinhamento: ReturnType<typeof calculateStrategicAlignment>; alinhamentoNeutro?: boolean; segmentacao?: IdentificacaoSegmento | null; zonas?: ZonasDoProduto }[];
  consolidado: ReturnType<typeof consolidateKpis>;
  comPatrimonio: ReturnType<typeof applyEquityCarryover>;
  melhor: ResultadoFinalEquipe["lista"][number];
  verbaIni: number;
  budgetAfter: number;
}

export interface CalculoMercado {
  setor: NonNullable<ReturnType<typeof setorDaTurma>>;
  novoEstado: EstadoMercado;
  enviaram: Set<string>;
  finais: Map<string, ResultadoFinalEquipe>;
  multDemanda: number;
  multSensibilidade: number;
  saz: { rotulo?: string | null };
  preferencia: string;
  multiplicadorCusto: number;
}

export async function processarMercadoCompetitivo(
  storage: IStorage,
  round: Round,
  classData: Class,
  teams: Team[],
  activeEvents: MarketEvent[],
  bulletin: MarketBulletin | null,
): Promise<void> {
  const setorCheck = setorDaTurma(classData);
  if (!setorCheck || !setorCheck.margemBruta || !setorCheck.verbaMarketingPct || setorCheck.margemLiquida === undefined) {
    throw new Error("Turma sem setor configurado: o motor competitivo precisa do setor para calcular o mercado.");
  }

  teams = await desfazerEncerramentoParcial(storage, round, teams);

  const calc = await calcularMercadoCompetitivo(storage, round, classData, teams, activeEvents, bulletin);
  await gravarMercadoCompetitivo(storage, round, classData, teams, calc);
}

export async function calcularMercadoCompetitivo(
  storage: IStorage,
  round: Round,
  classData: Class,
  teams: Team[],
  activeEvents: MarketEvent[],
  bulletin: MarketBulletin | null,
  opcoes: OpcoesCalculoMercado = {},
): Promise<CalculoMercado> {
  const setor = setorDaTurma(classData);
  if (!setor || !setor.margemBruta || !setor.verbaMarketingPct || setor.margemLiquida === undefined) {
    throw new Error("Turma sem setor configurado: o motor competitivo precisa do setor para calcular o mercado.");
  }

  // Dez/2026: regras da turma (pela data de criação) e, na simulação, a variante.
  const { regrasDaTurma, REGRAS_ATUAIS } = await import("./regrasMotor");
  const regras = { ...regrasDaTurma(classData), ...(opcoes.regras ?? {}) };
  const anterior = await estadoAnterior(classData.id, round.roundNumber);
  const perfis = concorrentesDaTurma(numeroDeConcorrentes(classData), regras.concorrentesPorSetor ? setor.id : null);
  const valorSemanal = valorSemanalCategoria(classData);
  const numeroEmpresas = teams.length + perfis.length;
  const receitaRef = receitaReferencia({ valorSemanal, numeroEmpresas });
  // Pendência 27 (mercado por zonas): o frete passa a ser custo à parte; a
  // despesa administrativa da empresa de referência (cobertura estadual) cai
  // na mesma medida, para a empresa média manter a margem líquida real do setor.
  const zonas = regras.mercadoPorZonas;
  const converterCobertura = zonas && !turmaComMercadoPorZonas(classData);
  // Presença nos pontos de venda: só vale nas zonas que a equipe continua
  // cobrindo (sair de uma zona perde a presença conquistada). Na simulação de
  // turma antiga não há presença gravada: estima-se a presença de quem cobre
  // a zona desde a Rodada 1 (inicial + crescimento a cada rodada).
  const presencaAnterior = (gravada: Partial<Record<ZonaId, number>> | undefined, cobertura: string) => {
    const cobertas = zonasDaCobertura(cobertura);
    const out: Partial<Record<ZonaId, number>> = {};
    for (const z of cobertas) {
      if (z === "fw" || z === "rs") continue;
      const p = gravada?.[z] ?? (converterCobertura ? Math.min(1, PRESENCA_INICIAL + CRESCIMENTO_PRESENCA * (round.roundNumber - 1)) : undefined);
      if (p !== undefined) out[z] = p;
    }
    return out;
  };
  const despesaAdminPct = Math.max(0,
    despesaAdministrativaCalibrada(setor.margemBruta, setor.verbaMarketingPct, setor.margemLiquida)
    - (zonas ? percentualFreteReferencia(setor.id) : 0));
  // H2 (nov/2026): calendário real. Em semana de data comercial, vale o
  // maior efeito entre o boletim e o calendário (sem somar os dois, já que o
  // boletim também passa a considerar a data).
  const { semanaSimulada } = await import("@shared/rodadaSemanal");
  const { sazonalidadeDaSemana, preferenciaDaSemana, fatorPreferencia } = await import("@shared/calendarioMercado");
  const aberturaRodada = round.scheduledStartAt ?? round.startedAt;
  const saz = sazonalidadeDaSemana(aberturaRodada ? semanaSimulada(aberturaRodada)?.inicio : null);
  const preferencia = preferenciaDaSemana(classData.id, round.roundNumber, saz);
  const demandaBoletim = MULT_DEMANDA[bulletin?.demand ?? "estavel"] ?? 1;
  const sensibilidadeBoletim = MULT_SENSIBILIDADE[bulletin?.priceSensitivity ?? "normal"] ?? 1;
  const multDemanda = (saz.rotulo ? Math.max(demandaBoletim, saz.demanda) : demandaBoletim) * calculateEventImpact(activeEvents);
  const multSensibilidade = saz.rotulo ? saz.sensibilidade : sensibilidadeBoletim;
  // H4 (nov/2026): custo do produto acompanha o dólar e a inflação reais.
  // A semana-base é a primeira rodada encerrada com esta regra.
  let custos: EstadoMercado["custos"];
  if ("custosFixos" in opcoes) {
    custos = opcoes.custosFixos;
  } else try {
    const { getIndicadoresAtuais } = await import("./conjuntura");
    const ind = await getIndicadoresAtuais();
    const cambioAtual = Number(ind?.exchangeRateUSD) || 0;
    const ipca12m = Number(ind?.inflationRate) || 0;
    const base = anterior?.custos ?? (cambioAtual > 0 ? { cambioBase: cambioAtual, rodadaBase: round.roundNumber } : undefined);
    if (base) {
      const multiplicador = multiplicadorDeCusto({ setorId: setor.id, cambioBase: base.cambioBase, cambioAtual: cambioAtual || base.cambioBase, ipca12m, semanas: round.roundNumber - base.rodadaBase });
      custos = { cambioBase: base.cambioBase, rodadaBase: base.rodadaBase, cambioAtual: cambioAtual || base.cambioBase, ipca12m, multiplicador };
    }
  } catch (error) {
    console.error("[MOTOR-V3] Indicadores econômicos indisponíveis; custo sem ajuste nesta rodada:", error);
    custos = anterior?.custos ? { ...anterior.custos, multiplicador: anterior.custos.multiplicador ?? 1 } : undefined;
  }
  const multiplicadorCusto = custos?.multiplicador ?? 1;
  const fatorSemana = (d: DecisaoProduto) => fatorPreferencia(d.posicionamento, preferencia) * (d.qualidade === "premium" ? saz.bonusPremium : 1);

  // 1) Decisões enviadas de cada equipe, agrupadas por categoria
  interface ItemEquipe { team: Team; mix: MarketingMix; categoriaId: string; chaveEstado: string; alinhamento: ReturnType<typeof calculateStrategicAlignment>; alinhamentoNeutro?: boolean; segmentacao?: IdentificacaoSegmento | null }
  // E1 (nov/2026): segmentação por produto só nas turmas com consumidor (B2C/híbrida)
  // de setores que têm segmentos definidos (Pet Care: só turmas novas).
  const usaSegmentos = classData.businessType !== "b2b" && setorComSegmentacaoPorProduto(setor.id, classData) && segmentosDaCategoria(setor.id, setor.categories[0]?.id ?? "") !== null;
  const todasAsMidias = usaSegmentos || zonas ? await storage.getAllMidias() : [];
  const nomesDasMidias: Record<string, string> = Object.fromEntries(todasAsMidias.map((m: any) => [m.id, m.nome]));
  const midiasComFormato: Record<string, { nome: string; formato?: string | null }> = Object.fromEntries(todasAsMidias.map((m: any) => [m.id, { nome: m.nome, formato: m.formato }]));
  const porCategoria = new Map<string, ItemEquipe[]>();
  const enviaram = new Set<string>();
  // Out/2026: com análises prontas da rodada, se alguma delas faltar (falha
  // na geração), o alinhamento fica neutro — a equipe não responde por isso.
  const { turmaComAnalisesDaIA } = await import("./analisesDaIA");
  const analisesProntas = await turmaComAnalisesDaIA(storage, round.classId);
  const analisesDasEquipes = analisesProntas && (await (await import("./analisesDaIA")).turmaComAnalisesDasEquipes(storage, round.classId));
  for (const team of teams) {
    if (!opcoes.simulacao && await storage.getResult(team.id, round.id)) continue; // idempotência
    const mixes = (await storage.getMarketingMixesByTeamAndRound(team.id, round.id)).filter((m) => m.submittedAt !== null);
    if (mixes.length === 0) continue;
    enviaram.add(team.id);
    const swot = await storage.getSwotAnalysis(team.id, round.id);
    const porter = await storage.getPorterAnalysis(team.id, round.id);
    const bcg = await storage.getBcgAnalyses(team.id, round.id);
    const pestel = await storage.getPestelAnalysis(team.id, round.id);
    const segmentation = await storage.getMarketSegmentationsByTeamAndRound(team.id, round.id);
    for (const mix of mixes) {
      const produto = mix.productId ? await storage.getProduct(mix.productId) : undefined;
      const categoria = categoriaDoProduto(classData.sector, produto ?? null) ?? setor.categories[0];
      const bcgDoProduto = bcg.find((b) => b.productId && b.productId === mix.productId) ?? bcg[0];
      // Nov/2026 (a partir da R3): o alinhamento lê a segmentação do próprio
      // produto. Sem ela (rodadas antigas), continua valendo a visão geral da
      // equipe, como antes — por isso recalcular R1/R2 dá o mesmo resultado.
      const segDoProduto = mix.productId
        ? segmentation.find((s) => s.segmentType === "b2c" && s.productId === mix.productId)
        : undefined;
      const segParaAlinhamento = segDoProduto
        ? [segDoProduto, ...segmentation.filter((s) => !s.productId && s.segmentType !== "b2c")]
        : segmentation.filter((s) => !s.productId);
      const alinhamento = calculateStrategicAlignment({
        swot: swot ?? null,
        porter: porter ?? null,
        bcg: bcgDoProduto ?? null,
        pestel: pestel ?? null,
        segmentation: segParaAlinhamento,
        businessType: classData.businessType,
        marketingMix: mix,
        // Nov/2026: régua de preço e investimento do mercado (ver strategicAlignment.ts).
        escala: { precoReferencia: categoria.averagePrice, verbaProduto: receitaRef * (setor.verbaMarketingPct / 100) },
        aiAssistanceLevel: round.aiAssistanceLevel ?? 1,
        swotAiPercentage: swot?.aiGeneratedPercentage ?? undefined,
        porterAiPercentage: porter?.aiGeneratedPercentage ?? undefined,
        bcgAiPercentage: bcgDoProduto?.aiGeneratedPercentage ?? undefined,
        pestelAiPercentage: pestel?.aiGeneratedPercentage ?? undefined,
        // Dez/2026 (item 10): com análises das equipes, SWOT e PESTEL são conferidas como texto da equipe.
        analisesProntas: analisesProntas && !analisesDasEquipes,
        ...(regras.pesoPreenchimentoAlinhamento !== REGRAS_ATUAIS.pesoPreenchimentoAlinhamento ? { pesoPreenchimento: regras.pesoPreenchimentoAlinhamento } : {}),
        rivalidadePreco: regras.rivalidadePreco,
        modificadorAlinhamento: regras.modificadorAlinhamento,
        coerenciaSegmentoMix: regras.coerenciaSegmentoMix,
        coberturaPorZonas: regras.mercadoPorZonas && !converterCobertura,
      });
      // Dez/2026 (item 10): nas turmas novas, faltar SWOT/5 Forças/PESTEL é
      // falha da equipe (o alinhamento cobra); só a BCG, do sistema, neutraliza.
      const alinhamentoNeutro = analisesProntas && (analisesDasEquipes ? !bcgDoProduto : (!swot || !porter || !pestel || !bcgDoProduto));
      const lista = porCategoria.get(categoria.id) ?? [];
      const linhaDoProduto = usaSegmentos && mix.productId
        ? segmentation.find((s) => s.segmentType === "b2c" && s.productId === mix.productId)
        : undefined;
      const segmentacao = usaSegmentos ? identificarSegmento(linhaDoProduto ?? null, segmentosDoSetor(setor.id)) : null;
      // Linhas de produtos: a 2ª versão tem lembrança e fidelidade próprias no estado do mercado.
      lista.push({ team, mix, categoriaId: categoria.id, chaveEstado: ehSegundaVersao(produto) ? `${categoria.id}#2` : categoria.id, alinhamento, alinhamentoNeutro, segmentacao });
      porCategoria.set(categoria.id, lista);
    }
  }

  const novoEstado: EstadoMercado = { versao: VERSAO_MOTOR, equipes: {}, concorrentes: {}, categorias: [], lideranca: {}, custos };
  for (const team of teams) {
    const prev = anterior?.equipes?.[team.id];
    novoEstado.equipes[team.id] = {
      // Dez/2026 (pendência 14.5): nas turmas novas, o piso acompanha a
      // quantidade de produtos da rodada (a verba inicial é por produto).
      verbaInicial: regras.verbaPorProdutos === "proporcional"
        ? Math.max(prev?.verbaInicial ?? 0, verbaInicial(receitaRef, setor.verbaMarketingPct, round.productCount ?? 1))
        : prev?.verbaInicial ?? verbaInicial(receitaRef, setor.verbaMarketingPct, round.productCount ?? 1),
      // Quem não enviou decisão perde lembrança de marca (sem comunicação na semana).
      produtos: Object.fromEntries(
        Object.entries(prev?.produtos ?? {}).map(([cat, e]) => [cat, {
          lembranca: e.lembranca * 0.7,
          fidelidade: e.fidelidade * 0.9,
          ...(e.lembrancaZonas ? { lembrancaZonas: Object.fromEntries(Object.entries(e.lembrancaZonas).map(([z, v]) => [z, (v ?? 0) * 0.7])) } : {}),
        }]),
      ),
    };
  }

  // 2) Mercado de cada categoria em que há ofertas de equipes
  const kpisPorEquipe = new Map<string, { kpis: ResultCoreMetrics; categoriaId: string; mix: MarketingMix; alinhamento: ItemEquipe["alinhamento"]; alinhamentoNeutro?: boolean; segmentacao?: IdentificacaoSegmento | null; zonas?: ZonasDoProduto }[]>();
  for (const [categoriaId, itens] of Array.from(porCategoria.entries())) {
    const categoria = setor.categories.find((c) => c.id === categoriaId)!;
    const ctx: ContextoCategoria = {
      setorId: setor.id,
      categoriaId,
      categoriaNome: categoria.name,
      precoReferencia: categoria.averagePrice,
      valorSemanal,
      margemBruta: setor.margemBruta,
      verbaMarketingPct: setor.verbaMarketingPct,
      despesaAdminPct,
      numeroEmpresas,
      multiplicadorDemanda: multDemanda,
      multiplicadorSensibilidade: multSensibilidade,
      multiplicadorCusto,
      segmentos: usaSegmentos ? segmentosDaCategoria(setor.id, categoriaId) ?? undefined : undefined,
      ...(zonas ? { coeficienteCanais: COEFICIENTE_CANAIS[tipoDoProduto(categoriaId)] } : {}),
    };
    const decisoesEquipes = itens.map((i) => decisaoDaEquipe(i.mix, regras.marketplaces, converterCobertura, regras.quatroPs));
    const desgaste = new Map<string, { midias: string[]; semanas: number }>();
    const descontos = new Map<string, number>(itens.map((i) => [`${i.team.id}:${i.mix.id}`, Number(i.mix.descontoPromocional) || 0]));
    const mediaPreco = decisoesEquipes.reduce((s, d) => s + d.preco, 0) / decisoesEquipes.length;
    const mediaComunicacao = decisoesEquipes.reduce((s, d) => s + d.investimentoComunicacao, 0) / decisoesEquipes.length;

    const ofertas: Oferta[] = itens.map((i, idx) => {
      const estadoDaEquipe = anterior?.equipes?.[i.team.id]?.produtos;
      const prev = estadoDaEquipe?.[i.chaveEstado] ?? (i.chaveEstado === categoriaId ? undefined : estadoInicialDaVersao(estadoDaEquipe?.[categoriaId]));
      // H3 (nov/2026): semanas seguidas com a mesma combinação de mídias.
      const midias = Array.isArray(i.mix.promotionMix) ? (i.mix.promotionMix as string[]) : [];
      const semanas = midias.length === 0 ? 0 : mesmaCombinacaoDeMidias(prev?.midias, midias) ? (prev?.semanasMesmasMidias ?? 1) + 1 : 1;
      desgaste.set(`${i.team.id}:${i.mix.id}`, { midias, semanas });
      return {
        id: `${i.team.id}:${i.mix.id}`,
        tipo: "equipe",
        empresa: i.team.companyName || i.team.name,
        equipeId: i.team.id,
        produtoId: i.mix.productId ?? undefined,
        decisao: decisoesEquipes[idx],
        lembrancaAnterior: prev?.lembranca ?? 0.25,
        fidelidadeAnterior: prev?.fidelidade ?? 50,
        eficaciaComunicacao: eficaciaPorRepeticao(semanas),
        ...(regras.quatroPs ? { descontoAnterior: prev?.desconto } : {}),
        // E1: público-alvo do produto e mídias usadas por segmento.
        segmentoAlvo: i.segmentacao?.segmentoId && i.segmentacao.aderencia > 0
          ? { id: i.segmentacao.segmentoId, aderencia: i.segmentacao.aderencia }
          : undefined,
        // Sem investimento em mídias, nenhuma parcela chega às mídias dos segmentos.
        midiasPorSegmento: ctx.segmentos
          ? midiasPorSegmento(orcamentosAtivos(i.mix), nomesDasMidias, segmentosDoSetor(setor.id)) ?? Object.fromEntries(segmentosDoSetor(setor.id).map((s) => [s.id, 0]))
          : undefined,
        ...(zonas ? {
          investimentoPorAbrangencia: investimentoPorAbrangencia(orcamentosAtivos(i.mix), midiasComFormato),
          lembrancaZonas: prev?.lembrancaZonas,
          presencaZonas: presencaAnterior(prev?.presencaZonas, decisoesEquipes[idx].cobertura),
        } : {}),
      };
    });
    const estadoConc = anterior?.concorrentes?.[categoriaId] ?? {};
    const lider = liderDaSemanaAnterior(anterior, categoriaId);
    for (const p of perfis) {
      // Mercado por zonas: o perfil "regional" dos concorrentes é o RS (estadual);
      // a comunicação deles acompanha o tamanho da área que cobrem.
      const coberturaConc = zonas ? coberturaNosNiveisNovos(p.cobertura) : p.cobertura;
      const valorDaArea = zonas
        ? (valorSemanal / PARTICIPACAO_RS) * zonasDaCobertura(coberturaConc).reduce((s, z) => s + parcelaDaZona(z), 0)
        : valorSemanal;
      const d = { ...decisaoConcorrente(p, categoria.averagePrice, valorDaArea, estadoConc[p.id], mediaPreco, mediaComunicacao, lider), cobertura: coberturaConc };
      ofertas.push({
        id: `conc:${p.id}`,
        tipo: "concorrente",
        empresa: p.nome,
        decisao: d,
        lembrancaAnterior: estadoConc[p.id]?.lembranca ?? p.lembrancaInicial,
        fidelidadeAnterior: estadoConc[p.id]?.fidelidade ?? p.fidelidadeInicial,
        segmentoAlvo: ctx.segmentos ? (ALVO_DOS_CONCORRENTES_POR_SETOR[setor.id] ?? ALVO_DOS_CONCORRENTES)[p.id] : undefined,
        ...(zonas ? { lembrancaZonas: estadoConc[p.id]?.lembrancaZonas } : {}),
      });
    }

    // Alinhamento estratégico entra como multiplicador da atratividade (via
    // demanda da oferta): aplicamos sobre a lembrança usada no cálculo para
    // não alterar a estrutura do núcleo puro.
    const ajustadas = ofertas.map((o, idx) => {
      // H2: preferência do consumidor e Natal valem para equipes e concorrentes.
      if (o.tipo !== "equipe") return { ...o, fatorAlinhamento: fatorSemana(o.decisao) };
      const mod = itens[idx].alinhamentoNeutro ? 0 : itens[idx].alinhamento.kpiModifiers.revenueModifier ?? 0;
      return { ...o, decisao: { ...o.decisao }, fatorAlinhamento: Math.max(0.5, 1 + mod) * fatorSemana(o.decisao) };
    });
    const resultado = calcularCategoriaComAlinhamento(ctx, ajustadas, zonas);

    novoEstado.concorrentes[categoriaId] = {};
    for (const o of resultado.ofertas) {
      if (o.tipo === "concorrente") {
        const id = o.id.replace("conc:", "");
        novoEstado.concorrentes[categoriaId][id] = { preco: o.preco, comunicacao: o.comunicacao, lembranca: o.lembranca, fidelidade: o.fidelidade, ...(o.lembrancaZonas ? { lembrancaZonas: o.lembrancaZonas } : {}) };
      } else if (o.equipeId) {
        const dg = desgaste.get(o.id);
        const item = itens.find((i) => `${i.team.id}:${i.mix.id}` === o.id)!;
        novoEstado.equipes[o.equipeId].produtos[item.chaveEstado] = { lembranca: o.lembranca, fidelidade: o.fidelidade, midias: dg?.midias ?? [], semanasMesmasMidias: dg?.semanas ?? 0, ...(regras.quatroPs && descontos.get(o.id) ? { desconto: descontos.get(o.id) } : {}), ...(o.lembrancaZonas ? { lembrancaZonas: o.lembrancaZonas } : {}), ...(o.presencaZonas ? { presencaZonas: o.presencaZonas } : {}) };
        const lista = kpisPorEquipe.get(o.equipeId) ?? [];
        lista.push({
          kpis: kpisDaOferta(o, resultado, regras.clv, regras.npsDoMercado ? setor.id : null), categoriaId, mix: item.mix, alinhamento: item.alinhamento, alinhamentoNeutro: item.alinhamentoNeutro, segmentacao: item.segmentacao,
          ...(o.vendasPorZona ? { zonas: { cobertura: item.mix.distributionCoverage ?? "estadual", frete: o.frete ?? 0, vendasPorZona: o.vendasPorZona, lembrancaZonas: o.lembrancaZonas, presencaZonas: o.presencaZonas } } : {}),
        });
        kpisPorEquipe.set(o.equipeId, lista);
      }
    }
    // H1 (nov/2026): registra a equipe líder desta semana na categoria.
    const ofertasEquipes = resultado.ofertas.filter((o) => o.tipo === "equipe" && o.equipeId);
    if (ofertasEquipes.length > 0) {
      // Com duas versões, vale a soma das participações da equipe na categoria.
      const somaDaEquipe = (x: (typeof ofertasEquipes)[number]) => ofertasEquipes.reduce((s, o) => (o.equipeId === x.equipeId ? s + o.participacaoValor : s), 0);
      const liderAgora = ofertasEquipes.reduce((a, b) => (somaDaEquipe(b) > somaDaEquipe(a) ? b : a));
      const antes = anterior?.lideranca?.[categoriaId];
      novoEstado.lideranca![categoriaId] = {
        equipeId: liderAgora.equipeId!,
        rodadas: antes && antes.equipeId === liderAgora.equipeId ? antes.rodadas + 1 : 1,
      };
    }
    novoEstado.categorias.push({
      categoriaId,
      categoriaNome: categoria.name,
      precoReferencia: categoria.averagePrice,
      demandaUnidades: resultado.demandaUnidades,
      receitaTotal: resultado.receitaTotal,
      precoMedioPraticado: resultado.precoMedioPraticado,
      ofertas: resultado.ofertas.map((o, idx) => {
        const d = ajustadas[idx].decisao;
        return {
          empresa: o.empresa,
          tipo: o.tipo,
          equipeId: o.equipeId,
          perfil: o.tipo === "concorrente" ? perfis.find((p) => `conc:${p.id}` === o.id)?.perfil : undefined,
          preco: o.preco,
          unidades: o.unidades,
          participacaoValor: Math.round(o.participacaoValor * 100) / 100,
          participacaoUnidades: Math.round(o.participacaoUnidades * 100) / 100,
          lembranca: Math.round(o.lembranca * 1000) / 1000,
          satisfacao: Math.round(o.satisfacao * 10) / 10,
          qualidade: d.qualidade,
          recursos: d.recursos,
          produtoId: o.produtoId,
          ...(itens.some((i) => `${i.team.id}:${i.mix.id}` === o.id && i.chaveEstado !== categoriaId) ? { versao: 2 } : {}),
          cobertura: d.cobertura,
          canais: d.canais,
          comunicacao: Math.round(o.comunicacao),
        };
      }),
    });
  }

  // Valores finais de cada equipe que enviou decisão (cálculo, sem gravar)
  const finais = new Map<string, ResultadoFinalEquipe>();
  // Dez/2026 (item 11.1, turmas novas): aportes de verba aceitos (parcelas e juros).
  const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
  const aportesTurma = turmaComRegrasDez2026(classData)
    ? await (await import("./aporteVerba")).aportesDaTurma(classData.id).catch(() => [])
    : [];
  const modAporte = aportesTurma.length > 0 ? await import("./aporteVerba") : null;
  for (const team of teams) {
    const lista = kpisPorEquipe.get(team.id);
    if (!lista || lista.length === 0) continue;
    const kpisDaEquipe = comParticipacaoDaLinha(lista);
    const efeitoAporte = modAporte ? modAporte.efeitoDosAportes(aportesTurma.filter((a) => a.teamId === team.id), round.roundNumber) : null;
    const consolidado = efeitoAporte
      ? modAporte!.aplicarAportesNoResultado(consolidateKpis(kpisDaEquipe), efeitoAporte, ALIQUOTA_IR_CSLL)
      : consolidateKpis(kpisDaEquipe);
    const previousResult = await storage.getPreviousRoundResult(team.id, round.id);
    const comPatrimonio = applyEquityCarryover(consolidado, team.initialBudget * 0.5, previousResult?.lucrosAcumulados ?? 0);
    const melhor = lista.reduce((a, b) => (b.kpis.revenue > a.kpis.revenue ? b : a));
    const verbaIni = novoEstado.equipes[team.id].verbaInicial;
    // Parcela do aporte: descontada da verba da próxima rodada (sem ficar negativa).
    const budgetAfter = Math.max(0, proximaVerba(consolidado.revenue, setor.verbaMarketingPct, verbaIni) - Math.round(efeitoAporte?.parcela ?? 0));
    finais.set(team.id, { lista, consolidado, comPatrimonio, melhor, verbaIni, budgetAfter });
  }

  return { setor, novoEstado, enviaram, finais, multDemanda, multSensibilidade, saz, preferencia, multiplicadorCusto };
}

async function gravarMercadoCompetitivo(
  storage: IStorage,
  round: Round,
  classData: Class,
  teams: Team[],
  calc: CalculoMercado,
): Promise<void> {
  const { setor, novoEstado, enviaram, finais, multDemanda, multSensibilidade, saz, preferencia, multiplicadorCusto } = calc;
  // 3) Grava o resultado de cada equipe que enviou decisão
  for (const team of teams) {
    const fin = finais.get(team.id);
    if (!fin) continue;
    const { lista, consolidado, comPatrimonio, melhor, verbaIni, budgetAfter } = fin;
    for (const item of lista) {
      await storage.createProductResult({
        teamId: team.id,
        roundId: round.id,
        productId: item.mix.productId ?? "default",
        ...arred(item.kpis),
        // CLV não calculado (null) é gravado como 0: a coluna não aceita vazio.
        ltv: arred(item.kpis).ltv ?? 0,
        budgetBefore: team.budget,
        profitImpact: item.kpis.profit,
        budgetAfter: team.budget,
        // Análise da rodada indisponível (falha na geração): sem nota de
        // alinhamento — o peso dela é redistribuído na nota da rodada.
        alignmentScore: item.alinhamentoNeutro ? null : item.alinhamento.overallScore,
        alignmentIssues: item.alinhamentoNeutro ? [] : item.alinhamento.penalties.map((p) => p.description),
      } as any);
    }
    await storage.createResult({
      teamId: team.id,
      roundId: round.id,
      ...arred(comPatrimonio),
      budgetBefore: team.budget,
      profitImpact: Math.round(consolidado.profit * 100) / 100,
      budgetAfter,
      alignmentScore: melhor.alinhamentoNeutro ? null : melhor.alinhamento.overallScore,
      alignmentIssues: melhor.alinhamentoNeutro ? [] : melhor.alinhamento.penalties.map((p) => p.description),
      simulationBreakdown: {
        motor: VERSAO_MOTOR,
        praca: "Rio Grande do Sul",
        verbaInicial: verbaIni,
        proximaVerba: budgetAfter,
        produtos: lista.map((l) => ({
          productId: l.mix.productId,
          receita: l.kpis.revenue,
          lucro: l.kpis.profit,
          // CPV do produto (com o fator de escala do mercado por regiões), para os relatórios.
          cpv: Math.round(l.kpis.cpv * 100) / 100,
          ...(l.zonas ? { zonas: l.zonas } : {}),
          // E1 (nov/2026): público identificado na segmentação do produto.
          ...(l.segmentacao ? {
            segmentacao: {
              segmentoId: l.segmentacao.segmentoId,
              segmento: segmentosDoSetor(setor.id).find((s) => s.id === l.segmentacao!.segmentoId)?.nome ?? null,
              aderencia: l.segmentacao.aderencia,
              contradicoes: l.segmentacao.contradicoes,
              topicosPorCriterio: l.segmentacao.topicosPorCriterio,
            },
          } : {}),
        })),
        multiplicadorDemanda: multDemanda,
        multiplicadorSensibilidade: multSensibilidade,
        // Nov/2026 (H2 e H4): registro do que pesou na semana.
        dataComercial: saz.rotulo,
        preferenciaConsumidor: preferencia,
        multiplicadorCusto,
      },
      competitorResponse: null,
      eventImpacts: null,
      engineVersion: VERSAO_MOTOR,
    } as any);
    await storage.updateTeam(team.id, { budget: budgetAfter });
    console.log(`[MOTOR-V3] Equipe ${team.id}: receita ${Math.round(consolidado.revenue)}, lucro ${Math.round(consolidado.profit)}, próxima verba ${budgetAfter}`);
  }

  // Equipes que não enviaram: próxima verba = a mesma (não houve receita) ou o piso
  for (const team of teams) {
    if (enviaram.has(team.id)) continue;
    const verbaIni = novoEstado.equipes[team.id].verbaInicial;
    const piso = proximaVerba(0, setor.verbaMarketingPct!, verbaIni); // verificado em calcularMercadoCompetitivo
    // Dez/2026 (item 11.1): a parcela do aporte vence mesmo sem decisão enviada.
    const ap = await import("./aporteVerba");
    const parcela = Math.round(ap.efeitoDosAportes((await ap.aportesDaEquipe(team.id).catch(() => [])), round.roundNumber).parcela);
    if (parcela > 0) await storage.updateTeam(team.id, { budget: Math.max(0, Math.min(team.budget, piso) - parcela) });
    else if (team.budget > piso) await storage.updateTeam(team.id, { budget: piso });
  }

  await salvarEstado(round, novoEstado);
  console.log(`[MOTOR-V3] Rodada ${round.roundNumber} da turma ${classData.id}: ${novoEstado.categorias.length} categoria(s), ${finais.size} equipe(s) com resultado`);
}

/**
 * Linhas de produtos: a 2ª versão começa com a lembrança e a fidelidade que a
 * marca teria depois de uma semana sem comunicação (mesmas taxas aplicadas a
 * quem não envia decisão), nunca abaixo das de um produto novo. A presença nos
 * pontos de venda começa do zero. Kotler e Keller (2019, p. 352 e 356) [Lida]:
 * a extensão aproveita o que o público já sabe da marca; o quanto é parâmetro
 * do simulador [Sem literatura].
 */
function estadoInicialDaVersao(origem: EstadoMercado["equipes"][string]["produtos"][string] | undefined) {
  if (!origem) return undefined;
  return {
    lembranca: Math.max(0.25, origem.lembranca * 0.7),
    fidelidade: Math.max(50, origem.fidelidade * 0.9),
    ...(origem.lembrancaZonas ? { lembrancaZonas: Object.fromEntries(Object.entries(origem.lembrancaZonas).map(([z, v]) => [z, Math.max(z === "sul" || z === "br" ? LEMBRANCA_ZONA_NOVA : 0.25, (v ?? 0) * 0.7)])) } : {}),
  } as EstadoMercado["equipes"][string]["produtos"][string];
}

/**
 * Duas versões disputam a mesma categoria: na média da equipe, a participação
 * de cada uma entra como a soma das duas. Sem 2ª versão, nada muda.
 */
function comParticipacaoDaLinha(lista: { kpis: ResultCoreMetrics; categoriaId: string }[]): ResultCoreMetrics[] {
  return lista.map((l) => {
    const daCategoria = lista.filter((x) => x.categoriaId === l.categoriaId);
    return daCategoria.length < 2 ? l.kpis : { ...l.kpis, marketShare: daCategoria.reduce((s, x) => s + (Number(x.kpis.marketShare) || 0), 0) };
  });
}

/** Aplica o fator de alinhamento como multiplicador direto da atratividade. */
function calcularCategoriaComAlinhamento(ctx: ContextoCategoria, ofertas: (Oferta & { fatorAlinhamento?: number })[], porZonas = false): ResultadoCategoria {
  // O fator entra como "lembrança efetiva": atratividade ∝ lembrança^0,6,
  // então lembrança × fator^(1/0,6) equivale a multiplicar a atratividade
  // por "fator". A lembrança gravada para a próxima rodada é a real.
  const fatores = ofertas.map((o) => o.fatorAlinhamento ?? 1);
  const resultado = (porZonas ? calcularCategoriaPorZonas : calcularCategoria)(
    ctx,
    ofertas.map((o, i) => ({ ...o, lembrancaAnterior: o.lembrancaAnterior })),
    fatores,
  );
  return resultado;
}

/**
 * Custo estimado de uma decisão, usado na validação de orçamento das telas
 * de decisão. No motor competitivo a verba cobre o que a equipe de fato
 * gasta: mídias escolhidas + distribuição. Fora dele (rodada de teste, motor
 * V1), mantém a estimativa antiga (calculateMarketingSpend).
 */
export async function custoEstimadoDaDecisao(
  storage: IStorage,
  team: Pick<Team, "classId">,
  mix: MarketingMix,
  classData: Class | undefined,
  custoAntigo: () => number,
): Promise<number> {
  if (!classData) return custoAntigo();
  const round = await storage.getCurrentRound(team.classId);
  if (!round || !setorDaTurma(classData)?.verbaMarketingPct || !(await rodadaNoMotorCompetitivo(storage, round))) return custoAntigo();
  const teams = await storage.getTeamsByClass(team.classId);
  const { regrasDaTurma } = await import("./regrasMotor");
  return custoDecisaoCompetitiva(mix, receitaReferenciaDaTurma(classData, teams.length), regrasDaTurma(classData).mercadoPorZonas);
}

/**
 * Parâmetros de custo exibidos na tela de decisões (somente leitura).
 * Fora do motor competitivo, `ativo` é false e a tela segue como antes.
 */
export async function parametrosDeCustoDaEquipe(
  storage: IStorage,
  team: Pick<Team, "id" | "classId">,
): Promise<{
  ativo: boolean; receitaReferencia: number; custoCobertura: Record<string, number>; custoPorCanal: number; custoPorTipoDeCanal?: Record<string, number>;
  mercadoPorZonas?: boolean; regioesPorCobertura?: Record<string, number>; coberturaMaximaPorProduto?: Record<string, string>; coberturaMaximaPadrao?: string;
}> {
  const inativo = { ativo: false, receitaReferencia: 0, custoCobertura: {}, custoPorCanal: 0 };
  const classData = await storage.getClass(team.classId);
  if (!classData) return inativo;
  const round = await storage.getCurrentRound(team.classId);
  if (!round || !setorDaTurma(classData)?.verbaMarketingPct || !(await rodadaNoMotorCompetitivo(storage, round))) return inativo;
  const teams = await storage.getTeamsByClass(team.classId);
  const base = {
    ativo: true,
    receitaReferencia: receitaReferenciaDaTurma(classData, teams.length),
    custoCobertura: { ...CUSTO_COBERTURA },
    custoPorCanal: CUSTO_POR_CANAL,
    custoPorTipoDeCanal: { ...CUSTO_POR_TIPO_DE_CANAL },
  };
  const { regrasDaTurma } = await import("./regrasMotor");
  if (!regrasDaTurma(classData).mercadoPorZonas) return base;
  // Pendência 27: três níveis (estadual, regional, nacional), sem custo fixo de
  // cobertura; canais × regiões atendidas; avanço de um nível por rodada
  // (mesma regra de erroDeCoberturaNoEnvio; rodada de treino é livre).
  const coberturaMaximaPorProduto: Record<string, string> = {};
  let coberturaMaximaPadrao = "estadual";
  if (round.isPractice) {
    coberturaMaximaPadrao = "nacional";
  } else {
    const rodadas = await storage.getRoundsByClass(team.classId);
    const anterior = rodadas.find((r) => !r.isPractice && r.roundNumber === round.roundNumber - 1);
    if (anterior) {
      for (const m of await storage.getMarketingMixesByTeamAndRound(team.id, anterior.id)) {
        if (m.submittedAt && m.productId) coberturaMaximaPorProduto[m.productId] = coberturaMaximaPermitida(m.distributionCoverage);
      }
    }
  }
  return {
    ...base,
    custoCobertura: Object.fromEntries(COBERTURAS_ZONAS.map((c) => [c, 0])),
    mercadoPorZonas: true,
    regioesPorCobertura: Object.fromEntries(COBERTURAS_ZONAS.map((c) => [c, regioesAtendidas(c)])),
    coberturaMaximaPorProduto,
    coberturaMaximaPadrao,
  };
}
