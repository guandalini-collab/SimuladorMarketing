/**
 * Dez/2026 (pedido do professor em 13/12): registro do que cada aluno fez em
 * cada rodada, com X, data e horário. Substitui o termo de ciência por
 * rodada. Só leitura: usa o registro de acessos (round_access_logs) e as
 * respostas às perguntas do relatório (verificacoes_leitura).
 */
import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import type { IStorage } from "../storage";
import type { Class } from "@shared/schema";
import { turmaComRegrasDez2026, turmaComFuncoesNaEquipe } from "@shared/regrasTurma";
import { pool } from "../pg-storage";

export interface Marca { em: string; vezes: number }
export interface LinhaRegistro { atividade: string; marcas: (Marca | null)[] }
export interface EquipeRegistro { equipe: string; alunos: string[]; linhas: LinhaRegistro[] }
export interface RodadaRegistro { rodada: number; equipes: EquipeRegistro[] }

interface Atividade { nome: (rodada: number) => string; acao: (a: string) => boolean; vale?: (c: Class) => boolean }

const PERGUNTAS = "perguntas_certas";
const ATIVIDADES: Atividade[] = [
  { nome: () => "Acesso ao painel", acao: (a) => a === "dashboard_access" },
  { nome: (n) => `Leitura do relatório da Rodada ${n} (PDF baixado)`, acao: (a) => a === "relatorio_baixado" },
  { nome: (n) => `Perguntas sobre o relatório da Rodada ${n} (todas certas)`, acao: (a) => a === PERGUNTAS, vale: turmaComRegrasDez2026 },
  { nome: () => "Leitura do Simula+ News (todas as matérias)", acao: (a) => a === "news_lido", vale: turmaComFuncoesNaEquipe },
  { nome: () => "Acesso às ferramentas estratégicas", acao: (a) => a === "strategy_access" },
  { nome: () => "SWOT gravada", acao: (a) => a === "swot_saved" },
  { nome: () => "5 Forças gravada", acao: (a) => a === "porter_saved" },
  { nome: () => "PESTEL gravada", acao: (a) => a === "pestel_saved" },
  { nome: () => "Segmentação gravada", acao: (a) => /^segmentation_.*_saved$/.test(a) },
  { nome: () => "Posicionamento gravado", acao: (a) => a === "posicionamento_saved", vale: turmaComRegrasDez2026 },
  { nome: () => "Mix de marketing: rascunho gravado", acao: (a) => a === "marketing_mix_draft_saved" || a.startsWith("marketing_mix_product_draft_saved") },
  { nome: () => "Mix de marketing: decisão enviada", acao: (a) => a === "round_submitted" || a.startsWith("marketing_mix_product_submitted") },
];

export async function registroDaTurma(storage: IStorage, classData: Class): Promise<RodadaRegistro[]> {
  const rodadas = (await storage.getRoundsByClass(classData.id))
    .filter((r) => !r.isPractice && (r.status === "completed" || r.status === "active"))
    .sort((a, b) => b.roundNumber - a.roundNumber);
  const equipes = await storage.getTeamsByClass(classData.id);
  const eventos: { userId: string; rodada: number; acao: string; em: Date }[] = (await storage.getRoundAccessLogs(classData.id))
    .filter((l: any) => l.userRole === "equipe" && l.timestamp)
    .map((l: any) => ({ userId: l.userId, rodada: l.roundNumber, acao: String(l.action), em: new Date(l.timestamp) }));
  if (equipes.length) {
    const numero = new Map(rodadas.map((r) => [r.id, r.roundNumber]));
    const { rows } = await pool.query(
      `SELECT user_id, relatorio_round_id, created_at FROM verificacoes_leitura WHERE aprovado = true AND team_id = ANY($1)`,
      [equipes.map((e) => e.id)],
    );
    for (const x of rows) {
      const n = numero.get(x.relatorio_round_id);
      if (n !== undefined) eventos.push({ userId: x.user_id, rodada: n, acao: PERGUNTAS, em: new Date(x.created_at) });
    }
  }
  const atividades = ATIVIDADES.filter((a) => !a.vale || a.vale(classData));
  const membros = new Map<string, { id: string; nome: string }[]>();
  for (const e of equipes) {
    const lista = [];
    for (const id of e.memberIds ?? []) {
      const u = await storage.getUser(id);
      lista.push({ id, nome: u?.name || "Aluno sem nome" });
    }
    membros.set(e.id, lista);
  }
  return rodadas.map((r) => ({
    rodada: r.roundNumber,
    equipes: equipes.map((e) => {
      const alunos = membros.get(e.id) ?? [];
      return {
        equipe: e.companyName || e.name,
        alunos: alunos.map((a) => a.nome),
        linhas: atividades.map((at) => ({
          atividade: at.nome(r.roundNumber),
          marcas: alunos.map((al) => {
            const t = eventos.filter((x) => x.userId === al.id && x.rodada === r.roundNumber && at.acao(x.acao)).map((x) => x.em.getTime());
            return t.length ? { em: new Date(Math.min(...t)).toISOString(), vezes: t.length } : null;
          }),
        })),
      };
    }),
  }));
}

const CM = 72 / 2.54;
const M = { top: 3 * CM, left: 3 * CM, right: 2 * CM, bottom: 2 * CM };
const dataHora = (d: string | Date) =>
  new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** PDF em A4 do registro de uma rodada: uma tabela por equipe. */
export function gerarRegistroPDF(d: { turma: string; professor: string; registro: RodadaRegistro }): InstanceType<typeof PDFDocument> {
  const doc = new PDFDocument({ size: "A4", margins: M, bufferPages: true, info: { Title: `Registro de atividades - Rodada ${d.registro.rodada}`, Author: "Simula+" } });
  const W = doc.page.width - M.left - M.right;
  const fim = () => doc.page.height - M.bottom;
  const logo = path.join(process.cwd(), "server", "assets", "relatorio-logo.png");
  if (fs.existsSync(logo)) { doc.image(logo, M.left + W / 2 - 60, M.top - 2 * CM, { width: 120 }); doc.y = M.top + 1.2 * CM; }
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#111827").text(`REGISTRO DE ATIVIDADES DOS ALUNOS - RODADA ${d.registro.rodada}`, M.left, doc.y, { width: W, align: "center" });
  doc.moveDown(0.8);
  doc.font("Helvetica").fontSize(11).text(`Turma: ${d.turma}`, { width: W }).text(`Professor: ${d.professor}`, { width: W });
  doc.fontSize(9).fillColor("#4b5563").text("X = atividade registrada, com a data e o horário (de Brasília) da primeira vez; entre parênteses, o número de vezes. Traço = sem registro.", { width: W });
  doc.moveDown(0.8);

  for (const e of d.registro.equipes) {
    const n = Math.max(1, e.alunos.length);
    const c0 = W * 0.34;
    const c = (W - c0) / n;
    const linha = (celulas: string[], negrito: boolean): void => {
      doc.font(negrito ? "Helvetica-Bold" : "Helvetica").fontSize(8);
      const larg = (i: number) => (i === 0 ? c0 : c) - 8;
      const h = Math.max(...celulas.map((s, i) => doc.heightOfString(s, { width: larg(i) }))) + 7;
      if (doc.y + h > fim()) {
        doc.addPage();
        doc.y = M.top;
        // A página nova repete os nomes dos alunos.
        if (!negrito) { linha(["Atividade", ...e.alunos], true); doc.font("Helvetica").fontSize(8); }
      }
      const y = doc.y;
      let x = M.left;
      celulas.forEach((s, i) => {
        const w = i === 0 ? c0 : c;
        doc.rect(x, y, w, h).strokeColor("#9ca3af").lineWidth(0.5).stroke();
        doc.fillColor("#111827").text(s, x + 4, y + 4, { width: larg(i), align: i === 0 ? "left" : "center" });
        x += w;
      });
      doc.x = M.left;
      doc.y = y + h;
    };
    if (doc.y + 110 > fim()) { doc.addPage(); doc.y = M.top; }
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text(`Equipe: ${e.equipe}`, M.left, doc.y, { width: W });
    doc.moveDown(0.3);
    if (!e.alunos.length) { doc.font("Helvetica").fontSize(9).text("Equipe sem alunos.", { width: W }); doc.moveDown(1); continue; }
    linha(["Atividade", ...e.alunos], true);
    for (const l of e.linhas) linha([l.atividade, ...l.marcas.map((m) => (m ? `X\n${dataHora(m.em)}${m.vezes > 1 ? ` (${m.vezes})` : ""}` : "-"))], false);
    doc.moveDown(1.2);
  }
  doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text(`Emitido em ${dataHora(new Date())}, a partir dos registros do Simula+.`, M.left, doc.y, { width: W });

  const faixa = doc.bufferedPageRange();
  for (let i = faixa.start; i < faixa.start + faixa.count; i++) {
    doc.switchToPage(i);
    const fundo = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 1.2 * CM;
    doc.font("Helvetica").fontSize(9).fillColor("#6b7280");
    doc.text("Simula+ — Simulações de negócios para decisões reais.", M.left, y, { width: W * 0.68, lineBreak: false });
    doc.text("Criado por: Professor Guandalini", M.left + W * 0.68, y, { width: W * 0.32, align: "right", lineBreak: false });
    doc.page.margins.bottom = fundo;
  }
  doc.end();
  return doc;
}
