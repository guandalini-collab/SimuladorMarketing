import { fraseDoCurso } from "@shared/cursos";
import crypto from "crypto";
import { pool } from "../pg-storage";
import type { IStorage } from "../storage";
import { turmaComRegrasDez2026 } from "@shared/regrasTurma";

/**
 * Dez/2026 (pendência 24, pedido do professor em 09/12): termo de ciência,
 * compromisso e avaliação acadêmica, aceito pelo aluno antes de entrar no
 * simulador pela primeira vez, com assinatura eletrônica (nome completo
 * digitado, data e hora, IP e código de autenticação) e PDF na área do
 * professor. Modelo do texto: do professor (09/12/2026), com dois ajustes
 * para seguir as regras permanentes do Simula+ (item 2: "Manual do Aluno do
 * Simula+"; item 5: o sistema não indica leituras, o aluno busca na
 * literatura da disciplina). Vale para os alunos das turmas criadas a partir
 * de 09/12/2026 (turmaComRegrasDez2026).
 * Assinatura eletrônica simples: Lei 14.063/2020, art. 4º, I [Localizada,
 * não lida na íntegra]; usada só para descrever o tipo de registro.
 */

export const VERSAO_TERMO = "v1.0";

export function itensDoTermo(): { titulo: string; texto: string }[] {
  return [
    { titulo: "Caráter Avaliativo e Seriedade", texto: "Compreendo que este simulador não é uma atividade recreativa, um jogo descompromissado ou um passatempo, mas sim uma metodologia ativa oficial de ensino e avaliação integrante do plano de ensino da disciplina." },
    { titulo: "Leitura Obrigatória do Manual", texto: "Comprometo-me a ler integralmente o Manual do Aluno do Simula+ antes de iniciar minhas tomadas de decisão, assumindo total responsabilidade por erros estratégicos, operacionais ou financeiros decorrentes do desconhecimento das regras da plataforma." },
    { titulo: "Trabalho em Equipe e Responsabilidade Individual", texto: "Estou ciente de que a simulação ocorre em ambiente colaborativo, no qual cada membro da equipe possui funções e responsabilidades específicas. Minha participação ativa, o cumprimento das minhas atribuições e a qualidade das minhas entregas impactam diretamente tanto o desempenho do grupo quanto a minha nota individual." },
    { titulo: "Rastreabilidade Total de Ações", texto: "Tenho ciência de que todas as minhas ações, decisões, acessos, omissões e interações dentro do sistema são registradas e monitoradas, compondo os critérios objetivos da minha avaliação contínua na disciplina." },
    { titulo: "Relatórios, Feedbacks e Fundamentação Teórica", texto: "Comprometo-me a ler atentamente todos os relatórios e feedbacks gerados pelo simulador e a buscar, por conta própria, na literatura da disciplina (livros, autores e artigos), o estudo necessário para embasar minhas próximas decisões." },
    { titulo: "Consequências Acadêmicas e Risco de Reprovação", texto: "Estou plenamente ciente de que a negligência na leitura do manual, a falta de estudo das referências teóricas, a omissão nas tarefas da equipe ou a tomada de decisões aleatórias comprometerão meu desempenho avaliativo, podendo resultar diretamente na minha reprovação na disciplina." },
  ];
}

export const DECLARACAO_FINAL = "Li, compreendi e concordo integralmente com todos os termos e critérios avaliativos acima descritos.";

export function textoDoTermo(nome: string, turma: string, dataHora: string, curso?: string | null): string {
  const itens = itensDoTermo().map((i, k) => `${k + 1}. ${i.titulo}: ${i.texto}`).join("\n");
  return [
    "TERMO DE CIÊNCIA, COMPROMISSO E AVALIAÇÃO ACADÊMICA",
    `Identificação do Discente: ${nome}`,
    `Disciplina / Turma: ${turma}`,
    `Data e Hora de Acesso: ${dataHora}`,
    `Pelo presente instrumento, eu, ${nome}, devidamente matriculado(a) na disciplina acima identificada ${fraseDoCurso(curso)}, declaro para os devidos fins acadêmicos e avaliativos que estou plenamente ciente e de acordo com as seguintes diretrizes de funcionamento do Simulador de Marketing:`,
    itens,
    "Por ser expressão da verdade e estar de pleno acordo com as regras estabelecidas pelo docente, firmo o presente termo eletronicamente para liberar meu acesso à plataforma.",
    `[X] ${DECLARACAO_FINAL}`,
  ].join("\n");
}

export const dataHoraBR = (d: Date | string) =>
  new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Nome por extenso: ao menos duas palavras, sem abreviações (sem ponto, sem palavra de uma letra). */
export function nomePorExtenso(nome: string): string | null {
  const n = nome.replace(/\s+/g, " ").trim();
  const partes = n.split(" ");
  if (partes.length < 2 || n.length > 150) return null;
  if (/[.\d@]/.test(n)) return null;
  const ligacao = new Set(["e", "y"]);
  if (partes.some((p) => p.length < 2 && !ligacao.has(p.toLowerCase()))) return null;
  return n;
}

export async function garantirTabelaTermosCompromisso(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS termos_compromisso (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id varchar NOT NULL,
      class_id varchar NOT NULL,
      nome_aluno text NOT NULL,
      email text NOT NULL,
      turma text NOT NULL,
      texto text NOT NULL,
      term_version text NOT NULL,
      accepted_at timestamp NOT NULL,
      accepted_iso text NOT NULL,
      ip_address text,
      user_agent text,
      auth_hash text NOT NULL,
      UNIQUE (user_id, class_id, term_version)
    )
  `);
}

export interface TermoAceito {
  userId: string; classId: string; nome: string; email: string; turma: string; texto: string;
  versao: string; aceitoEm: string; ip: string | null; userAgent: string | null; hash: string;
}

const linha = (x: any): TermoAceito => ({
  userId: x.user_id, classId: x.class_id, nome: x.nome_aluno, email: x.email, turma: x.turma, texto: x.texto,
  versao: x.term_version, aceitoEm: x.accepted_iso, ip: x.ip_address, userAgent: x.user_agent, hash: x.auth_hash,
});

export async function termoDoAluno(userId: string, classId: string): Promise<TermoAceito | null> {
  const { rows } = await pool.query(`SELECT * FROM termos_compromisso WHERE user_id = $1 AND class_id = $2 AND term_version = $3`, [userId, classId, VERSAO_TERMO]);
  return rows[0] ? linha(rows[0]) : null;
}

export async function termosDaTurma(classId: string): Promise<TermoAceito[]> {
  const { rows } = await pool.query(`SELECT * FROM termos_compromisso WHERE class_id = $1 ORDER BY accepted_at`, [classId]);
  return rows.map(linha);
}

/** Turma do aluno: a da equipe; sem equipe, a da matrícula. */
export async function turmaDoAluno(storage: IStorage, userId: string): Promise<string | null> {
  const team = await storage.getTeamByUser(userId);
  if (team) return team.classId;
  const { rows } = await pool.query(`SELECT class_id FROM class_students WHERE student_id = $1 LIMIT 1`, [userId]);
  return rows[0]?.class_id ?? null;
}

/** O termo é exigido deste aluno? Devolve a turma quando sim. */
export async function termoExigido(storage: IStorage, userId: string): Promise<{ classId: string; turma: string; curso: string | null } | null> {
  const user = await storage.getUser(userId);
  if (!user || user.role !== "equipe") return null;
  const classId = await turmaDoAluno(storage, userId);
  if (!classId) return null;
  const classData = await storage.getClass(classId);
  if (!classData || !turmaComRegrasDez2026(classData)) return null;
  return { classId, turma: classData.name, curso: (classData as any).course ?? null };
}

function segredo(): string {
  return process.env.SESSION_SECRET || "simula-termo";
}

export function hashDoTermo(t: { userId: string; classId: string; nome: string; aceitoEm: string; ip: string | null; versao: string; texto: string }): string {
  const conteudo = JSON.stringify({ u: t.userId, c: t.classId, n: t.nome, a: t.aceitoEm, i: t.ip, v: t.versao, t: crypto.createHash("sha256").update(t.texto).digest("hex") });
  return crypto.createHmac("sha256", segredo()).update(conteudo).digest("hex").toUpperCase();
}

/** Grava o aceite; devolve o termo gravado (o existente, se já havia). */
export async function gravarAceite(a: { userId: string; classId: string; nome: string; email: string; turma: string; curso?: string | null; ip: string | null; userAgent: string | null }): Promise<TermoAceito> {
  const agora = new Date();
  const aceitoEm = agora.toISOString();
  const texto = textoDoTermo(a.nome, a.turma, dataHoraBR(agora), a.curso);
  const hash = hashDoTermo({ userId: a.userId, classId: a.classId, nome: a.nome, aceitoEm, ip: a.ip, versao: VERSAO_TERMO, texto });
  await pool.query(
    `INSERT INTO termos_compromisso (user_id, class_id, nome_aluno, email, turma, texto, term_version, accepted_at, accepted_iso, ip_address, user_agent, auth_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT (user_id, class_id, term_version) DO NOTHING`,
    [a.userId, a.classId, a.nome, a.email, a.turma, texto, VERSAO_TERMO, agora, aceitoEm, a.ip, a.userAgent?.slice(0, 300) ?? null, hash],
  );
  return (await termoDoAluno(a.userId, a.classId))!;
}

/** Confere se o código de autenticação corresponde ao registro gravado. */
export function termoIntegro(t: TermoAceito): boolean {
  return hashDoTermo({ userId: t.userId, classId: t.classId, nome: t.nome, aceitoEm: t.aceitoEm, ip: t.ip, versao: t.versao, texto: t.texto }) === t.hash;
}

// Cache dos alunos que já aceitaram (ou de quem não precisa), para a trava
// das gravações não consultar o banco a cada requisição.
const liberados = new Set<string>();
export async function precisaAceitar(storage: IStorage, userId: string): Promise<boolean> {
  if (liberados.has(userId)) return false;
  const exig = await termoExigido(storage, userId);
  if (!exig || (await termoDoAluno(userId, exig.classId))) {
    // Só guarda no cache quem já aceitou; quem ainda não tem turma pode ganhar uma depois.
    if (exig) liberados.add(userId);
    return false;
  }
  return true;
}
export function marcarLiberado(userId: string) { liberados.add(userId); }
