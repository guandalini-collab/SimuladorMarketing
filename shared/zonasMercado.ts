/**
 * Mercado por zonas geográficas (pendência 27; decisão do professor em
 * 09/12/2026, regras aprovadas em 10/12/2026). Só para turmas novas
 * (shared/regrasTurma.ts → turmaComMercadoPorZonas).
 *
 * Regras (detalhes e fontes em docs-claude/projeto/claude/proposta-regras-pendencia-27.md):
 * 1. Zonas sem sobreposição, pela população do Censo 2022 (IBGE, tabela 4709).
 * 2. Lembrança de marca por zona, ligada à abrangência de cada mídia.
 * 3. Custo logístico por zona, sobre a receita vendida nela (degraus da
 *    tabela de contrato dos Correios de 12/04/2025; nível do ILOS, 2026).
 * 4. Economia de escala pelo volume vendido (10% a cada vez que o volume
 *    dobra; piso 0,95 e teto 1,25; Hooley, cap. 10; Takahashi, 2013; PBL, 2008).
 * 5. Tipo de produto (Kotler e Armstrong, 2015, Tabela 8.1) muda quantos
 *    canais são necessários para alcançar o mercado.
 * Os números marcados como PARÂMETRO DO MODELO são hipóteses do simulador.
 */

export type ZonaId = "fw" | "rs" | "sul" | "br";

export interface Zona {
  id: ZonaId;
  nome: string;
  /** População residente, Censo 2022 (IBGE, tabela 4709, variável 93). */
  populacao: number;
}

/** Zonas sem sobreposição: FW; restante do RS; SC e PR; restante do Brasil. */
export const ZONAS: Zona[] = [
  { id: "fw", nome: "Frederico Westphalen", populacao: 32_627 },
  { id: "rs", nome: "Restante do Rio Grande do Sul", populacao: 10_882_965 - 32_627 },
  { id: "sul", nome: "Santa Catarina e Paraná", populacao: 29_937_706 - 10_882_965 },
  { id: "br", nome: "Restante do Brasil", populacao: 203_080_756 - 29_937_706 },
];
export const POPULACAO_BRASIL_2022 = 203_080_756;

/** Parcela de cada zona na população do Brasil (0..1). */
export function parcelaDaZona(z: ZonaId): number {
  return (ZONAS.find((x) => x.id === z)?.populacao ?? 0) / POPULACAO_BRASIL_2022;
}

/**
 * Níveis de cobertura das turmas novas. Internacional sai; local também sai
 * (decisão do professor, 10/12/2026): todas as equipes começam no estadual.
 */
export const COBERTURAS_ZONAS = ["estadual", "regional", "nacional"] as const;

/** Ordem dos níveis, para o avanço de no máximo um nível por rodada. */
export const NIVEL_COBERTURA: Record<string, number> = { estadual: 1, regional: 2, nacional: 3 };

/** Nível máximo de cobertura permitido na rodada, dado o nível da rodada anterior (ausente = estadual). */
export function coberturaMaximaPermitida(coberturaAnterior: string | null | undefined): string {
  const anterior = NIVEL_COBERTURA[coberturaAnterior ?? ""] ?? 0;
  const max = Math.max(1, Math.min(3, anterior + 1));
  return COBERTURAS_ZONAS[anterior === 0 ? 0 : max - 1];
}

export const NOME_COBERTURA_ZONAS: Record<string, string> = {
  estadual: "Estadual (Rio Grande do Sul)",
  regional: "Regional (Região Sul: RS, SC e PR)",
  nacional: "Nacional (Brasil)",
};

/**
 * Zonas alcançadas por cada cobertura. `coberturaAntiga` = decisão gravada
 * com os níveis antigos (local, regional = RS, nacional, internacional),
 * usada só para simular turmas antigas com a regra nova.
 */
export function zonasDaCobertura(cobertura: string, coberturaAntiga = false): ZonaId[] {
  let c = cobertura;
  if (coberturaAntiga) c = c === "regional" ? "estadual" : c === "internacional" ? "nacional" : c;
  if (c === "internacional") c = "nacional";
  switch (c) {
    case "local": return ["fw", "rs"]; // nível extinto nas turmas novas: conta como estadual
    case "estadual": return ["fw", "rs"];
    case "regional": return ["fw", "rs", "sul"];
    case "nacional": return ["fw", "rs", "sul", "br"];
    default: return ["fw", "rs"];
  }
}

// ------------------------------------------------------------ mídias

export type AbrangenciaMidia = "local" | "estadual" | "sul" | "nacional" | "digital";

/**
 * PARÂMETRO DO MODELO: abrangência de cada mídia do catálogo (preços do RS).
 * Digital alcança todas as zonas cobertas; estadual, FW e o restante do RS;
 * local, só FW. Mídia desconhecida conta como digital. Os formatos de TV,
 * rádio e jornal com o sufixo " — Região Sul" ou " — Nacional" alcançam a
 * Região Sul ou o Brasil (turmas com mercado por zonas).
 */
const ABRANGENCIA_POR_NOME: Record<string, AbrangenciaMidia> = {
  "Google Ads": "digital",
  "Meta Ads": "digital",
  "Influenciador": "digital",
  "E-mail Marketing": "digital",
  "SMS Marketing": "digital",
  "Podcast": "digital",
  "Marketing de Conteúdo": "digital",
  "Assessoria de Imprensa": "digital",
  "Comunicados à Imprensa": "digital",
  "TV": "estadual",
  "Rádio": "estadual",
  "Jornal": "estadual",
  "Revista": "estadual",
  "Cinema": "estadual",
  "Painéis Digitais": "estadual",
  "Product Placement": "estadual",
  "Carro de Som": "local",
  "Panfletos e Flyers": "local",
  "Busdoor": "local",
  "Front Light": "local",
  "Outdoor": "local",
  "Mala Direta": "local",
  "Brindes": "local",
  "Telemarketing": "local",
  // Mídia exterior vendida por ponto ou veículo: alcança a cidade onde está.
  "Mobiliário Urbano": "local",
  "Empena": "local",
  "Envelopamento de Frota": "local",
  "Telas em Elevadores, Táxis e Metrô": "local",
  // Digital e programática: alcançam todas as regiões cobertas.
  "Bumper Ads": "digital",
  "Skippable Ads": "digital",
  "Stories/Reels/TikTok Ads": "digital",
  "Feed Ads": "digital",
  "Carrossel Ads": "digital",
  "Anúncios de Coleção": "digital",
  "Notificação Push": "digital",
  "Leaderboard": "digital",
  "Retângulo Médio (MPU)": "digital",
  "Half Page": "digital",
  "Skyscraper": "digital",
  "Billboard": "digital",
  "Interstitial": "digital",
  "Native Ads": "digital",
};

export const SUFIXO_MIDIA_SUL = " — Região Sul";
export const SUFIXO_MIDIA_NACIONAL = " — Nacional";

/** Formato de mídia que só existe nas turmas com mercado por zonas (TV, rádio e jornal fora do RS). */
export function midiaForaDoRS(formato: string | null | undefined): boolean {
  return !!formato && (formato.endsWith(SUFIXO_MIDIA_SUL) || formato.endsWith(SUFIXO_MIDIA_NACIONAL));
}

export function abrangenciaDaMidia(nome: string | undefined, formato?: string | null): AbrangenciaMidia {
  if (formato?.endsWith(SUFIXO_MIDIA_SUL)) return "sul";
  if (formato?.endsWith(SUFIXO_MIDIA_NACIONAL)) return "nacional";
  // Formatos digitais vendidos pelas emissoras de rádio.
  if (nome === "Rádio" && formato && /podcast|streaming|mídia social/i.test(formato)) return "digital";
  return (nome && ABRANGENCIA_POR_NOME[nome]) || "digital";
}

/** Zonas que cada abrangência de mídia alcança (antes de cruzar com a cobertura). */
export const ZONAS_DA_ABRANGENCIA: Record<AbrangenciaMidia, ZonaId[]> = {
  local: ["fw"],
  estadual: ["fw", "rs"],
  sul: ["fw", "rs", "sul"],
  nacional: ["fw", "rs", "sul", "br"],
  digital: ["fw", "rs", "sul", "br"],
};

/**
 * Preço da TV (e, por aproximação, do rádio e do jornal) fora do RS,
 * proporcional à audiência: na prática do mercado o preço acompanha a
 * audiência entregue (custo por ponto). Representatividade do ponto de
 * audiência em 2026, domicílios com TV (Kantar IBOPE Media, via Meio &
 * Mensagem, 18/12/2025): Gde. Porto Alegre 15.961; Gde. Curitiba 12.511;
 * Gde. Florianópolis 5.672; 15 mercados (nacional) 277.670.
 * [Prática de mercado; rádio e jornal: aproximação pela audiência de TV]
 * Conferência: TV 30s no RS R$ 30.000 × 17,4 ≈ R$ 522 mil, entre o Jornal
 * Hoje (R$ 298.700) e o Jornal Nacional (R$ 1.043.800) da tabela nacional
 * da Globo de nov/2025.
 */
export const MULTIPLICADOR_PRECO_SUL = (15_961 + 12_511 + 5_672) / 15_961;
export const MULTIPLICADOR_PRECO_NACIONAL = 277_670 / 15_961;

type InfoMidia = string | { nome: string; formato?: string | null };

/** Soma dos orçamentos das mídias por abrangência (R$). */
export function investimentoPorAbrangencia(
  orcamentos: Record<string, number>,
  midias: Record<string, InfoMidia>,
): Record<AbrangenciaMidia, number> {
  const r: Record<AbrangenciaMidia, number> = { local: 0, estadual: 0, sul: 0, nacional: 0, digital: 0 };
  for (const [id, v] of Object.entries(orcamentos ?? {})) {
    const n = Number(v) || 0;
    if (n <= 0) continue;
    const info = midias[id];
    const nome = typeof info === "string" ? info : info?.nome;
    const formato = typeof info === "string" ? undefined : info?.formato;
    r[abrangenciaDaMidia(nome, formato)] += n;
  }
  return r;
}

// ------------------------------------------------------------ logística

/**
 * Degraus do frete por zona, pelas proporções da tabela de contrato dos
 * Correios (SEDEX contrato, 4 a 5 kg, vigência 12/04/2025; origem no interior
 * do RS): local 1,0; estadual 1,6; SC e PR ≈ I1 (4,87); restante do Brasil ≈
 * média de I1 a I4 (6,77). [Prática de mercado]
 */
export const DEGRAU_FRETE: Record<ZonaId, number> = { fw: 1, rs: 1.6, sul: 4.87, br: (4.87 + 5.93 + 7.52 + 8.75) / 4 };

/**
 * Custo logístico médio de uma empresa de cobertura nacional (% da receita),
 * ILOS 2026: tecnologia 3%; média geral 9,5% (setores sem dado divulgado).
 * [Prática de mercado]
 */
export const LOGISTICA_MEDIA_SETOR: Record<string, number> = { eletronicos: 3 };
export const LOGISTICA_MEDIA_PADRAO = 9.5;

/** Percentual da receita vendida na zona gasto com logística (calibrado para a média nacional do setor). */
export function percentualFrete(setorId: string, zona: ZonaId): number {
  const media = LOGISTICA_MEDIA_SETOR[setorId] ?? LOGISTICA_MEDIA_PADRAO;
  const degrauMedioNacional = ZONAS.reduce((s, z) => s + parcelaDaZona(z.id) * DEGRAU_FRETE[z.id], 0);
  return (media / degrauMedioNacional) * DEGRAU_FRETE[zona];
}

/**
 * Logística da empresa de referência (cobertura estadual), em % da receita:
 * usada para recalibrar a despesa administrativa, para que a empresa média
 * continue com a margem líquida real do setor.
 */
export function percentualFreteReferencia(setorId: string): number {
  const fw = parcelaDaZona("fw"), rs = parcelaDaZona("rs");
  return (fw * percentualFrete(setorId, "fw") + rs * percentualFrete(setorId, "rs")) / (fw + rs);
}

// ------------------------------------------------------------ presença nos pontos de venda

/**
 * Distribuição numérica (percentual dos pontos de venda da zona que vendem a
 * marca; prática de mercado, Bendle et al., 2016). Ao entrar numa zona fora
 * do RS, a equipe começa com presença baixa e ganha presença a cada rodada em
 * que continua cobrindo a zona. PARÂMETROS DO MODELO.
 */
export const PRESENCA_INICIAL = 0.1;
export const CRESCIMENTO_PRESENCA = 0.05;

/** Presença na rodada seguinte, para quem continua cobrindo a zona. */
export function proximaPresenca(atual: number): number {
  return Math.min(1, atual + CRESCIMENTO_PRESENCA);
}

// ------------------------------------------------------------ escala

/** 10% de queda a cada vez que o volume dobra: expoente log2(0,9). */
export const EXPOENTE_ESCALA = Math.log2(0.9);
export const PISO_ESCALA = 0.95;
export const TETO_ESCALA = 1.25;

/**
 * Regiões que a empresa atende (RS conta como uma, com FW): estadual 1,
 * regional 2, nacional 3. Cada região nova exige estrutura própria (gestão
 * comercial, contratos com distribuidores e varejistas da região); por isso o
 * custo fixo dos canais e a parte fixa da despesa administrativa crescem com
 * o número de regiões. PARÂMETRO DO MODELO [Sem literatura para o valor].
 */
export function regioesAtendidas(cobertura: string): number {
  return Math.max(1, zonasDaCobertura(cobertura).filter((z) => z !== "fw").length);
}

/** Fator sobre o custo unitário pelo volume vendido em relação ao volume de referência. */
export function fatorEscala(volume: number, volumeReferencia: number): number {
  if (!(volumeReferencia > 0)) return 1;
  const r = Math.max(volume, 1) / volumeReferencia;
  const f = Math.pow(r, EXPOENTE_ESCALA);
  return Math.min(TETO_ESCALA, Math.max(PISO_ESCALA, Number.isFinite(f) ? f : 1));
}

// ------------------------------------------------------------ tipo de produto

export type TipoProduto = "conveniencia" | "compra-comparada";

/** Kotler e Armstrong (2015, Tabela 8.1) [Lida]. */
const TIPO_POR_CATEGORIA: Record<string, TipoProduto> = {
  smartphone: "compra-comparada",
  tablet: "compra-comparada",
  notebook: "compra-comparada",
  smartwatch: "compra-comparada",
  caminha: "compra-comparada",
  "vitamina-c": "conveniencia",
  "whey-protein": "conveniencia",
  "omega-3": "conveniencia",
  probiotico: "conveniencia",
  "racao-premium": "conveniencia",
  petisco: "conveniencia",
  "brinquedo-pet": "conveniencia",
};

export function tipoDoProduto(categoriaId: string): TipoProduto {
  return TIPO_POR_CATEGORIA[categoriaId] ?? "compra-comparada";
}

/**
 * PARÂMETRO DO MODELO: coeficiente do alcance dos canais, 1 − e^(−k × nº de canais).
 * Conveniência (distribuição intensiva) precisa de muitos pontos; compra
 * comparada (seletiva) alcança o mercado com poucos canais. Regra anterior: 0,6.
 */
export const COEFICIENTE_CANAIS: Record<TipoProduto, number> = { conveniencia: 0.35, "compra-comparada": 0.9 };
