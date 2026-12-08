/**
 * Dez/2026 (item 10; pedido do professor em 08/12/2026; turmas criadas a partir
 * de 09/12/2026): leitura qualitativa das 5 Forças escritas pela equipe.
 *
 * A equipe escreve, em cada força, os itens que atuam no mercado (um por
 * linha). O sistema lê cada item e devolve, sem conselho:
 * - o fator de Porter (2008, cap. 1) a que o item se refere, entre os fatores
 *   que o Simula+ mostra na própria aba (server/services/analiseConcorrentes.ts);
 * - se o item CONFERE ou CONTRADIZ os dados do jogo desse fator, ou se NÃO É
 *   VERIFICÁVEL (fator que o jogo não simula, ou item sem fator identificado).
 *
 * Base: Porter (2008, cap. 1, p. 19-49) para os fatores [Lida]. Forma do
 * retorno: verificação item a item e sinalização do erro sem dar a resposta
 * (SHUTE, 2008, p. 160, Tabela 1; p. 177-179, Tabelas 2 e 3: curto, específico,
 * sem elogio, sem comparação entre alunos, sem análise extensa do erro) e
 * retorno no nível da tarefa, que ajuda a rejeitar hipóteses erradas (HATTIE;
 * TIMPERLEY, 2007, p. 90-92 e 102) [Lidas]. Limitação registrada: os dois
 * artigos mostram que o retorno elaborado (com orientação) costuma render mais
 * que a verificação sozinha (Shute, p. 157 e 175; Hattie, p. 90 e 100); o
 * Simula+ fica na verificação por regra pedagógica do professor (nunca dar
 * dica de decisão).
 *
 * A leitura não entra na nota nem no alinhamento: é retorno para a equipe.
 */
import { createHash } from "crypto";
import { z } from "zod";
import { pool } from "../pg-storage";

export const FORCAS_PORTER = [
  { forca: "rivalidade", campo: "rivalryNotes", nota: "competitiveRivalry", nome: "Rivalidade entre os concorrentes" },
  { forca: "fornecedores", campo: "supplierNotes", nota: "supplierPower", nome: "Poder dos fornecedores" },
  { forca: "compradores", campo: "buyerNotes", nota: "buyerPower", nome: "Poder dos compradores" },
  { forca: "substitutos", campo: "substitutesNotes", nota: "threatOfSubstitutes", nome: "Ameaça de produtos substitutos" },
  { forca: "entrantes", campo: "newEntryNotes", nota: "threatOfNewEntry", nome: "Ameaça de novos entrantes" },
] as const;

export const LEITURAS_POR_RODADA = 5;
/** Item com menos caracteres que isto não é lido (vazio ou só uma palavra). */
const ITEM_MIN = 8;

export type SituacaoItem = "confere" | "contradiz" | "nao-verificavel" | "sem-fator";
export interface LeituraItem { forca: string; indice: number; texto: string; fator: string | null; situacao: SituacaoItem; dado: string | null }
export interface LeituraPorter { geradaEm: string; hash: string; itens: LeituraItem[]; porForca: { forca: string; nome: string; itens: number; intensidade: number }[] }

export function itensDaForca(texto: string | null | undefined): string[] {
  return (texto ?? "").split(/\n+/).map((s) => s.trim()).filter((s) => s.length >= ITEM_MIN);
}

export function hashDaAnalise(porter: Record<string, any>): string {
  const base = FORCAS_PORTER.map((f) => `${porter[f.nota] ?? ""}|${porter[f.campo] ?? ""}`).join("\n");
  return createHash("sha256").update(base).digest("hex").slice(0, 16);
}

export async function garantirTabelaLeituras(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leituras_porter (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id varchar NOT NULL,
      round_id varchar NOT NULL,
      hash text NOT NULL,
      leitura jsonb NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await pool.query(`CREATE INDEX IF NOT EXISTS leituras_porter_team_round_idx ON leituras_porter (team_id, round_id)`);
}

export async function ultimaLeitura(teamId: string, roundId: string): Promise<{ leitura: LeituraPorter; feitas: number } | null> {
  const r = await pool.query(`SELECT leitura, (SELECT count(*) FROM leituras_porter WHERE team_id = $1 AND round_id = $2)::int AS feitas
    FROM leituras_porter WHERE team_id = $1 AND round_id = $2 ORDER BY created_at DESC LIMIT 1`, [teamId, roundId]);
  return r.rows[0] ? { leitura: r.rows[0].leitura, feitas: r.rows[0].feitas } : null;
}

export async function leiturasFeitas(teamId: string, roundId: string): Promise<number> {
  const r = await pool.query(`SELECT count(*)::int AS n FROM leituras_porter WHERE team_id = $1 AND round_id = $2`, [teamId, roundId]);
  return r.rows[0]?.n ?? 0;
}

const respostaSchema = z.object({
  itens: z.array(z.object({
    id: z.string(),
    fator: z.string().nullable(),
    situacao: z.enum(["confere", "contradiz", "nao-verificavel", "sem-fator"]),
  })),
});

interface Fator { forca: string; fator: string; dado: string | null }

/**
 * Faz a leitura. `fatoresPorProduto`: fatores com os dados do jogo de cada
 * produto da equipe (mesma tabela mostrada na aba). Os textos da equipe não
 * voltam da IA: a resposta só traz o id do item, o fator e a situação.
 */
export async function lerAnalisePorter(
  porter: Record<string, any>,
  fatoresPorProduto: { produto: string; fatores: Fator[] }[],
  pedirJson: <T>(sistema: string, usuario: string, schema: z.ZodType<T>) => Promise<T>,
): Promise<LeituraPorter> {
  const itens: { id: string; forca: string; indice: number; texto: string }[] = [];
  for (const f of FORCAS_PORTER) {
    // Numeração igual à da tela (linhas não vazias); itens curtos demais não são lidos.
    String(porter[f.campo] ?? "").split(/\n+/).map((t) => t.trim()).filter(Boolean).forEach((texto, i) => {
      if (texto.length >= ITEM_MIN) itens.push({ id: `${f.forca}-${i + 1}`, forca: f.forca, indice: i + 1, texto });
    });
  }
  const fatoresTexto = FORCAS_PORTER.map((f) => {
    const nomes = Array.from(new Set(fatoresPorProduto.flatMap((p) => p.fatores.filter((x) => x.forca === f.forca).map((x) => x.fator))));
    return `## ${f.nome} (forca: ${f.forca})\n` + nomes.map((nome) => {
      const dados = fatoresPorProduto.map((p) => {
        const d = p.fatores.find((x) => x.forca === f.forca && x.fator === nome)?.dado;
        return `  - ${p.produto}: ${d ?? "NÃO SIMULADO NO JOGO"}`;
      }).join("\n");
      return `- Fator "${nome}":\n${dados}`;
    }).join("\n");
  }).join("\n\n");

  // Rodada 1 (sem rodada encerrada): não há dados do mercado para conferir.
  const temFatores = fatoresPorProduto.some((p) => p.fatores.some((x) => x.dado != null));
  let resposta: z.infer<typeof respostaSchema> = { itens: [] };
  if (itens.length > 0 && temFatores) {
    const sistema = `Você confere a análise das 5 Forças de Porter escrita por uma equipe de alunos num simulador de marketing.
Para CADA item da equipe, responda:
1. "fator": o nome EXATO de um dos fatores listados para a mesma força a que o item se refere; null se o item não trata de nenhum deles.
2. "situacao":
 - "confere": o item é compatível com os dados do jogo desse fator;
 - "contradiz": o item afirma algo oposto ou incompatível com os dados do jogo desse fator;
 - "nao-verificavel": o fator não é simulado no jogo, ou o item fala de algo que os dados não permitem conferir;
 - "sem-fator": o item não trata de nenhum fator listado para essa força.
Leia o texto do aluno como ele escreveu (abreviações, erros de digitação), sem exigir termos técnicos. Não avalie estilo nem tamanho. Não escreva comentários, sugestões ou explicações: só o JSON {"itens":[{"id","fator","situacao"}]}, com todos os ids recebidos.`;
    const usuario = `FATORES E DADOS DO JOGO\n${fatoresTexto}\n\nITENS DA EQUIPE (id: força — texto)\n${itens.map((i) => `${i.id}: ${i.forca} — ${i.texto}`).join("\n")}`;
    resposta = await pedirJson(sistema, usuario, respostaSchema);
  }

  const porId = new Map(resposta.itens.map((r) => [r.id, r]));
  const lidos: LeituraItem[] = itens.map((i) => {
    const r = porId.get(i.id);
    const nomesDaForca = new Set(fatoresPorProduto.flatMap((p) => p.fatores.filter((x) => x.forca === i.forca).map((x) => x.fator)));
    const fator = r?.fator && nomesDaForca.has(r.fator) ? r.fator : null;
    // Sem fator válido, a situação só pode ser "sem-fator"; fator não simulado não pode "conferir".
    const dados = fator ? fatoresPorProduto.map((p) => p.fatores.find((x) => x.forca === i.forca && x.fator === fator)?.dado ?? null) : [];
    const simulado = dados.some((d) => d != null);
    let situacao: SituacaoItem = !r ? "nao-verificavel" : r.situacao;
    if (!temFatores) situacao = "nao-verificavel";
    else if (!fator) situacao = "sem-fator";
    else if (!simulado) situacao = "nao-verificavel";
    else if (situacao === "sem-fator") situacao = "nao-verificavel";
    const dado = fator && simulado
      ? fatoresPorProduto.map((p, k) => (dados[k] ? (fatoresPorProduto.length > 1 ? `${p.produto}: ${dados[k]}` : dados[k]) : null)).filter(Boolean).join(" ")
      : null;
    return { forca: i.forca, indice: i.indice, texto: i.texto, fator, situacao, dado };
  });

  return {
    geradaEm: new Date().toISOString(),
    hash: hashDaAnalise(porter),
    itens: lidos,
    porForca: FORCAS_PORTER.map((f) => ({ forca: f.forca, nome: f.nome, itens: itensDaForca(porter[f.campo]).length, intensidade: Number(porter[f.nota]) || 0 })),
  };
}

export async function gravarLeitura(teamId: string, roundId: string, leitura: LeituraPorter): Promise<void> {
  await pool.query(`INSERT INTO leituras_porter (team_id, round_id, hash, leitura) VALUES ($1,$2,$3,$4)`, [teamId, roundId, leitura.hash, JSON.stringify(leitura)]);
}
