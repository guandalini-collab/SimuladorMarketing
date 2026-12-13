/**
 * Marcas reais por categoria (nov/2026, correções da Rodada 3) — só exibição.
 *
 * REGRA OBRIGATÓRIA DO PROFESSOR (09/11/2026): sobre marcas reais, não
 * inventar, não alucinar, não agradar. Cada número tem fonte, data e
 * critério. O que não tem fonte aberta fica como lacuna (null), sem
 * estimativa. Pesquisa feita em 10/11/2026; revisar antes de cada semestre.
 *
 * Tipos de dado:
 * - vendasBrasil: participação nas remessas/vendas no Brasil (fonte de mercado).
 * - usoBrasil: participação nos ACESSOS À INTERNET feitos por aparelhos da
 *   marca no Brasil (StatCounter). Mede aparelhos em uso, não vendas.
 *   Em Saúde e Pet Care (pesquisa de 13/12/2026), é a parcela de entrevistados
 *   que declaram usar a marca (AtlasIntel; Opinion Box). Também não mede vendas.
 * - mundial: participação no mercado mundial (remessas).
 * Estes números NÃO entram no cálculo do jogo (o motor é o mesmo de antes).
 */

export interface DadoComFonte {
  valor: number;
  fonte: string;
  periodo: string;
  criterio: string;
}

export interface MarcaReal {
  nome: string;
  vendasBrasil: DadoComFonte | null;
  usoBrasil: DadoComFonte | null;
  mundial: DadoComFonte | null;
  /** Fatos com fonte sobre a presença da marca no Brasil. */
  observacao?: string;
}

export interface ConcorrenciaDaCategoria {
  marcas: MarcaReal[];
  /** Concorrentes indiretos: produtos substitutos. */
  substitutos: string[];
  /** Novos entrantes no Brasil, com fonte; vazio quando não há registro em fonte aberta. */
  novosEntrantes: { nome: string; fonte: string }[];
  /** Avisos sobre lacunas de dados. */
  lacunas: string[];
  /** Fontes usadas (para a lista de referências da tela). */
  fontes: string[];
}

const OMDIA_BR_2025 = (valor: number): DadoComFonte => ({ valor, fonte: "Omdia (via MacMagazine, 17/02/2026)", periodo: "ano de 2025", criterio: "remessas de smartphones no Brasil" });
const STATCOUNTER_CEL = (valor: number): DadoComFonte => ({ valor, fonte: "StatCounter Global Stats", periodo: "outubro de 2026", criterio: "acessos à internet por celulares no Brasil (aparelhos em uso, não vendas)" });
const STATCOUNTER_TAB = (valor: number): DadoComFonte => ({ valor, fonte: "StatCounter Global Stats", periodo: "setembro de 2026", criterio: "acessos à internet por tablets no Brasil (aparelhos em uso, não vendas)" });
const OMDIA_TAB_MUNDO = (valor: number): DadoComFonte => ({ valor, fonte: "Omdia (via Mobile Time, 04/02/2026)", periodo: "ano de 2025", criterio: "remessas mundiais de tablets" });
const COUNTERPOINT_WATCH = (valor: number): DadoComFonte => ({ valor, fonte: "Counterpoint Research (via 9to5Mac, 26/02/2026)", periodo: "ano de 2025", criterio: "remessas mundiais de smartwatches" });

const LACUNA_BR = "A participação de cada marca nas vendas no Brasil é publicada apenas em relatórios pagos (IDC, Counterpoint, Omdia, GfK/NielsenIQ, Statista); onde não há fonte aberta, a tela mostra \"não divulgado\".";

export const CONCORRENCIA_ELETRONICOS: Record<string, ConcorrenciaDaCategoria> = {
  smartphone: {
    marcas: [
      { nome: "Samsung", vendasBrasil: OMDIA_BR_2025(40), usoBrasil: STATCOUNTER_CEL(31.68), mundial: null },
      { nome: "Motorola", vendasBrasil: OMDIA_BR_2025(24), usoBrasil: STATCOUNTER_CEL(16.18), mundial: null },
      { nome: "Xiaomi", vendasBrasil: OMDIA_BR_2025(16), usoBrasil: STATCOUNTER_CEL(15.88), mundial: null },
      { nome: "Apple", vendasBrasil: OMDIA_BR_2025(7), usoBrasil: STATCOUNTER_CEL(26.23), mundial: null },
      { nome: "Oppo", vendasBrasil: null, usoBrasil: STATCOUNTER_CEL(1.33), mundial: null, observacao: "Vendida oficialmente no Brasil (Canaltech, 05/07/2025)." },
      { nome: "realme", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Vendida oficialmente no Brasil (Canaltech, 05/07/2025)." },
      { nome: "Honor", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Chegou oficialmente ao Brasil em 2025 (Tecnoblog; Omdia)." },
      { nome: "Jovi (vivo)", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Marca da vivo no Brasil, com produção local desde 2025 (Canaltech; Mobile Time)." },
      { nome: "Infinix", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Produzida no Brasil em parceria com a Positivo (Tecnoblog); entre as cinco maiores no 1º semestre de 2026, segundo a Counterpoint citada pela Mobile Time (18/09/2026), sem percentual divulgado." },
      { nome: "Positivo", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Linha Twist de celulares de entrada (Canaltech)." },
    ],
    substitutos: ["Tablet com chip de celular", "Celular básico (sem sistema de aplicativos)"],
    novosEntrantes: [
      { nome: "Honor", fonte: "Omdia, mercado de smartphones da América Latina em 2025 (via Mobility India, 25/02/2026)" },
      { nome: "Oppo", fonte: "Omdia, mercado de smartphones da América Latina em 2025 (via Mobility India, 25/02/2026)" },
      { nome: "Jovi (vivo)", fonte: "Omdia, mercado de smartphones da América Latina em 2025 (via Mobility India, 25/02/2026)" },
    ],
    lacunas: [LACUNA_BR, "Unidades vendidas por marca no Brasil não são divulgadas em fonte aberta."],
    fontes: [
      "MACMAGAZINE. Apple ficou com 7% do mercado de smartphones no Brasil em 2025. 17 fev. 2026. Disponível em: https://macmagazine.com.br/post/2026/02/17/apple-ficou-com-7-do-mercado-de-smartphones-no-brasil-em-2025/. Acesso em: 10 nov. 2026.",
      "STATCOUNTER. Mobile vendor market share Brazil. Disponível em: https://gs.statcounter.com/vendor-market-share/mobile/brazil. Acesso em: 10 nov. 2026.",
      "CANALTECH. Quais celulares chineses você pode comprar legalmente no Brasil com garantia. 5 jul. 2025. Acesso em: 10 nov. 2026.",
      "MOBILITY INDIA. Latin America's smartphone market hits record 140.5 million units in 2025 (Omdia). 25 fev. 2026. Acesso em: 10 nov. 2026.",
      "MOBILE TIME. Smartphones no Brasil no 1º semestre de 2026 (Counterpoint). 18 set. 2026. Acesso em: 10 nov. 2026.",
    ],
  },
  notebook: {
    marcas: ["Lenovo", "Dell", "HP", "Positivo", "Samsung", "Acer", "Asus", "Apple", "Vaio", "Multilaser", "Avell"].map((nome) => ({
      nome,
      vendasBrasil: null,
      usoBrasil: null,
      mundial: null,
      observacao: nome === "Lenovo" ? "Citada como líder em computadores no Brasil (Bloomberg Línea), sem percentual divulgado." : undefined,
    })),
    substitutos: ["Computador de mesa (desktop)", "Tablet com teclado", "Chromebook"],
    novosEntrantes: [],
    lacunas: [LACUNA_BR, "Não há dado aberto de uso por marca para notebooks.", "A LG saiu do mercado de notebooks no Brasil (Tecnoblog) e não aparece na lista."],
    fontes: [
      "QUE NOTEBOOK COMPRAR. Melhores marcas de notebook vendidas oficialmente no Brasil. Atualizado em 20 ago. 2026. Acesso em: 10 nov. 2026.",
      "BLOOMBERG LÍNEA. Para descolar do mercado, Lenovo aposta em IA, empresas e serviços no Brasil. Acesso em: 10 nov. 2026.",
      "TECNOBLOG. LG abandona de vez o mercado de notebooks no Brasil. Acesso em: 10 nov. 2026.",
    ],
  },
  tablet: {
    marcas: [
      { nome: "Samsung", vendasBrasil: null, usoBrasil: STATCOUNTER_TAB(67.64), mundial: OMDIA_TAB_MUNDO(15) },
      { nome: "Apple", vendasBrasil: null, usoBrasil: STATCOUNTER_TAB(18.11), mundial: null, observacao: "Líder mundial em 2025 (45% no 4º trimestre, Omdia); a participação do ano inteiro não foi informada na fonte." },
      { nome: "Xiaomi", vendasBrasil: null, usoBrasil: STATCOUNTER_TAB(4.26), mundial: OMDIA_TAB_MUNDO(6) },
      { nome: "Lenovo", vendasBrasil: null, usoBrasil: STATCOUNTER_TAB(3.22), mundial: OMDIA_TAB_MUNDO(9) },
      { nome: "Vaio", vendasBrasil: null, usoBrasil: STATCOUNTER_TAB(1.94), mundial: null, observacao: "Tablet lançado no Brasil em parceria com a Positivo (Olhar Digital, 06/08/2025)." },
      { nome: "Positivo", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Linha de tablets Positivo Tab (Tecnoblog)." },
    ],
    substitutos: ["Notebook", "Smartphone de tela grande", "Leitor digital (e-reader)"],
    novosEntrantes: [],
    lacunas: [LACUNA_BR, "Huawei aparece no ranking mundial (7% em 2025, Omdia), mas não foi confirmada a venda oficial de tablets Huawei no Brasil."],
    fontes: [
      "STATCOUNTER. Tablet vendor market share Brazil. Disponível em: https://gs.statcounter.com/vendor-market-share/tablet/brazil. Acesso em: 10 nov. 2026.",
      "MOBILE TIME. Tablets têm alta nas vendas em 2025 com Apple na ponta (Omdia). 4 fev. 2026. Acesso em: 10 nov. 2026.",
      "OLHAR DIGITAL. VAIO lança tablet premium no Brasil em parceria com a Positivo. 6 ago. 2025. Acesso em: 10 nov. 2026.",
    ],
  },
  smartwatch: {
    marcas: [
      { nome: "Apple", vendasBrasil: null, usoBrasil: null, mundial: COUNTERPOINT_WATCH(23) },
      { nome: "Huawei", vendasBrasil: null, usoBrasil: null, mundial: COUNTERPOINT_WATCH(17), observacao: "Lançou o Watch GT 7 no Brasil (Tecnoblog)." },
      { nome: "Xiaomi", vendasBrasil: null, usoBrasil: null, mundial: COUNTERPOINT_WATCH(9) },
      { nome: "Samsung", vendasBrasil: null, usoBrasil: null, mundial: COUNTERPOINT_WATCH(7) },
      { nome: "Amazfit", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Loja oficial no Brasil (Mercado Livre)." },
      { nome: "Garmin", vendasBrasil: null, usoBrasil: null, mundial: null, observacao: "Loja oficial no Brasil (Mercado Livre, segundo TecMundo)." },
    ],
    substitutos: ["Pulseira inteligente (smartband)", "Relógio tradicional"],
    novosEntrantes: [],
    lacunas: [LACUNA_BR, "Não há dado aberto de uso por marca para smartwatches.", "Imoo tem 7% do mercado mundial em 2025 (Counterpoint), mas não foi confirmada a venda oficial no Brasil."],
    fontes: [
      "9TO5MAC. Nearly one in four smartwatches shipped in 2025 was an Apple Watch (Counterpoint). 26 fev. 2026. Acesso em: 10 nov. 2026.",
      "TECNOBLOG. Huawei lança Watch GT 7 e mais aparelhos no Brasil. Acesso em: 10 nov. 2026.",
    ],
  },
};

const ATLAS = (valor: number): DadoComFonte => ({ valor, fonte: "AtlasIntel (via O POVO, 29/01/2026)", periodo: "janeiro de 2026", criterio: "entrevistados que declaram usar a marca de suplementos, em qualquer produto, e não só whey (pesquisa com 1.289 adultos; mais de uma resposta possível; não mede vendas)" });
const OPINION_CAES = (valor: number): DadoComFonte => ({ valor, fonte: "Opinion Box, Mercado Pet no Brasil 2026", periodo: "coleta em fevereiro de 2026", criterio: "tutores de cães que declaram usar a marca de ração (mais de uma resposta possível; não mede vendas)" });
const OPINION_GATOS = (valor: number): DadoComFonte => ({ valor, fonte: "Opinion Box, Mercado Pet no Brasil 2026", periodo: "coleta em fevereiro de 2026", criterio: "nas marcas só para gatos, tutores de gatos que declaram usar a marca de ração (mais de uma resposta possível; não mede vendas)" });
const semDado = (nome: string, observacao?: string): MarcaReal => ({ nome, vendasBrasil: null, usoBrasil: null, mundial: null, observacao });
const CATALOGO_FARMACIAS = "À venda em redes de farmácias (Pague Menos, Drogal ou Drogaria São Paulo, consulta em 13/12/2026).";
const CATALOGO_COBASI = "À venda na Cobasi (consulta em 13/12/2026).";
const LACUNA_FARMA = "A participação de cada marca nas vendas no Brasil é publicada apenas em relatórios pagos (IQVIA, Close-Up, Euromonitor, NielsenIQ); onde não há fonte aberta, a tela mostra \"não divulgado\".";
const LACUNA_PET = "A participação de cada marca nas vendas no Brasil é publicada apenas em relatórios pagos (Euromonitor, NielsenIQ, Kantar); onde não há fonte aberta, a tela mostra \"não divulgado\".";
const ORDEM_SEM_RANKING = "A ordem da lista não é classificação: as marcas foram encontradas à venda em lojas, sem dado de vendas.";
const FONTE_FARMACIAS = "PAGUE MENOS; DROGAL; DROGARIA SÃO PAULO. Catálogos das lojas on-line. Acesso em: 13 dez. 2026.";
const FONTE_COBASI = "COBASI. Catálogo da loja on-line. Disponível em: https://www.cobasi.com.br. Acesso em: 13 dez. 2026.";

export const CONCORRENCIA_SAUDE: Record<string, ConcorrenciaDaCategoria> = {
  "vitamina-c": {
    marcas: [
      semDado("Redoxon", "Bayer. " + CATALOGO_FARMACIAS),
      semDado("Cewin (Targifor)", CATALOGO_FARMACIAS),
      semDado("Cenevit", "Legrand. " + CATALOGO_FARMACIAS),
      semDado("Aceviton", CATALOGO_FARMACIAS),
      semDado("Viter C", CATALOGO_FARMACIAS),
    ],
    substitutos: ["Frutas ricas em vitamina C (laranja, acerola, kiwi)", "Polivitamínico"],
    novosEntrantes: [],
    lacunas: [LACUNA_FARMA, ORDEM_SEM_RANKING],
    fontes: [FONTE_FARMACIAS],
  },
  "whey-protein": {
    marcas: [
      { nome: "Integralmédica", vendasBrasil: null, usoBrasil: ATLAS(33.6), mundial: null },
      { nome: "Max Titanium", vendasBrasil: null, usoBrasil: ATLAS(27.8), mundial: null },
      { nome: "Growth Supplements", vendasBrasil: null, usoBrasil: ATLAS(26.74), mundial: null },
      { nome: "Vitafor", vendasBrasil: null, usoBrasil: ATLAS(10.9), mundial: null },
      { nome: "Dux Nutrition", vendasBrasil: null, usoBrasil: ATLAS(10.5), mundial: null },
      { nome: "Essential Nutrition", vendasBrasil: null, usoBrasil: ATLAS(6.5), mundial: null },
      { nome: "Pura Vida", vendasBrasil: null, usoBrasil: ATLAS(5), mundial: null },
      { nome: "Atlhetica Nutrition", vendasBrasil: null, usoBrasil: ATLAS(4.3), mundial: null },
    ],
    substitutos: ["Alimentos ricos em proteína (ovo, leite, carnes)", "Bebida láctea proteica pronta", "Barra de proteína"],
    novosEntrantes: [],
    lacunas: [LACUNA_FARMA],
    fontes: ["O POVO. Creatina supera whey como suplemento mais consumido no Brasil; veja marcas (pesquisa AtlasIntel). 29 jan. 2026. Acesso em: 13 dez. 2026."],
  },
  "omega-3": {
    marcas: [
      semDado("Catarinense", CATALOGO_FARMACIAS),
      semDado("Vitafor (Omegafor)", CATALOGO_FARMACIAS),
      semDado("Equaliv", CATALOGO_FARMACIAS),
      semDado("Neo Química", CATALOGO_FARMACIAS),
      semDado("Marca própria de farmácia", "Ex.: Ômega 3 Drogaria São Paulo (consulta em 13/12/2026)."),
    ],
    substitutos: ["Peixes (sardinha, salmão, atum)", "Sementes (linhaça e chia)"],
    novosEntrantes: [],
    lacunas: [LACUNA_FARMA, ORDEM_SEM_RANKING],
    fontes: [FONTE_FARMACIAS],
  },
  probiotico: {
    marcas: [
      semDado("Enterogermina", "Sanofi. " + CATALOGO_FARMACIAS),
      semDado("Floratil", "FQM. " + CATALOGO_FARMACIAS),
      semDado("Culturelle", CATALOGO_FARMACIAS),
      semDado("Repoflor", CATALOGO_FARMACIAS),
      semDado("Florastor", CATALOGO_FARMACIAS),
      semDado("Probid", "Apsen. " + CATALOGO_FARMACIAS),
    ],
    substitutos: ["Iogurte", "Leite fermentado", "Kefir"],
    novosEntrantes: [],
    lacunas: [LACUNA_FARMA, ORDEM_SEM_RANKING, "Algumas marcas desta lista são registradas como medicamento, e não como suplemento alimentar."],
    fontes: [FONTE_FARMACIAS],
  },
};

const FONTE_OPINION_PET = "OPINION BOX. Mercado Pet no Brasil 2026 (1.078 tutores; margem de erro de 3 pontos). Abr. 2026. Acesso em: 13 dez. 2026.";
export const CONCORRENCIA_PETS: Record<string, ConcorrenciaDaCategoria> = {
  "racao-premium": {
    marcas: [
      { nome: "Pedigree", vendasBrasil: null, usoBrasil: OPINION_CAES(44), mundial: null, observacao: "Só para cães." },
      { nome: "PremieR", vendasBrasil: null, usoBrasil: OPINION_CAES(31), mundial: null, observacao: "Entre tutores de gatos: 21%." },
      { nome: "GoldeN", vendasBrasil: null, usoBrasil: OPINION_CAES(25), mundial: null, observacao: "Entre tutores de gatos: 30%." },
      { nome: "Royal Canin", vendasBrasil: null, usoBrasil: OPINION_CAES(22), mundial: null, observacao: "Entre tutores de gatos: 15%." },
      { nome: "Dog Chow", vendasBrasil: null, usoBrasil: OPINION_CAES(21), mundial: null, observacao: "Só para cães." },
      { nome: "Magnus", vendasBrasil: null, usoBrasil: OPINION_CAES(10), mundial: null, observacao: "Entre tutores de gatos: 8%." },
      { nome: "Quatree", vendasBrasil: null, usoBrasil: OPINION_CAES(10), mundial: null, observacao: "Entre tutores de gatos: 10%." },
      { nome: "Granplus", vendasBrasil: null, usoBrasil: OPINION_CAES(8), mundial: null, observacao: "Entre tutores de gatos: 14%." },
      { nome: "Whiskas", vendasBrasil: null, usoBrasil: OPINION_GATOS(55), mundial: null, observacao: "Só para gatos; percentual entre tutores de gatos." },
      { nome: "Cat Chow", vendasBrasil: null, usoBrasil: OPINION_GATOS(15), mundial: null, observacao: "Só para gatos; percentual entre tutores de gatos." },
    ],
    substitutos: ["Comida caseira (única alimentação em 6% dos lares; junto com a ração em 20%, Opinion Box, 2026)", "Ração úmida"],
    novosEntrantes: [{ nome: "Selections (marca própria da Petz)", fonte: "Mercado&Consumo, 10/01/2025: entrada na ração seca, com 20 opções" }],
    lacunas: [LACUNA_PET],
    fontes: [FONTE_OPINION_PET, "MERCADO&CONSUMO. Grupo Petz amplia marca própria com entrada no mercado de alimentação seca. 10 jan. 2025. Acesso em: 13 dez. 2026."],
  },
  petisco: {
    marcas: [
      semDado("Pedigree", CATALOGO_COBASI), semDado("PremieR", CATALOGO_COBASI), semDado("Keldog", CATALOGO_COBASI),
      semDado("Origem Natural", CATALOGO_COBASI), semDado("Dreamies", "Para gatos. " + CATALOGO_COBASI), semDado("Churu", "Para gatos. " + CATALOGO_COBASI),
    ],
    substitutos: ["Alimentos da casa dados ao animal", "Ossos e mastigáveis"],
    novosEntrantes: [],
    lacunas: [LACUNA_PET, ORDEM_SEM_RANKING],
    fontes: [FONTE_COBASI],
  },
  "brinquedo-pet": {
    marcas: [semDado("Buddy Flicks", CATALOGO_COBASI), semDado("Savana", CATALOGO_COBASI), semDado("Jambo", CATALOGO_COBASI), semDado("Chalesco", CATALOGO_COBASI), semDado("HomePet", CATALOGO_COBASI)],
    substitutos: ["Objetos da casa usados como brinquedo", "Passeios e creche para cães"],
    novosEntrantes: [],
    lacunas: [LACUNA_PET, ORDEM_SEM_RANKING],
    fontes: [FONTE_COBASI],
  },
  caminha: {
    marcas: [semDado("Fábrica Pet", CATALOGO_COBASI), semDado("Spike", CATALOGO_COBASI), semDado("Bichinho Chic", CATALOGO_COBASI), semDado("Emporium Distripet", CATALOGO_COBASI), semDado("Zee.Dog", CATALOGO_COBASI)],
    substitutos: ["Almofadas e cobertores da casa", "Casinha", "Sofá ou cama do tutor"],
    novosEntrantes: [],
    lacunas: [LACUNA_PET, ORDEM_SEM_RANKING],
    fontes: [FONTE_COBASI],
  },
};

export function concorrenciaDaCategoria(setorId: string | undefined, categoriaId: string | undefined): ConcorrenciaDaCategoria | null {
  if (!categoriaId) return null;
  if (setorId === "saude") return CONCORRENCIA_SAUDE[categoriaId] ?? null;
  if (setorId === "pets") return CONCORRENCIA_PETS[categoriaId] ?? null;
  return setorId === "eletronicos" ? CONCORRENCIA_ELETRONICOS[categoriaId] ?? null : null;
}
