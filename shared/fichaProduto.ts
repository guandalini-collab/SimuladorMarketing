/**
 * Ficha dos produtos (grupo G, nov/2026).
 *
 * Pedido do professor: o aluno escolhia "básico, médio ou premium" sem saber o
 * que isso significa para cada produto (é um celular barato? caro?
 * tecnológico?). A ficha descreve, para cada categoria de Eletrônicos, o que
 * cada nível de qualidade e de características representa em termos
 * concretos, e o custo unitário que o motor usa.
 *
 * As descrições são EXEMPLOS ILUSTRATIVOS de mercado (o tipo de aparelho que
 * costuma estar em cada nível), não especificações técnicas oficiais nem
 * dados de pesquisa. Os números (preço de referência, margem, fatores) são os
 * mesmos do motor competitivo e do Manual do Aluno (Apêndices A e C).
 */

export const FATOR_VALOR_QUALIDADE: Record<string, number> = { basico: 0.85, medio: 1.0, premium: 1.3 };
export const FATOR_VALOR_RECURSOS: Record<string, number> = { basico: 0.96, intermediario: 1.0, completo: 1.08 };
export const FATOR_CUSTO_QUALIDADE: Record<string, number> = { basico: 0.82, medio: 1.0, premium: 1.2 };
export const FATOR_CUSTO_RECURSOS: Record<string, number> = { basico: 0.94, intermediario: 1.0, completo: 1.08 };
/** Tributos sobre vendas usados no motor (alíquota simplificada). */
const TRIBUTOS = 0.12;

export interface FichaCategoria {
  /** Nome de cada nível de qualidade quando o mercado usa nomes próprios (ex.: ração econômica, premium e super premium). */
  rotulosQualidade?: Record<"basico" | "medio" | "premium", string>;
  qualidade: Record<"basico" | "medio" | "premium", string>;
  recursos: Record<"basico" | "intermediario" | "completo", string>;
}

export const FICHAS_ELETRONICOS: Record<string, FichaCategoria> = {
  smartphone: {
    qualidade: {
      basico: "Aparelho de entrada: corpo em plástico, componentes de menor custo e vida útil mais curta",
      medio: "Intermediário: acabamento e componentes no padrão mais vendido do mercado",
      premium: "Topo de linha: vidro e metal, componentes de maior durabilidade e resistência à água",
    },
    recursos: {
      basico: "Uma câmera simples, tela HD+, pouca memória e armazenamento",
      intermediario: "Duas ou mais câmeras, tela Full HD, 5G e armazenamento médio",
      completo: "Câmeras múltiplas com zoom óptico, tela de alta taxa de atualização, carregamento rápido e NFC",
    },
  },
  notebook: {
    qualidade: {
      basico: "Entrada: carcaça plástica, construção simples, para navegação e documentos",
      medio: "Intermediário: construção no padrão de estudo e trabalho do dia a dia",
      premium: "Topo de linha: carcaça metálica, mais leve e resistente, melhor teclado e tela",
    },
    recursos: {
      basico: "Processador de entrada, pouca memória, armazenamento menor e tela HD",
      intermediario: "Processador intermediário, SSD e tela Full HD",
      completo: "Processador de alto desempenho, mais memória, placa de vídeo dedicada ou tela de alta resolução",
    },
  },
  tablet: {
    qualidade: {
      basico: "Entrada: corpo em plástico, componentes de menor custo",
      medio: "Intermediário: acabamento e componentes no padrão mais vendido do mercado",
      premium: "Topo de linha: corpo em metal, tela e componentes de maior qualidade",
    },
    recursos: {
      basico: "Tela de 8 a 10 polegadas, para vídeo, leitura e navegação",
      intermediario: "Tela maior e de melhor resolução, mais armazenamento",
      completo: "Suporte a caneta e teclado, conexão móvel e tela de alta resolução",
    },
  },
  smartwatch: {
    qualidade: {
      basico: "Entrada: caixa e pulseira em plástico, menor resistência",
      medio: "Intermediário: acabamento no padrão mais vendido do mercado",
      premium: "Topo de linha: caixa em metal ou titânio, vidro mais resistente",
    },
    recursos: {
      basico: "Contador de passos, notificações e frequência cardíaca",
      intermediario: "GPS integrado e mais modos de exercício",
      completo: "GPS, conexão móvel (eSIM), pagamento por aproximação e sensores avançados de saúde",
    },
  },
};

/**
 * Pet Care (dez/2026, decisão do professor em 09/12): a categoria "Ração
 * Premium" passou a se chamar "Ração seca" (o id continua "racao-premium" para
 * preservar o histórico). O mercado divide a ração em econômica, premium e
 * super premium — classificação comercial, sem regulamentação oficial
 * [Prática de mercado: Petlove e Itatiaia, consultadas em 09/12/2026]. Os
 * níveis do motor continuam básico/médio/premium; só o nome mostrado muda.
 * O preço de referência (mediana de ofertas de "ração premium", 15 kg) fica
 * no nível do meio.
 */
export const FICHAS_PETS: Record<string, FichaCategoria> = {
  "racao-premium": {
    rotulosQualidade: { basico: "Econômica", medio: "Premium", premium: "Super premium" },
    qualidade: {
      basico: "Econômica: ingredientes de menor custo, menor digestibilidade; o animal precisa comer mais gramas por dia",
      medio: "Premium: proteína de melhor qualidade e boa digestibilidade, padrão mais vendido em pet shops",
      premium: "Super premium: proteína de origem animal selecionada, alta digestibilidade, nutracêuticos (ex.: condroitina e glucosamina)",
    },
    recursos: {
      basico: "Uma fórmula para todas as idades e portes",
      intermediario: "Fórmulas por idade (filhote, adulto, idoso) e por porte",
      completo: "Fórmulas por idade, porte e necessidade específica (castrado, pele sensível, controle de peso)",
    },
  },
};

/**
 * Saúde e Bem-estar (dez/2026). Exemplos ilustrativos. Suplemento alimentar só
 * pode trazer alegações autorizadas (Anvisa, RDC 243/2018 e IN 28/2018); por
 * isso os níveis diferem em ingrediente, dose, forma, sabor e embalagem, sem
 * promessa de efeito terapêutico.
 */
export const FICHAS_SAUDE: Record<string, FichaCategoria> = {
  "vitamina-c": {
    qualidade: {
      basico: "Entrada: ácido ascórbico comum, comprimido simples e embalagem econômica",
      medio: "Intermediário: matéria-prima e controle de qualidade no padrão mais vendido em farmácias",
      premium: "Topo de linha: matéria-prima de maior pureza, com laudo por lote e menos aditivos",
    },
    recursos: {
      basico: "Só vitamina C, em comprimido",
      intermediario: "Comprimido efervescente ou mastigável, com sabor",
      completo: "Vitamina C combinada com zinco e vitamina D, em mais de uma forma e sabor",
    },
  },
  "whey-protein": {
    qualidade: {
      basico: "Entrada: proteína concentrada, com mais carboidrato e gordura por dose",
      medio: "Intermediário: concentrada de maior teor de proteína, padrão mais vendido do mercado",
      premium: "Topo de linha: isolada ou hidrolisada, com alto teor de proteína por dose e laudo por lote",
    },
    recursos: {
      basico: "Um ou dois sabores, embalagem simples",
      intermediario: "Vários sabores e melhor dissolução na água",
      completo: "Vários sabores, versão sem lactose, opção em dose individual e em pote",
    },
  },
  "omega-3": {
    qualidade: {
      basico: "Entrada: óleo de peixe comum, com menor concentração de EPA e DHA por cápsula",
      medio: "Intermediário: concentração de EPA e DHA no padrão mais vendido do mercado",
      premium: "Topo de linha: óleo de alta concentração de EPA e DHA, com certificação de pureza",
    },
    recursos: {
      basico: "Cápsula grande, frasco com menos unidades",
      intermediario: "Cápsula menor, com vitamina E e frasco para mais dias",
      completo: "Cápsula sem odor, versões para crianças e adultos e dose diária em uma só cápsula",
    },
  },
  probiotico: {
    qualidade: {
      basico: "Entrada: uma cepa, com menor contagem de microrganismos vivos (UFC) por dose",
      medio: "Intermediário: cepa identificada e contagem no padrão mais vendido do mercado",
      premium: "Topo de linha: cepas identificadas, contagem alta e garantida até o fim da validade",
    },
    recursos: {
      basico: "Cápsula ou sachê, uma única versão",
      intermediario: "Cápsula que dispensa geladeira, com embalagem para o mês",
      completo: "Várias cepas com fibras prebióticas, em cápsula, sachê e gotas",
    },
  },
};

/** Demais produtos de Pet Care (dez/2026). Exemplos ilustrativos. */
Object.assign(FICHAS_PETS, {
  petisco: {
    qualidade: {
      basico: "Entrada: farinhas e subprodutos, com corantes e aromatizantes artificiais",
      medio: "Intermediário: mais proteína animal, padrão mais vendido do mercado",
      premium: "Topo de linha: carne como ingrediente principal, sem corantes nem conservantes artificiais",
    },
    recursos: {
      basico: "Um sabor e um formato",
      intermediario: "Vários sabores e formatos por porte do animal",
      completo: "Linhas por finalidade (treino, mastigação, higiene bucal) e por porte",
    },
  },
  "brinquedo-pet": {
    qualidade: {
      basico: "Entrada: plástico ou pelúcia simples, de menor duração",
      medio: "Intermediário: borracha ou tecido reforçado, padrão mais vendido do mercado",
      premium: "Topo de linha: borracha natural ou náilon de alta resistência, atóxicos",
    },
    recursos: {
      basico: "Brinquedo simples (bola, pelúcia ou corda)",
      intermediario: "Com som ou textura, em tamanhos por porte",
      completo: "Interativo, com compartimento para petisco e níveis de dificuldade",
    },
  },
  caminha: {
    qualidade: {
      basico: "Entrada: tecido simples e enchimento de fibra, que achata mais rápido",
      medio: "Intermediário: tecido resistente e enchimento mais firme, padrão mais vendido do mercado",
      premium: "Topo de linha: espuma de alta densidade, tecido impermeável e costura reforçada",
    },
    recursos: {
      basico: "Um modelo, sem capa removível",
      intermediario: "Capa removível e lavável, tamanhos por porte",
      completo: "Capa removível e impermeável, base antiderrapante, bordas de apoio e várias estampas",
    },
  },
} satisfies Record<string, FichaCategoria>);

export function fichaDaCategoria(setorId: string | undefined, categoriaId: string | undefined): FichaCategoria | null {
  if (!categoriaId) return null;
  if (setorId === "eletronicos") return FICHAS_ELETRONICOS[categoriaId] ?? null;
  if (setorId === "saude") return FICHAS_SAUDE[categoriaId] ?? null;
  if (setorId === "pets") return FICHAS_PETS[categoriaId] ?? null;
  return null;
}

/** Nome do nível de qualidade para mostrar ao aluno (nome próprio do mercado, quando houver). */
export function rotuloQualidade(setorId: string | undefined, categoriaId: string | undefined, nivel: string, padrao: string): string {
  const r = fichaDaCategoria(setorId, categoriaId)?.rotulosQualidade;
  return (r && (r as Record<string, string>)[nivel]) || padrao;
}

/**
 * Custo unitário estimado na semana-base (antes do efeito do dólar e da
 * inflação), igual ao do motor: preço de referência × (1 − tributos) ×
 * (1 − margem bruta) × fator de qualidade × fator de características.
 */
export function custoUnitarioEstimado(precoReferencia: number, margemBrutaPct: number, qualidade: string, recursos: string): number {
  const base = precoReferencia * (1 - TRIBUTOS) * (1 - margemBrutaPct / 100);
  return base * (FATOR_CUSTO_QUALIDADE[qualidade] ?? 1) * (FATOR_CUSTO_RECURSOS[recursos] ?? 1);
}
