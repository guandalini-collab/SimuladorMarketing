/**
 * Dez/2026 (pendência 24): PDF do termo de ciência, compromisso e avaliação
 * acadêmica aceito pelo aluno (services/termoCompromisso.ts). Reproduz o
 * texto gravado no aceite, com o bloco da assinatura eletrônica. A4, margens
 * de 3 cm (superior e esquerda) e 2 cm (direita e inferior); logomarca e
 * rodapé do Simula+.
 */
import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { dataHoraBR, type TermoAceito } from "./termoCompromisso";

const CM = 72 / 2.54;
const M = { top: 3 * CM, left: 3 * CM, right: 2 * CM, bottom: 2 * CM };
const t = (s: string) => s.replace(/−/g, "-").replace(/[  ]/g, " ");

export function gerarTermoCompromissoPDF(d: TermoAceito, integro: boolean): InstanceType<typeof PDFDocument> {
  const doc = new PDFDocument({ size: "A4", margins: M, bufferPages: true, info: { Title: t(`Termo de ciência, compromisso e avaliação acadêmica - ${d.nome}`), Author: "Simula+" } });
  const W = doc.page.width - M.left - M.right;
  const logo = path.join(process.cwd(), "server", "assets", "relatorio-logo.png");
  if (fs.existsSync(logo)) { doc.image(logo, M.left + W / 2 - 55, M.top - 2.2 * CM, { width: 110 }); doc.y = M.top + 0.8 * CM; }

  const linhas = d.texto.split("\n");
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#111827").text(t(linhas[0]), M.left, doc.y, { width: W, align: "center" });
  doc.moveDown(0.6);
  for (const l of linhas.slice(1)) {
    const cab = /^(Identificação do Discente|Disciplina \/ Turma|Data e Hora de Acesso): (.*)$/.exec(l);
    const item = /^(\d)\. ([^:]+): (.*)$/.exec(l);
    if (cab) {
      doc.font("Helvetica-Bold").fontSize(10.5).text(t(cab[1] + ": "), { continued: true, lineGap: 3 }).font("Helvetica").text(t(cab[2]), { lineGap: 3 });
    } else if (item) {
      doc.font("Helvetica-Bold").fontSize(10.5).text(t(`${item[1]}. ${item[2]}: `), { continued: true, width: W, align: "justify", lineGap: 2 }).font("Helvetica").text(t(item[3]), { width: W, align: "justify", lineGap: 2 });
      doc.moveDown(0.2);
    } else {
      doc.moveDown(0.2);
      doc.font("Helvetica").fontSize(10.5).text(t(l), { width: W, align: "justify", lineGap: 2 });
      doc.moveDown(0.2);
    }
  }

  doc.moveDown(0.8);
  if (doc.y + 110 > doc.page.height - M.bottom) doc.addPage();
  const y0 = doc.y;
  doc.rect(M.left, y0, W, 96).strokeColor("#9ca3af").lineWidth(0.8).stroke();
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text("Assinatura Digital", M.left + 10, y0 + 8, { width: W - 20 });
  doc.font("Helvetica").fontSize(10).text(
    t(`Assinado eletronicamente por ${d.nome} (${d.email}) (IP: ${d.ip ?? "não registrado"}) em ${dataHoraBR(d.aceitoEm)} (horário de Brasília).`),
    M.left + 10, doc.y + 4, { width: W - 20, lineGap: 2 },
  );
  doc.text(t(`Versão do termo: ${d.versao}. Código de Autenticação:`), M.left + 10, doc.y + 2, { width: W - 20 });
  doc.font("Courier").fontSize(8.5).text(d.hash, M.left + 10, doc.y + 2, { width: W - 20 });
  doc.y = y0 + 104;
  doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text(
    t(`Documento emitido em ${dataHoraBR(new Date())}, a partir do registro gravado pelo Simula+ no momento do aceite. ${integro ? "O código de autenticação confere com o registro." : "ATENÇÃO: o código de autenticação não confere com o registro."}`),
    M.left, doc.y, { width: W },
  );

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
