/**
 * Pendência 28 (professor, 10/12/2026): prova de recuperação de uma etapa,
 * montada com os dados reais da equipe do aluno naquela etapa.
 *  - Prova em DOCX (Word), editável: o professor coloca o cabeçalho da
 *    instituição e ajusta antes de aplicar. Vale de 0 a 10; a pontuação de
 *    cada questão está no enunciado.
 *  - Gabarito em PDF, só para o professor: respostas numéricas calculadas pelo
 *    sistema e critérios de correção das questões abertas.
 * O Simula+ não calcula a recuperação nem guarda a nota da prova: o professor
 * lança a nota no sistema acadêmico da instituição.
 * A4, margens de 3 cm (superior e esquerda) e 2 cm (direita e inferior).
 */
import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import {
  AlignmentType, Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, BorderStyle,
} from "docx";
import type { IStorage } from "../storage";
import type { Class, Round, Team } from "@shared/schema";
import { rodadasDaEtapa, totalDeRodadasDaNota } from "@shared/notaEtapas";

const br = (v: number, c = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const reais = (v: number) => "R$ " + br(v, 2);
const pct = (v: number, c = 1) => br(v, c) + "%";

export interface Questao {
  numero: number;
  pontos: number;
  titulo: string;
  enunciado: string[];
  tabela?: { cabecalho: string[]; linhas: string[][] };
  itens: { rotulo: string; pergunta: string; pontos: number; resposta: string }[];
  criterios?: string[];
}

export interface ProvaMontada {
  empresa: string;
  turma: string;
  etapa: 1 | 2;
  rodadas: { de: number; ate: number };
  rodadasComResultado: number[];
  alunos: string[];
  questoes: Questao[];
}

export async function montarProva(storage: IStorage, classData: Class, team: Team, etapa: 1 | 2): Promise<ProvaMontada | { erro: string }> {
  const todas = await storage.getRoundsByClass(classData.id);
  const faixa = rodadasDaEtapa(etapa, totalDeRodadasDaNota(classData.maxRounds, todas));
  const rounds = todas
    .filter((r) => r.status === "completed" && !(r as any).isPractice && r.roundNumber >= faixa.de && r.roundNumber <= faixa.ate)
    .sort((a, b) => a.roundNumber - b.roundNumber);
  const comResultado: Round[] = [];
  for (const r of rounds) if (await storage.getResult(team.id, r.id)) comResultado.push(r);
  if (comResultado.length === 0) return { erro: `A equipe não tem resultado nas rodadas encerradas da Etapa ${etapa} (Rodadas ${faixa.de} a ${faixa.ate}).` };

  const primeira = comResultado[0];
  const ultima = comResultado[comResultado.length - 1];
  const { montarRelatorioGerencial } = await import("./relatorioGerencial");
  const rel = await montarRelatorioGerencial(storage, classData, team, ultima);
  const nums = comResultado.map((r) => r.roundNumber);

  const dreOrd = [...rel.dre].filter((d) => d.atual.unidades > 0 && d.atual.preco > 0).sort((a, b) => b.atual.receitaBruta - a.atual.receitaBruta);
  if (dreOrd.length === 0) return { erro: `A equipe não teve vendas na Rodada ${ultima.roundNumber}.` };
  const prod = dreOrd[0];
  const p = prod.atual.preco;
  const c = prod.atual.custoUnidade;
  const rlu = prod.atual.receitaLiquidaUnidade;
  const trib = p > 0 ? 1 - rlu / p : 0.12;

  const questoes: Questao[] = [];

  // Q1 — preço, margem e markup (3,0)
  questoes.push({
    numero: 1, pontos: 3, titulo: "Preço, margem e markup",
    enunciado: [
      `Na Rodada ${ultima.roundNumber}, a empresa ${rel.empresa} vendeu o produto ${prod.produto} pelos valores abaixo (relatório gerencial da rodada).`,
      "Mostre as contas. Use duas casas decimais.",
    ],
    tabela: {
      cabecalho: ["Dado", "Valor"],
      linhas: [
        ["Preço de venda por unidade", reais(p)],
        ["Tributos sobre vendas", pct(trib * 100, 1) + " do preço"],
        ["Custo de produção por unidade", reais(c)],
      ],
    },
    itens: [
      { rotulo: "a", pontos: 1, pergunta: "Calcule a receita líquida por unidade (preço menos tributos) e o lucro bruto por unidade (receita líquida por unidade menos custo de produção por unidade).", resposta: `Receita líquida por unidade = ${reais(p)} × (1 − ${br(trib, 2)}) = ${reais(rlu)}. Lucro bruto por unidade = ${reais(rlu)} − ${reais(c)} = ${reais(rlu - c)}. Meio ponto para cada valor correto, com a conta.` },
      { rotulo: "b", pontos: 1, pergunta: "Calcule o markup sobre o custo de produção, em porcentagem: (preço − custo) ÷ custo × 100.", resposta: c > 0 ? `(${reais(p)} − ${reais(c)}) ÷ ${reais(c)} × 100 = ${pct(((p - c) / c) * 100, 2)}.` : "Custo de produção igual a zero: questão sem resposta numérica; aceitar a explicação." },
      { rotulo: "c", pontos: 1, pergunta: "Calcule o menor preço que cobre o custo de produção e os tributos sobre vendas: custo ÷ (1 − alíquota dos tributos).", resposta: `${reais(c)} ÷ (1 − ${br(trib, 2)}) = ${reais(c / (1 - trib))}. Abaixo desse preço, cada unidade vendida dá prejuízo bruto.` },
    ],
  });

  // Q2 — leitura do painel (2,5)
  const linhaPainel = (nome: string) => rel.painel.find((l) => l.indicador === nome);
  const receita = linhaPainel("Receita bruta (R$)");
  const lucro = linhaPainel("Lucro antes do IR (R$)");
  const margem = linhaPainel("Margem (%)");
  const val = (l: typeof receita, n: number) => (l?.valores?.[n] ?? null) as number | null;
  const linhasPainel = nums.map((n) => [
    `Rodada ${n}`,
    val(receita, n) != null ? reais(val(receita, n)!) : "—",
    val(lucro, n) != null ? reais(val(lucro, n)!) : "—",
    val(margem, n) != null ? pct(val(margem, n)!, 1) : "—",
  ]);
  const itensQ2: Questao["itens"] = [];
  if (nums.length >= 2) {
    const r0 = val(receita, nums[0]) ?? 0, r1 = val(receita, nums[nums.length - 1]) ?? 0;
    itensQ2.push({ rotulo: "a", pontos: 1, pergunta: `Calcule a variação percentual da receita bruta entre a Rodada ${nums[0]} e a Rodada ${nums[nums.length - 1]}: (final − inicial) ÷ inicial × 100.`, resposta: r0 !== 0 ? `(${reais(r1)} − ${reais(r0)}) ÷ ${reais(r0)} × 100 = ${pct(((r1 - r0) / Math.abs(r0)) * 100, 1)}.` : "Receita inicial igual a zero: variação percentual indefinida; aceitar a explicação." });
    let melhor = nums[0];
    for (const n of nums) if ((val(margem, n) ?? -Infinity) > (val(margem, melhor) ?? -Infinity)) melhor = n;
    itensQ2.push({ rotulo: "b", pontos: 0.5, pergunta: "Em qual rodada da tabela a margem foi a maior?", resposta: `Rodada ${melhor} (${pct(val(margem, melhor) ?? 0, 1)}).` });
  } else {
    const r1 = val(receita, nums[0]) ?? 0, l1 = val(lucro, nums[0]) ?? 0;
    itensQ2.push({ rotulo: "a", pontos: 1, pergunta: "Calcule a margem da rodada: lucro antes do IR ÷ receita bruta × 100.", resposta: r1 !== 0 ? `${reais(l1)} ÷ ${reais(r1)} × 100 = ${pct((l1 / r1) * 100, 1)}.` : "Receita igual a zero: margem indefinida." });
    itensQ2.push({ rotulo: "b", pontos: 0.5, pergunta: "A empresa teve lucro ou prejuízo nesta rodada? Indique o valor.", resposta: `${l1 >= 0 ? "Lucro" : "Prejuízo"} de ${reais(Math.abs(l1))}.` });
  }
  itensQ2.push({ rotulo: "c", pontos: 1, pergunta: "Compare a evolução da receita com a do lucro na tabela e explique, em até cinco linhas, o que essa comparação mostra sobre os custos e as despesas da empresa.", resposta: "Resposta aberta. Ver critérios." });
  questoes.push({
    numero: 2, pontos: 2.5, titulo: "Leitura do painel de indicadores",
    enunciado: [`Indicadores da empresa ${rel.empresa} nas rodadas da Etapa ${etapa} com resultado (painel do relatório gerencial).`],
    tabela: { cabecalho: ["Rodada", "Receita bruta", "Lucro antes do IR", "Margem"], linhas: linhasPainel },
    itens: itensQ2,
    criterios: [
      "Item c (1,0): 0,5 se identifica corretamente se o lucro acompanhou, superou ou ficou abaixo da receita, com os números da tabela; 0,5 se relaciona a diferença a custos ou despesas (custo de produção, comunicação, distribuição, administrativas) do relatório. Sem números da tabela: no máximo 0,5.",
    ],
  });

  // Q3 — diagnóstico da participação (2,5)
  const part = rel.participacao.find((x) => x.produto === prod.produto);
  const pIni = part?.serie?.[primeira.roundNumber] ?? null;
  const pFim = part?.serie?.[ultima.roundNumber] ?? null;
  const dec = rel.decisoes.find((d) => d.produto === prod.produto);
  const fatos: string[] = [];
  if (dec) {
    fatos.push(`Preço na Rodada ${ultima.roundNumber}: ${reais(dec.preco)}${dec.precoAnterior != null ? `; na rodada anterior: ${reais(dec.precoAnterior)}` : ""}; preço médio de referência da categoria: ${reais(dec.precoReferencia)}.`);
    fatos.push(`Comunicação na Rodada ${ultima.roundNumber}: ${reais(dec.comunicacao)}${dec.comunicacaoAnterior != null ? `; na rodada anterior: ${reais(dec.comunicacaoAnterior)}` : ""}.`);
    fatos.push(`Canais na Rodada ${ultima.roundNumber}: ${dec.canais.join(", ") || "—"}${dec.canaisAnterior ? `; na rodada anterior: ${dec.canaisAnterior.join(", ") || "—"}` : ""}.`);
  }
  if (part?.lider) fatos.push(`Líder da categoria na Rodada ${ultima.roundNumber}: ${part.lider.empresa}, com ${pct(part.lider.participacao, 1)}.`);
  const comparaParticipacao = nums.length >= 2 && pIni != null && pFim != null;
  questoes.push({
    numero: 3, pontos: 2.5, titulo: "Diagnóstico da participação de mercado",
    enunciado: [
      comparaParticipacao
        ? `A participação de mercado do produto ${prod.produto} foi de ${pct(pIni!, 2)} na Rodada ${primeira.roundNumber} e de ${pct(pFim!, 2)} na Rodada ${ultima.roundNumber}.`
        : `A participação de mercado do produto ${prod.produto} foi de ${pct(pFim ?? 0, 2)} na Rodada ${ultima.roundNumber}${part?.lider ? `; o líder da categoria, ${part.lider.empresa}, teve ${pct(part.lider.participacao, 1)}` : ""}.`,
      "Use os relatórios gerenciais da sua equipe nesta etapa.",
    ],
    itens: [{
      rotulo: "a", pontos: 2.5,
      pergunta: comparaParticipacao
        ? "Explique duas causas dessa variação, cada uma apoiada num dado dos relatórios (preço, comunicação, canais, cobertura, concorrentes ou outro indicador)."
        : "Explique dois fatores que expliquem a distância entre a participação do produto e a do líder, cada um apoiado num dado do relatório.",
      resposta: "Resposta aberta. Ver critérios e dados de conferência.",
    }],
    criterios: [
      "Até 1,25 por causa: 0,5 se a causa é uma decisão ou um fato de mercado que existe no relatório; 0,5 se cita o dado (valor ou comparação); 0,25 se explica o sentido do efeito (por que aumenta ou reduz a participação).",
      "Causa sem dado do relatório: no máximo 0,5. Causa que contradiz os dados: 0.",
      ...(fatos.length ? ["Dados de conferência (do relatório gerencial):", ...fatos.map((f) => "• " + f)] : []),
    ],
  });

  // Q4 — decisão justificada (2,0)
  questoes.push({
    numero: 4, pontos: 2, titulo: "Decisão justificada",
    enunciado: [
      `Considere a situação do produto ${prod.produto} ao fim da Rodada ${ultima.roundNumber}, descrita nas questões anteriores.`,
    ],
    itens: [{
      rotulo: "a", pontos: 2,
      pergunta: "Proponha o preço e uma ação de comunicação para esse produto na rodada seguinte. Justifique, em até dez linhas, com o público-alvo (segmentação), o posicionamento e o cálculo da questão 1.",
      resposta: "Resposta aberta. Ver critérios.",
    }],
    criterios: [
      "0,5: o preço proposto é coerente com o cálculo da questão 1 (se ficar abaixo do preço mínimo da questão 1c, o aluno reconhece o prejuízo por unidade e justifica).",
      "0,5: a justificativa usa o público-alvo (segmentação) de forma coerente.",
      "0,5: a justificativa usa o posicionamento (benefício e preço em relação aos concorrentes).",
      "0,5: a ação de comunicação é compatível com o público e com o preço, e cita pelo menos um dado do relatório.",
      "Não há resposta única certa: avalia-se a coerência entre a proposta, os conceitos e os dados.",
    ],
  });

  const alunos = await Promise.all(team.memberIds.map(async (id) => (await storage.getUser(id))?.name ?? "Aluno"));
  return { empresa: rel.empresa, turma: classData.name, etapa, rodadas: faixa, rodadasComResultado: nums, alunos, questoes };
}

// ---------------------------------------------------------------- DOCX

const CM_TWIP = 567; // 1 cm ≈ 567 twips
const FONTE = "Arial";

function par(texto: string, o: { negrito?: boolean; tamanho?: number; centro?: boolean; antes?: number; depois?: number } = {}): Paragraph {
  return new Paragraph({
    alignment: o.centro ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
    spacing: { before: o.antes ?? 0, after: o.depois ?? 120, line: 360 },
    children: [new TextRun({ text: texto, bold: o.negrito, font: FONTE, size: (o.tamanho ?? 12) * 2 })],
  });
}

function tabela(t: { cabecalho: string[]; linhas: string[][] }): Table {
  const borda = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
  const cel = (s: string, cab: boolean) => new TableCell({
    borders: { top: borda, bottom: borda, left: borda, right: borda },
    children: [new Paragraph({ children: [new TextRun({ text: s, bold: cab, font: FONTE, size: 22 })] })],
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: t.cabecalho.map((s) => cel(s, true)) }),
      ...t.linhas.map((l) => new TableRow({ children: l.map((s) => cel(s, false)) })),
    ],
  });
}

export async function gerarProvaDOCX(p: ProvaMontada): Promise<Buffer> {
  const corpo: (Paragraph | Table)[] = [
    par("[Cabeçalho da instituição]", { centro: true, tamanho: 10, depois: 240 }),
    par("PROVA DE RECUPERAÇÃO — SIMULAÇÃO DE MARKETING", { negrito: true, centro: true, depois: 240 }),
    par(`Turma: ${p.turma}`, { depois: 60 }),
    par(`Empresa (equipe): ${p.empresa}`, { depois: 60 }),
    par(`Etapa ${p.etapa} (Rodadas ${p.rodadas.de} a ${p.rodadas.ate})`, { depois: 60 }),
    par("Aluno(a): ________________________________________________   Data: ____/____/______", { depois: 60 }),
    par("Nota: ________ (de 0 a 10)", { depois: 240 }),
    par("Instruções: responda individualmente, sem consulta a colegas. Mostre as contas das questões numéricas. Os dados são os da sua equipe nesta etapa do Simula+.", { tamanho: 11, depois: 240 }),
  ];
  for (const q of p.questoes) {
    corpo.push(par(`Questão ${q.numero} — ${q.titulo} (${br(q.pontos, 1)} ${q.pontos === 1 ? "ponto" : "pontos"})`, { negrito: true, antes: 240 }));
    for (const e of q.enunciado) corpo.push(par(e));
    if (q.tabela) { corpo.push(tabela(q.tabela)); corpo.push(par("", { depois: 120 })); }
    for (const it of q.itens) {
      corpo.push(par(`${q.itens.length > 1 ? it.rotulo + ") " : ""}${it.pergunta} (${br(it.pontos, 1)} ${it.pontos === 1 ? "ponto" : "pontos"})`));
      for (let i = 0; i < (it.pontos >= 2 ? 10 : 5); i++) corpo.push(par("_".repeat(86), { tamanho: 11, depois: 60 }));
    }
  }
  const doc = new Document({
    creator: "Simula+",
    title: `Prova de recuperação - ${p.empresa} - Etapa ${p.etapa}`,
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 3 * CM_TWIP, left: 3 * CM_TWIP, right: 2 * CM_TWIP, bottom: 2 * CM_TWIP } } },
      children: corpo,
    }],
  });
  return Packer.toBuffer(doc);
}

// ---------------------------------------------------------------- PDF (gabarito)

const CM = 72 / 2.54;
const M = { top: 3 * CM, left: 3 * CM, right: 2 * CM, bottom: 2 * CM };
const t = (s: string) => s.replace(/−/g, "-").replace(/[  ]/g, " ");

export function gerarGabaritoPDF(p: ProvaMontada): InstanceType<typeof PDFDocument> {
  const doc = new PDFDocument({ size: "A4", margins: M, bufferPages: true, info: { Title: t(`Gabarito - prova de recuperação - ${p.empresa} - Etapa ${p.etapa}`), Author: "Simula+" } });
  const W = doc.page.width - M.left - M.right;
  const logo = path.join(process.cwd(), "server", "assets", "relatorio-logo.png");
  if (fs.existsSync(logo)) { doc.image(logo, M.left + W / 2 - 55, M.top - 2.2 * CM, { width: 110 }); doc.y = M.top + 0.8 * CM; }
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#111827").text("GABARITO — PROVA DE RECUPERAÇÃO (uso do professor)", M.left, doc.y, { width: W, align: "center" });
  doc.moveDown(0.6);
  doc.font("Helvetica").fontSize(10.5);
  doc.text(t(`Turma: ${p.turma}`));
  doc.text(t(`Empresa (equipe): ${p.empresa}`));
  doc.text(t(`Alunos da equipe: ${p.alunos.join(", ")}`));
  doc.text(t(`Etapa ${p.etapa}: Rodadas ${p.rodadas.de} a ${p.rodadas.ate}; rodadas com resultado usadas: ${p.rodadasComResultado.join(", ")}.`));
  doc.text("Total: 10 pontos. A nota é lançada pelo professor no sistema acadêmico da instituição.");
  for (const q of p.questoes) {
    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(11).text(t(`Questão ${q.numero} — ${q.titulo} (${br(q.pontos, 1)} pontos)`), { width: W });
    for (const it of q.itens) {
      doc.moveDown(0.3);
      doc.font("Helvetica-Bold").fontSize(10).text(t(`${q.itens.length > 1 ? it.rotulo + ") " : ""}(${br(it.pontos, 1)}) `), { continued: true, width: W }).font("Helvetica").text(t(it.resposta), { width: W, align: "justify", lineGap: 2 });
    }
    if (q.criterios?.length) {
      doc.moveDown(0.3);
      doc.font("Helvetica-Bold").fontSize(10).text("Critérios de correção:", { width: W });
      for (const c of q.criterios) doc.font("Helvetica").fontSize(10).text(t(c), { width: W, align: "justify", lineGap: 2 });
    }
  }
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
