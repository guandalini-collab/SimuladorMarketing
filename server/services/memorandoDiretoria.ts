/**
 * Dez/2026 (itens 11.2 e 11.3; turmas criadas a partir de 09/12/2026):
 * memorando da diretoria e carta do conselho ao departamento de marketing.
 *
 * Decisões do professor:
 * - 24/11/2026: quando a empresa começar a cair, todos os membros recebem na
 *   tela inicial um memorando da diretoria, com fatos e números; registro de
 *   quem abriu; o professor vê. O memorando registra as incoerências entre
 *   as decisões e o público escolhido.
 * - 08/12/2026: o memorando NÃO diz o que corrigir (os alunos buscam na
 *   literatura). Na carta do conselho, a equipe tem de responder, num campo
 *   aberto, por que a meta não foi cumprida.
 *
 * Regras (decisão pedagógica declarada; gatilho, meta e tamanho mínimo da
 * resposta: [Sem literatura]):
 * - memorando da Rodada N: rodada valendo encerrada com lucro líquido
 *   negativo ou caixa negativo; traz resultado, receita (e variação),
 *   participação, caixa, verba da rodada seguinte, as incoerências da
 *   Segmentação apontadas no fechamento (só o título, sem explicação nem
 *   recomendação) e a meta da diretoria: lucro líquido igual ou maior que
 *   zero na rodada seguinte;
 * - carta do conselho da Rodada N+1: houve memorando na Rodada N e a meta não
 *   foi cumprida; o líder responde por que (ao menos 200 caracteres); sem
 *   resposta, a equipe não envia a decisão da rodada aberta.
 * Base do enquadramento: controle do plano anual — metas, medição do
 * desempenho, diagnóstico e ação corretiva (Kotler; Keller, 2019, p. 746,
 * Fig. 23.4) [Lida].
 *
 * Os comunicados são calculados a partir dos resultados gravados (nada muda
 * no fechamento da rodada); só a abertura e a resposta são gravadas.
 */
import { pool } from "../pg-storage";
import type { IStorage } from "../storage";
import { turmaComRegrasDez2026 } from "@shared/regrasTurma";
import { explicarAlerta, type ContextoAlerta } from "@shared/alertasAlinhamento";

export const RESPOSTA_CONSELHO_MIN = 200;

/**
 * Dez/2026 (professor em 09/12/2026): a carta do conselho tem três
 * consequências — resposta obrigatória, desconto na nota e intervenção nos
 * gastos. Parâmetros propostos pelo Claude e aprovados pelo professor
 * ([Sem literatura]; parâmetros do Simula+, declarados no manual):
 * - desconto de 5 pontos na nota da rodada da carta (nota mínima 0);
 * - intervenção: a equipe usa no máximo 80% da verba da rodada e não pode
 *   pedir aporte, da rodada seguinte à carta até fechar uma rodada com lucro
 *   líquido igual ou maior que zero.
 * Enquadramento: ação corretiva do controle do plano anual (Kotler; Keller,
 * 2019, p. 746, Fig. 23.4) [Lida].
 */
export const DESCONTO_NOTA_CARTA = 5;
export const TETO_VERBA_INTERVENCAO = 0.8;

const lucroDoResultado = (res: any) => Number(res?.lucroLiquido ?? res?.profit ?? 0);

/** Rodadas (ids) em que a equipe recebeu carta do conselho: valem −5 na nota. */
export async function rodadasComCarta(storage: IStorage, team: { id: string; classId: string; companyName?: string | null; name: string }): Promise<Set<string>> {
  return new Set((await comunicadosDaEquipe(storage, team)).filter((c) => c.tipo === "carta").map((c) => c.roundId));
}

/** Aplica o desconto da carta à nota de uma rodada. */
export function notaComDescontoDaCarta(nota: number, temCarta: boolean): number {
  return temCarta ? Math.max(0, nota - DESCONTO_NOTA_CARTA) : nota;
}

/**
 * Intervenção nos gastos: começa com a carta da Rodada N (vale para a rodada
 * aberta seguinte) e termina quando uma rodada encerrada depois dela fecha
 * com lucro líquido igual ou maior que zero.
 */
export async function situacaoDaIntervencao(storage: IStorage, team: { id: string; classId: string; companyName?: string | null; name: string }): Promise<{ ativa: boolean; desdeRodada: number | null }> {
  const cartas = await rodadasComCarta(storage, team);
  if (cartas.size === 0) return { ativa: false, desdeRodada: null };
  const rodadas = (await storage.getRoundsByClass(team.classId))
    .filter((r) => !r.isPractice && r.status === "completed")
    .sort((a, b) => a.roundNumber - b.roundNumber);
  let ativa = false;
  let desde: number | null = null;
  for (const r of rodadas) {
    if (cartas.has(r.id)) {
      if (!ativa) desde = r.roundNumber;
      ativa = true;
      continue;
    }
    if (!ativa) continue;
    const res: any = await storage.getResult(team.id, r.id);
    if (res && lucroDoResultado(res) >= 0) { ativa = false; desde = null; }
  }
  return { ativa, desdeRodada: desde };
}

export interface Comunicado {
  id: string;
  tipo: "memorando" | "carta";
  roundId: string;
  roundNumber: number;
  titulo: string;
  fatos: string[];
  incoerencias: string[];
  meta: string | null;
  exigeResposta: boolean;
}

export async function garantirTabelaComunicados(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS comunicados_diretoria (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id varchar NOT NULL,
      comunicado_id text NOT NULL,
      user_id varchar NOT NULL,
      tipo text NOT NULL,
      texto text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await pool.query(`CREATE INDEX IF NOT EXISTS comunicados_diretoria_team_idx ON comunicados_diretoria (team_id)`);
}

const reais = (v: number) => (v < 0 ? "−" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const pct = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const CTX_VAZIO: ContextoAlerta = { produto: "", preco: 0, precoReferencia: 0, comunicacao: 0, verbaProduto: 0 };

/**
 * Dez/2026 (professor em 09/12/2026): a meta continua sendo o lucro líquido
 * da empresa, mas memorando e carta mostram a parte que veio das decisões do
 * departamento de marketing (o marketing gera as vendas, que pagam o resto da
 * empresa). Só fatos, sem dizer o que corrigir. Contribuição de marketing =
 * lucro bruto − despesa de marketing (Bendle et al., 2016, seções 3.5–3.7;
 * Kotler e Keller, 2019, p. 746: despesa de marketing em relação às vendas).
 */
function fatosDoMarketing(res: any, roundNumber: number): string[] {
  if (res?.lucroBruto == null || res?.despesasVendas == null) return [];
  const receita = Number(res.revenue ?? 0);
  const bruto = Number(res.lucroBruto ?? 0);
  const mkt = Number(res.despesasVendas ?? 0);
  const contrib = bruto - mkt;
  return [
    `Despesa de marketing da Rodada ${roundNumber} (comunicação, distribuição e comissões de marketplace): ${reais(mkt)}${receita > 0 ? ` (${pct((mkt / receita) * 100)} da receita)` : ""}.`,
    `Lucro bruto das vendas: ${reais(bruto)}. Contribuição de marketing (lucro bruto menos despesa de marketing): ${reais(contrib)}${contrib < 0 ? " (negativa: as vendas não pagaram a despesa de marketing)" : ""}.`,
    `Despesas administrativas da empresa: ${reais(Number(res.despesasAdmin ?? 0))}.`,
  ];
}

/** Comunicados da equipe, em ordem de rodada (só turmas com as regras de dez/2026). */
export async function comunicadosDaEquipe(storage: IStorage, team: { id: string; classId: string; companyName?: string | null; name: string }): Promise<Comunicado[]> {
  const classData = await storage.getClass(team.classId);
  if (!classData || !turmaComRegrasDez2026(classData)) return [];
  const rodadas = (await storage.getRoundsByClass(team.classId))
    .filter((r) => !r.isPractice && r.status === "completed")
    .sort((a, b) => a.roundNumber - b.roundNumber);
  const nomes = new Map<string, string>();
  if (classData.sector) for (const p of (await storage.getAllProducts()).filter((x) => x.sector === classData.sector)) nomes.set(p.id, p.name);
  const empresa = team.companyName || team.name;

  const out: Comunicado[] = [];
  let anterior: { receita: number; memorando: boolean; roundNumber: number } | null = null;
  for (const r of rodadas) {
    const res: any = await storage.getResult(team.id, r.id);
    if (!res) { anterior = null; continue; }
    const lucro = Number(res.lucroLiquido ?? res.profit ?? 0);
    const caixa = Number(res.caixa ?? 0);
    const receita = Number(res.revenue ?? 0);

    // Carta do conselho: a meta do memorando anterior (lucro líquido >= 0) não foi cumprida.
    if (anterior?.memorando && anterior.roundNumber === r.roundNumber - 1 && lucro < 0) {
      out.push({
        id: `carta-${r.id}`,
        tipo: "carta",
        roundId: r.id,
        roundNumber: r.roundNumber,
        titulo: `Carta do conselho de administração — Rodada ${r.roundNumber}`,
        fatos: [
          `No memorando da Rodada ${anterior.roundNumber}, a diretoria fixou a meta de lucro líquido igual ou maior que zero na Rodada ${r.roundNumber}.`,
          `A empresa ${empresa} fechou a Rodada ${r.roundNumber} com lucro líquido de ${reais(lucro)}. A meta não foi cumprida.`,
          ...fatosDoMarketing(res, r.roundNumber),
          "O conselho pede ao departamento de marketing que explique por que a meta não foi cumprida.",
          `Consequência na nota: menos ${DESCONTO_NOTA_CARTA} pontos na nota da Rodada ${r.roundNumber}.`,
          `Intervenção nos gastos: a partir da rodada seguinte, o departamento de marketing usa no máximo ${Math.round(TETO_VERBA_INTERVENCAO * 100)}% da verba da rodada e não pode pedir aporte, até a empresa fechar uma rodada com lucro líquido igual ou maior que zero.`,
        ],
        incoerencias: [],
        meta: null,
        exigeResposta: true,
      });
    }

    const memorando = lucro < 0 || caixa < 0;
    if (memorando) {
      const fatos = [
        `Lucro líquido da Rodada ${r.roundNumber}: ${reais(lucro)}${lucro < 0 ? " (prejuízo)" : ""}.`,
        `Receita: ${reais(receita)}${anterior && anterior.receita > 0 ? ` (${receita >= anterior.receita ? "+" : ""}${pct((receita / anterior.receita - 1) * 100)} em relação à Rodada ${anterior.roundNumber})` : ""}.`,
        ...fatosDoMarketing(res, r.roundNumber),
        `Participação de mercado: ${pct(Number(res.marketShare ?? 0))}.`,
        `Caixa da empresa: ${reais(caixa)}${caixa < 0 ? " (negativo)" : ""}.`,
        `Verba do departamento de marketing para a rodada seguinte: ${reais(Number(res.budgetAfter ?? 0))}.`,
      ];
      const incoerencias: string[] = [];
      for (const pr of await storage.getProductResultsByTeamAndRound(team.id, r.id)) {
        for (const alerta of (pr as any).alignmentIssues ?? []) {
          if (typeof alerta !== "string" || !alerta.startsWith("Segmentação") || alerta.includes("incompleta") || alerta.includes("não realizada")) continue;
          const titulo = explicarAlerta(alerta, CTX_VAZIO).titulo;
          const linha = `${nomes.get((pr as any).productId) ?? "Produto"}: ${titulo}.`;
          if (!incoerencias.includes(linha)) incoerencias.push(linha);
        }
      }
      out.push({
        id: `memorando-${r.id}`,
        tipo: "memorando",
        roundId: r.id,
        roundNumber: r.roundNumber,
        titulo: `Memorando da diretoria ao departamento de marketing — Rodada ${r.roundNumber}`,
        fatos: [`A empresa ${empresa} fechou a Rodada ${r.roundNumber} ${lucro < 0 ? "com prejuízo" : "com o caixa negativo"}, em consequência das decisões tomadas.`, ...fatos],
        incoerencias,
        meta: r.isLastRound ? null : `Meta da diretoria para a Rodada ${r.roundNumber + 1}: lucro líquido igual ou maior que zero.`,
        exigeResposta: false,
      });
    }
    anterior = { receita, memorando: memorando && !r.isLastRound, roundNumber: r.roundNumber };
  }
  return out;
}

export interface RegistroComunicado { comunicadoId: string; userId: string; tipo: "aberto" | "resposta"; texto: string | null; createdAt: string }

export async function registrosDaEquipe(teamId: string): Promise<RegistroComunicado[]> {
  const r = await pool.query(`SELECT comunicado_id, user_id, tipo, texto, created_at FROM comunicados_diretoria WHERE team_id = $1 ORDER BY created_at`, [teamId]);
  return r.rows.map((x: any) => ({ comunicadoId: x.comunicado_id, userId: x.user_id, tipo: x.tipo, texto: x.texto, createdAt: x.created_at }));
}

export async function registrarAbertura(teamId: string, comunicadoId: string, userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO comunicados_diretoria (team_id, comunicado_id, user_id, tipo)
     SELECT $1::varchar, $2::text, $3::varchar, 'aberto' WHERE NOT EXISTS (
       SELECT 1 FROM comunicados_diretoria WHERE team_id = $1::varchar AND comunicado_id = $2::text AND user_id = $3::varchar AND tipo = 'aberto')`,
    [teamId, comunicadoId, userId],
  );
}

/** Grava a resposta à carta (uma só). Devolve false se já havia resposta. */
export async function registrarResposta(teamId: string, comunicadoId: string, userId: string, texto: string): Promise<boolean> {
  const r = await pool.query(
    `INSERT INTO comunicados_diretoria (team_id, comunicado_id, user_id, tipo, texto)
     SELECT $1::varchar, $2::text, $3::varchar, 'resposta', $4::text WHERE NOT EXISTS (
       SELECT 1 FROM comunicados_diretoria WHERE team_id = $1::varchar AND comunicado_id = $2::text AND tipo = 'resposta') RETURNING id`,
    [teamId, comunicadoId, userId, texto.trim()],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Carta do conselho ainda sem resposta (bloqueia o envio da decisão). */
export async function cartaSemResposta(storage: IStorage, team: { id: string; classId: string; companyName?: string | null; name: string }): Promise<Comunicado | null> {
  const cartas = (await comunicadosDaEquipe(storage, team)).filter((c) => c.exigeResposta);
  if (cartas.length === 0) return null;
  const respondidas = new Set((await registrosDaEquipe(team.id)).filter((x) => x.tipo === "resposta").map((x) => x.comunicadoId));
  return cartas.find((c) => !respondidas.has(c.id)) ?? null;
}
