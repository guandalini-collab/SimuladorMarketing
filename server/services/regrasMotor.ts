/**
 * Dez/2026 (item 6.3, etapa 4): regras do motor que podem ser trocadas na
 * simulação do mercado, para comparar "regra de hoje" × "regra nova" na mesma
 * rodada, sem gravar nada.
 *
 * REGRAS_ATUAIS reproduz o cálculo das turmas criadas até 08/12/2026;
 * regrasDaTurma diz quais regras valem para cada turma. Uma variante só
 * troca os parâmetros que declara; o resto continua igual. Uma variante só
 * entra no catálogo quando está registrada nas pendências, com a base dela.
 * Estar no catálogo NÃO põe a regra em produção: o fechamento das rodadas
 * continua usando regrasDaTurma.
 */

export interface PesosNota {
  profit: number;
  roi: number;
  marketShare: number;
  nps: number;
  margin: number;
  alignment: number;
}

export type RegraRivalidadePreco = "preco-alto" | "preco-alto-sem-diferenciacao";

export interface RegrasMotor {
  /**
   * Regra "rivalidade alta × preço" do alinhamento (strategicAlignment.ts, 5 Forças).
   * "preco-alto": tira pontos de qualquer preço acima da faixa (regra até nov/2026).
   * "preco-alto-sem-diferenciacao": só tira pontos quando o produto não é
   * diferenciado (nem qualidade premium nem recursos completos). Porter (2008,
   * p. 33-34 e 37): a competição de preços é a forma de rivalidade que mais
   * reduz a rentabilidade, e a diferenciação protege contra ela.
   */
  rivalidadePreco: RegraRivalidadePreco;
  /**
   * Verba quando muda a quantidade de produtos da rodada.
   * "reduz-10pct": cada produto a mais reduz a verba em 10% (regra até nov/2026).
   * "proporcional": a verba e o piso acompanham a quantidade de produtos, como
   * a verba inicial, que já é calculada por produto (verbaInicial).
   */
  verbaPorProdutos: "reduz-10pct" | "proporcional";
  /** Efeito do alinhamento na receita, no lucro e na participação: tabela de faixas (até nov/2026) ou contínuo (shared/alignmentUtils.ts). */
  modificadorAlinhamento: "faixas" | "continuo";
  /** Pontuação relativa da nota (shared/notaRodada.ts). */
  notaRelativa: "minmax" | "fracao-do-melhor" | "fracao-com-prejuizo" | "zero-a-zero" | "zero-a-zero-proporcional";
  /** Regras de coerência entre segmento e mix no alinhamento (strategicAlignment.ts, Segmentação). */
  coerenciaSegmentoMix: "nov2026" | "dez2026";
  /**
   * Canal "Marketplaces" (pendência 14b). "canal-unico": o canal alcança todo
   * o público de marketplaces e não cobra comissão (até 08/12/2026).
   * "escolha": a equipe escolhe as plataformas (shared/marketplaces.ts); o
   * alcance segue a audiência delas e a comissão publicada incide sobre a
   * parte da receita vendida nelas.
   */
  marketplaces: "canal-unico" | "escolha";
  /** Pendência 1: garantia, parcelamento, entrega e desconto da semana (shared/quatroPs.ts). */
  quatroPs: boolean;
  /** Pendência 6A: CLV com taxa de desconto e prazo de recompra (shared/clv.ts). Fora da nota. */
  clv: boolean;
  /** NPS a partir da média real do setor (shared/nps.ts), em vez de zero. */
  npsDoMercado: boolean;
  /** Parte do alinhamento que vem do preenchimento das análises (strategicAlignment.ts, calculateOverallScore). */
  pesoPreenchimentoAlinhamento: number;
  /** Pesos da nota da rodada (relatorioGerencial.ts, notaDaRodada). */
  pesosNota: PesosNota;
  /**
   * Pendência 27 (turmas criadas a partir de 10/12/2026): mercado em quatro
   * zonas (FW, RS, SC e PR, Brasil), lembrança por zona conforme as mídias,
   * frete por zona, economia de escala e tipo de produto (shared/zonasMercado.ts).
   */
  mercadoPorZonas: boolean;
  /**
   * Concorrentes simulados com a estrutura do mercado real de cada setor
   * (PERFIS_POR_SETOR em competitiveEngine.ts). Turmas criadas a partir de 11/12/2026.
   */
  concorrentesPorSetor: boolean;
}

export const REGRAS_ATUAIS: RegrasMotor = {
  rivalidadePreco: "preco-alto",
  verbaPorProdutos: "reduz-10pct",
  modificadorAlinhamento: "faixas",
  notaRelativa: "minmax",
  coerenciaSegmentoMix: "nov2026",
  marketplaces: "canal-unico",
  quatroPs: false,
  clv: false,
  npsDoMercado: false,
  pesoPreenchimentoAlinhamento: 0.3,
  pesosNota: { profit: 0.25, roi: 0.2, marketShare: 0.15, nps: 0.15, margin: 0.15, alignment: 0.1 },
  mercadoPorZonas: false,
  concorrentesPorSetor: false,
};

export interface VarianteRegra {
  id: string;
  nome: string;
  descricao: string;
  /** Onde a variante foi registrada e qual a base dela. */
  base: string;
  regras: Partial<RegrasMotor>;
}

export const VARIANTES: VarianteRegra[] = [
  {
    id: "alinhamento-sem-preenchimento",
    nome: "Alinhamento sem a parte de preenchimento",
    descricao:
      "O alinhamento passa a vir só da coerência entre as decisões e as análises (SWOT, 5 Forças, BCG, PESTEL e Segmentação). Hoje 30% dele vem do preenchimento das análises, que fica perto do máximo quando as análises são entregues prontas.",
    base: "Pendência 6 (10/11/2026) e complemento de 07/12/2026. O peso de 30% é parâmetro do simulador [Sem literatura].",
    regras: { pesoPreenchimentoAlinhamento: 0 },
  },
  {
    id: "rivalidade-sem-diferenciacao",
    nome: "Rivalidade alta: preço alto só conta sem diferenciação",
    descricao:
      "Com rivalidade alta nas 5 Forças, o preço acima da faixa só tira pontos do alinhamento quando o produto não é diferenciado (nem qualidade premium nem recursos completos). Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Porter (2008, p. 33-34 e 37) [Lida]: a competição de preços é a forma de rivalidade mais instável e que mais reduz a rentabilidade; a diferenciação cria proteção contra as guerras competitivas. Pendência 14.8.",
    regras: { rivalidadePreco: "preco-alto-sem-diferenciacao" },
  },
  {
    id: "verba-proporcional-produtos",
    nome: "Piso da verba acompanha a quantidade de produtos",
    descricao:
      "Quando a rodada passa a ter mais produtos, o piso da verba (30% da verba inicial) é recalculado com a nova quantidade, como a verba inicial, que é por produto. Na turma, a verba da rodada também passa a crescer na mesma proporção dos produtos (em vez de cair 10% por produto); esse ajuste acontece no início da rodada e não aparece nesta simulação. Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Pendência 14.5. Coerência com a regra da verba inicial do próprio modelo (verbaInicial = receita de referência × % de marketing do setor × produtos). A redução de 10% por produto não tem fonte [Sem literatura].",
    regras: { verbaPorProdutos: "proporcional" },
  },
  {
    id: "modificador-continuo",
    nome: "Efeito do alinhamento sem degraus",
    descricao:
      "O efeito do alinhamento na receita, no lucro e na participação deixa de mudar em degraus (90 ou mais: +20%; 75 a 89: +10%...) e passa a crescer em linha reta entre os mesmos pontos. Com 89 pontos, a receita ganha cerca de +19%, e não +10%. Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Pendências 6 e 14. Na simulação da Marketing II (08/12/2026), 1 ponto de alinhamento (89 × 90) valia 10 pontos percentuais de receita. Os valores nos pontos de corte são os da tabela atual; parâmetro do simulador [Sem literatura].",
    regras: { modificadorAlinhamento: "continuo" },
  },
  {
    id: "nota-fracao-do-melhor",
    nome: "Nota: fração do melhor (em vez de mínimo–máximo)",
    descricao:
      "Cada indicador da nota vale 100 para a melhor equipe e a fração do valor da melhor para as demais (valor ÷ melhor); zero ou negativo vale 0. Hoje a pior equipe recebe 0 mesmo quando fica perto da melhor. Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Pendência 14.4. Padrão best-in-industry do Business Strategy Game (McGraw-Hill), descrito em material de cursos [Prática de mercado, fonte secundária]. Fekula e Ritchie (2006, p. 176) [Lida]: a disparidade entre equipes desmotiva as mais fracas.",
    regras: { notaRelativa: "fracao-do-melhor" },
  },
  {
    id: "nota-prejuizo-conta",
    nome: "Nota: o tamanho do prejuízo conta",
    descricao:
      "Lucro, ROI e margem: quando alguma equipe tem valor negativo na rodada, a pior fica com 0 e as demais recebem pontos conforme a distância até ela (quem perde menos fica acima de quem perde mais); quando todas têm valor positivo, fração do melhor. Participação e NPS: fração do melhor. Regra em produção para turmas criadas de 09 a 12/12/2026.",
    base: "Decisão do professor (09/12/2026). Buzzell, Gale e Sultan (1975) e Armstrong e Green (2007) [Lidas]: construir participação custa lucro no curto prazo, e objetivos de participação reduzem o lucro; participação comprada com prejuízo não deve ser premiada.",
    regras: { notaRelativa: "fracao-com-prejuizo" },
  },
  {
    id: "nota-zero-a-zero",
    nome: "Nota: quem teve prejuízo fica abaixo de 50",
    descricao:
      "Lucro, ROI e margem: quando alguma equipe tem valor negativo na rodada, o zero a zero vale 50 pontos; valor positivo recebe de 50 a 100 e valor negativo, de 0 a 50 (a maior perda vale 0). Quando nenhuma equipe tem valor negativo, fração do melhor. Participação e NPS: fração do melhor.",
    base: "Decisão do professor (13/12/2026). A escala com o zero em 50 pontos é parâmetro do simulador [Sem literatura].",
    regras: { notaRelativa: "zero-a-zero" },
  },
  {
    id: "nota-prejuizo-proporcional",
    nome: "Nota: participação e NPS descontados na proporção do prejuízo",
    descricao:
      "Igual à variante do zero a zero, e a equipe com prejuízo tem os pontos de participação e de NPS multiplicados por (1 − prejuízo da equipe ÷ maior prejuízo da rodada). Regra em produção para turmas criadas a partir de 13/12/2026.",
    base: "Decisão do professor (13/12/2026). Buzzell, Gale e Sultan (1975) e Armstrong e Green (2007) [Lidas]: ganhar participação custa rentabilidade no curto prazo. O tamanho do desconto é parâmetro do simulador [Sem literatura].",
    regras: { notaRelativa: "zero-a-zero-proporcional" },
  },
  {
    id: "nps-do-mercado",
    nome: "NPS a partir da média real do setor",
    descricao:
      "A empresa com satisfação 50 fica com o NPS médio do setor no Brasil (Eletrônicos 68; Saúde 61; Pet Care 61), e não com zero; acima e abaixo dela, o NPS varia 1,6 ponto a cada ponto de satisfação. Regra em produção para turmas criadas a partir de 13/12/2026.",
    base: "Decisão do professor (13/12/2026). NPS Benchmarking 2026, Opinion Box e Meio & Mensagem (18/05/2026) [Prática de mercado]; suplementos aproximados por Farmácias. A inclinação de 1,6 é parâmetro do simulador [Sem literatura].",
    regras: { npsDoMercado: true },
  },
  {
    id: "coerencia-segmento-mix",
    nome: "Duas regras novas de coerência entre segmento e mix",
    descricao:
      "Na parte da Segmentação do alinhamento: público premium com produto de qualidade básica (−15) e público só fora do RS com cobertura local ou regional (−15). Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Pendência 6.1. Kotler e Keller (2019, Tabela 13.1, p. 412; p. 599) [Lida]; cobertura: coerência do modelo, com apoio parcial em Kotler e Keller (2019, p. 553 e 556) [Lida]. Pontuação no padrão das regras atuais da Segmentação.",
    regras: { coerenciaSegmentoMix: "dez2026" },
  },
  {
    id: "marketplaces-escolha",
    nome: "Marketplaces escolhidos, com comissão por venda",
    descricao:
      "No canal Marketplaces, a equipe escolhe as plataformas (Mercado Livre, Amazon, Shopee, Magalu). O alcance do canal segue a audiência das plataformas escolhidas e a comissão de cada uma incide sobre a parte da receita vendida nelas. Nesta simulação, as decisões antigas contam com as quatro plataformas. Regra em produção para turmas criadas a partir de 09/12/2026.",
    base: "Pendência 14b. Comissões das páginas oficiais (Mercado Livre, Amazon e Shopee; Magalu por fonte secundária) e audiência BTG/Similarweb (jun/2025), com datas em shared/marketplaces.ts [Prática de mercado].",
    regras: { marketplaces: "escolha" },
  },
  {
    id: "mercado-por-zonas",
    nome: "Mercado por zonas, frete, escala e tipo de produto",
    descricao: "Mercado em quatro zonas (Frederico Westphalen, restante do RS, SC e PR, restante do Brasil); lembrança por zona conforme a abrangência das mídias; frete sobre a venda em cada zona; custo unitário com economia de escala; alcance dos canais pelo tipo de produto. Na simulação de turma antiga, regional vira estadual e internacional vira nacional.",
    base: "Pendência 27 (docs-claude/projeto/claude/proposta-regras-pendencia-27.md): IBGE, Censo 2022; Correios, tabela de contrato de 12/04/2025; ILOS 2026; Hooley, cap. 10; Takahashi (2013); PBL (2008); Kotler e Armstrong (2015, Tabela 8.1).",
    regras: { mercadoPorZonas: true },
  },
  {
    id: "concorrentes-por-setor",
    nome: "Concorrentes com a estrutura real de cada setor",
    descricao: "Os concorrentes simulados deixam de ser os mesmos quatro perfis em todos os setores. Eletrônicos: mercado concentrado (líder de linha ampla, vice-líder de custo-benefício, importada on-line de preço baixo e premium global). Saúde e Bem-estar: fragmentado (líder nacional, grupo com marcas importadas premium, marca nativa digital, popular de farmácia). Pet Care: multinacional, super premium de pet shop, popular de supermercado e regional do RS. Regra em produção para turmas criadas a partir de 11/12/2026.",
    base: "Pedido do professor (10/12/2026), pendência 27. Counterpoint (smartphones no Brasil, 1º sem. 2025); BRASNUTRI/Euromonitor e Bloomberg Línea (suplementos, 2025); Mordor Intelligence (pet food no Brasil, 2025) [Prática de mercado]. Preço relativo, comunicação e lembrança iniciais: parâmetros calibrados [Sem literatura].",
    regras: { concorrentesPorSetor: true },
  },
];

import { INICIO_REGRAS_DEZ2026, modoNotaDaTurma, turmaComClv, turmaComNpsDoMercado, turmaComQuatroPsDetalhados, turmaComRegrasDez2026, turmaComMercadoPorZonas, turmaComConcorrentesPorSetor } from "@shared/regrasTurma";
export { INICIO_REGRAS_DEZ2026 };

/** Regras em produção para uma turma, conforme a data de criação dela (shared/regrasTurma.ts). */
/**
 * Pendência 27: mercado por zonas liberado em 12/12/2026, depois da partida
 * de demonstração completa (três rodadas, as três coberturas). Vale para as
 * turmas criadas a partir de INICIO_MERCADO_ZONAS (shared/regrasTurma.ts).
 */
export const MERCADO_POR_ZONAS_LIBERADO = true;

/**
 * Antes da liberação, a regra já vale nas turmas de demonstração (só o
 * professor as vê; alunos fictícios), para a partida de teste completa.
 */
function turmaDeDemonstracao(classData: { name?: string | null }): boolean {
  return typeof classData.name === "string" && classData.name.startsWith("DEMO — ");
}

export function regrasDaTurma(classData: { createdAt?: Date | string | null; name?: string | null }): RegrasMotor {
  return turmaComRegrasDez2026(classData)
    ? { ...REGRAS_ATUAIS, rivalidadePreco: "preco-alto-sem-diferenciacao", verbaPorProdutos: "proporcional", modificadorAlinhamento: "continuo", notaRelativa: modoNotaDaTurma(classData), coerenciaSegmentoMix: "dez2026", marketplaces: "escolha", mercadoPorZonas: (MERCADO_POR_ZONAS_LIBERADO || turmaDeDemonstracao(classData)) && turmaComMercadoPorZonas(classData), concorrentesPorSetor: turmaComConcorrentesPorSetor(classData), quatroPs: turmaComQuatroPsDetalhados(classData), clv: turmaComClv(classData), npsDoMercado: turmaComNpsDoMercado(classData) }
    : { ...REGRAS_ATUAIS };
}

export function regrasDaVariante(
  id: string | null | undefined,
  base: RegrasMotor = REGRAS_ATUAIS,
): { variante: VarianteRegra | null; regras: RegrasMotor } {
  const variante = id ? VARIANTES.find((v) => v.id === id) ?? null : null;
  return {
    variante,
    regras: {
      ...base,
      ...(variante?.regras ?? {}),
      pesosNota: { ...base.pesosNota, ...(variante?.regras.pesosNota ?? {}) },
    },
  };
}
