import { pool } from "../pg-storage";
import { nomeDaOferta } from "./versoesProduto";
import type { IStorage } from "../storage";
import type { Class, Round, Team } from "@shared/schema";

/**
 * Dez/2026 (item 16, professor em 09/12/2026): posicionamento nas turmas novas.
 * Não é uma ferramenta de cálculo nova: a equipe declara como quer que o
 * consumidor veja cada produto, e o sistema mostra como o consumidor o vê.
 *
 * Base [Lida]: Kotler e Armstrong (2015), Princípios de marketing, 15. ed.,
 * cap. 7, p. 227-234:
 *  - posicionamento é o lugar que o produto ocupa na mente dos consumidores
 *    em relação aos concorrentes, em termos de atributos importantes;
 *  - mapa perceptual de posicionamento em duas dimensões (ex.: preço e
 *    orientação), com o tamanho do círculo indicando a participação de mercado
 *    (Figura 7.3);
 *  - proposta de valor: benefícios (maior, o mesmo, menor) × preço (maior,
 *    o mesmo, menor) (Figura 7.4);
 *  - declaração de posicionamento: "para (segmento e necessidade) nossa (marca)
 *    é (conceito) que (pontos de diferença)".
 *
 * "Como o consumidor vê": preço praticado e o índice de benefício que o motor
 * usa na escolha do consumidor (qualidade × recursos), cada um dividido pela
 * média das ofertas da categoria na última rodada encerrada. A faixa "o mesmo"
 * (±10% da média) é convenção do Simula+, declarada na tela, decidida pelo
 * professor em 09/12/2026. O conceito tem base: faixa de indiferença
 * proporcional ao preço, em torno da média de produtos semelhantes (Monroe,
 * 1973, JMR 10(1); Kalyanaram e Little, 1994, JCR 21(3), que medem cerca de
 * ±4–5% em bebidas, mais larga em produtos caros e de compra menos frequente).
 * O número não foi medido para os setores do Simula+; o eixo do benefício
 * não tem fonte.
 * O sistema mostra a distância entre o declarado e o percebido; não diz o que
 * mudar (regra permanente: o Simula+ não dá dica).
 */

export const FAIXA_IGUAL = 0.1;
export type Nivel = "maior" | "mesmo" | "menor";
export const NIVEIS: Nivel[] = ["maior", "mesmo", "menor"];

const NOME_NIVEL_BENEFICIO: Record<Nivel, string> = { maior: "Mais", mesmo: "O mesmo", menor: "Menos" };
const NOME_NIVEL_PRECO: Record<Nivel, string> = { maior: "por mais", mesmo: "pelo mesmo", menor: "por menos" };

/** Nome da célula da proposta de valor (Kotler e Armstrong, 2015, Figura 7.4). */
export function nomeDaProposta(beneficio: Nivel, preco: Nivel): string {
  if (beneficio === "menor" && preco === "menor") return "Menos por muito menos";
  return `${NOME_NIVEL_BENEFICIO[beneficio]} ${NOME_NIVEL_PRECO[preco]}`;
}

export function nivelDe(relativo: number): Nivel {
  if (relativo > 1 + FAIXA_IGUAL) return "maior";
  if (relativo < 1 - FAIXA_IGUAL) return "menor";
  return "mesmo";
}

export interface Declaracao {
  productId: string;
  segmento: string;
  marca: string;
  conceito: string;
  diferenca: string;
  beneficio: Nivel;
  preco: Nivel;
  updatedAt?: string;
}

let tabelaPronta = false;
export async function garantirTabelaPosicionamentos(): Promise<void> {
  if (tabelaPronta) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS posicionamentos_equipe (
      id SERIAL PRIMARY KEY,
      team_id VARCHAR NOT NULL,
      round_id VARCHAR NOT NULL,
      product_id VARCHAR NOT NULL,
      segmento TEXT NOT NULL DEFAULT '',
      marca TEXT NOT NULL DEFAULT '',
      conceito TEXT NOT NULL DEFAULT '',
      diferenca TEXT NOT NULL DEFAULT '',
      beneficio TEXT NOT NULL,
      preco TEXT NOT NULL,
      user_id VARCHAR,
      updated_at TIMESTAMP NOT NULL DEFAULT now(),
      UNIQUE (team_id, round_id, product_id)
    )`);
  tabelaPronta = true;
}

function linhaParaDeclaracao(r: any): Declaracao {
  return {
    productId: r.product_id, segmento: r.segmento, marca: r.marca, conceito: r.conceito, diferenca: r.diferenca,
    beneficio: r.beneficio, preco: r.preco, updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
  };
}

export async function declaracoesDaRodada(teamId: string, roundId: string): Promise<Declaracao[]> {
  await garantirTabelaPosicionamentos();
  const r = await pool.query(`SELECT * FROM posicionamentos_equipe WHERE team_id = $1 AND round_id = $2`, [teamId, roundId]);
  return r.rows.map(linhaParaDeclaracao);
}

/** Declarações da rodada; sem nenhuma, as da rodada anterior mais recente (a equipe atualiza e grava). */
export async function declaracoesComHeranca(storage: IStorage, team: Team, round: Round): Promise<{ declaracoes: Declaracao[]; herdadoDaRodada: number | null }> {
  const atuais = await declaracoesDaRodada(team.id, round.id);
  if (atuais.length > 0) return { declaracoes: atuais, herdadoDaRodada: null };
  const anteriores = (await storage.getRoundsByClass(round.classId))
    .filter((r) => r.roundNumber < round.roundNumber)
    .sort((a, b) => b.roundNumber - a.roundNumber);
  for (const r of anteriores) {
    const d = await declaracoesDaRodada(team.id, r.id);
    if (d.length > 0) return { declaracoes: d.map(({ updatedAt, ...x }) => x), herdadoDaRodada: r.roundNumber };
  }
  return { declaracoes: [], herdadoDaRodada: null };
}

export function validarDeclaracao(b: any): { ok: true; d: Omit<Declaracao, "updatedAt"> } | { ok: false; erro: string } {
  const texto = (v: any) => (typeof v === "string" ? v.trim().slice(0, 400) : "");
  const d = {
    productId: texto(b?.productId), segmento: texto(b?.segmento), marca: texto(b?.marca),
    conceito: texto(b?.conceito), diferenca: texto(b?.diferenca),
    beneficio: b?.beneficio as Nivel, preco: b?.preco as Nivel,
  };
  if (!d.productId) return { ok: false, erro: "Produto não informado." };
  if (!NIVEIS.includes(d.beneficio) || !NIVEIS.includes(d.preco)) return { ok: false, erro: "Escolha o nível de benefícios e o nível de preço." };
  if (!d.segmento || !d.marca || !d.conceito || !d.diferenca) return { ok: false, erro: "Preencha as quatro partes da declaração de posicionamento." };
  return { ok: true, d };
}

export async function gravarDeclaracao(teamId: string, roundId: string, userId: string, d: Omit<Declaracao, "updatedAt">): Promise<void> {
  await garantirTabelaPosicionamentos();
  await pool.query(
    `INSERT INTO posicionamentos_equipe (team_id, round_id, product_id, segmento, marca, conceito, diferenca, beneficio, preco, user_id, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())
     ON CONFLICT (team_id, round_id, product_id) DO UPDATE SET
       segmento = EXCLUDED.segmento, marca = EXCLUDED.marca, conceito = EXCLUDED.conceito, diferenca = EXCLUDED.diferenca,
       beneficio = EXCLUDED.beneficio, preco = EXCLUDED.preco, user_id = EXCLUDED.user_id, updated_at = now()`,
    [teamId, roundId, d.productId, d.segmento, d.marca, d.conceito, d.diferenca, d.beneficio, d.preco, userId],
  );
}

// ------------------------------------------------------------- percebido

export interface PontoDoMapa {
  empresa: string;
  daEquipe: boolean;
  outraEquipe: boolean;
  preco: number;
  precoRelativo: number;
  beneficioRelativo: number;
  participacao: number; // % da receita da categoria
  lembranca: number;    // 0..1
}

export interface MapaDaCategoria {
  categoriaId: string;
  categoriaNome: string;
  productId: string | null;
  rodada: number;
  precoMedio: number;
  pontos: PontoDoMapa[];
  percebido: { beneficio: Nivel; preco: Nivel; nome: string } | null;
}

/** Mapa perceptual da última rodada encerrada antes de `round` (vazio antes da primeira). */
export async function mapasPercebidos(storage: IStorage, classData: Class, team: Team, round: Round): Promise<MapaDaCategoria[]> {
  const r = await pool.query(
    `SELECT round_number, estado FROM market_states WHERE class_id = $1 AND round_number < $2 ORDER BY round_number DESC LIMIT 1`,
    [classData.id, round.roundNumber],
  );
  const linha = r.rows[0];
  const estado = linha?.estado as import("./roundCompletionCompetitive").EstadoMercado | undefined;
  if (!estado?.categorias?.length) return [];
  const { beneficioPercebido, todosOsPerfis } = await import("../simulation/competitiveEngine");
  const { categoriaDoProduto } = await import("./marketBulletin");
  const { produtosDaRodada } = await import("./analisesDaIA");
  const rodadaDoEstado = (await storage.getRoundsByClass(classData.id)).find((x) => x.roundNumber === linha.round_number);
  const mixes = rodadaDoEstado
    ? (await Promise.all((await storage.getTeamsByClass(classData.id)).map((t) => storage.getMarketingMixesByTeamAndRound(t.id, rodadaDoEstado.id)))).flat()
    : [];
  const produtos = await produtosDaRodada(storage, classData, round, team.id);

  const mapas: MapaDaCategoria[] = [];
  for (const cat of estado.categorias) {
    if (!cat.ofertas.some((o) => o.equipeId === team.id)) continue;
    const recursosDe = (o: (typeof cat.ofertas)[number]): string => {
      if (o.recursos) return o.recursos;
      if (o.tipo === "concorrente") return todosOsPerfis().find((p) => p.perfil === o.perfil)?.recursos ?? "intermediario";
      const mix = mixes.find((m: any) => m.teamId === o.equipeId && (!o.produtoId || m.productId === o.produtoId)
        && categoriaDoProduto(classData.sector, produtos.find((p) => p.id === m.productId) ?? null)?.id === cat.categoriaId);
      return (mix as any)?.productFeatures ?? "intermediario";
    };
    const brutos = cat.ofertas.map((o) => ({ o, beneficio: beneficioPercebido(o.qualidade, recursosDe(o)) }));
    const n = brutos.length || 1;
    const precoMedio = brutos.reduce((s, b) => s + b.o.preco, 0) / n;
    const beneficioMedio = brutos.reduce((s, b) => s + b.beneficio, 0) / n;
    // Um mapa para cada oferta da equipe na categoria (produto e, se houver, a 2ª versão).
    for (const propria of cat.ofertas.filter((o) => o.equipeId === team.id)) {
    const pontos: PontoDoMapa[] = brutos.map(({ o, beneficio }) => ({
      empresa: nomeDaOferta(o, o.empresa),
      daEquipe: o === propria,
      outraEquipe: o.tipo === "equipe" && o !== propria,
      preco: o.preco,
      precoRelativo: precoMedio > 0 ? o.preco / precoMedio : 1,
      beneficioRelativo: beneficioMedio > 0 ? beneficio / beneficioMedio : 1,
      participacao: o.participacaoValor,
      lembranca: o.lembranca,
    }));
    const meu = pontos.find((p) => p.daEquipe);
    const produto = (propria.produtoId ? produtos.find((p) => p.id === propria.produtoId) : undefined)
      ?? produtos.find((p) => categoriaDoProduto(classData.sector, p)?.id === cat.categoriaId) ?? null;
    const b = meu ? nivelDe(meu.beneficioRelativo) : null;
    const p = meu ? nivelDe(meu.precoRelativo) : null;
    mapas.push({
      categoriaId: cat.categoriaId,
      categoriaNome: cat.categoriaNome,
      productId: produto?.id ?? null,
      rodada: linha.round_number,
      precoMedio,
      pontos,
      percebido: b && p ? { beneficio: b, preco: p, nome: nomeDaProposta(b, p) } : null,
    });
    }
  }
  return mapas;
}

/**
 * Dez/2026 (professor em 09/12, opção 2): nas turmas novas, a declaração de
 * posicionamento de cada produto da rodada é obrigatória para enviar o mix
 * (não vale nota). Declarações herdadas da rodada anterior não contam: a
 * equipe precisa gravá-las na rodada.
 */
export async function faltaPosicionamento(storage: IStorage, classData: Class, team: Team, round: Round): Promise<boolean> {
  const { turmaComAnalisesDasEquipes, produtosDaRodada } = await import("./analisesDaIA");
  if (!(await turmaComAnalisesDasEquipes(storage, classData.id))) return false;
  const produtos = await produtosDaRodada(storage, classData, round, team.id);
  if (produtos.length === 0) return false;
  const gravadas = new Set((await declaracoesDaRodada(team.id, round.id)).map((d) => d.productId));
  return produtos.some((p) => !gravadas.has(p.id));
}
