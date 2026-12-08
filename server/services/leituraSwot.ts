/**
 * Dez/2026 (item 10, "retorno sobre a clareza do item", ideia do professor de
 * 19/11/2026; turmas criadas a partir de 09/12/2026): leitura de clareza da
 * SWOT escrita pela equipe.
 *
 * Para cada item, o sistema aponta só características verificáveis do texto,
 * sem reescrever, sem dizer o que escrever e sem julgar se o conteúdo está
 * certo:
 * - "termo-geral" (IA): o item usa termos gerais, sem dizer a que se refere;
 * - "categoria" (IA): força ou fraqueza que descreve um fator externo, ou
 *   oportunidade ou ameaça que descreve um fator interno da empresa;
 * - "sem-dado" (regra fixa): o item não traz nenhum número;
 * - "repetido" (regra fixa): o mesmo ponto aparece em outra categoria.
 * Os itens apontados recebem a pergunta da ideia do professor: se a equipe
 * acredita que quem lê entende o que o item quer dizer.
 *
 * Base dos critérios: Hill e Westbrook (1997, p. 48-51) [Lida em 08/12/2026,
 * inteira]: nas 20 SWOT examinadas, termos "gerais e frequentemente vagos"
 * (p. 48), itens de três ou quatro palavras e quase nenhum tornado explícito
 * por dado numérico (p. 49), o mesmo ponto em duas categorias sem conciliação
 * e a distinção interno × externo nem sempre preservada (p. 50); entre as
 * falhas da SWOT, "palavras e frases pouco claras e ambíguas" e nenhuma
 * obrigação de verificar afirmações com dados (p. 51). Forma do retorno
 * (verificação, sem a resposta): Shute (2008) e Hattie e Timperley (2007)
 * [Lidas], como na leitura das 5 Forças (leituraPorter.ts).
 * Limitações: o artigo trata de SWOT feita por empresas e consultores, não
 * por alunos; avaliação automática de respostas curtas (Burrows; Gurevych;
 * Stein, 2015) [Localizada, não lida] não foi usada como base; a IA
 * (gpt-4o-mini) pode errar em itens ambíguos.
 *
 * A leitura não entra na nota nem no alinhamento.
 */
import { createHash } from "crypto";
import { z } from "zod";
import { pool } from "../pg-storage";
import { semelhancaTextual } from "@shared/semelhanca";

export const CATEGORIAS_SWOT = [
  { chave: "strengths", nome: "Forças", tipo: "interno" },
  { chave: "weaknesses", nome: "Fraquezas", tipo: "interno" },
  { chave: "opportunities", nome: "Oportunidades", tipo: "externo" },
  { chave: "threats", nome: "Ameaças", tipo: "externo" },
] as const;

export const LEITURAS_SWOT_POR_RODADA = 5;
/** Semelhança de palavras a partir da qual dois itens contam como o mesmo ponto. */
const LIMIAR_REPETIDO = 70;

export type MarcaClareza = "termo-geral" | "categoria" | "sem-dado" | "repetido";
export interface LeituraSwotItem { categoria: string; indice: number; marcas: MarcaClareza[]; repetidoEm: string | null }
export interface LeituraSwot { geradaEm: string; hash: string; itens: LeituraSwotItem[] }

function listas(swot: Record<string, any>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of CATEGORIAS_SWOT) out[c.chave] = (Array.isArray(swot?.[c.chave]) ? swot[c.chave] : []).map((s: any) => String(s ?? "").trim()).filter(Boolean);
  return out;
}

export function hashDaSwot(swot: Record<string, any>): string {
  const l = listas(swot);
  return createHash("sha256").update(CATEGORIAS_SWOT.map((c) => l[c.chave].join("\n")).join("\n##\n")).digest("hex").slice(0, 16);
}

export async function garantirTabelaLeiturasSwot(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leituras_swot (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id varchar NOT NULL,
      round_id varchar NOT NULL,
      hash text NOT NULL,
      leitura jsonb NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await pool.query(`CREATE INDEX IF NOT EXISTS leituras_swot_team_round_idx ON leituras_swot (team_id, round_id)`);
}

export async function ultimaLeituraSwot(teamId: string, roundId: string): Promise<{ leitura: LeituraSwot; feitas: number } | null> {
  const r = await pool.query(`SELECT leitura, (SELECT count(*) FROM leituras_swot WHERE team_id = $1 AND round_id = $2)::int AS feitas
    FROM leituras_swot WHERE team_id = $1 AND round_id = $2 ORDER BY created_at DESC LIMIT 1`, [teamId, roundId]);
  return r.rows[0] ? { leitura: r.rows[0].leitura, feitas: r.rows[0].feitas } : null;
}

export async function gravarLeituraSwot(teamId: string, roundId: string, leitura: LeituraSwot): Promise<void> {
  await pool.query(`INSERT INTO leituras_swot (team_id, round_id, hash, leitura) VALUES ($1,$2,$3,$4)`, [teamId, roundId, leitura.hash, JSON.stringify(leitura)]);
}

const respostaSchema = z.object({
  itens: z.array(z.object({
    id: z.string(),
    termoGeral: z.boolean(),
    origem: z.enum(["interno", "externo", "indefinido"]),
  })),
});

export async function lerSwot(
  swot: Record<string, any>,
  pedirJson: <T>(sistema: string, usuario: string, schema: z.ZodType<T>) => Promise<T>,
): Promise<LeituraSwot> {
  const l = listas(swot);
  const itens = CATEGORIAS_SWOT.flatMap((c) => l[c.chave].map((texto, i) => ({ id: `${c.chave}-${i + 1}`, categoria: c.chave, tipo: c.tipo as string, indice: i + 1, texto })));

  let resposta: z.infer<typeof respostaSchema> = { itens: [] };
  if (itens.length > 0) {
    const sistema = `Você lê os itens de uma análise SWOT escrita por uma equipe de alunos num simulador de marketing. Para CADA item, responda só:
1. "termoGeral": true se o item usa termos gerais ou vagos sem dizer a que se refere (exemplos: "bom preço", "qualidade", "desempenho", "mercado em crescimento" sem dizer qual mercado, produto ou aspecto); false se o item diz de que se trata.
2. "origem": "interno" se o item descreve algo da própria empresa (recursos, produto, equipe, custos, decisões dela); "externo" se descreve algo fora do controle da empresa (consumidores, concorrentes, economia, leis, tecnologia do setor); "indefinido" se não dá para saber.
Leia o texto do aluno como ele escreveu (abreviações, erros de digitação), sem exigir termos técnicos. Não julgue se o item está certo. Não escreva comentários, sugestões ou explicações: só o JSON {"itens":[{"id","termoGeral","origem"}]}, com todos os ids recebidos.`;
    const usuario = itens.map((i) => `${i.id}: ${i.texto}`).join("\n");
    resposta = await pedirJson(sistema, usuario, respostaSchema);
  }
  const porId = new Map(resposta.itens.map((r) => [r.id, r]));
  const nomeCat = new Map<string, string>(CATEGORIAS_SWOT.map((c) => [c.chave, c.nome]));

  const lidos: LeituraSwotItem[] = itens.map((i) => {
    const r = porId.get(i.id);
    const marcas: MarcaClareza[] = [];
    if (r?.termoGeral) marcas.push("termo-geral");
    if (r && r.origem !== "indefinido" && r.origem !== i.tipo) marcas.push("categoria");
    if (!/\d/.test(i.texto)) marcas.push("sem-dado");
    const outro = itens.find((o) => o.categoria !== i.categoria && semelhancaTextual(i.texto, o.texto) >= LIMIAR_REPETIDO);
    if (outro) marcas.push("repetido");
    return { categoria: i.categoria, indice: i.indice, marcas, repetidoEm: outro ? `${nomeCat.get(outro.categoria)}, item ${outro.indice}` : null };
  });

  return { geradaEm: new Date().toISOString(), hash: hashDaSwot(swot), itens: lidos };
}
