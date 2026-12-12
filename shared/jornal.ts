/**
 * Pendência 15 (professor, 07/12/2026): o Simula+ News em formato de jornal,
 * sem os rótulos "[Lead]", "[Coluna Macroeconômica]" e "[Análise de
 * Tendência]" no meio do texto. Converte qualquer formato já gravado (texto
 * simples, "Simula+ News — ...", rótulos entre colchetes ou o formato novo,
 * em parágrafos separados por linha em branco) em linha fina + parágrafos.
 */
const ROTULOS = /\[?\s*(Lead|Coluna Macroecon[ôo]mica|An[áa]lise de Tend[êe]ncia)\s*\]?\s*:\s*/gi;

function limpar(texto: string): string {
  return (texto || "")
    .replace(/^\s*Jornal:\s*Simula\+\s*News\s*/i, "")
    .replace(/^\s*Simula\+\s*News\s*(—|-)\s*/i, "")
    .trim();
}

function paragrafos(texto: string): string[] {
  const t = limpar(texto);
  if (!t) return [];
  // Cada rótulo antigo abre um parágrafo novo; depois, os rótulos somem.
  const comQuebras = t.replace(ROTULOS, "\n\n");
  return comQuebras.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export interface MateriaDoJornal {
  /** Primeira frase/parágrafo, usada como linha fina (subtítulo) da matéria. */
  linhaFina: string;
  /** Texto completo da matéria, em parágrafos, sem rótulos. */
  paragrafos: string[];
}

export function materiaDoEvento(description: string, impact: string): MateriaDoJornal {
  const corpo = paragrafos(description);
  const analise = paragrafos(impact);
  const todos = [...corpo, ...analise];
  const primeiro = corpo[0] ?? analise[0] ?? "";
  // Linha fina: a primeira frase do primeiro parágrafo.
  const m = primeiro.match(/^(.+?[.!?])(\s|$)/);
  return { linhaFina: m ? m[1] : primeiro, paragrafos: todos };
}

/** Ordem de destaque na capa: urgente, manchete, destaque, nota breve. */
export const PESO_SEVERIDADE: Record<string, number> = { critico: 4, alto: 3, medio: 2, baixo: 1 };
