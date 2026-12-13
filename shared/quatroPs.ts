import { tipoDoProduto } from "./zonasMercado";

/**
 * Pendência 1 (aprovada pelo professor em 13/12/2026): quatro decisões a mais
 * nos 4 Ps. Valem só nas turmas com turmaComQuatroPsDetalhados
 * (shared/regrasTurma.ts). Campo vazio = opção padrão, sem efeito nem custo.
 * Fontes e limites: docs-claude/projeto/claude/proposta-regras-item1-4ps.md.
 */
export interface DecisaoQuatroPs {
  garantia?: string | null;
  parcelamento?: string | null;
  prazoEntrega?: string | null;
  descontoPromocional?: number | null;
}

/** Produto: garantia do fabricante. */
export const GARANTIAS = [
  { id: "12", nome: "12 meses", anosExtras: 0 },
  { id: "24", nome: "24 meses", anosExtras: 1 },
  { id: "36", nome: "36 meses", anosExtras: 2 },
] as const;
/** Um ano a mais de garantia pesa na demanda como um preço 2,5% menor (Guajardo, Cohen e Netessine, 2012, p. 24; automóveis, EUA: aplicado por analogia). */
export const EFEITO_GARANTIA_POR_ANO = 0.025;
/** Custo de cada ano a mais: 1,50% das vendas (Warranty Week, 16/07/2026: média de 23 anos, eletrônicos de consumo, EUA). [Prática de mercado] */
export const CUSTO_GARANTIA_POR_ANO = 0.015;

/** Preço: parcelamento. */
export const PARCELAMENTOS = [
  { id: "avista", nome: "Somente à vista" },
  { id: "4x", nome: "À vista ou em 4 vezes sem juros" },
] as const;
/** Valor comprado por quem passa a ter o parcelamento: +10,5% (Maesen e Ang, 2025; um varejista, só entre adotantes). */
export const EFEITO_PARCELAMENTO = 0.105;
/** Parte das compras que vai para o parcelado: 76% (mesmo estudo). */
export const PARTE_PARCELADA = 0.76;
/** Antecipação de faturas de cartão, pessoas jurídicas: 1,19% ao mês (Banco Central, SGS 25440, out/2026). [Prática de mercado] */
export const JUROS_ANTECIPACAO_MES = 0.0119;
/** Prazo médio de 4 parcelas mensais: (1 + 2 + 3 + 4) ÷ 4. */
export const PRAZO_MEDIO_PARCELAS = 2.5;
/** Custo sobre a receita do produto. */
export const CUSTO_PARCELAMENTO = PARTE_PARCELADA * JUROS_ANTECIPACAO_MES * PRAZO_MEDIO_PARCELAS;

/** Praça: prazo de entrega das vendas on-line (e-commerce próprio e marketplaces). */
export const PRAZOS_ENTREGA = [
  { id: "padrao", nome: "Normal: até 7 dias úteis", diasAMenos: 0 },
  { id: "expressa", nome: "Expressa: até 3 dias úteis", diasAMenos: 4 },
] as const;
/** Cada dia útil a menos: +1,45% nas vendas on-line, a partir de 7 dias úteis (Fisher, Gallino e Xu, 2019). */
export const EFEITO_ENTREGA_POR_DIA = 0.0145;
/** Frete expresso sobre o normal: 1,65 vez (SEDEX R$ 25,90 ÷ PAC R$ 15,70, até 1 kg, mesma região; guia de 2026, valores estimados, fonte secundária; outro guia dá 1,68). [Prática de mercado] */
export const FRETE_EXPRESSO = 1.65;
export const CANAIS_ONLINE = ["ecommerce", "marketplace"];

/** Promoção: desconto temporário, só na semana. */
export const DESCONTOS_PROMOCIONAIS = [0, 5, 10, 15, 20, 30] as const;
/** Reação ao desconto temporário ÷ reação ao preço normal: 3,63 ÷ 2,62 (Bijmolt et al., 2005, o primeiro valor por fonte secundária; sentido confirmado em Kotler e Keller, 2019, p. 517-518). */
export const REFORCO_PROMOCIONAL = 1.39;
/** Parte do ganho da promoção que é compra adiantada da semana seguinte: 22% (Van Heerde, Leeflang e Wittink, 1999; corte de preço sem apoio). */
export const COMPRA_ADIANTADA = 0.22;
/** Limite da queda na semana seguinte [Sem literatura]. */
export const QUEDA_MAXIMA_POS_PROMOCAO = 0.5;

export const CAMPOS_QUATRO_PS = ["garantia", "parcelamento", "prazoEntrega", "descontoPromocional"] as const;

export function erroQuatroPs(d: DecisaoQuatroPs): string | null {
  if (d.garantia != null && !GARANTIAS.some((g) => g.id === d.garantia)) return "Garantia inválida.";
  if (d.parcelamento != null && !PARCELAMENTOS.some((p) => p.id === d.parcelamento)) return "Forma de pagamento inválida.";
  if (d.prazoEntrega != null && !PRAZOS_ENTREGA.some((p) => p.id === d.prazoEntrega)) return "Prazo de entrega inválido.";
  if (d.descontoPromocional != null && !(DESCONTOS_PROMOCIONAIS as readonly number[]).includes(Number(d.descontoPromocional))) return "Desconto promocional inválido.";
  return null;
}

export function descontoDe(d: DecisaoQuatroPs): number {
  const v = Number(d.descontoPromocional) || 0;
  return Math.min(0.3, Math.max(0, v / 100));
}
export function anosExtrasDeGarantia(d: DecisaoQuatroPs): number {
  return GARANTIAS.find((g) => g.id === d.garantia)?.anosExtras ?? 0;
}
/** Parte on-line dos canais escolhidos (cada canal com o mesmo peso). */
export function parteOnline(canais: string[]): number {
  return canais.length > 0 ? canais.filter((c) => CANAIS_ONLINE.includes(c)).length / canais.length : 0;
}
export const entregaExpressa = (d: DecisaoQuatroPs, canais: string[]) => d.prazoEntrega === "expressa" && parteOnline(canais) > 0;

/** Preço que o cliente paga na semana. */
export const precoPago = (preco: number, d: DecisaoQuatroPs) => preco * (1 - descontoDe(d));
/** Preço que entra na demanda: o pago, com a garantia extra contando como preço menor. */
export const precoParaDemanda = (preco: number, d: DecisaoQuatroPs) =>
  precoPago(preco, d) * (1 - EFEITO_GARANTIA_POR_ANO * anosExtrasDeGarantia(d));

/** Multiplicador da atratividade: parcelamento, entrega e reforço do desconto temporário. */
export function fatorQuatroPs(d: DecisaoQuatroPs, canais: string[], elasticidade: number): number {
  const parcela = d.parcelamento === "4x" ? 1 + EFEITO_PARCELAMENTO : 1;
  const dias = PRAZOS_ENTREGA.find((p) => p.id === d.prazoEntrega)?.diasAMenos ?? 0;
  const entrega = 1 + parteOnline(canais) * (Math.pow(1 + EFEITO_ENTREGA_POR_DIA, dias) - 1);
  const promocao = Math.pow(1 - descontoDe(d), -elasticidade * (REFORCO_PROMOCIONAL - 1));
  return parcela * entrega * promocao;
}

/** Queda da atratividade na semana seguinte ao desconto (compra adiantada). */
export function fatorPosPromocao(descontoAnteriorPct: number | null | undefined, elasticidade: number): number {
  const d = descontoDe({ descontoPromocional: descontoAnteriorPct });
  if (d <= 0) return 1;
  const ganho = Math.pow(1 - d, -elasticidade * REFORCO_PROMOCIONAL) - 1;
  return 1 - Math.min(QUEDA_MAXIMA_POS_PROMOCAO, COMPRA_ADIANTADA * ganho);
}

/** Garantia estendida só em bens duráveis (compra comparada): não se aplica a ração, petisco, brinquedo e suplementos. */
export const aceitaGarantiaEstendida = (categoriaId: string | null | undefined) => !!categoriaId && tipoDoProduto(categoriaId) === "compra-comparada";

/** Garantia extra e juros do parcelamento, em R$ (zero nas decisões sem esses campos). */
export function custoCondicoes(d: DecisaoQuatroPs, receita: number): number {
  return receita * (CUSTO_GARANTIA_POR_ANO * anosExtrasDeGarantia(d) + (d.parcelamento === "4x" ? CUSTO_PARCELAMENTO : 0));
}

/** Decisões em texto, para telas e relatórios. Vazio nas turmas sem estes campos. */
export function descreverQuatroPs(d: DecisaoQuatroPs | null | undefined): { rotulo: string; valor: string }[] {
  if (!d) return [];
  const l: { rotulo: string; valor: string }[] = [];
  const g = GARANTIAS.find((x) => x.id === d.garantia);
  if (g) l.push({ rotulo: "Garantia", valor: g.nome });
  const p = PARCELAMENTOS.find((x) => x.id === d.parcelamento);
  if (p) l.push({ rotulo: "Forma de pagamento", valor: p.nome });
  const e = PRAZOS_ENTREGA.find((x) => x.id === d.prazoEntrega);
  if (e) l.push({ rotulo: "Prazo de entrega on-line", valor: e.nome });
  if (d.descontoPromocional != null) l.push({ rotulo: "Desconto da semana", valor: d.descontoPromocional > 0 ? `${d.descontoPromocional}%` : "Sem desconto" });
  return l;
}
