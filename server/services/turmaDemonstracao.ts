/**
 * Dez/2026: turma de demonstração (ferramenta do professor).
 *
 * Cria uma turma com alunos e equipes fictícios, para testar o simulador
 * (e, mais tarde, para apresentá-lo) sem alunos reais. Os alunos fictícios:
 * - têm e-mail no domínio reservado ".invalid" (RFC 2606), que não existe,
 *   então nenhum e-mail chega a ninguém;
 * - têm senha aleatória que não é guardada nem mostrada: ninguém entra com
 *   essas contas. O professor age pelas equipes no modo "Ver como equipe".
 *
 * Apagar a turma de demonstração apaga também os alunos fictícios. A
 * exclusão só aceita turmas cujo nome começa com o prefixo de demonstração
 * e só apaga contas com e-mail ".invalid".
 */
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import type { IStorage } from "../storage";
import type { Class, User } from "@shared/schema";
import { insertClassFormSchema } from "@shared/schema";
import { marketSectors } from "../data/marketData";

export const PREFIXO_DEMO = "DEMO — ";
export const DOMINIO_DEMO = "@exemplo.invalid";

export interface OpcoesDemo {
  equipes?: number;
  alunosPorEquipe?: number;
  setor?: string;
}

export async function criarTurmaDemonstracao(storage: IStorage, professor: User, opcoes: OpcoesDemo = {}) {
  const nEquipes = Math.min(Math.max(Math.trunc(opcoes.equipes ?? 3), 1), 6);
  const nAlunos = Math.min(Math.max(Math.trunc(opcoes.alunosPorEquipe ?? 3), 1), 5);
  const setorId = opcoes.setor || "eletronicos";
  const setor = marketSectors.find((s) => s.id === setorId);
  if (!setor) throw new Error(`Setor desconhecido: ${setorId}`);

  const carimbo = new Date().toISOString().slice(0, 16).replace("T", " ");
  const codigo = randomUUID().slice(0, 6);
  const nome = `${PREFIXO_DEMO}${carimbo} (${codigo})`;

  const dados: any = insertClassFormSchema.parse({ name: nome, course: "administracao", professorId: professor.id, maxRounds: 12, sector: setorId, businessType: "b2c" });
  if (!dados.marketSize) dados.marketSize = setor.marketSize;
  if (!dados.marketGrowthRate) dados.marketGrowthRate = setor.growthRate;
  if (!dados.targetConsumers && (setor as any).consumidoresPotenciais) dados.targetConsumers = (setor as any).consumidoresPotenciais;
  const turma: Class = await storage.createClass(dados);

  const senhaHash = await bcrypt.hash(randomUUID(), 10);
  const equipes: { id: string; nome: string; lider: string; membros: string[] }[] = [];
  for (let e = 1; e <= nEquipes; e++) {
    const membros: User[] = [];
    for (let a = 1; a <= nAlunos; a++) {
      const u = await storage.createUser({
        name: `Aluno Demo E${e}-${a}`,
        email: `demo-${codigo}-e${e}a${a}${DOMINIO_DEMO}`,
        password: senhaHash,
        role: "equipe",
        status: "approved",
      } as any);
      await storage.addStudentToClass(turma.id, u.id);
      // Aluno fictício não faz login: a introdução ao jogo já vem concluída,
      // para o professor ver as telas como qualquer membro da equipe.
      await storage.updateUser(u.id, { onboardingCompletedAt: new Date() } as any);
      membros.push(u);
    }
    const team = await storage.createTeam({
      name: `Equipe Demo ${e}`,
      classId: turma.id,
      memberIds: membros.map((m) => m.id),
      leaderId: membros[0].id,
      initialBudget: turma.defaultBudget,
      budget: turma.defaultBudget,
      companyName: null,
      slogan: null,
      logoUrl: null,
      productCategory: null,
      targetAudienceClass: null,
      targetAudienceAge: null,
      targetAudienceProfile: null,
    } as any);
    equipes.push({ id: team.id, nome: team.name, lider: membros[0].name, membros: membros.map((m) => m.name) });
  }
  return { turma: { id: turma.id, nome: turma.name, setor: setorId }, equipes };
}

export async function apagarTurmaDemonstracao(storage: IStorage, professor: User, classId: string) {
  const turma = await storage.getClass(classId);
  if (!turma) return { ok: false, status: 404, erro: "Turma não encontrada" };
  if (turma.professorId !== professor.id) return { ok: false, status: 403, erro: "Esta turma não é sua" };
  if (!turma.name.startsWith(PREFIXO_DEMO)) {
    return { ok: false, status: 400, erro: "Só turmas de demonstração podem ser apagadas por esta ferramenta" };
  }
  const equipes = await storage.getTeamsByClass(classId);
  const ids = new Set<string>();
  for (const t of equipes) for (const m of t.memberIds ?? []) ids.add(m);
  const alunos: User[] = [];
  for (const id of Array.from(ids)) {
    const u = await storage.getUser(id);
    if (u && u.role === "equipe" && u.email.toLowerCase().endsWith(DOMINIO_DEMO)) alunos.push(u);
  }
  await storage.deleteClass(classId);
  for (const u of alunos) await storage.deleteUser(u.id);
  return { ok: true, status: 200, turma: turma.name, alunosApagados: alunos.length };
}
