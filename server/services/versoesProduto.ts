import type { Class, Product, Round, Team } from "@shared/schema";
import { turmaComLinhasDeProdutos } from "@shared/regrasTurma";
import type { IStorage } from "../storage";
import { pool } from "../pg-storage";

/**
 * Linhas de produtos (pendência 2, autorizada pelo professor em 14/12/2026):
 * a equipe pode ter duas versões do mesmo produto, cada uma com público-alvo,
 * posicionamento e 4 Ps próprios. Vale para todos os setores.
 *
 * Base [Lida]: Kotler e Keller (2019, p. 414-422, extensão de linha e
 * canibalização; p. 418, cada item novo aumenta os custos; p. 420, itens sem
 * diferença perceptível confundem; p. 343, 352 e 356, a extensão aproveita a
 * marca-mãe). Escolhas do simulador [Sem literatura]: no máximo duas versões;
 * a 2ª só depois de o produto ter sido vendido; a verba da equipe não aumenta;
 * a 2ª versão entra com a lembrança e a fidelidade que a marca teria depois de
 * uma semana sem comunicação (mesmas taxas do motor, 0,7 e 0,9).
 *
 * Cada 2ª versão é uma linha do catálogo com slug "<categoria>-<setor>-v2" e
 * active = false (não aparece nas listas comuns). O lançamento e a retirada
 * ficam em team_round_steps, uma linha por equipe e rodada.
 */
export const SUFIXO_SEGUNDA_VERSAO = "-v2";
const LANCADA = "versao_lancada:";
const RETIRADA = "versao_retirada:";

type ProdutoBasico = { slug?: string | null } | null | undefined;

export function ehSegundaVersao(p: ProdutoBasico): boolean {
  return !!p?.slug?.endsWith(SUFIXO_SEGUNDA_VERSAO);
}
export function slugSemVersao(slug: string | null | undefined): string | null {
  return slug ? slug.replace(/-v2$/, "") : null;
}

/** Nome da empresa numa oferta do mercado, com a versão quando for a segunda. */
export function nomeDaOferta(o: { versao?: number }, empresa: string): string {
  return o.versao === 2 ? `${empresa} (2ª versão)` : empresa;
}

/** A oferta é deste produto da equipe? (estados antigos não registravam o produto) */
export function ofertaDaEquipe(o: { tipo?: string; equipeId?: string; produtoId?: string }, teamId: string, produtoId: string): boolean {
  return o.tipo === "equipe" && o.equipeId === teamId && (!o.produtoId || o.produtoId === produtoId);
}

/** Ids das segundas versões em venda pela equipe na rodada. */
export async function versoesEmVenda(teamId: string, round: Pick<Round, "classId" | "roundNumber" | "isPractice">): Promise<Set<string>> {
  if (round.isPractice) return new Set();
  const { rows } = await pool.query(
    `SELECT s.step, r.round_number FROM team_round_steps s JOIN rounds r ON r.id = s.round_id
      WHERE s.team_id = $1 AND r.class_id = $2 AND r.round_number <= $3 AND s.step LIKE 'versao\\_%'`,
    [teamId, round.classId, round.roundNumber],
  );
  const ultima = new Map<string, { rodada: number; lancada: boolean }>();
  for (const r of rows as { step: string; round_number: number }[]) {
    const lancada = r.step.startsWith(LANCADA);
    const id = r.step.slice((lancada ? LANCADA : RETIRADA).length);
    const atual = ultima.get(id);
    if (!atual || r.round_number > atual.rodada) ultima.set(id, { rodada: r.round_number, lancada });
  }
  return new Set(Array.from(ultima.entries()).filter(([, v]) => v.lancada).map(([id]) => id));
}

/** Acrescenta, depois de cada produto, a 2ª versão que a equipe tem em venda. */
export async function comVersoesDaEquipe(storage: IStorage, produtos: Product[], teamId: string, round: Round): Promise<Product[]> {
  const ids = await versoesEmVenda(teamId, round);
  if (ids.size === 0) return produtos;
  const versoes = (await Promise.all(Array.from(ids).map((id) => storage.getProduct(id)))).filter((p): p is Product => !!p);
  return produtos.flatMap((p) => {
    const v = versoes.find((x) => slugSemVersao(x.slug) === p.slug);
    // Nas telas, o slug do produto de origem identifica a categoria.
    return v ? [p, { ...v, slug: p.slug }] : [p];
  });
}

export interface SituacaoDaVersao {
  produtoId: string;
  produto: string;
  versaoId: string;
  situacao: "em-venda" | "disponivel" | "indisponivel";
  decisaoEnviada: boolean;
}

export async function situacaoDasVersoes(storage: IStorage, classData: Class, team: Team, round: Round): Promise<SituacaoDaVersao[] | null> {
  if (!classData.sector || round.isPractice || !turmaComLinhasDeProdutos(classData)) return null;
  const { produtosDaRodada } = await import("./analisesDaIA");
  const base = await produtosDaRodada(storage, classData, round);
  const catalogo = await storage.getAllProducts();
  const emVenda = await versoesEmVenda(team.id, round);
  const anteriores = (await storage.getRoundsByClass(classData.id)).filter((r) => !r.isPractice && r.status === "completed" && r.roundNumber < round.roundNumber);
  const vendidos = new Set<string>();
  for (const r of anteriores) {
    for (const m of await storage.getMarketingMixesByTeamAndRound(team.id, r.id)) if (m.submittedAt && m.productId) vendidos.add(m.productId);
  }
  const desta = await storage.getMarketingMixesByTeamAndRound(team.id, round.id);
  return base.flatMap((p) => {
    const v = catalogo.find((x) => x.slug === `${p.slug}${SUFIXO_SEGUNDA_VERSAO}`);
    if (!v) return [];
    return [{
      produtoId: p.id,
      produto: p.name,
      versaoId: v.id,
      situacao: (emVenda.has(v.id) ? "em-venda" : vendidos.has(p.id) ? "disponivel" : "indisponivel") as SituacaoDaVersao["situacao"],
      decisaoEnviada: desta.some((m) => m.productId === v.id && m.submittedAt),
    }];
  });
}

/** Lança ou retira a 2ª versão. Devolve a mensagem de erro, ou null quando grava. */
export async function alterarVersao(storage: IStorage, classData: Class, team: Team, round: Round, userId: string, produtoId: string, acao: string): Promise<string | null> {
  const s = (await situacaoDasVersoes(storage, classData, team, round))?.find((x) => x.produtoId === produtoId);
  if (!s) return "Esta turma ou esta rodada não permite uma 2ª versão deste produto.";
  if (acao !== "lancar" && acao !== "retirar") return "Ação inválida.";
  if (acao === "lancar" && s.situacao !== "disponivel") {
    return s.situacao === "em-venda" ? "A 2ª versão deste produto já está em venda." : "A 2ª versão só pode ser lançada depois que a equipe vender o produto em uma rodada encerrada.";
  }
  if (acao === "retirar" && s.situacao !== "em-venda") return "A 2ª versão deste produto não está em venda.";
  if (s.decisaoEnviada) return "A decisão da 2ª versão já foi enviada nesta rodada. A retirada fica para a próxima.";

  const [novo, oposto] = acao === "lancar" ? [LANCADA, RETIRADA] : [RETIRADA, LANCADA];
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(`DELETE FROM team_round_steps WHERE team_id = $1 AND round_id = $2 AND step = $3`, [team.id, round.id, `${oposto}${s.versaoId}`]);
    await c.query(
      `INSERT INTO team_round_steps (team_id, round_id, step, user_id) VALUES ($1, $2, $3, $4) ON CONFLICT (team_id, round_id, step) DO NOTHING`,
      [team.id, round.id, `${novo}${s.versaoId}`, userId],
    );
    // O rascunho da versão retirada não pode continuar ocupando a verba.
    if (acao === "retirar") {
      await c.query(`DELETE FROM marketing_mix WHERE team_id = $1 AND round_id = $2 AND product_id = $3 AND submitted_at IS NULL`, [team.id, round.id, s.versaoId]);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
  // A Matriz BCG da rodada passa a ter (ou deixa de ter) a 2ª versão.
  try {
    const { calcularBcgDaEquipe, produtosDaRodada } = await import("./analisesDaIA");
    await calcularBcgDaEquipe(storage, classData, round, team, await produtosDaRodada(storage, classData, round, team.id));
  } catch (e) {
    console.error("[VERSOES] Falha ao recalcular a BCG:", e);
  }
  return null;
}

/**
 * Envio final: a 2ª versão precisa estar em venda, e as duas versões precisam
 * ser diferentes na qualidade ou nas características (KOTLER; KELLER, 2019,
 * p. 420). Devolve a mensagem de erro, ou null.
 */
export async function erroDeVersaoNoEnvio(storage: IStorage, team: Team, round: Round, productId: string, mix: { productQuality?: string; productFeatures?: string }): Promise<string | null> {
  const produto = await storage.getProduct(productId);
  if (!produto) return null;
  const segunda = ehSegundaVersao(produto);
  const emVenda = await versoesEmVenda(team.id, round);
  if (segunda && !emVenda.has(produto.id)) return "A 2ª versão deste produto não está em venda nesta rodada.";
  if (!segunda && emVenda.size === 0) return null;
  const slugDaOutra = segunda ? slugSemVersao(produto.slug) : `${produto.slug}${SUFIXO_SEGUNDA_VERSAO}`;
  const outra = (await storage.getAllProducts()).find((p) => p.slug === slugDaOutra);
  if (!outra || (!segunda && !emVenda.has(outra.id))) return null;
  const mixOutra = await storage.getMarketingMix(team.id, round.id, outra.id);
  if (mixOutra?.submittedAt && mixOutra.productQuality === mix.productQuality && mixOutra.productFeatures === mix.productFeatures) {
    return "As duas versões do produto estão com a mesma qualidade e as mesmas características. Elas precisam ser diferentes em pelo menos uma das duas.";
  }
  return null;
}
