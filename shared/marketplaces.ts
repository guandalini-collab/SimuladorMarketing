/**
 * Dez/2026 (pendência 14b): marketplaces que a equipe escolhe no canal
 * "Marketplaces" (turmas criadas a partir de 09/12/2026).
 *
 * - comissaoPct: % do preço de venda cobrado pela plataforma em cada venda;
 * - tarifaFixaPorItem: R$ por unidade vendida (faixa de preço dos produtos
 *   de eletrônicos do Simula+, acima de R$ 500);
 * - acessosMilhoes: audiência do site em junho/2025, usada como alcance do
 *   marketplace dentro do canal (quanto do público de marketplaces a equipe
 *   alcança com as plataformas escolhidas).
 *
 * Fontes (acesso em 08/12/2026):
 * - Mercado Livre: página oficial "Tarifas de venda"
 *   (mercadolivre.com.br/landing/custos-de-venda/tarifas-de-venda): anúncio
 *   Clássico de 10% a 14%, conforme a categoria. A busca por categoria da
 *   página não abriu; usamos o ponto médio da faixa oficial (12%).
 * - Amazon: página oficial de preços (venda.amazon.com.br/precos), tabela
 *   "atualizada em 20/01/2025": Celulares 11%, PC 12%, Eletrônicos portáteis
 *   13%, Relógios 13%. Usamos 12% (média das quatro, arredondada). A
 *   mensalidade do plano Profissional (R$ 19) não entra.
 * - Shopee: Central de Educação do Vendedor, "Política de Comissão para
 *   vendedores CNPJ e CPF" (última atualização em 01/10/2026): vendedor CNPJ,
 *   item acima de R$ 500, 14% + R$ 26 por item.
 * - Magalu: o site oficial (universo.magalu.com) só informa "comissão por
 *   venda realizada, além do custo fixo por pedido", sem valores, e a
 *   comissão promocional de 9,9% para novos cadastros. Faixa de 12% a 20%
 *   segundo fonte secundária (ruacep.com.br, maio/2026) [Prática de mercado,
 *   fonte secundária]; usamos o ponto médio (16%). O custo fixo por pedido
 *   não é divulgado (lacuna; não cobrado).
 * - Audiência: levantamento do BTG com dados da Similarweb, junho/2025,
 *   divulgado por Times Brasil/DC News em 05/08/2025: Mercado Livre 242,7 mi
 *   de acessos, Amazon 163,6 mi, Shopee 139,6 mi, Magazine Luiza 45,9 mi.
 * - Casas Bahia e Americanas ficaram de fora: não há comissão publicada que
 *   pudesse ser lida (lacuna registrada).
 */
export interface Marketplace {
  id: string;
  nome: string;
  comissaoPct: number;
  tarifaFixaPorItem: number;
  acessosMilhoes: number;
}

export const MARKETPLACES: Marketplace[] = [
  { id: "mercadolivre", nome: "Mercado Livre", comissaoPct: 12, tarifaFixaPorItem: 0, acessosMilhoes: 242.7 },
  { id: "amazon", nome: "Amazon", comissaoPct: 12, tarifaFixaPorItem: 0, acessosMilhoes: 163.6 },
  { id: "shopee", nome: "Shopee", comissaoPct: 14, tarifaFixaPorItem: 26, acessosMilhoes: 139.6 },
  { id: "magalu", nome: "Magalu", comissaoPct: 16, tarifaFixaPorItem: 0, acessosMilhoes: 45.9 },
];

const TOTAL_ACESSOS = MARKETPLACES.reduce((s, m) => s + m.acessosMilhoes, 0);

/** Só os ids conhecidos, sem repetição. */
export function marketplacesValidos(ids: string[] | null | undefined): Marketplace[] {
  const set = new Set(ids ?? []);
  return MARKETPLACES.filter((m) => set.has(m.id));
}

/** Parte do público de marketplaces que as plataformas escolhidas alcançam (0..1). */
export function alcanceMarketplaces(ids: string[] | null | undefined): number {
  const escolhidos = marketplacesValidos(ids);
  return escolhidos.reduce((s, m) => s + m.acessosMilhoes, 0) / TOTAL_ACESSOS;
}

/**
 * Comissão média e tarifa fixa média das plataformas escolhidas, ponderadas
 * pela audiência (as vendas se dividem entre elas na proporção dos acessos).
 */
export function tarifasMarketplaces(ids: string[] | null | undefined): { comissao: number; tarifaFixa: number } {
  const escolhidos = marketplacesValidos(ids);
  const acessos = escolhidos.reduce((s, m) => s + m.acessosMilhoes, 0);
  if (acessos <= 0) return { comissao: 0, tarifaFixa: 0 };
  return {
    comissao: escolhidos.reduce((s, m) => s + (m.comissaoPct / 100) * m.acessosMilhoes, 0) / acessos,
    tarifaFixa: escolhidos.reduce((s, m) => s + m.tarifaFixaPorItem * m.acessosMilhoes, 0) / acessos,
  };
}
