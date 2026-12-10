export interface Product {
  id: string;
  name: string;
  description: string;
  targetAudience: string;
  orderIndex: number;
}

export interface MarketSector {
  id: string;
  name: string;
  description: string;
  marketSize: number;
  growthRate: number;
  /**
   * Fonte dos números reais (pedido do professor, out/2026). Atualização
   * anual lembrada por tarefa agendada (15 de julho).
   */
  fonte?: {
    tamanho: string;
    crescimento: string;
    ano: number;
    estimativa?: boolean;
  };
  /** Consumidores potenciais estimados (calculado abaixo do array). */
  consumidoresPotenciais?: number;
  fonteConsumidores?: string;
  averageMargin: number;
  /**
   * Dados reais (out/2026) para o motor competitivo — mantidos ao lado de
   * averageMargin (que segue em uso nas telas e recomendações atuais) para
   * não alterar nada antes de o motor novo entrar.
   * margemBruta: (receita − custo dos produtos) ÷ receita, em %.
   * margemLiquida: lucro líquido ÷ receita, em %.
   */
  margemBruta?: number;
  margemLiquida?: number;
  fonteMargem?: string;
  /** Verba de marketing como % da receita (método da porcentagem sobre vendas). */
  verbaMarketingPct?: number;
  fonteVerbaMarketing?: string;
  competitionLevel: "baixa" | "media" | "alta";
  businessTypes: string[];
  categories: {
    id: string;
    name: string;
    description: string;
    averagePrice: number;
    demandLevel: "baixa" | "media" | "alta";
    /** Unidade de venda à qual o preço se refere (out/2026). */
    unidade?: string;
    /** Fonte e data do preço médio (pedido do professor: "nada inventado"). */
    fontePreco?: string;
    /** Confiança da fonte: alta (institucional), media (levantamento amplo), baixa (poucas ofertas). */
    confiancaPreco?: "alta" | "media" | "baixa";
  }[];
  products?: Product[];
  trends: string[];
  challenges: string[];
  opportunities: string[];
}

export const marketSectors: MarketSector[] = [
  {
    id: "eletronicos",
    name: "Eletrônicos e Tecnologia",
    description: "Produtos eletrônicos de consumo, computadores, smartphones e acessórios",
    marketSize: 227000000000,
    growthRate: 11.0,
    fonte: {
      tamanho: "Abinee: faturamento da indústria elétrica e eletrônica em 2024",
      crescimento: "Abinee: crescimento de 11% do faturamento em 2024",
      ano: 2024,
    },
    averageMargin: 25,
    margemBruta: 18.6,
    margemLiquida: 1.7,
    fonteMargem: "Damodaran (NYU Stern), Margins by Sector – Emerging Markets, jan. 2026, categoria Electronics (Consumer & Office)",
    verbaMarketingPct: 9.5,
    fonteVerbaMarketing: "Gartner CMO Spend Survey 2025 (América do Norte e Europa), manufatura",
    competitionLevel: "alta",
    businessTypes: ["B2C", "B2B", "Híbrido"],
    categories: [
      {
        id: "smartphone",
        name: "Smartphone",
        description: "Telefone celular inteligente de última geração",
        averagePrice: 2557,
        demandLevel: "alta",
        unidade: "unidade",
        fontePreco: "IDC Brasil, ticket médio de smartphones, 1º trim. 2025",
        confiancaPreco: "alta"
      },
      {
        id: "tablet",
        name: "Tablet",
        description: "Dispositivo portátil com tela sensível ao toque",
        averagePrice: 1573,
        demandLevel: "media",
        unidade: "unidade",
        fontePreco: "IDC Brasil, ticket médio de tablets, 3º trim. 2023",
        confiancaPreco: "media"
      },
      {
        id: "notebook",
        name: "Notebook",
        description: "Computador portátil para trabalho e entretenimento",
        averagePrice: 3430,
        demandLevel: "alta",
        unidade: "unidade",
        fontePreco: "IDC Brazil PCs Tracker, preço médio de notebooks, 4º trim. 2022",
        confiancaPreco: "media"
      },
      {
        id: "smartwatch",
        name: "Smartwatch",
        description: "Relógio inteligente com funcionalidades conectadas",
        averagePrice: 1564,
        demandLevel: "media",
        unidade: "unidade",
        fontePreco: "IDC Brasil, ticket médio de smartwatches básicos, 2º trim. 2023",
        confiancaPreco: "media"
      }
    ],
    trends: [
      "Crescimento de IoT e dispositivos conectados",
      "5G impulsionando vendas de smartphones",
      "Trabalho remoto aumentando demanda por notebooks"
    ],
    challenges: [
      "Alta volatilidade cambial afeta preços",
      "Rápida obsolescência tecnológica",
      "Competição acirrada de marcas globais"
    ],
    opportunities: [
      "Mercado de usados e recondicionados em crescimento",
      "Acessórios e periféricos com margens melhores",
      "Serviços de garantia estendida e suporte"
    ]
  },
  {
    id: "saude",
    name: "Saúde e Bem-estar",
    description: "Suplementos vitamínicos, nutracêuticos e produtos wellness",
    marketSize: 160700000000,
    growthRate: 12.9,
    fonte: {
      tamanho: "CMED/Anvisa: faturamento do mercado farmacêutico em 2024",
      crescimento: "CMED/Anvisa: crescimento nominal de 12,9% em 2024",
      ano: 2024,
    },
    averageMargin: 52,
    margemBruta: 45.6,
    margemLiquida: 10.0,
    fonteMargem: "Damodaran (NYU Stern), Margins by Sector – Emerging Markets, jan. 2026, categoria Healthcare Products",
    verbaMarketingPct: 9.0,
    fonteVerbaMarketing: "Gartner CMO Spend Survey 2025 (América do Norte e Europa), farmacêutico",
    competitionLevel: "media",
    businessTypes: ["B2C", "B2B"],
    categories: [
      {
        id: "vitamina-c",
        name: "Vitamina C",
        description: "Suplemento de vitamina C em cápsulas ou efervescente",
        averagePrice: 44.26,
        demandLevel: "alta",
        unidade: "frasco",
        fontePreco: "Levantamento de preços em lojas online (mediana de 18 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "whey-protein",
        name: "Whey Protein",
        description: "Proteína isolada do soro do leite para ganho muscular",
        averagePrice: 177.9,
        demandLevel: "alta",
        unidade: "pote 900 g",
        fontePreco: "Levantamento de preços em lojas online (mediana de 24 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "omega-3",
        name: "Ômega 3",
        description: "Suplemento de óleo de peixe para saúde cardiovascular",
        averagePrice: 75.91,
        demandLevel: "alta",
        unidade: "frasco",
        fontePreco: "Levantamento de preços em lojas online (mediana de 21 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "probiotico",
        name: "Probiótico",
        description: "Suplemento probiótico para saúde intestinal",
        averagePrice: 72.89,
        demandLevel: "media",
        unidade: "frasco",
        fontePreco: "Levantamento de preços em lojas online (mediana de 11 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      }
    ],
    trends: [
      "Crescimento do mercado wellness",
      "Autocuidado e prevenção em alta",
      "Suplementação personalizada"
    ],
    challenges: [
      "Regulação ANVISA para suplementos",
      "Necessidade de registro de produtos",
      "Concorrência de importados"
    ],
    opportunities: [
      "Nicho de suplementos naturais",
      "Assinaturas e vendas recorrentes",
      "Educação e conteúdo sobre saúde"
    ]
  },
  {
    id: "pets",
    name: "Pet Care",
    description: "Produtos e serviços para animais de estimação",
    marketSize: 77000000000,
    growthRate: 12.1,
    fonte: {
      tamanho: "Abinpet/Instituto Pet Brasil: faturamento previsto do mercado pet em 2024",
      crescimento: "Abinpet/Instituto Pet Brasil: crescimento de 12,1% em 2024",
      ano: 2024,
    },
    averageMargin: 42,
    margemBruta: 32.1,
    margemLiquida: 3.5,
    fonteMargem: "Damodaran (NYU Stern), Margins by Sector – Emerging Markets, jan. 2026, categoria Retail (Special Lines), aproximação: a base não tem categoria pet",
    verbaMarketingPct: 7.7,
    fonteVerbaMarketing: "Gartner CMO Spend Survey 2025 (América do Norte e Europa), média geral",
    competitionLevel: "media",
    businessTypes: ["B2C", "B2B"],
    categories: [
      {
        id: "racao-premium",
        name: "Ração seca",
        description: "Ração seca para cães e gatos (econômica, premium ou super premium, conforme a qualidade escolhida)",
        averagePrice: 175.89,
        demandLevel: "alta",
        unidade: "saco 15 kg",
        fontePreco: "Levantamento de preços em lojas online (mediana de 21 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "petisco",
        name: "Petisco",
        description: "Snacks e petiscos naturais para pets",
        averagePrice: 29.0,
        demandLevel: "alta",
        unidade: "pacote 500 g",
        fontePreco: "Levantamento de preços em lojas online (mediana de 27 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "brinquedo-pet",
        name: "Brinquedo",
        description: "Brinquedos interativos e educativos",
        averagePrice: 21.76,
        demandLevel: "media",
        unidade: "unidade (mordedor)",
        fontePreco: "Levantamento de preços em lojas online (mediana de 25 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      },
      {
        id: "caminha",
        name: "Caminha",
        description: "Cama confortável para cães e gatos",
        averagePrice: 67.85,
        demandLevel: "media",
        unidade: "unidade",
        fontePreco: "Levantamento de preços em lojas online (mediana de 23 ofertas, comparador Buscapé), 17/10/2026",
        confiancaPreco: "media"
      }
    ],
    trends: [
      "Humanização dos pets (pet parents)",
      "Produtos premium e gourmet",
      "Telemedicina veterinária"
    ],
    challenges: [
      "Sazonalidade em alguns produtos",
      "Necessidade de aprovação MAPA",
      "Logística de produtos perecíveis"
    ],
    opportunities: [
      "Assinaturas de produtos pet",
      "Seguros e planos de saúde pet",
      "E-commerce especializado"
    ]
  },
];

/**
 * Consumidores potenciais (pedido do professor, out/2026). Quando há base
 * conhecida, usa-se o público do setor; senão, a população do país (IBGE:
 * 213,4 milhões em 1º/07/2025), e o professor pode refinar para um nicho.
 * Para eletrônicos e móveis, a estimativa é o tamanho do mercado ÷ preço
 * médio das categorias do setor no jogo.
 */
export const POPULACAO_BRASIL = 213_400_000;
const BASE_CONSUMIDORES: Record<string, { valor: number; fonte: string }> = {
};
export const FONTE_CONSUMIDORES: Record<string, string> = {};
// (o texto da fonte também vai em setor.fonteConsumidores, para a tela)
for (const setor of marketSectors) {
  const base = BASE_CONSUMIDORES[setor.id];
  if (base) {
    setor.consumidoresPotenciais = base.valor;
    FONTE_CONSUMIDORES[setor.id] = base.fonte;
    setor.fonteConsumidores = base.fonte;
    continue;
  }
  const precos = setor.categories.map((c) => c.averagePrice).filter((v) => v > 0);
  const precoMedio = precos.length ? precos.reduce((x, y) => x + y, 0) / precos.length : 0;
  const estimado = precoMedio > 0 ? Math.round(setor.marketSize / precoMedio) : POPULACAO_BRASIL;
  if (estimado < POPULACAO_BRASIL) {
    setor.consumidoresPotenciais = estimado;
    FONTE_CONSUMIDORES[setor.id] = "Estimativa: tamanho do mercado ÷ preço médio das categorias do setor no jogo";
  } else {
    setor.consumidoresPotenciais = POPULACAO_BRASIL;
    FONTE_CONSUMIDORES[setor.id] = "População do Brasil (IBGE, 1º/07/2025); refine se o produto atender a um nicho";
  }
  setor.fonteConsumidores = FONTE_CONSUMIDORES[setor.id];
}

export interface TargetAudience {
  socialClass: {
    id: string;
    name: string;
    description: string;
    monthlyIncome: string;
    buyingBehavior: string;
  }[];
  ageRanges: {
    id: string;
    name: string;
    range: string;
    characteristics: string;
  }[];
  profiles: {
    id: string;
    name: string;
    description: string;
    preferredChannels: string[];
  }[];
}

export const targetAudiences: TargetAudience = {
  socialClass: [
    {
      id: "classe_a",
      name: "Classe A",
      description: "Alta renda, padrão de vida elevado",
      monthlyIncome: "Acima de R$ 20.000",
      buyingBehavior: "Valoriza qualidade, exclusividade e status. Menos sensível a preço."
    },
    {
      id: "classe_b",
      name: "Classe B",
      description: "Média-alta renda, consumo diversificado",
      monthlyIncome: "R$ 10.000 - R$ 20.000",
      buyingBehavior: "Busca equilíbrio entre qualidade e preço. Valoriza marcas reconhecidas."
    },
    {
      id: "classe_c",
      name: "Classe C",
      description: "Classe média, maior segmento populacional",
      monthlyIncome: "R$ 4.000 - R$ 10.000",
      buyingBehavior: "Sensível a preço mas aspira produtos melhores. Busca promoções e parcelamento."
    },
    {
      id: "classe_d",
      name: "Classe D",
      description: "Baixa renda, consumo básico",
      monthlyIncome: "R$ 2.000 - R$ 4.000",
      buyingBehavior: "Muito sensível a preço. Prioriza necessidades básicas e durabilidade."
    },
    {
      id: "classe_e",
      name: "Classe E",
      description: "Renda muito baixa, consumo essencial",
      monthlyIncome: "Até R$ 2.000",
      buyingBehavior: "Extremamente sensível a preço. Compra apenas essencial."
    }
  ],
  ageRanges: [
    {
      id: "gen_z",
      name: "Geração Z (16-26 anos)",
      range: "16-26 anos",
      characteristics: "Nativos digitais, valorizam autenticidade, sustentabilidade e diversidade. Influenciados por redes sociais."
    },
    {
      id: "millennials",
      name: "Millennials (27-42 anos)",
      range: "27-42 anos",
      characteristics: "Conectados, valorizam experiências sobre posses. Buscam conveniência e personalização."
    },
    {
      id: "gen_x",
      name: "Geração X (43-58 anos)",
      range: "43-58 anos",
      characteristics: "Equilibram tradição e inovação. Valorizam qualidade e boa relação custo-benefício."
    },
    {
      id: "boomers",
      name: "Baby Boomers (59-77 anos)",
      range: "59-77 anos",
      characteristics: "Leais a marcas, valorizam atendimento presencial. Crescente presença digital."
    },
    {
      id: "kids",
      name: "Crianças (0-15 anos)",
      range: "0-15 anos",
      characteristics: "Influenciadores de compra familiar. Atraídos por personagens e gamificação."
    }
  ],
  profiles: [
    {
      id: "jovens_urbanos",
      name: "Jovens Urbanos",
      description: "Moradores de grandes cidades, conectados, buscam tendências",
      preferredChannels: ["Instagram", "TikTok", "E-commerce", "Influencers"]
    },
    {
      id: "familias",
      name: "Famílias",
      description: "Decisão de compra compartilhada, priorizam praticidade e valor",
      preferredChannels: ["Facebook", "WhatsApp", "Supermercados", "TV"]
    },
    {
      id: "profissionais",
      name: "Profissionais",
      description: "Foco em produtividade e desenvolvimento, alto poder aquisitivo",
      preferredChannels: ["LinkedIn", "E-commerce", "Lojas especializadas"]
    },
    {
      id: "aposentados",
      name: "Aposentados",
      description: "Tempo livre, buscam qualidade de vida e saúde",
      preferredChannels: ["TV", "Rádio", "Lojas físicas", "Recomendações"]
    },
    {
      id: "estudantes",
      name: "Estudantes",
      description: "Renda limitada, buscam promoções e marcas jovens",
      preferredChannels: ["Redes sociais", "Apps", "Marketplaces"]
    },
    {
      id: "empreendedores",
      name: "Empreendedores",
      description: "Buscam soluções B2B, valorizam ROI e eficiência",
      preferredChannels: ["LinkedIn", "Google", "Feiras", "Networking"]
    }
  ]
};

export const businessTypes = [
  {
    id: "b2c",
    name: "B2C (Business to Consumer)",
    description: "Venda direta para consumidores finais",
    characteristics: [
      "Volume de vendas maior",
      "Ticket médio menor",
      "Decisão de compra mais rápida",
      "Marketing focado em emoção e lifestyle",
      "Canais: varejo, e-commerce, redes sociais"
    ],
    examples: "Lojas de roupas, supermercados, farmácias, e-commerce"
  },
  {
    id: "b2b",
    name: "B2B (Business to Business)",
    description: "Venda entre empresas",
    characteristics: [
      "Volume de vendas menor",
      "Ticket médio maior",
      "Decisão de compra mais longa (comitê)",
      "Marketing focado em ROI e eficiência",
      "Canais: vendedores, distribuidores, feiras"
    ],
    examples: "Fornecedores industriais, atacadistas, softwares corporativos"
  },
  {
    id: "hibrido",
    name: "Híbrido (B2C + B2B)",
    description: "Opera em ambos os mercados simultaneamente",
    characteristics: [
      "Estratégias diferenciadas por segmento",
      "Maior complexidade operacional",
      "Diversificação de receita",
      "Precificação diferenciada",
      "Canais múltiplos e integrados"
    ],
    examples: "Papelarias, lojas de materiais de construção, tecnologia"
  }
];

export const competitionLevels = [
  {
    id: "baixa",
    name: "Concorrência Baixa",
    description: "Mercado com poucos competidores estabelecidos",
    implications: [
      "Margens de lucro potencialmente maiores",
      "Menor necessidade de investimento em marketing",
      "Risco de entrada de novos competidores",
      "Maior poder de precificação"
    ]
  },
  {
    id: "media",
    name: "Concorrência Média",
    description: "Mercado equilibrado com diversos competidores",
    implications: [
      "Necessidade de diferenciação clara",
      "Margens moderadas",
      "Investimento balanceado em marketing",
      "Foco em qualidade e atendimento"
    ]
  },
  {
    id: "alta",
    name: "Concorrência Alta",
    description: "Mercado saturado com muitos competidores",
    implications: [
      "Margens apertadas",
      "Alto investimento em marketing necessário",
      "Diferenciação crítica para sobrevivência",
      "Guerra de preços frequente"
    ]
  }
];
