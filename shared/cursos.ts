/**
 * Curso da turma (pedido do professor, 12/12/2026): aparece no termo de
 * ciência do aluno. Turmas sem curso gravado (criadas antes) usam
 * Administração, o texto que o termo já tinha.
 */
export const CURSOS = [
  { id: "administracao", nome: "Administração", frase: "do curso de Administração" },
  { id: "tecnico-administracao", nome: "Técnico em Administração", frase: "do curso Técnico em Administração" },
] as const;

export type CursoId = (typeof CURSOS)[number]["id"];
export const IDS_CURSOS = CURSOS.map((c) => c.id) as [CursoId, ...CursoId[]];

export function fraseDoCurso(curso: string | null | undefined): string {
  return (CURSOS.find((c) => c.id === curso) ?? CURSOS[0]).frase;
}

export function nomeDoCurso(curso: string | null | undefined): string | null {
  return CURSOS.find((c) => c.id === curso)?.nome ?? null;
}
