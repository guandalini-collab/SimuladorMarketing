/**
 * Dez/2026 (pedido do professor em 09/12): termo de ciência do relatório
 * gerencial, gerado para o professor quando o aluno acerta as perguntas da
 * verificação de leitura (services/verificacaoLeitura.ts). Serve de registro
 * impresso de que o aluno recebeu e leu o relatório. A4, margens de 3 cm
 * (superior e esquerda) e 2 cm (direita e inferior); logomarca e rodapé do
 * Simula+. Só dados gravados pelo sistema.
 */
import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

const CM = 72 / 2.54;
const M = { top: 3 * CM, left: 3 * CM, right: 2 * CM, bottom: 2 * CM };
const t = (s: string) => s.replace(/−/g, "-").replace(/[  ]/g, " ");
const dataHora = (d: string | Date | null) =>
  d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(/,? (\d{2}):(\d{2})/, ", às $1h$2") : "não registrado";

export interface TermoCiencia {
  aluno: string;
  emailAluno: string;
  equipe: string;
  membros: string[];
  turma: string;
  professor: string;
  rodadaRelatorio: number;
  baixouEm: string | null;
  aprovadoEm: string;
  tentativas: number;
  perguntas: { texto: string; resposta: string; secao: string }[];
}

export function gerarTermoCienciaPDF(d: TermoCiencia): InstanceType<typeof PDFDocument> {
  const doc = new PDFDocument({ size: "A4", margins: M, bufferPages: true, info: { Title: t(`Termo de ciência - Rodada ${d.rodadaRelatorio} - ${d.aluno}`), Author: "Simula+" } });
  const W = doc.page.width - M.left - M.right;
  const logo = path.join(process.cwd(), "server", "assets", "relatorio-logo.png");
  if (fs.existsSync(logo)) { doc.image(logo, M.left + W / 2 - 60, M.top - 2 * CM, { width: 120 }); doc.y = M.top + 1.2 * CM; }

  doc.font("Helvetica-Bold").fontSize(14).fillColor("#111827").text(t("TERMO DE CIÊNCIA DO RELATÓRIO GERENCIAL"), M.left, doc.y, { width: W, align: "center" });
  doc.moveDown(1.2);
  const campo = (rotulo: string, valor: string) => {
    doc.font("Helvetica-Bold").fontSize(12).text(t(rotulo + ": "), { continued: true, lineGap: 4 }).font("Helvetica").text(t(valor), { lineGap: 4 });
  };
  campo("Turma", d.turma);
  campo("Professor", d.professor);
  campo("Equipe", d.equipe);
  campo("Membros da equipe", d.membros.join("; "));
  campo("Aluno", `${d.aluno} (${d.emailAluno})`);
  campo("Relatório", `Relatório gerencial da Rodada ${d.rodadaRelatorio}`);
  campo("Relatório baixado pelo aluno em", dataHora(d.baixouEm));
  campo("Perguntas respondidas corretamente em", dataHora(d.aprovadoEm));
  campo("Tentativas até acertar todas", String(d.tentativas));
  doc.moveDown(1);

  doc.font("Helvetica").fontSize(12).text(
    t(`O aluno identificado acima acessou o relatório gerencial da Rodada ${d.rodadaRelatorio} da sua equipe e respondeu corretamente a todas as perguntas abaixo, tiradas dos números desse relatório. As perguntas e as respostas foram registradas pelo Simula+ no momento da resposta.`),
    { width: W, align: "justify", lineGap: 6 },
  );
  doc.moveDown(0.8);
  d.perguntas.forEach((p, i) => {
    doc.font("Helvetica-Bold").fontSize(11).text(t(`${i + 1}. ${p.texto}`), { width: W, lineGap: 3 });
    doc.font("Helvetica").fontSize(11).text(t(`Resposta: ${p.resposta} (relatório, seção "${p.secao}")`), { width: W, lineGap: 3 });
    doc.moveDown(0.5);
  });

  doc.moveDown(0.8);
  doc.font("Helvetica").fontSize(10).fillColor("#6b7280").text(t(`Documento emitido em ${dataHora(new Date())}, a partir dos registros do Simula+.`), { width: W });

  const faixa = doc.bufferedPageRange();
  for (let i = faixa.start; i < faixa.start + faixa.count; i++) {
    doc.switchToPage(i);
    const fundo = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 1.2 * CM;
    doc.font("Helvetica").fontSize(9).fillColor("#6b7280");
    doc.text(t("Simula+ — Simulações de negócios para decisões reais."), M.left, y, { width: W * 0.68, lineBreak: false });
    doc.text("Criado por: Professor Guandalini", M.left + W * 0.68, y, { width: W * 0.32, align: "right", lineBreak: false });
    doc.page.margins.bottom = fundo;
  }
  doc.end();
  return doc;
}
