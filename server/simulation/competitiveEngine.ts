import { type DecisaoQuatroPs, anosExtrasDeGarantia, CUSTO_GARANTIA_POR_ANO, CUSTO_PARCELAMENTO, descontoDe, entregaExpressa, fatorPosPromocao, fatorQuatroPs, FRETE_EXPRESSO, parteOnline, precoPago, precoParaDemanda } from "@shared/quatroPs";
import type { SegmentoConsumidor } from "@shared/segmentacao";
import { alcanceMarketplaces, tarifasMarketplaces } from "@shared/marketplaces";
import {
  ZONAS, ZONAS_DA_ABRANGENCIA, parcelaDaZona, zonasDaCobertura, percentualFrete, fatorEscala, regioesAtendidas,
  PRESENCA_INICIAL, proximaPresenca,
  type ZonaId, type AbrangenciaMidia,
} from "@shared/zonasMercado";

/**
 * Motor de mercado competitivo do Simula+ (v3, out/2026).
 *
 * Pedido do professor: as equipes são concorrentes de verdade num mesmo
 * mercado, a receita nasce do mercado (e não do orçamento), o preço é
 * comparado ao preço médio real do setor e os números ficam o mais
 * próximos possível da realidade. Regras aprovadas:
 *
 * 1. Praça: Rio Grande do Sul — mercado nacional real do setor × 5,26%
 *    (participação do RS na população, IBGE 2025). Coerente com o catálogo
 *    de mídias, que usa preços do RS.
 * 2. Disputam o mercado as equipes e os concorrentes simulados da turma
 *    (nomes fictícios, perfis definidos). As fatias somam 100%.
 * 3. Verba de marketing pelo método da porcentagem sobre as vendas
 *    (KOTLER; KELLER): inicial = % do setor × receita de referência;
 *    seguintes = % × receita obtida, com piso de 30% da inicial.
 * 4. Custos calibrados pela realidade: custo do produto pela margem bruta
 *    real do setor (Damodaran); despesas administrativas calibradas para
 *    que a empresa "média" tenha a margem líquida real do setor.
 * 5. Concorrentes simulados começam com marca conhecida; equipes, com marca
 *    nova, construída ao longo das rodadas (memória de marca — adstock).
 *
 * Participação de mercado pelo modelo de atratividade (attraction model,
 * COOPER; NAKANISHI, 1988): fatia_i = A_i / Σ A_j. A demanda total da
 * categoria parte do tamanho real do mercado e reage ao nível de preço,
 * à sazonalidade/boletim e aos eventos da semana.
 *
 * Os números marcados como PARÂMETRO DO MODELO são hipóteses do simulador
 * (inspiradas na literatura), não estatísticas oficiais — o manual deixa
 * essa distinção explícita.
 *
 * Este arquivo é puro (sem banco): recebe tudo pronto e devolve tudo
 * calculado, para poder ser testado com equipes fictícias.
 */

// ---------------------------------------------------------------- constantes

/** Participação do RS na população brasileira (IBGE 2025: 11.233.263 / 213,4 mi). */
export const PARTICIPACAO_RS = 11_233_263 / 213_400_000;
export const SEMANAS_NO_ANO = 52;
/** Piso da verba: 30% da verba inicial (aprovado pelo professor, out/2026). */
export const PISO_VERBA = 0.3;
/** PARÂMETRO DO MODELO: tributos sobre vendas, alíquota simplificada. */
export const ALIQUOTA_TRIBUTOS_VENDA = 0.12;
/** IRPJ + CSLL (lucro real): 34% sobre o lucro antes do IR, quando positivo. */
export const ALIQUOTA_IR_CSLL = 0.34;

/** PARÂMETRO DO MODELO: elasticidade-preço da escolha entre marcas, por setor. */
export const ELASTICIDADE_SETOR: Record<string, number> = {
  eletronicos: 1.8,
  saude: 0.8,
  pets: 1.1,
};

/** PARÂMETRO DO MODELO: valor percebido por nível de qualidade e de recursos. */
const VALOR_QUALIDADE: Record<string, number> = { basico: 0.85, medio: 1.0, premium: 1.3 };
const VALOR_RECURSOS: Record<string, number> = { basico: 0.96, intermediario: 1.0, completo: 1.08 };
/** PARÂMETRO DO MODELO: custo relativo por nível de qualidade e de recursos. */
const CUSTO_QUALIDADE: Record<string, number> = { basico: 0.82, medio: 1.0, premium: 1.2 };
const CUSTO_RECURSOS: Record<string, number> = { basico: 0.94, intermediario: 1.0, completo: 1.08 };
/** PARÂMETRO DO MODELO: alcance da cobertura dentro da praça (RS). */
const ALCANCE_COBERTURA: Record<string, number> = { local: 0.55, regional: 0.85, nacional: 1.0, internacional: 1.0 };
/** PARÂMETRO DO MODELO: custo semanal de distribuição, em % da receita de referência. */
export const CUSTO_COBERTURA: Record<string, number> = { local: 0.005, regional: 0.01, nacional: 0.015, internacional: 0.02 };
export const CUSTO_POR_CANAL = 0.005;
/**
 * PARÂMETRO DO MODELO (grupo D, nov/2026): custo semanal de cada canal, em % da
 * receita de referência. A média fica perto do valor único anterior (0,5%).
 * As fontes sustentam apenas a ORDEM entre os canais, não o nível absoluto:
 * - atacado: um contrato alcança muitos pontos de venda (ABAD/NielsenIQ, 2026:
 *   o atacado abastece 68% das compras do pequeno varejo). Sem dado de margem;
 * - ecommerce: sem intermediário, mas com plataforma, pagamento e frete;
 * - marketplace: comissão de 11% a 18% (Mercado Livre) e 10% a 15% (Amazon);
 * - franquias: estrutura e apoio à rede;
 * - varejo: margem bruta de 30,6% no Magazine Luiza (1T25);
 * - direto: revendedor fica com cerca de 30% (percentual mais frequente das marcas).
 * Canal desconhecido ou nenhum canal: CUSTO_POR_CANAL (mínimo de um canal).
 */
export const CUSTO_POR_TIPO_DE_CANAL: Record<string, number> = {
  atacado: 0.003,
  ecommerce: 0.004,
  marketplace: 0.005,
  franquias: 0.006,
  varejo: 0.007,
  direto: 0.007,
};

/** PARÂMETRO DO MODELO: memória de marca (adstock semanal) e resposta à comunicação. */
const RETENCAO_LEMBRANCA = 0.7;
const ESCALA_COMUNICACAO = 0.01; // investir ~1% do valor semanal da categoria gera ~63% de lembrança potencial
const LEMBRANCA_INICIAL_EQUIPE = 0.25;
const RETENCAO_FIDELIDADE = 0.7;

// ---------------------------------------------------------------- tipos

export interface DecisaoProduto {
  qualidade: string;          // basico | medio | premium
  recursos: string;           // basico | intermediario | completo
  posicionamento: string;     // qualidade | preco | inovacao
  estrategiaPreco: string;    // penetracao | competitivo | skimming | valor
  preco: number;
  canais: string[];
  cobertura: string;          // local | regional | nacional | internacional
  investimentoComunicacao: number; // R$ na semana (soma das mídias)
  /**
   * Dez/2026 (pendência 14b, turmas novas): marketplaces escolhidos no canal
   * "Marketplaces" (shared/marketplaces.ts). Ausente = regra anterior: o canal
   * alcança todo o público de marketplaces e não há comissão por venda.
   */
  marketplaces?: string[];
  /** Pendência 1 (turmas novas): garantia, parcelamento, entrega e desconto da semana (shared/quatroPs.ts). */
  quatroPs?: DecisaoQuatroPs;
}

/** Peso do canal no segmento; com marketplaces escolhidos, o canal alcança só a audiência deles. */
function pesoDoCanal(d: DecisaoProduto, seg: SegmentoConsumidor, c: string): number {
  const w = seg.canais[c] ?? 0;
  return c === "marketplace" && d.marketplaces ? w * alcanceMarketplaces(d.marketplaces) : w;
}

export interface Oferta {
  id: string;                 // equipe:produto ou concorrente:id
  tipo: "equipe" | "concorrente";
  empresa: string;            // nome exibido
  equipeId?: string;
  produtoId?: string;
  decisao: DecisaoProduto;
  lembrancaAnterior: number;  // 0..1
  fidelidadeAnterior: number; // 0..100
  /**
   * H3 (nov/2026): eficácia da comunicação (1 = normal). Cai quando a equipe
   * repete a mesma combinação de mídias semana após semana. Afeta só a
   * lembrança gerada; o custo das mídias continua o valor investido.
   */
  eficaciaComunicacao?: number;
  /** E1 (nov/2026): segmento que a oferta mira e a aderência da segmentação (0..1). */
  segmentoAlvo?: { id: string; aderencia: number };
  /** E1: parcela da verba de mídias nas mídias preferidas de cada segmento (0..1). */
  midiasPorSegmento?: Record<string, number>;
  /**
   * Pendência 27 (mercado por zonas): lembrança já calculada para a zona; o
   * núcleo usa este valor em vez de recalcular pela comunicação.
   */
  lembrancaFixa?: number;
  /** Pendência 1: desconto temporário da semana anterior, em % (compra adiantada). */
  descontoAnterior?: number;
  /** Mercado por zonas: lembrança de cada zona na semana anterior. */
  lembrancaZonas?: Partial<Record<ZonaId, number>>;
  /** Mercado por zonas: investimento em mídias por abrangência (R$). Ausente = tudo digital. */
  investimentoPorAbrangencia?: Record<AbrangenciaMidia, number>;
  /**
   * Mercado por zonas: presença nos pontos de venda de cada zona nesta
   * semana (0..1). Zona ausente: equipe no RS = 1; equipe fora do RS =
   * PRESENCA_INICIAL; concorrente simulado = 1 (já estabelecido).
   */
  presencaZonas?: Partial<Record<ZonaId, number>>;
}

/**
 * H3 (nov/2026, PARÂMETRO DO MODELO): desgaste publicitário (advertising
 * wear-out; CALDER; STERNTHAL, 1980; PECHMANN; STEWART, 1988). Cada semana
 * seguida com a mesma combinação de mídias tira 15% da eficácia, até o
 * mínimo de 55%. Trocar a combinação (ou pausar a comunicação) recomeça.
 */
export const DESGASTE_POR_REPETICAO = 0.15;
export const EFICACIA_MINIMA = 0.55;
export function eficaciaPorRepeticao(semanasSeguidas: number): number {
  return Math.max(EFICACIA_MINIMA, 1 - DESGASTE_POR_REPETICAO * Math.max(0, semanasSeguidas - 1));
}

/** H3: duas combinações contam como "a mesma" quando compartilham ao menos 75% das mídias (índice de Jaccard). */
export function mesmaCombinacaoDeMidias(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a?.length || !b?.length) return false;
  const sa = new Set(a), sb = new Set(b);
  const inter = Array.from(sa).filter((x) => sb.has(x)).length;
  const uniao = new Set([...a, ...b]).size;
  return uniao > 0 && inter / uniao >= 0.75;
}

export interface ContextoCategoria {
  setorId: string;
  categoriaId: string;
  categoriaNome: string;
  precoReferencia: number;
  /** Valor semanal da categoria na praça, ao preço de referência (R$). */
  valorSemanal: number;
  margemBruta: number;        // %
  verbaMarketingPct: number;  // %
  despesaAdminPct: number;    // % da receita de referência por empresa
  numeroEmpresas: number;     // equipes + concorrentes (para a receita de referência)
  multiplicadorDemanda: number;   // sazonalidade, boletim e eventos
  multiplicadorSensibilidade: number; // boletim: sensibilidade a preço
  /** H4 (nov/2026): custo do produto conforme dólar e inflação reais (1 = custo da semana-base). */
  multiplicadorCusto?: number;
  /**
   * E1 (nov/2026): segmentos de consumidores da categoria (peso 0..1). Sem
   * segmentos, a categoria tem um único consumidor médio, como antes.
   */
  segmentos?: { segmento: SegmentoConsumidor; peso: number }[];
  /**
   * Pendência 27 (mercado por zonas, turmas novas): dentro da zona a oferta
   * está coberta (sem o fator de alcance da cobertura) e o alcance dos canais
   * usa o coeficiente do tipo de produto.
   */
  coberturaPorZonas?: boolean;
  coeficienteCanais?: number;
}

/**
 * E1 (nov/2026, PARÂMETROS DO MODELO): resposta de cada segmento à oferta.
 * - BONUS_ALVO: vantagem no segmento que a equipe mirou, proporcional à
 *   aderência da segmentação (0..1);
 * - PERDA_FORA_DO_ALVO: quem mira um público perde um pouco de apelo nos outros;
 * - canais e mídias: quanto a oferta está onde o segmento compra e se informa.
 */
const BONUS_ALVO = 0.45;
const PERDA_FORA_DO_ALVO = 0.1;
function limitarFator(x: number, min: number, max: number) { return Math.min(max, Math.max(min, Number.isFinite(x) ? x : 1)); }

function fatorDoSegmento(o: Oferta, seg: SegmentoConsumidor, precoEfetivoRelativo: number, elasticidade: number): number {
  // Preço: o segmento reage mais (ou menos) ao preço do que a média do setor.
  const preco = limitarFator(Math.pow(Math.max(0.05, precoEfetivoRelativo), -elasticidade * (seg.sensibilidadePreco - 1)), 0.4, 2.5);
  const qualidade = seg.preferenciaQualidade[o.decisao.qualidade] ?? 1;
  const presenca = o.decisao.canais.reduce((s, c) => s + pesoDoCanal(o.decisao, seg, c), 0);
  const canais = 0.6 + 0.8 * Math.min(1, presenca);
  const parteMidias = o.midiasPorSegmento?.[seg.id];
  const midias = parteMidias === undefined ? 1 : 0.85 + 0.3 * parteMidias;
  const alvo = o.segmentoAlvo
    ? o.segmentoAlvo.id === seg.id
      ? 1 + BONUS_ALVO * o.segmentoAlvo.aderencia
      : 1 - PERDA_FORA_DO_ALVO * o.segmentoAlvo.aderencia
    : 1;
  return preco * qualidade * canais * midias * alvo;
}

/**
 * H4 (nov/2026, PARÂMETRO DO MODELO): repasse do câmbio ao custo do produto,
 * por setor (parcela do custo atrelada ao dólar). Eletrônicos dependem de
 * componentes importados; os demais setores usam o valor padrão.
 */
export const REPASSE_CAMBIAL: Record<string, number> = { eletronicos: 0.6 };
export const REPASSE_CAMBIAL_PADRAO = 0.25;

/**
 * H4: multiplicador do custo do produto em relação à semana-base do jogo.
 * Dólar (PTAX, Banco Central) com repasse do setor e inflação (IPCA em 12
 * meses, IBGE) proporcional às semanas decorridas.
 */
export function multiplicadorDeCusto(params: { setorId: string; cambioBase: number; cambioAtual: number; ipca12m: number; semanas: number }): number {
  const repasse = REPASSE_CAMBIAL[params.setorId] ?? REPASSE_CAMBIAL_PADRAO;
  const cambio = params.cambioBase > 0 && params.cambioAtual > 0 ? 1 + repasse * (params.cambioAtual / params.cambioBase - 1) : 1;
  const inflacao = Math.pow(1 + Math.max(-0.5, params.ipca12m / 100), Math.max(0, params.semanas) / SEMANAS_NO_ANO);
  const m = cambio * inflacao;
  return Number.isFinite(m) && m > 0 ? limitar(m, 0.7, 1.5) : 1;
}

export interface ResultadoOferta {
  /** Pendência 1 (shared/quatroPs.ts): só nas turmas novas. */
  custoGarantia?: number;
  custoParcelamento?: number;
  descontoConcedido?: number;
  id: string;
  tipo: "equipe" | "concorrente";
  empresa: string;
  equipeId?: string;
  produtoId?: string;
  categoriaId: string;
  preco: number;
  unidades: number;
  receitaBruta: number;
  participacaoValor: number;    // % da receita da categoria
  participacaoUnidades: number; // % das unidades da categoria
  lembranca: number;            // 0..1 (lembrança de marca após a semana)
  fidelidade: number;           // 0..100
  satisfacao: number;           // 0..100
  valorPercebido: number;       // índice (1 = média do mercado)
  atratividade: number;
  // custos (só fazem sentido para equipes, mas calculados para todos)
  custoUnitario: number;
  cpv: number;
  tributos: number;
  comunicacao: number;
  distribuicao: number;
  administrativo: number;
  /** Dez/2026 (turmas novas): comissão e tarifa dos marketplaces sobre as vendas feitas neles (R$). */
  comissaoMarketplace: number;
  /** Mercado por zonas (turmas novas): custo logístico (R$, já incluído em distribuicao). */
  frete?: number;
  /** Mercado por zonas: fator de escala aplicado ao custo unitário. */
  fatorEscala?: number;
  /** Mercado por zonas: lembrança e vendas de cada zona coberta. */
  lembrancaZonas?: Partial<Record<ZonaId, number>>;
  /** Mercado por zonas: presença nos pontos de venda para a semana seguinte (só zonas cobertas). */
  presencaZonas?: Partial<Record<ZonaId, number>>;
  vendasPorZona?: Partial<Record<ZonaId, { unidades: number; receita: number }>>;
}

export interface ResultadoCategoria {
  categoriaId: string;
  categoriaNome: string;
  precoReferencia: number;
  demandaUnidades: number;
  receitaTotal: number;
  precoMedioPraticado: number;
  ofertas: ResultadoOferta[];
}

// ---------------------------------------------------------------- utilitários

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Despesa administrativa (% da receita líquida) que leva a empresa "média"
 * à margem líquida real do setor:
 *   margem líquida = (margem bruta − verba de marketing − administrativo) × (1 − IR/CSLL)
 * As margens de Damodaran são sobre a receita líquida de tributos sobre vendas.
 */
export function despesaAdministrativaCalibrada(margemBruta: number, verbaPct: number, margemLiquida: number): number {
  // A verba de marketing cobre comunicação e distribuição (é o que a equipe
  // decide gastar); por isso só ela entra aqui, sem somar distribuição à parte.
  const lucroAntesIr = margemLiquida / (1 - ALIQUOTA_IR_CSLL);
  return Math.max(2, margemBruta - verbaPct - lucroAntesIr);
}

/** Receita de referência de uma empresa numa categoria (R$/semana). */
export function receitaReferencia(ctx: Pick<ContextoCategoria, "valorSemanal" | "numeroEmpresas">): number {
  return ctx.valorSemanal / Math.max(1, ctx.numeroEmpresas);
}

export function custoDistribuicao(decisao: Pick<DecisaoProduto, "canais" | "cobertura">, receitaRef: number, coberturaPorZonas = false): number {
  // Mercado por zonas: a cobertura deixa de ter custo fixo; o frete incide sobre a venda em cada zona.
  const cobertura = coberturaPorZonas ? 0 : CUSTO_COBERTURA[decisao.cobertura] ?? CUSTO_COBERTURA.regional;
  const canais = decisao.canais.length > 0
    ? decisao.canais.reduce((s, c) => s + (CUSTO_POR_TIPO_DE_CANAL[c] ?? CUSTO_POR_CANAL), 0)
    : CUSTO_POR_CANAL;
  return receitaRef * (cobertura + canais);
}

function valorPercebido(d: DecisaoProduto): number {
  return (VALOR_QUALIDADE[d.qualidade] ?? 1) * (VALOR_RECURSOS[d.recursos] ?? 1);
}

/** Dez/2026 (posicionamento percebido): o mesmo índice de benefício que o consumidor vê no motor. */
export function beneficioPercebido(qualidade: string, recursos: string): number {
  return (VALOR_QUALIDADE[qualidade] ?? 1) * (VALOR_RECURSOS[recursos] ?? 1);
}

/** Sinais de preço incoerentes com o produto reduzem a atratividade (silencioso). */
function coerenciaPrecoProduto(d: DecisaoProduto, precoRef: number): number {
  const r = d.preco / precoRef;
  let f = 1;
  if (d.qualidade === "premium" && r < 0.7) f *= 0.85;   // "barato demais para ser premium"
  if (d.qualidade === "basico" && r > 1.4) f *= 0.75;    // preço de premium em produto básico
  if (d.estrategiaPreco === "skimming" && r < 1.0) f *= 0.92;
  if (d.estrategiaPreco === "penetracao" && r > 1.1) f *= 0.92;
  if (d.posicionamento === "preco" && r > 1.15) f *= 0.9;
  return f;
}

function alcanceDistribuicao(d: DecisaoProduto, ctx?: Pick<ContextoCategoria, "coberturaPorZonas" | "coeficienteCanais">): number {
  const cobertura = ctx?.coberturaPorZonas ? 1 : ALCANCE_COBERTURA[d.cobertura] ?? ALCANCE_COBERTURA.regional;
  const canais = 1 - Math.exp(-(ctx?.coeficienteCanais ?? 0.6) * Math.max(1, d.canais.length));
  return cobertura * canais;
}

/** Pendência 1: custos que saem das vendas (garantia extra e juros do parcelamento) e o desconto concedido. */
function custosQuatroPs(o: Oferta, unidades: number, receita: number): Pick<ResultadoOferta, "custoGarantia" | "custoParcelamento" | "descontoConcedido"> {
  const q = o.decisao.quatroPs;
  if (!q) return {};
  return {
    custoGarantia: receita * CUSTO_GARANTIA_POR_ANO * anosExtrasDeGarantia(q),
    custoParcelamento: q.parcelamento === "4x" ? receita * CUSTO_PARCELAMENTO : 0,
    descontoConcedido: unidades * o.decisao.preco * descontoDe(q),
  };
}

// ---------------------------------------------------------------- núcleo

/**
 * @param fatoresAtratividade multiplicadores opcionais da atratividade de
 *   cada oferta (ex.: alinhamento estratégico da equipe); 1 = neutro.
 */
export function calcularCategoria(ctx: ContextoCategoria, ofertas: Oferta[], fatoresAtratividade?: number[]): ResultadoCategoria {
  const ref = ctx.precoReferencia;
  const elasticidade = (ELASTICIDADE_SETOR[ctx.setorId] ?? 1.2) * ctx.multiplicadorSensibilidade;
  const escalaComunicacao = Math.max(1, ctx.valorSemanal * ESCALA_COMUNICACAO);

  // 1) Lembrança de marca após a semana (adstock)
  const lembrancas = ofertas.map((o) => {
    if (o.lembrancaFixa !== undefined) return limitar(o.lembrancaFixa, 0.02, 0.98);
    const resposta = 1 - Math.exp(-(o.decisao.investimentoComunicacao * (o.eficaciaComunicacao ?? 1)) / escalaComunicacao);
    return limitar(RETENCAO_LEMBRANCA * o.lembrancaAnterior + (1 - RETENCAO_LEMBRANCA) * resposta, 0.02, 0.98);
  });

  // 2) Atratividade (modelo de atratividade multiplicativo)
  const atratividades = ofertas.map((o, i) => {
    const vp = valorPercebido(o.decisao);
    const q = o.decisao.quatroPs ?? {};
    const precoEfetivo = precoParaDemanda(o.decisao.preco, q) / vp;
    const termoValor = Math.pow(Math.max(0.05, precoEfetivo / ref), -elasticidade);
    const termoMarca = Math.pow(lembrancas[i], 0.6);
    const termoDistribuicao = alcanceDistribuicao(o.decisao, ctx);
    const termoFidelidade = 0.85 + 0.3 * (o.fidelidadeAnterior / 100);
    const fator = (fatoresAtratividade?.[i] ?? 1) * fatorQuatroPs(q, o.decisao.canais, elasticidade) * fatorPosPromocao(o.descontoAnterior, elasticidade);
    return termoValor * termoMarca * termoDistribuicao * termoFidelidade * coerenciaPrecoProduto(o.decisao, ref) * fator;
  });
  // Out/2026 (Grupo B): proteção contra valor inválido (NaN/Infinity), que
  // antes desfazia a normalização das fatias. Sem efeito para valores válidos.
  const somaBruta = atratividades.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  const somaA = Number.isFinite(somaBruta) && somaBruta > 0 ? somaBruta : 1;
  let fatias = atratividades.map((a) => (Number.isFinite(a) ? a : 0) / somaA);

  // E1 (nov/2026): com segmentos, a demanda se divide entre eles e cada
  // segmento escolhe entre as ofertas conforme o próprio perfil. A fatia
  // final é a soma ponderada das fatias em cada segmento.
  // Dez/2026: fração da receita de cada oferta vendida nos marketplaces.
  const noMarketplace = ofertas.map(() => 0);
  let fracaoMarketplace = ofertas.map((o) =>
    o.decisao.marketplaces && o.decisao.canais.includes("marketplace") ? 1 / o.decisao.canais.length : 0);
  if (ctx.segmentos && ctx.segmentos.length > 0) {
    const pesoTotal = ctx.segmentos.reduce((s, x) => s + x.peso, 0) || 1;
    const acumulado = ofertas.map(() => 0);
    for (const { segmento, peso } of ctx.segmentos) {
      const pesoSeg = peso / pesoTotal;
      const noSegmento = atratividades.map((a, i) => {
        const v = (Number.isFinite(a) ? a : 0) * fatorDoSegmento(ofertas[i], segmento, (precoParaDemanda(ofertas[i].decisao.preco, ofertas[i].decisao.quatroPs ?? {}) / valorPercebido(ofertas[i].decisao)) / ref, elasticidade);
        return Number.isFinite(v) ? v : 0;
      });
      const soma = noSegmento.reduce((a, b) => a + b, 0);
      if (soma <= 0) continue;
      noSegmento.forEach((v, i) => {
        acumulado[i] += pesoSeg * (v / soma);
        // Parte das compras deste segmento feita nos marketplaces escolhidos.
        const d = ofertas[i].decisao;
        if (d.marketplaces && d.canais.includes("marketplace")) {
          const presenca = d.canais.reduce((s, c) => s + pesoDoCanal(d, segmento, c), 0);
          if (presenca > 0) noMarketplace[i] += pesoSeg * (v / soma) * (pesoDoCanal(d, segmento, "marketplace") / presenca);
        }
      });
    }
    const somaAcum = acumulado.reduce((a, b) => a + b, 0);
    if (somaAcum > 0) fatias = acumulado.map((v) => v / somaAcum);
    fracaoMarketplace = acumulado.map((a, i) => (a > 0 ? noMarketplace[i] / a : 0));
  }

  // 3) Demanda total da categoria: base real × sazonalidade/eventos × nível de preço
  const precoMedio = ofertas.reduce((s, o, i) => s + fatias[i] * precoPago(o.decisao.preco, o.decisao.quatroPs ?? {}), 0) || ref;
  const elasticidadeCategoria = 0.4 * elasticidade;
  const demandaBase = ctx.valorSemanal / ref;
  // Out/2026 (Grupo B): a razão entre o preço médio e o de referência fica
  // limitada a [0,2; 5], a mesma faixa aceita no envio do preço. Para preços
  // dentro da faixa, nada muda; fora dela, um erro de digitação não
  // multiplica mais a demanda da categoria inteira.
  const razaoPreco = Math.min(5, Math.max(0.2, Number.isFinite(precoMedio / ref) ? precoMedio / ref : 1));
  const demanda = demandaBase * ctx.multiplicadorDemanda * Math.pow(razaoPreco, -elasticidadeCategoria);

  const receitaRef = receitaReferencia(ctx);
  // Margem bruta (Damodaran) é sobre a receita líquida dos tributos sobre vendas.
  const custoBase = ref * (1 - ALIQUOTA_TRIBUTOS_VENDA) * (1 - ctx.margemBruta / 100) * (ctx.multiplicadorCusto ?? 1);

  const resultados: ResultadoOferta[] = ofertas.map((o, i) => {
    const unidades = Math.max(0, Math.round(demanda * fatias[i]));
    // Pendência 1: receita já com o desconto da semana.
    const receitaBruta = unidades * precoPago(o.decisao.preco, o.decisao.quatroPs ?? {});
    const vp = valorPercebido(o.decisao);
    const valorRelativo = vp / (o.decisao.preco / ref); // >1: mais valor que o preço sugere
    const satisfacao = limitar(50 + 30 * Math.log(valorRelativo) / Math.log(1.6) + 10 * (alcanceDistribuicao(o.decisao, ctx) - 0.5), 5, 98);
    const fidelidade = limitar(RETENCAO_FIDELIDADE * o.fidelidadeAnterior + (1 - RETENCAO_FIDELIDADE) * satisfacao, 0, 100);
    const custoUnitario = custoBase * (CUSTO_QUALIDADE[o.decisao.qualidade] ?? 1) * (CUSTO_RECURSOS[o.decisao.recursos] ?? 1);
    return {
      id: o.id,
      tipo: o.tipo,
      empresa: o.empresa,
      equipeId: o.equipeId,
      produtoId: o.produtoId,
      categoriaId: ctx.categoriaId,
      preco: precoPago(o.decisao.preco, o.decisao.quatroPs ?? {}),
      unidades,
      receitaBruta,
      participacaoValor: 0,
      participacaoUnidades: 0,
      lembranca: lembrancas[i],
      fidelidade,
      satisfacao,
      valorPercebido: valorRelativo,
      atratividade: atratividades[i],
      custoUnitario,
      cpv: unidades * custoUnitario,
      tributos: receitaBruta * ALIQUOTA_TRIBUTOS_VENDA,
      comunicacao: o.decisao.investimentoComunicacao,
      distribuicao: custoDistribuicao(o.decisao, receitaRef),
      comissaoMarketplace: (() => {
        if (!o.decisao.marketplaces || fracaoMarketplace[i] <= 0) return 0;
        const t = tarifasMarketplaces(o.decisao.marketplaces);
        return fracaoMarketplace[i] * (receitaBruta * t.comissao + unidades * t.tarifaFixa);
      })(),
      ...custosQuatroPs(o, unidades, receitaBruta),
      // Estrutura semifixa: metade proporcional ao porte de referência, metade
      // ao porte real da empresa (uma empresa que vende menos tem estrutura menor).
      administrativo: (0.5 * receitaRef + 0.5 * receitaBruta) * (1 - ALIQUOTA_TRIBUTOS_VENDA) * (ctx.despesaAdminPct / 100),
    };
  });

  const receitaTotal = resultados.reduce((s, r) => s + r.receitaBruta, 0);
  const unidadesTotal = resultados.reduce((s, r) => s + r.unidades, 0);
  for (const r of resultados) {
    r.participacaoValor = receitaTotal > 0 ? (r.receitaBruta / receitaTotal) * 100 : 0;
    r.participacaoUnidades = unidadesTotal > 0 ? (r.unidades / unidadesTotal) * 100 : 0;
  }

  return {
    categoriaId: ctx.categoriaId,
    categoriaNome: ctx.categoriaNome,
    precoReferencia: ref,
    demandaUnidades: unidadesTotal,
    receitaTotal,
    precoMedioPraticado: unidadesTotal > 0 ? receitaTotal / unidadesTotal : ref,
    ofertas: resultados,
  };
}

// ---------------------------------------------------------------- mercado por zonas

/**
 * Pendência 27 (turmas novas): lembrança de uma marca numa zona em que a
 * empresa passa a vender e ainda não é conhecida. PARÂMETRO DO MODELO (é o
 * piso da lembrança no núcleo).
 */
export const LEMBRANCA_ZONA_NOVA = 0.02;

export interface OpcoesZonas {
  /** Decisões gravadas com os níveis antigos de cobertura (simulação de turma antiga). */
  coberturaAntiga?: boolean;
}

/**
 * Mercado em quatro zonas (shared/zonasMercado.ts). Cada zona é um mercado
 * de atratividade próprio (Cooper e Nakanishi, 1988), disputado só por quem a
 * cobre; a lembrança é calculada por zona conforme a abrangência das mídias;
 * o frete incide sobre a receita de cada zona; o custo unitário segue a
 * escala do volume total vendido. ctx.valorSemanal continua sendo o valor da
 * categoria no RS (base da verba e da receita de referência).
 */
export function calcularCategoriaPorZonas(ctx: ContextoCategoria, ofertas: Oferta[], fatoresAtratividade?: number[], opcoes: OpcoesZonas = {}): ResultadoCategoria {
  const ref = ctx.precoReferencia;
  const valorBrasil = ctx.valorSemanal / PARTICIPACAO_RS;
  const valorZona = (z: ZonaId) => valorBrasil * parcelaDaZona(z);
  const zonasDe = ofertas.map((o) => zonasDaCobertura(o.decisao.cobertura, opcoes.coberturaAntiga));

  // 1) Lembrança por zona: cada abrangência de mídia responde ao valor da
  // área que ela cobre (o mesmo R$ rende menos lembrança num mercado maior);
  // numa zona, as mídias que a alcançam se somam como alcances independentes.
  const lembrancaZonas: Partial<Record<ZonaId, number>>[] = ofertas.map((o, i) => {
    const zonas = zonasDe[i];
    const inv = o.investimentoPorAbrangencia ?? { local: 0, estadual: 0, sul: 0, nacional: 0, digital: o.decisao.investimentoComunicacao };
    const eficacia = o.eficaciaComunicacao ?? 1;
    const respostas = (Object.keys(inv) as AbrangenciaMidia[]).map((a) => {
      const area = a === "digital" ? zonas : ZONAS_DA_ABRANGENCIA[a];
      const escala = Math.max(1, area.reduce((s, z) => s + valorZona(z), 0) * ESCALA_COMUNICACAO);
      return { zonas: area.filter((z) => zonas.includes(z)), r: 1 - Math.exp(-((Number(inv[a]) || 0) * eficacia) / escala) };
    });
    const out: Partial<Record<ZonaId, number>> = {};
    for (const z of zonas) {
      const resposta = 1 - respostas.filter((x) => x.zonas.includes(z)).reduce((p, x) => p * (1 - x.r), 1);
      // Sem lembrança por zona (1ª rodada ou estado antigo): a lembrança da
      // equipe vale no RS, mercado-base do jogo; fora dele a marca é nova.
      // Concorrentes simulados já são conhecidos em toda a área que cobrem.
      const anterior = o.lembrancaZonas
        ? o.lembrancaZonas[z] ?? LEMBRANCA_ZONA_NOVA
        : o.tipo === "equipe" && (z === "sul" || z === "br") ? LEMBRANCA_ZONA_NOVA : o.lembrancaAnterior;
      out[z] = limitar(RETENCAO_LEMBRANCA * anterior + (1 - RETENCAO_LEMBRANCA) * resposta, 0.02, 0.98);
    }
    return out;
  });

  // Presença nos pontos de venda nesta semana (distribuição numérica).
  const presenca = ofertas.map((o, i) => {
    const out: Partial<Record<ZonaId, number>> = {};
    for (const z of zonasDe[i]) {
      const p = o.presencaZonas?.[z];
      out[z] = p !== undefined ? p : o.tipo === "equipe" && (z === "sul" || z === "br") ? PRESENCA_INICIAL : 1;
    }
    return out;
  });

  // 2) Cada zona é um mercado próprio; a presença nos pontos de venda
  // multiplica a atratividade da oferta na zona.
  const ctxZona = (z: ZonaId): ContextoCategoria => ({ ...ctx, valorSemanal: valorZona(z), coberturaPorZonas: true });
  const porZona = ZONAS.map((z) => {
    const idx = ofertas.map((_, i) => i).filter((i) => zonasDe[i].includes(z.id));
    if (idx.length === 0) return null;
    const r = calcularCategoria(
      ctxZona(z.id),
      idx.map((i) => ({ ...ofertas[i], lembrancaFixa: lembrancaZonas[i][z.id] })),
      idx.map((i) => (fatoresAtratividade?.[i] ?? 1) * (presenca[i][z.id] ?? 1)),
    );
    return { zona: z.id, idx, r };
  }).filter((x): x is { zona: ZonaId; idx: number[]; r: ResultadoCategoria } => x !== null);

  // 3) Soma das zonas; frete, escala, distribuição e estrutura da empresa.
  const receitaRef = receitaReferencia(ctx);
  const volumeReferencia = (ctx.valorSemanal / ref) * ctx.multiplicadorDemanda / Math.max(1, ctx.numeroEmpresas);
  const resultados: ResultadoOferta[] = ofertas.map((o, i) => {
    let unidades = 0, receitaBruta = 0, tributos = 0, comissao = 0, frete = 0, pesoL = 0, somaL = 0, pesoA = 0, somaA = 0;
    let base: ResultadoOferta | undefined;
    const vendasPorZona: Partial<Record<ZonaId, { unidades: number; receita: number }>> = {};
    const qps = o.decisao.quatroPs ?? {};
    const multFrete = entregaExpressa(qps, o.decisao.canais) ? 1 + parteOnline(o.decisao.canais) * (FRETE_EXPRESSO - 1) : 1;
    for (const pz of porZona) {
      const k = pz.idx.indexOf(i);
      if (k < 0) continue;
      const ro = pz.r.ofertas[k];
      base = base ?? ro;
      unidades += ro.unidades;
      receitaBruta += ro.receitaBruta;
      tributos += ro.tributos;
      comissao += ro.comissaoMarketplace;
      frete += ro.receitaBruta * (percentualFrete(ctx.setorId, pz.zona) / 100) * multFrete;
      vendasPorZona[pz.zona] = { unidades: ro.unidades, receita: ro.receitaBruta };
      const w = valorZona(pz.zona);
      pesoL += w; somaL += w * ro.lembranca;
      pesoA += w; somaA += w * ro.atratividade;
    }
    const escala = fatorEscala(unidades, volumeReferencia);
    const custoUnitario = (base?.custoUnitario ?? 0) * escala;
    return {
      id: o.id,
      tipo: o.tipo,
      empresa: o.empresa,
      equipeId: o.equipeId,
      produtoId: o.produtoId,
      categoriaId: ctx.categoriaId,
      preco: precoPago(o.decisao.preco, o.decisao.quatroPs ?? {}),
      unidades,
      receitaBruta,
      participacaoValor: 0,
      participacaoUnidades: 0,
      lembranca: pesoL > 0 ? somaL / pesoL : o.lembrancaAnterior,
      fidelidade: base?.fidelidade ?? o.fidelidadeAnterior,
      satisfacao: base?.satisfacao ?? 50,
      valorPercebido: base?.valorPercebido ?? 1,
      atratividade: pesoA > 0 ? somaA / pesoA : 0,
      custoUnitario,
      cpv: unidades * custoUnitario,
      tributos,
      comunicacao: o.decisao.investimentoComunicacao,
      // Estrutura por região atendida: canais e parte fixa da administração.
      distribuicao: custoDistribuicao(o.decisao, receitaRef, true) * regioesAtendidas(o.decisao.cobertura) + frete,
      comissaoMarketplace: comissao,
      ...custosQuatroPs(o, unidades, receitaBruta),
      administrativo: (0.5 * receitaRef * regioesAtendidas(o.decisao.cobertura) + 0.5 * receitaBruta) * (1 - ALIQUOTA_TRIBUTOS_VENDA) * (ctx.despesaAdminPct / 100),
      frete,
      fatorEscala: escala,
      lembrancaZonas: lembrancaZonas[i],
      presencaZonas: Object.fromEntries(Object.entries(presenca[i]).map(([z, p]) => [z, proximaPresenca(p ?? 1)])),
      vendasPorZona,
    };
  });

  const receitaTotal = resultados.reduce((s, r) => s + r.receitaBruta, 0);
  const unidadesTotal = resultados.reduce((s, r) => s + r.unidades, 0);
  // Participação medida no Rio Grande do Sul (FW + restante do RS), a praça
  // comum a todas as empresas: soma 100% e mantém a participação relativa
  // comparável. As vendas fora do RS aparecem na receita e nas vendas por região.
  const noRS = (r: ResultadoOferta, campo: "receita" | "unidades") =>
    (r.vendasPorZona?.fw?.[campo] ?? 0) + (r.vendasPorZona?.rs?.[campo] ?? 0);
  const receitaRS = resultados.reduce((s, r) => s + noRS(r, "receita"), 0);
  const unidadesRS = resultados.reduce((s, r) => s + noRS(r, "unidades"), 0);
  for (const r of resultados) {
    r.participacaoValor = receitaRS > 0 ? (noRS(r, "receita") / receitaRS) * 100 : 0;
    r.participacaoUnidades = unidadesRS > 0 ? (noRS(r, "unidades") / unidadesRS) * 100 : 0;
  }
  return {
    categoriaId: ctx.categoriaId,
    categoriaNome: ctx.categoriaNome,
    precoReferencia: ref,
    demandaUnidades: unidadesTotal,
    receitaTotal,
    precoMedioPraticado: unidadesTotal > 0 ? receitaTotal / unidadesTotal : ref,
    ofertas: resultados,
  };
}

// ---------------------------------------------------------------- concorrentes simulados

export interface PerfilConcorrente {
  id: string;
  nome: string;
  perfil: string;
  precoRelativo: number;
  qualidade: string;
  recursos: string;
  posicionamento: string;
  estrategiaPreco: string;
  cobertura: string;
  canais: string[];
  comunicacaoPct: number;   // % do valor semanal da categoria investido em comunicação
  lembrancaInicial: number;
  fidelidadeInicial: number;
}

/** PARÂMETRO DO MODELO: perfis dos concorrentes simulados (empresas fictícias, já estabelecidas). */
export const PERFIS_CONCORRENTES: PerfilConcorrente[] = [
  { id: "alfa", nome: "Alfa", perfil: "Líder premium", precoRelativo: 1.25, qualidade: "premium", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "skimming", cobertura: "nacional", canais: ["varejo", "ecommerce", "marketplace", "franquias"], comunicacaoPct: 0.012, lembrancaInicial: 0.7, fidelidadeInicial: 65 },
  { id: "beta", nome: "Beta", perfil: "Popular de volume", precoRelativo: 0.8, qualidade: "basico", recursos: "basico", posicionamento: "preco", estrategiaPreco: "penetracao", cobertura: "nacional", canais: ["varejo", "atacado", "marketplace", "ecommerce"], comunicacaoPct: 0.01, lembrancaInicial: 0.65, fidelidadeInicial: 50 },
  { id: "gama", nome: "Gama", perfil: "Intermediário", precoRelativo: 1.0, qualidade: "medio", recursos: "intermediario", posicionamento: "qualidade", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["varejo", "ecommerce", "marketplace"], comunicacaoPct: 0.008, lembrancaInicial: 0.55, fidelidadeInicial: 55 },
  { id: "delta", nome: "Delta", perfil: "Regional (forte no RS)", precoRelativo: 0.95, qualidade: "medio", recursos: "basico", posicionamento: "preco", estrategiaPreco: "competitivo", cobertura: "regional", canais: ["varejo", "direto"], comunicacaoPct: 0.006, lembrancaInicial: 0.5, fidelidadeInicial: 60 },
];

/**
 * Concorrentes por setor (turmas criadas a partir de 11/12/2026). Empresas
 * fictícias, mas com a estrutura do mercado real de cada setor: quantos
 * líderes, quanto concentram, em que faixa de preço e por quais canais vendem.
 * A ordem da lista é a ordem de entrada (com 2 concorrentes, entram os 2 primeiros).
 *
 * Eletrônicos — mercado concentrado. Smartphones no Brasil, 1º sem. 2025
 * (Counterpoint, via Canaltech): líder 38%, segundo 30%; o terceiro (marca
 * importada, forte em e-commerce e no mercado cinza) bem atrás; a marca
 * premium global completa o grupo. [Prática de mercado]
 * Saúde e Bem-estar — mercado fragmentado. Suplementos: R$ 7,6 bi em 2025
 * (BRASNUTRI/Euromonitor); os dois maiores grupos nacionais faturam cerca de
 * R$ 1 a 1,15 bi cada (≈ 13% a 15% do mercado; Bloomberg Línea, 2025); marcas
 * nativas digitais crescem pelo e-commerce (ex.: R$ 100 mi). [Prática de mercado]
 * Pet Care — fragmentado: os cinco maiores fabricantes têm participação
 * modesta (Mordor Intelligence, 2025); lojas especializadas vendem 46,9% da
 * ração (Mordor, 2025); multinacionais premium, nacional super premium de pet
 * shop, popular de supermercado e atacado, e regionais. [Prática de mercado]
 *
 * PARÂMETRO DO MODELO: preço relativo, comunicação, lembrança e fidelidade
 * iniciais foram calibrados para reproduzir essa concentração (teste de
 * 10/12/2026 registrado na pendência 27); as fontes não dão esses números.
 */
export const PERFIS_POR_SETOR: Record<string, PerfilConcorrente[]> = {
  eletronicos: [
    { id: "alfa", nome: "Alfa", perfil: "Líder de linha ampla", precoRelativo: 1.1, qualidade: "medio", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["varejo", "ecommerce", "marketplace", "atacado"], comunicacaoPct: 0.018, lembrancaInicial: 0.9, fidelidadeInicial: 70 },
    { id: "beta", nome: "Beta", perfil: "Vice-líder de custo-benefício", precoRelativo: 0.95, qualidade: "medio", recursos: "intermediario", posicionamento: "preco", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["varejo", "ecommerce", "marketplace", "atacado"], comunicacaoPct: 0.014, lembrancaInicial: 0.8, fidelidadeInicial: 60 },
    { id: "gama", nome: "Gama", perfil: "Importada de preço baixo (on-line)", precoRelativo: 0.8, qualidade: "basico", recursos: "intermediario", posicionamento: "preco", estrategiaPreco: "penetracao", cobertura: "nacional", canais: ["ecommerce", "marketplace"], comunicacaoPct: 0.005, lembrancaInicial: 0.5, fidelidadeInicial: 45 },
    { id: "delta", nome: "Delta", perfil: "Premium global", precoRelativo: 1.7, qualidade: "premium", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "skimming", cobertura: "nacional", canais: ["franquias", "ecommerce"], comunicacaoPct: 0.006, lembrancaInicial: 0.5, fidelidadeInicial: 70 },
  ],
  saude: [
    { id: "alfa", nome: "Alfa", perfil: "Líder nacional de linha ampla", precoRelativo: 1.05, qualidade: "medio", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["varejo", "ecommerce", "marketplace", "atacado"], comunicacaoPct: 0.012, lembrancaInicial: 0.6, fidelidadeInicial: 55 },
    { id: "beta", nome: "Beta", perfil: "Grupo nacional com marcas importadas premium", precoRelativo: 1.35, qualidade: "premium", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "skimming", cobertura: "nacional", canais: ["varejo", "ecommerce"], comunicacaoPct: 0.007, lembrancaInicial: 0.45, fidelidadeInicial: 60 },
    { id: "gama", nome: "Gama", perfil: "Marca nativa digital", precoRelativo: 1.1, qualidade: "medio", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["ecommerce", "direto", "marketplace"], comunicacaoPct: 0.012, lembrancaInicial: 0.35, fidelidadeInicial: 55 },
    { id: "delta", nome: "Delta", perfil: "Popular de farmácia e atacado", precoRelativo: 0.78, qualidade: "basico", recursos: "basico", posicionamento: "preco", estrategiaPreco: "penetracao", cobertura: "nacional", canais: ["varejo", "atacado"], comunicacaoPct: 0.005, lembrancaInicial: 0.5, fidelidadeInicial: 50 },
  ],
  pets: [
    { id: "alfa", nome: "Alfa", perfil: "Multinacional de supermercado e pet shop", precoRelativo: 1.1, qualidade: "medio", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "competitivo", cobertura: "nacional", canais: ["varejo", "atacado", "ecommerce", "marketplace"], comunicacaoPct: 0.014, lembrancaInicial: 0.7, fidelidadeInicial: 60 },
    { id: "beta", nome: "Beta", perfil: "Nacional super premium de pet shop", precoRelativo: 1.6, qualidade: "premium", recursos: "completo", posicionamento: "qualidade", estrategiaPreco: "skimming", cobertura: "nacional", canais: ["franquias", "ecommerce"], comunicacaoPct: 0.005, lembrancaInicial: 0.4, fidelidadeInicial: 70 },
    { id: "gama", nome: "Gama", perfil: "Popular de volume (supermercado e atacado)", precoRelativo: 0.8, qualidade: "basico", recursos: "basico", posicionamento: "preco", estrategiaPreco: "penetracao", cobertura: "nacional", canais: ["varejo", "atacado"], comunicacaoPct: 0.005, lembrancaInicial: 0.55, fidelidadeInicial: 50 },
    { id: "delta", nome: "Delta", perfil: "Regional (forte no RS)", precoRelativo: 0.9, qualidade: "medio", recursos: "basico", posicionamento: "preco", estrategiaPreco: "competitivo", cobertura: "regional", canais: ["varejo", "atacado"], comunicacaoPct: 0.005, lembrancaInicial: 0.45, fidelidadeInicial: 60 },
  ],
};

/** Todos os perfis (genéricos e por setor), para achar um concorrente pelo nome do perfil. */
export function todosOsPerfis(): PerfilConcorrente[] {
  return [...PERFIS_CONCORRENTES, ...Object.values(PERFIS_POR_SETOR).flat()];
}

/**
 * Os N concorrentes da turma (repete os perfis com sufixo quando N > 4).
 * Com setorId (turmas com concorrentes por setor), usa os perfis do setor.
 */
export function concorrentesDaTurma(n: number, setorId?: string | null): PerfilConcorrente[] {
  const total = limitar(Math.round(n || 4), 1, 12);
  const lista = (setorId && PERFIS_POR_SETOR[setorId]) || PERFIS_CONCORRENTES;
  return Array.from({ length: total }, (_, i) => {
    const base = lista[i % lista.length];
    const volta = Math.floor(i / lista.length);
    return volta === 0 ? base : { ...base, id: `${base.id}${volta + 1}`, nome: `${base.nome} ${volta + 1}` };
  });
}

/**
 * H1 (nov/2026): equipe que liderou a categoria na semana anterior. Os
 * concorrentes simulados do mesmo território de preço reagem a ela, com
 * mais força a cada semana seguida em que a mesma equipe lidera.
 */
export interface LiderCategoria {
  preco: number;
  qualidade: string;
  comunicacao: number;
  rodadasSeguidas: number;
}

const NIVEL_QUALIDADE: Record<string, number> = { basico: 1, medio: 2, premium: 3 };

export interface EstadoConcorrente {
  preco: number;
  comunicacao: number;
  lembranca: number;
  fidelidade: number;
  /** Mercado por zonas (turmas novas): lembrança de cada zona. */
  lembrancaZonas?: Partial<Record<ZonaId, number>>;
}

/**
 * Decisão do concorrente simulado na semana. Reage às equipes: se o preço
 * médio das equipes caiu mais de 10% abaixo do dele, o perfil de volume
 * acompanha parte da queda; se as equipes ampliaram muito a comunicação,
 * os concorrentes reforçam a sua (PARÂMETRO DO MODELO).
 */
export function decisaoConcorrente(
  p: PerfilConcorrente,
  precoRef: number,
  valorSemanal: number,
  anterior: EstadoConcorrente | undefined,
  mediaPrecoEquipes: number | null,
  mediaComunicacaoEquipes: number | null,
  lider?: LiderCategoria | null,
): DecisaoProduto {
  let preco = anterior?.preco ?? precoRef * p.precoRelativo;
  let comunicacao = anterior?.comunicacao ?? valorSemanal * p.comunicacaoPct;
  let qualidade = p.qualidade;
  const alvo = precoRef * p.precoRelativo;
  // H1 (nov/2026, PARÂMETRO DO MODELO): guerra de preço mais firme — o perfil
  // de volume acompanha 7% por semana, até 75% do preço do perfil (antes 4%, até 85%).
  if (mediaPrecoEquipes && mediaPrecoEquipes < preco * 0.9 && p.estrategiaPreco !== "skimming") {
    preco = Math.max(alvo * 0.75, preco * 0.93);
  } else {
    preco = preco + (alvo - preco) * 0.3; // volta gradual ao preço do perfil
  }
  const base = valorSemanal * p.comunicacaoPct;
  if (mediaComunicacaoEquipes && mediaComunicacaoEquipes > base * 1.5) {
    comunicacao = Math.min(base * 1.6, comunicacao * 1.1);
  } else {
    comunicacao = comunicacao + (base - comunicacao) * 0.3;
  }
  // H1 (nov/2026, PARÂMETRO DO MODELO): reação à equipe líder da semana
  // anterior (resposta competitiva; PORTER, 1980; KOTLER; KELLER). Só reage
  // o concorrente que disputa o mesmo território de preço (até 30% de
  // distância do preço de referência). A força cresce com as semanas
  // seguidas de liderança (1/3, 2/3 e, a partir da 3ª, total): aproxima o
  // preço do líder (se ele for mais barato), acompanha a comunicação dele e, a partir da 2ª semana,
  // iguala a qualidade quando a dele é maior.
  if (lider && lider.preco > 0) {
    const forca = Math.min(3, Math.max(1, lider.rodadasSeguidas)) / 3;
    const mesmoTerritorio = Math.abs(lider.preco / precoRef - p.precoRelativo) <= 0.3;
    if (mesmoTerritorio) {
      // Só corta preço (nunca sobe para acompanhar um líder mais caro).
      if (lider.preco * 0.97 < preco) preco = Math.max(alvo * 0.8, preco + (lider.preco * 0.97 - preco) * 0.5 * forca);
      comunicacao = Math.max(comunicacao, Math.min(lider.comunicacao, base * 1.6) * forca);
      if (lider.rodadasSeguidas >= 2 && (NIVEL_QUALIDADE[lider.qualidade] ?? 0) > (NIVEL_QUALIDADE[qualidade] ?? 0)) {
        // Copia o produto e se posiciona logo abaixo do preço do líder
        // (produto melhor com preço antigo daria prejuízo ao concorrente).
        qualidade = lider.qualidade;
        preco = Math.max(preco, lider.preco * 0.97);
      }
    }
  }
  return {
    qualidade,
    recursos: p.recursos,
    posicionamento: p.posicionamento,
    estrategiaPreco: p.estrategiaPreco,
    preco: Math.round(preco * 100) / 100,
    canais: p.canais,
    cobertura: p.cobertura,
    investimentoComunicacao: Math.round(comunicacao),
  };
}

// ---------------------------------------------------------------- verba

export function verbaInicial(receitaRefPorCategoria: number, verbaPct: number, numeroProdutos: number): number {
  return Math.round(receitaRefPorCategoria * (verbaPct / 100) * Math.max(1, numeroProdutos));
}

export function proximaVerba(receitaBruta: number, verbaPct: number, inicial: number): number {
  return Math.round(Math.max(receitaBruta * (verbaPct / 100), inicial * PISO_VERBA));
}
