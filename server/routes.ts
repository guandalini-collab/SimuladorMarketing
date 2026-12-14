import type { Express, Request } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertUserSchema, insertClassSchema, insertClassFormSchema, insertTeamSchema, insertRoundSchema, insertMarketEventSchema, insertMarketingMixSchema, updateTeamIdentitySchema, updateTeamLogoSchema, updateTeamLeaderSchema, updateClassMarketSchema, updateTeamBudgetSchema, insertSwotSchema, insertPorterSchema, insertBcgSchema, insertPestelSchema, insertMarketSegmentationSchema, type MarketSegmentation } from "@shared/schema";
import session from "express-session";
import bcrypt from "bcryptjs";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./pg-storage";
import { calculateMarketingSpend } from "./calculator";
import { marketSectors, targetAudiences, businessTypes, competitionLevels } from "./data/marketData";
import { z } from "zod";
import { generateMarketEvents, translateEventTypeToPt, type EventGenerationParams } from "./services/aiEventGenerator";
import { emailService } from "./services/email";
import { sendTeamEmail } from "./email-service";
import { randomUUID, randomInt } from "crypto";
import { limiteLogin, limiteCadastro, limiteEsqueciSenha, limiteRecuperacao, limiteRedefinir, zerarTentativas } from "./limiteDeTentativas";
import { getAlignmentScoreLevel } from "@shared/alignmentUtils";
import { semelhancaTextual, semelhancaDeOpcoes, SEMELHANCA_POR_PRODUTO_DESDE } from "@shared/semelhanca";
import { TAMANHOS_AUTORIZAVEIS, equipesForaDoTamanho, maximoDaEquipe, mensagemEquipesForaDoTamanho, turmaComEquipesDeTres } from "@shared/tamanhoEquipe";
import { getProductCountBudgetMultiplier } from "@shared/budgetUtils";
import { turmaComNpsDoMercado } from "@shared/regrasTurma";
import { faixaDoNps } from "@shared/nps";
import { aberturaDaRodada, fechamentoDaRodada, fechamentoPadrao, formatarSemanaDaRodada, anoLetivoEncerrado, rodadaDeAdaptacao } from "@shared/rodadaSemanal";
import { custoEstimadoDaDecisao, parametrosDeCustoDaEquipe } from "./services/roundCompletionCompetitive";
import multer from "multer";
import path from "path";
import fs from "fs";
import { getEnv, getAuthorizedProfessorEmails } from "./config";
import { ONBOARDING_SECTION_IDS, ONBOARDING_MIN_SECONDS_PER_SECTION, isOnboardingSectionId, isOnboardingComplete, type OnboardingProgress } from "@shared/onboarding";
import { isSwotComplete, isPorterComplete, isBcgComplete, isPestelComplete } from "./services/strategicAlignment";

const PgSessionStore = connectPgSimple(session);

// Função para gerar código de recuperação no formato R7K9-2LQ8-ZX1A
function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Sem I, O, 0, 1 para evitar confusão
  const generateBlock = () => {
    let block = '';
    for (let i = 0; i < 4; i++) {
      block += chars.charAt(randomInt(chars.length));
    }
    return block;
  };
  return `${generateBlock()}-${generateBlock()}-${generateBlock()}`;
}

// Quando a quantidade de produtos da turma muda de uma rodada para outra,
// ajusta o orçamento de todas as equipes da turma: -10% por produto adicional
// (e o inverso, proporcional, caso a quantidade diminua). Fórmula em
// shared/budgetUtils.ts, compartilhada com a prévia exibida ao professor em
// professor.tsx (inconsistência de auditoria, item 2, 2026-09: antes cada
// lado tinha sua própria conta, e elas divergiam quando a quantidade de
// produtos diminuía).
async function applyProductCountBudgetAdjustment(
  classId: string,
  previousProductCount: number,
  newProductCount: number
): Promise<void> {
  if (previousProductCount === newProductCount) return;

  // Dez/2026 (pendência 14.5): regra conforme a data de criação da turma.
  const classData = await storage.getClass(classId);
  const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
  const multiplier = getProductCountBudgetMultiplier(
    previousProductCount,
    newProductCount,
    turmaComRegrasDez2026(classData) ? "proporcional" : "reduz-10pct",
  );

  const classTeams = await storage.getTeamsByClass(classId);
  for (const team of classTeams) {
    const adjustedBudget = Math.max(0, Math.round(team.budget * multiplier));
    await storage.updateTeam(team.id, { budget: adjustedBudget });
  }
}

// Determina a quantidade de produtos válida para uma nova rodada da turma:
// usa o valor pedido pelo professor (limitado entre 1 e o total de produtos
// do setor), ou repete a quantidade da rodada anterior caso nada seja informado.
async function resolveRoundProductCount(
  classId: string,
  sector: string | null,
  requestedProductCount: unknown
): Promise<{ productCount: number; previousProductCount: number }> {
  const classRounds = await storage.getRoundsByClass(classId);
  const previousRound = classRounds.sort((a, b) => b.roundNumber - a.roundNumber)[0];
  const previousProductCount = previousRound?.productCount ?? 1;

  const sectorProducts = sector ? await storage.getProductsBySector(sector) : [];
  const maxProducts = sectorProducts.length > 0 ? sectorProducts.length : 1;

  let productCount = typeof requestedProductCount === "number" && Number.isFinite(requestedProductCount)
    ? Math.round(requestedProductCount)
    : previousProductCount;

  productCount = Math.min(Math.max(productCount, 1), maxProducts);

  return { productCount, previousProductCount };
}

const appEnv = getEnv();
const defaultProfessorEmails = ['guandalini@gmail.com', 'alexandre.bossa@iffarroupilha.edu.br'];
const configuredEmails = getAuthorizedProfessorEmails(appEnv);
const authorizedProfessorEmails = new Set<string>(
  (configuredEmails.length > 0 ? configuredEmails : defaultProfessorEmails)
    .map(e => e.trim().toLowerCase())
);

// Pedido do professor (2026-09): cadastro de aluno só é permitido com o
// email institucional do IFFar — qualquer outro domínio é bloqueado na hora
// (nada de ficar "pendente" aguardando aprovação manual, como acontecia
// antes). A única exceção é uma conta de verificação do próprio professor,
// usada para entrar no sistema e checar problemas ou inconsistências.
// Out/2026: o professor pediu que o aluno só possa se cadastrar E entrar
// com e-mail terminado em @aluno.iffarroupilha.edu.br ou @aluno.iffar.edu.br.
const STUDENT_INSTITUTIONAL_EMAIL_DOMAINS = ["@aluno.iffar.edu.br", "@aluno.iffarroupilha.edu.br"];
const STUDENT_INSTITUTIONAL_EMAIL_DOMAIN = STUDENT_INSTITUTIONAL_EMAIL_DOMAINS.join(" ou ");
// guandalinib@gmail.com: conta de aluno de teste do professor (2026-10),
// para testar a visão de um membro que não é líder da equipe.
// joaoz@gmail.com: aluno de teste criado pelo professor (confirmado em out/2026).
const STUDENT_REGISTRATION_EMAIL_EXCEPTIONS = new Set<string>(["joaoz@gmail.com", "guandalinib@gmail.com"]);

// Out/2026 (decisão do professor): setores que não são oferecidos para
// turmas novas. Construção e Materiais tem verba real de marketing de 1% da
// receita (The CMO Survey), que não paga nenhuma mídia no jogo. Turmas que
// já usam o setor continuam funcionando.
// Dez/2026 (decisão do professor, 08/12/2026): setores oferecidos para turmas
// novas: Eletrônicos, Saúde e Bem-estar e Pet Care (Loja de colchões a criar).
// Turmas já existentes nos setores abaixo continuam funcionando.
const SETORES_FORA_DE_OFERTA = new Set<string>(["construcao", "alimentos", "moveis", "automotivo", "educacao", "entretenimento", "moda", "cosmeticos", "esportes"]);

const MSG_SEM_SETOR = "Defina o setor da turma (Configurar → Configuração de Mercado) antes de abrir ou agendar uma rodada.";
const MSG_SEM_LIDER = "A equipe ainda não escolheu o líder. Combinem entre vocês e usem \"Definir como Líder\" na tela da equipe: só o líder envia as decisões.";
// Out/2026 (pedido do professor): só o líder grava ferramentas estratégicas,
// segmentação e identidade da empresa, como já acontecia com as decisões.
// Devolve true se respondeu com recusa.
function recusaSeNaoLider(team: { leaderId: string | null }, userId: string, res: import("express").Response): boolean {
  if (!team.leaderId) {
    res.status(403).json({ error: MSG_SEM_LIDER });
    return true;
  }
  if (team.leaderId !== userId) {
    res.status(403).json({ error: "Apenas o líder da equipe pode gravar. Converse com o líder para propor mudanças." });
    return true;
  }
  return false;
}

function emailDeAlunoPermitido(email: string): boolean {
  const e = email.trim().toLowerCase();
  return STUDENT_REGISTRATION_EMAIL_EXCEPTIONS.has(e) || STUDENT_INSTITUTIONAL_EMAIL_DOMAINS.some((d) => e.endsWith(d));
}

// Hash usado só para igualar o tempo de resposta do login quando o e-mail
// não existe (gerado uma vez, na primeira necessidade).
let _hashFicticio: string | null = null;
function hashFicticio(): string {
  if (!_hashFicticio) _hashFicticio = bcrypt.hashSync(randomUUID(), 10);
  return _hashFicticio;
}

// Out/2026 (Grupo A): nenhuma resposta da API deve levar o hash da senha,
// da senha temporária ou do código de recuperação.
function semSegredos<T extends Record<string, any>>(u: T): Omit<T, "password" | "temporaryPassword" | "recoveryCodeHash"> {
  const { password: _p, temporaryPassword: _t, recoveryCodeHash: _r, ...resto } = u;
  return resto;
}

// Segmentação de Mercado (5ª ferramenta estratégica, pedido do professor
// 2026-09): quais segmentType ("b2c" e/ou "b2b") uma turma precisa ter
// preenchidos depende do businessType da turma (classes.businessType, ver
// server/data/marketData.ts -> businessTypes). Turma "hibrido" exige as
// duas; qualquer outro valor (ou ausência de valor, mesmo default do resto
// do sistema) exige só "b2c". Usada em todos os pontos que hoje exigem as
// 4 ferramentas obrigatórias (SWOT/Porter/BCG/PESTEL) antes do envio do
// mix de marketing, e na checagem de "análises completas" da geração
// automática/regeneração por IA.
function getRequiredSegmentTypes(businessType: string | null | undefined): Array<"b2c" | "b2b"> {
  if (businessType === "hibrido") return ["b2c", "b2b"];
  if (businessType === "b2b") return ["b2b"];
  return ["b2c"];
}

// Mesmo critério de "array válido" já usado para PESTEL (ao menos 1 item
// com conteúdo real, não vazio/placeholder).
function isValidSegmentationArray(arr: string[] | null | undefined): boolean {
  if (!arr || arr.length < 1) return false;
  return arr.some(item => {
    const trimmed = item.trim();
    return trimmed.length > 5 && !trimmed.startsWith("[") && !trimmed.endsWith("]");
  });
}

function isSegmentationRowComplete(segmentation: MarketSegmentation): boolean {
  if (segmentation.segmentType === "b2b") {
    return (
      isValidSegmentationArray(segmentation.firmographic) &&
      isValidSegmentationArray(segmentation.geographic) &&
      isValidSegmentationArray(segmentation.behavioral) &&
      isValidSegmentationArray(segmentation.buyingCenter)
    );
  }
  return (
    isValidSegmentationArray(segmentation.demographic) &&
    isValidSegmentationArray(segmentation.geographic) &&
    isValidSegmentationArray(segmentation.psychographic) &&
    isValidSegmentationArray(segmentation.behavioral)
  );
}

// Verifica se a equipe já tem, PARA A RODADA, todas as linhas de
// Segmentação de Mercado exigidas pelo tipo de negócio da turma (as duas,
// em turma híbrida) e se cada uma delas está de fato preenchida.
function isSegmentationComplete(
  segmentations: MarketSegmentation[],
  businessType: string | null | undefined,
  produtosExigidos?: string[] | null,
): boolean {
  const requiredTypes = getRequiredSegmentTypes(businessType);
  // Nov/2026 (a partir da R3): nas turmas com segmentação por produto
  // (ver services/segmentacaoObrigatoria.ts), a parte B2C só está completa
  // quando cada produto liberado na rodada tem a sua segmentação.
  if (produtosExigidos && produtosExigidos.length > 0) {
    return requiredTypes.every(type =>
      type === "b2c"
        ? produtosExigidos.every(pid =>
            segmentations.some(s => s.segmentType === "b2c" && s.productId === pid && isSegmentationRowComplete(s))
          )
        : segmentations.some(s => s.segmentType === type && isSegmentationRowComplete(s))
    );
  }
  // E1 (nov/2026): vale a linha geral ou qualquer segmentação por produto.
  return requiredTypes.every(type =>
    segmentations.some(s => s.segmentType === type && isSegmentationRowComplete(s))
  );
}

declare module "express-session" {
  interface SessionData {
    userId: string;
    // Out/2026 (Grupo A): login feito com senha temporária ou com troca
    // obrigatória pendente. Enquanto true, o servidor só libera as rotas de
    // autenticação (a troca deixou de ser exigida só na tela).
    trocaDeSenhaPendente?: boolean;
    // Nov/2026: modo "Ver como equipe" do professor (somente leitura).
    // membroId: só em turma DEMO, para testar as funções de cada membro (pendências 13/18/25).
    verComoEquipe?: { teamId: string; classId: string; professorId: string; membroId?: string };
  }
}

// Gera um novo id de sessão no login/cadastro (evita fixação de sessão em
// computadores compartilhados) e grava o usuário nela.
function iniciarSessao(req: Request, userId: string, trocaDeSenhaPendente = false): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      if (trocaDeSenhaPendente) req.session.trocaDeSenhaPendente = true;
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

// Depois de uma troca de senha, derruba as outras sessões abertas do mesmo
// usuário (quem tivesse a sessão antiga perde o acesso).
async function encerrarOutrasSessoes(userId: string, sidAtual?: string): Promise<void> {
  try {
    await pool.query(
      `DELETE FROM "session" WHERE sess->>'userId' = $1 AND ($2::text IS NULL OR sid <> $2)`,
      [userId, sidAtual ?? null]
    );
  } catch (e) {
    console.error("[auth] Falha ao encerrar outras sessões:", e);
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  const isProduction = appEnv.NODE_ENV === 'production';
  
  app.use(
    session({
      name: "simulamarketing.sid",
      secret: appEnv.SESSION_SECRET || "marketing-sim-secret-key-change-in-production",
      resave: false,
      saveUninitialized: false,
      // Antes usava memorystore (em memória): toda vez que o processo reiniciava
      // (cada deploy no Railway, ou qualquer reinício do container) TODAS as
      // sessões eram perdidas de uma vez, derrubando o login de professores e
      // alunos no meio de uma rodada sem aviso. Persistindo no Postgres, o
      // login sobrevive a deploys e reinícios. createTableIfMissing cria a
      // tabela "session" automaticamente na primeira execução.
      store: new PgSessionStore({
        pool,
        createTableIfMissing: true,
      }),
      cookie: {
        secure: isProduction,
        httpOnly: true,
        // 12 horas (antes: 7 dias). Pedido do professor (2026-10): em
        // computadores compartilhados de laboratório, o login de um aluno
        // ficava ativo por dias e o próximo usuário entrava direto na conta
        // do colega se ele não clicasse em "Sair". 12h cobre um dia de aula.
        maxAge: 1000 * 60 * 60 * 12,
        // A aplicação serve frontend e API sempre pela mesma origem (não há
        // domínio separado nem chamadas cross-site que dependam do cookie de
        // sessão), então "lax" já é suficiente em produção e evita abrir mão
        // da proteção padrão contra CSRF que "none" desativa sem necessidade.
        sameSite: 'lax',
      },
    })
  );

  // Out/2026 (Grupo A): troca obrigatória de senha exigida pelo servidor.
  // Com a troca pendente, só as rotas de autenticação respondem; /api/auth/me
  // responde 401 para a tela voltar ao login (que reabre a troca).
  const ROTAS_LIVRES_COM_TROCA_PENDENTE = new Set([
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/register",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/auth/recover-with-code",
    "/api/auth/change-temporary-password",
  ]);
  app.use((req, res, next) => {
    if (!req.session?.trocaDeSenhaPendente) return next();
    if (!req.path.startsWith("/api/")) return next();
    if (ROTAS_LIVRES_COM_TROCA_PENDENTE.has(req.path)) return next();
    return res.status(req.path === "/api/auth/me" ? 401 : 403).json({
      error: "Troca de senha obrigatória: defina sua nova senha antes de continuar.",
      trocaDeSenhaPendente: true,
    });
  });

  // Nov/2026: modo "Ver como equipe" (pedido do professor, para conferir as
  // telas do aluno sem entrar em nenhuma equipe). O professor dono da turma
  // escolhe uma equipe; durante o modo, cada requisição GET da API é atendida
  // como se viesse do líder da equipe (ou do primeiro membro), e QUALQUER
  // gravação é recusada (403). A troca vale só dentro da requisição: o
  // usuário real é devolvido à sessão antes de ela ser gravada (res.end), de
  // modo que nada muda na conta do aluno nem na do professor. Nenhuma conta é
  // criada, nenhuma equipe é alterada e o professor não aparece como membro.
  const ROTAS_DO_MODO_VER_COMO = new Set([
    "/api/ver-como-equipe/status",
    "/api/ver-como-equipe/sair",
    "/api/auth/logout",
  ]);
  app.use(async (req, res, next) => {
    const modo = req.session?.verComoEquipe;
    if (!modo || !req.path.startsWith("/api/")) return next();
    if (req.session.userId !== modo.professorId) {
      delete req.session.verComoEquipe;
      return next();
    }
    if (ROTAS_DO_MODO_VER_COMO.has(req.path)) return next();
    const gravacao = req.method !== "GET" && req.method !== "HEAD";
    try {
      const team = await storage.getTeam(modo.teamId);
      const turma = team ? await storage.getClass(team.classId) : undefined;
      if (!team || !turma || turma.professorId !== modo.professorId) {
        delete req.session.verComoEquipe;
        if (gravacao) return res.status(403).json({ error: "Modo Ver como equipe: somente leitura. Nada foi salvo." });
        return next();
      }
      // Dez/2026: só em turma de demonstração (alunos fictícios) o professor
      // pode gravar pela equipe, para testar o jogo inteiro. Em turma real,
      // o modo continua somente leitura.
      if (gravacao) {
        const { PREFIXO_DEMO, DOMINIO_DEMO } = await import("./services/turmaDemonstracao");
        const quemGrava = team.leaderId || team.memberIds?.[0];
        const contaGrava = quemGrava ? await storage.getUser(quemGrava) : undefined;
        if (!turma.name.startsWith(PREFIXO_DEMO) || !contaGrava?.email?.toLowerCase().endsWith(DOMINIO_DEMO)) {
          return res.status(403).json({ error: "Modo Ver como equipe: somente leitura. Nada foi salvo." });
        }
      }
      const membro = (modo.membroId && team.memberIds.includes(modo.membroId) ? modo.membroId : null) || team.leaderId || team.memberIds?.[0];
      if (!membro) {
        return res.status(409).json({ error: "A equipe escolhida não tem membros." });
      }
      const usuarioReal = req.session.userId;
      req.session.userId = membro;
      let restaurado = false;
      const restaurar = () => {
        if (!restaurado) {
          restaurado = true;
          req.session.userId = usuarioReal;
        }
      };
      const endOriginal = res.end;
      (res as any).end = function (this: any, ...args: any[]) {
        restaurar();
        return (endOriginal as any).apply(this, args);
      };
      res.on("close", restaurar);
      return next();
    } catch (error) {
      return next(error);
    }
  });

  // Dez/2026 (pendência 24): enquanto o aluno de turma nova não aceitar o
  // termo de ciência, compromisso e avaliação acadêmica, nenhuma gravação é
  // aceita (a tela do termo é a única acessível no cliente). O professor no
  // modo "Ver como equipe" não é bloqueado.
  const ROTAS_LIVRES_DO_TERMO = ["/api/auth/", "/api/termo-compromisso"];
  app.use(async (req, res, next) => {
    if (!req.path.startsWith("/api/") || req.method === "GET" || req.method === "HEAD") return next();
    if (!req.session?.userId || req.session.verComoEquipe) return next();
    if (ROTAS_LIVRES_DO_TERMO.some((r) => req.path.startsWith(r))) return next();
    try {
      const { precisaAceitar } = await import("./services/termoCompromisso");
      if (await precisaAceitar(storage, req.session.userId)) {
        return res.status(403).json({ error: "Aceite o Termo de Ciência, Compromisso e Avaliação Acadêmica antes de usar o simulador." });
      }
    } catch (error) {
      console.error("Erro ao conferir o termo de compromisso:", error);
    }
    return next();
  });

  // Pendência 21: encerrada a última rodada (turmas novas), o aluno tem 15
  // dias só de consulta; depois, o acesso é bloqueado, inclusive de quem já
  // estava com a sessão aberta. O professor no "Ver como equipe" não é afetado.
  app.use(async (req, res, next) => {
    if (!req.path.startsWith("/api/") || !req.session?.userId || req.session.verComoEquipe) return next();
    if (req.path === "/api/auth/logout" || req.path === "/api/auth/login") return next();
    try {
      const { situacaoDoAluno, mensagemEncerrado, dataBR, GRAVACOES_NA_CONSULTA } = await import("./services/acessoAluno");
      const s = await situacaoDoAluno(storage, req.session.userId);
      if (s.fase === "encerrado") {
        return res.status(req.path === "/api/auth/me" ? 401 : 403).json({ error: mensagemEncerrado(s), acessoEncerrado: true });
      }
      const leitura = req.method === "GET" || req.method === "HEAD";
      if (s.fase === "consulta" && !leitura && !GRAVACOES_NA_CONSULTA.some((r) => r.test(req.path))) {
        return res.status(403).json({ error: `A última rodada foi encerrada. Até ${dataBR(s.ate)}, o acesso é só para consulta.` });
      }
    } catch (error) {
      console.error("Erro ao conferir o acesso do aluno:", error);
    }
    return next();
  });

  app.get("/api/acesso-aluno", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const { situacaoDoAluno } = await import("./services/acessoAluno");
    res.json(await situacaoDoAluno(storage, req.session.userId));
  });

  app.get("/api/termo-compromisso", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const tc = await import("./services/termoCompromisso");
      if (req.session.verComoEquipe) return res.json({ exigido: false });
      const exig = await tc.termoExigido(storage, req.session.userId);
      if (!exig) return res.json({ exigido: false });
      const aceito = await tc.termoDoAluno(req.session.userId, exig.classId);
      const user = await storage.getUser(req.session.userId);
      res.json({
        exigido: true, aceito: !!aceito, turma: exig.turma, cursoFrase: (await import("@shared/cursos")).fraseDoCurso(exig.curso), nomeCadastro: user?.name ?? "", versao: tc.VERSAO_TERMO,
        itens: tc.itensDoTermo(), declaracao: tc.DECLARACAO_FINAL, agora: tc.dataHoraBR(new Date()),
        aceitoEm: aceito ? tc.dataHoraBR(aceito.aceitoEm) : null,
      });
    } catch (error) {
      console.error("Erro ao ler o termo de compromisso:", error);
      res.status(500).json({ error: "Não foi possível carregar o termo." });
    }
  });

  app.post("/api/termo-compromisso", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    if (req.session.verComoEquipe) return res.status(403).json({ error: "O termo é aceito só pelo próprio aluno." });
    try {
      const tc = await import("./services/termoCompromisso");
      const exig = await tc.termoExigido(storage, req.session.userId);
      if (!exig) return res.status(400).json({ error: "Não há termo a aceitar." });
      if (req.body?.concordo !== true) return res.status(400).json({ error: "Marque a declaração de concordância para aceitar o termo." });
      const nome = tc.nomePorExtenso(String(req.body?.nome ?? ""));
      if (!nome) return res.status(400).json({ error: "Escreva o seu nome completo, por extenso (nome e sobrenome, sem abreviações)." });
      const user = await storage.getUser(req.session.userId);
      if (!user) return res.status(404).json({ error: "Usuário não encontrado" });
      const termo = await tc.gravarAceite({
        userId: user.id, classId: exig.classId, nome, email: user.email, turma: exig.turma, curso: exig.curso,
        ip: req.ip ?? null, userAgent: String(req.headers["user-agent"] ?? "") || null,
      });
      tc.marcarLiberado(user.id);
      res.json({ ok: true, aceitoEm: tc.dataHoraBR(termo.aceitoEm) });
    } catch (error) {
      console.error("Erro ao gravar o termo de compromisso:", error);
      res.status(500).json({ error: "Não foi possível registrar o aceite." });
    }
  });

  // Cópia do termo para o próprio aluno.
  app.get("/api/termo-compromisso/pdf", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const tc = await import("./services/termoCompromisso");
      const exig = await tc.termoExigido(storage, req.session.userId);
      const termo = exig ? await tc.termoDoAluno(req.session.userId, exig.classId) : null;
      if (!termo) return res.status(404).json({ error: "Termo não encontrado." });
      const { gerarTermoCompromissoPDF } = await import("./services/termoCompromissoPDF");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="Termo_compromisso_${termo.nome.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "_")}.pdf"`);
      gerarTermoCompromissoPDF(termo, tc.termoIntegro(termo)).pipe(res);
    } catch (error) {
      console.error("Erro ao gerar o PDF do termo (aluno):", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar o PDF." });
    }
  });

  app.get("/api/ver-como-equipe/status", async (req, res) => {
    const modo = req.session?.verComoEquipe;
    if (!req.session.userId || !modo || req.session.userId !== modo.professorId) {
      return res.json({ ativo: false });
    }
    const team = await storage.getTeam(modo.teamId);
    // Dez/2026: mesma regra do middleware acima — só turma DEMO com alunos
    // fictícios aceita gravação; a faixa da tela diz qual é o caso.
    let gravaNaDemo = false;
    if (team) {
      const { PREFIXO_DEMO, DOMINIO_DEMO } = await import("./services/turmaDemonstracao");
      const turma = await storage.getClass(team.classId);
      const quemGrava = team.leaderId || team.memberIds?.[0];
      const contaGrava = quemGrava ? await storage.getUser(quemGrava) : undefined;
      gravaNaDemo = !!turma?.name.startsWith(PREFIXO_DEMO) && !!contaGrava?.email?.toLowerCase().endsWith(DOMINIO_DEMO);
    }
    res.json({ ativo: true, equipe: team ? (team.companyName || team.name) : null, gravaNaDemo });
  });

  app.post("/api/ver-como-equipe", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    const teamId = typeof req.body?.teamId === "string" ? req.body.teamId : "";
    const team = teamId ? await storage.getTeam(teamId) : undefined;
    const turma = team ? await storage.getClass(team.classId) : undefined;
    if (!team || !turma || turma.professorId !== user.id) {
      return res.status(404).json({ error: "Equipe não encontrada nas suas turmas" });
    }
    if (!team.leaderId && !(team.memberIds?.length)) {
      return res.status(409).json({ error: "A equipe escolhida não tem membros." });
    }
    // Só em turma DEMO o professor pode entrar como um membro específico.
    const membroId = typeof req.body?.membroId === "string" && team.memberIds.includes(req.body.membroId) ? req.body.membroId : undefined;
    if (membroId) {
      const { PREFIXO_DEMO } = await import("./services/turmaDemonstracao");
      if (!turma.name.startsWith(PREFIXO_DEMO)) return res.status(403).json({ error: "A escolha do membro vale só em turma de demonstração." });
    }
    req.session.verComoEquipe = { teamId: team.id, classId: team.classId, professorId: user.id, ...(membroId ? { membroId } : {}) };
    req.session.save((err) => {
      if (err) return res.status(500).json({ error: "Não foi possível ativar o modo." });
      res.json({ ok: true });
    });
  });

  app.post("/api/ver-como-equipe/sair", (req, res) => {
    delete req.session.verComoEquipe;
    req.session.save(() => res.json({ ok: true }));
  });

  // Configuração do multer para upload de logomarcas.
  // Antes salvava em disco (attached_assets/logos): no Railway o sistema de
  // arquivos do container é efêmero, então cada novo deploy (ex.: "git push")
  // recriava o container do zero e apagava todas as logos já enviadas pelos
  // alunos — o arquivo sumia mesmo com o campo logo_url ainda apontando pra
  // ele no banco. Agora a imagem é convertida para base64 e guardada direto
  // na coluna logo_url (mesma coluna já usada para URLs externas), então ela
  // sobrevive a deploys e reinícios como qualquer outro dado da equipe.
  const uploadLogo = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 2 * 1024 * 1024, // 2MB máximo (a imagem passa a viver no banco, como texto base64)
    },
    fileFilter: (req, file, cb) => {
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
      if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Apenas imagens são permitidas (JPG, PNG, GIF, WEBP, SVG)'));
      }
    }
  });

  // Serve arquivos estáticos da pasta de logos antiga, para não quebrar de
  // imediato equipes que ainda tenham um logo_url apontando para ela (embora,
  // por conta do bug acima, o arquivo em si provavelmente já tenha sido
  // perdido em algum deploy anterior).
  app.use('/attached_assets/logos', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    next();
  });
  app.use('/attached_assets/logos', express.static(path.join(process.cwd(), 'attached_assets', 'logos')));

  app.post("/api/auth/register", limiteCadastro, async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);
      const emailNormalized = data.email.trim().toLowerCase();
      
      if (data.role === "professor") {
        return res.status(403).json({ error: "Apenas alunos podem se cadastrar. Professores devem entrar em contato com o administrador." });
      }

      // Bloqueio de domínio institucional (case-insensitive): quem não usa o
      // email de aluno do IFFar, nem a conta de verificação do professor, é
      // recusado aqui mesmo — sem cadastro, sem status "pending".
      const isAllowedEmail = emailDeAlunoPermitido(emailNormalized);

      if (!isAllowedEmail) {
        return res.status(403).json({
          error: `Cadastro não permitido: você deve usar seu email institucional de aluno do IFFar (${STUDENT_INSTITUTIONAL_EMAIL_DOMAIN}) para se cadastrar.`,
        });
      }

      const existing = await storage.getUserByEmail(emailNormalized);
      if (existing) {
        return res.status(400).json({ error: "Email já cadastrado" });
      }

      const hashedPassword = await bcrypt.hash(data.password, 10);

      // Gera código de recuperação para alunos
      const recoveryCode = generateRecoveryCode();
      const recoveryCodeHash = await bcrypt.hash(recoveryCode, 10);

      const user = await storage.createUser({
        ...data,
        email: emailNormalized,
        password: hashedPassword,
        role: "equipe",
        status: "approved",
        recoveryCodeHash
      });

      await iniciarSessao(req, user.id);
      res.json({ 
        id: user.id, 
        email: user.email, 
        name: user.name, 
        role: user.role, 
        status: user.status,
        recoveryCode // Retorna o código para o aluno anotar
      });
    } catch (error) {
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.post("/api/auth/login", limiteLogin, async (req, res) => {
    try {
      const { email, password } = req.body;
      const emailNormalized = String(email || "").trim().toLowerCase();
      
      const user = await storage.getUserByEmail(emailNormalized);
      if (!user) {
        // Mesmo custo de uma verificação real, para o tempo de resposta não
        // revelar se o e-mail existe.
        await bcrypt.compare(String(password || ""), hashFicticio());
        return res.status(401).json({ error: "Credenciais inválidas" });
      }

      let isValidLogin = false;
      let usingTemporaryPassword = false;

      // Verifica primeiro se existe senha temporária válida
      if (user.temporaryPassword && user.temporaryPasswordExpiry) {
        const now = new Date();
        if (now <= user.temporaryPasswordExpiry) {
          // Senha temporária ainda não expirou, verifica se é a senha fornecida
          const validTempPassword = await bcrypt.compare(password, user.temporaryPassword);
          if (validTempPassword) {
            isValidLogin = true;
            usingTemporaryPassword = true;
          }
        } else {
          // Senha temporária expirou, limpa do banco
          await storage.clearTemporaryPassword(user.id);
        }
      }

      // Se não logou com senha temporária, tenta senha normal
      if (!isValidLogin) {
        const validPassword = await bcrypt.compare(password, user.password);
        if (validPassword) {
          isValidLogin = true;
        }
      }

      if (!isValidLogin) {
        return res.status(401).json({ error: "Credenciais inválidas" });
      }

      // Verificações de acesso só depois da senha conferida, para não revelar
      // a quem não sabe a senha que tipo de conta é.
      if (user.role === "professor" && !authorizedProfessorEmails.has(emailNormalized)) {
        return res.status(403).json({ error: "Professor não autorizado. Entre em contato com o administrador." });
      }
      if (user.role === "equipe" && !emailDeAlunoPermitido(emailNormalized)) {
        return res.status(403).json({ error: `Acesso de aluno permitido apenas com e-mail institucional (${STUDENT_INSTITUTIONAL_EMAIL_DOMAIN}).` });
      }
      if (user.status === "rejected") {
        return res.status(403).json({ error: "Cadastro não aprovado. Fale com o professor." });
      }
      // Pendência 21: fim do período de consulta após a última rodada.
      if (user.role === "equipe") {
        const { situacaoDoAluno, mensagemEncerrado } = await import("./services/acessoAluno");
        const s = await situacaoDoAluno(storage, user.id, true);
        if (s.fase === "encerrado") return res.status(403).json({ error: mensagemEncerrado(s), acessoEncerrado: true });
      }

      const trocaPendente = usingTemporaryPassword || !!user.mustChangePassword;
      zerarTentativas("login", req);
      await iniciarSessao(req, user.id, trocaPendente);
      res.json({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        mustChangePassword: trocaPendente,
        isAdmin: user.isAdmin,
        onboardingCompletedAt: user.onboardingCompletedAt,
      });
    } catch (error) {
      res.status(400).json({ error: "Erro no login" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.clearCookie("simulamarketing.sid");
      res.json({ success: true });
    });
  });

  app.post("/api/auth/forgot-password", limiteEsqueciSenha, async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ error: "Email é obrigatório" });
      }

      const mensagemNeutra = "✅ Se o email estiver cadastrado, você receberá um link de recuperação em instantes. Verifique sua caixa de entrada e spam. O link expira em 1 hora.";
      const user = await storage.getUserByEmail(String(email).trim().toLowerCase());
      if (!user) {
        // Mesma resposta para e-mail cadastrado ou não (não revela quem tem conta).
        return res.json({ success: true, message: mensagemNeutra });
      }

      const resetToken = randomUUID();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      
      await storage.createPasswordResetToken(user.id, resetToken, expiresAt);
      
      const emailSent = await emailService.sendPasswordResetEmail(user.email, user.name, resetToken);
      
      if (!emailSent) {
        // O link não vai para o log: o log do servidor não é lugar de token.
        console.log(`⚠️ [auth] E-mail de recuperação não enviado (verifique RESEND_API_KEY).`);
      }
      
      res.json({ 
        success: true, 
        message: mensagemNeutra,
        // Só no ambiente de desenvolvimento local, para testes.
        ...(process.env.NODE_ENV === 'development' && { resetToken, resetUrl: `/reset-password?token=${resetToken}` })
      });
    } catch (error) {
      console.error("Erro em forgot-password:", error);
      res.status(500).json({ error: "Erro ao processar solicitação de recuperação de senha" });
    }
  });

  app.post("/api/auth/reset-password", limiteRedefinir, async (req, res) => {
    try {
      const { token, newPassword } = req.body;
      
      if (!token || !newPassword) {
        return res.status(400).json({ error: "Token e nova senha são obrigatórios" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: "A senha deve ter no mínimo 6 caracteres" });
      }

      const resetToken = await storage.getPasswordResetTokenByToken(token);
      
      if (!resetToken) {
        return res.status(400).json({ error: "Token inválido ou expirado" });
      }

      if (new Date() > resetToken.expiresAt) {
        await storage.deletePasswordResetToken(token);
        return res.status(400).json({ error: "Token expirado" });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      // Também apaga uma senha temporária que ainda estivesse valendo.
      await storage.updatePasswordAndClearTemporary(resetToken.userId, hashedPassword);
      await storage.deletePasswordResetToken(token);
      await encerrarOutrasSessoes(resetToken.userId);
      
      res.json({ success: true, message: "Senha redefinida com sucesso" });
    } catch (error) {
      console.error("Erro em reset-password:", error);
      res.status(500).json({ error: "Erro ao redefinir senha" });
    }
  });

  // Endpoint para recuperação de senha usando código de recuperação (sem email)
  app.post("/api/auth/recover-with-code", limiteRecuperacao, async (req, res) => {
    try {
      const { email, recoveryCode, newPassword } = req.body;
      
      if (!email || !recoveryCode || !newPassword) {
        return res.status(400).json({ error: "Email, código de recuperação e nova senha são obrigatórios" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: "A senha deve ter no mínimo 6 caracteres" });
      }

      const user = await storage.getUserByEmail(String(email).trim().toLowerCase());
      
      // Mesma mensagem para todos os casos de falha (não revela se a conta
      // existe, se é de aluno ou se tem código).
      if (!user || user.role !== "equipe" || !user.recoveryCodeHash) {
        return res.status(400).json({ error: "Email ou código de recuperação inválido" });
      }

      // Normaliza o código (remove espaços, converte para maiúsculas)
      const normalizedCode = recoveryCode.trim().toUpperCase();

      // Valida o código de recuperação
      const isValidCode = await bcrypt.compare(normalizedCode, user.recoveryCodeHash);
      
      if (!isValidCode) {
        return res.status(400).json({ error: "Email ou código de recuperação inválido" });
      }

      // Atualiza a senha (e apaga senha temporária pendente)
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await storage.updatePasswordAndClearTemporary(user.id, hashedPassword);
      await encerrarOutrasSessoes(user.id);
      
      res.json({ success: true, message: "Senha redefinida com sucesso!" });
    } catch (error) {
      console.error("Erro em recover-with-code:", error);
      res.status(500).json({ error: "Erro ao redefinir senha" });
    }
  });

  app.post("/api/auth/change-password", async (req, res) => {
    try {
      if (!req.session.userId) {
        return res.status(401).json({ error: "Não autenticado" });
      }

      const { currentPassword, newPassword } = req.body;
      
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: "Senha atual e nova senha são obrigatórias" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: "A nova senha deve ter no mínimo 6 caracteres" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(404).json({ error: "Usuário não encontrado" });
      }

      const validPassword = await bcrypt.compare(currentPassword, user.password);
      if (!validPassword) {
        return res.status(401).json({ error: "Senha atual incorreta" });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await storage.updateUserPassword(user.id, hashedPassword);
      await encerrarOutrasSessoes(user.id, req.sessionID);
      
      res.json({ success: true, message: "Senha alterada com sucesso" });
    } catch (error) {
      console.error("Erro em change-password:", error);
      res.status(500).json({ error: "Erro ao alterar senha" });
    }
  });

  app.post("/api/auth/change-temporary-password", async (req, res) => {
    try {
      if (!req.session.userId) {
        return res.status(401).json({ error: "Não autenticado" });
      }

      const { newPassword } = req.body;
      
      if (!newPassword) {
        return res.status(400).json({ error: "Nova senha é obrigatória" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: "A senha deve ter no mínimo 6 caracteres" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(404).json({ error: "Usuário não encontrado" });
      }

      if (!user.mustChangePassword && !req.session.trocaDeSenhaPendente) {
        return res.status(400).json({ error: "Você não precisa trocar a senha" });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await storage.updatePasswordAndClearTemporary(user.id, hashedPassword);
      // A tela pede para entrar de novo com a senha nova: encerra esta sessão
      // e as demais do usuário.
      await encerrarOutrasSessoes(user.id);
      
      res.json({ success: true, message: "Senha definida com sucesso! Faça login novamente." });
    } catch (error) {
      console.error("Erro em change-temporary-password:", error);
      res.status(500).json({ error: "Erro ao definir nova senha" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      isAdmin: user.isAdmin,
      onboardingCompletedAt: user.onboardingCompletedAt,
    });
  });

  /* ============================================
     RODADA 0 — ONBOARDING OBRIGATÓRIO DO ALUNO
     ============================================
     Pedido do professor (2026-09): antes do aluno acessar o resto do jogo
     pela primeira vez, ele precisa ler (e permanecer pelo menos 50 segundos
     por seção — imposto aqui no servidor, nunca só no cliente) uma
     introdução explicando como o Simula+ funciona. As seções obrigatórias
     estão definidas em shared/onboarding.ts, a única fonte de verdade
     compartilhada entre cliente e servidor. */

  app.get("/api/onboarding/status", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    const progress = (user.onboardingProgress || {}) as OnboardingProgress;
    res.json({
      completed: Boolean(user.onboardingCompletedAt),
      completedAt: user.onboardingCompletedAt,
      progress,
      sectionIds: ONBOARDING_SECTION_IDS,
      minSecondsPerSection: ONBOARDING_MIN_SECONDS_PER_SECTION,
    });
  });

  app.post("/api/onboarding/section/:sectionId/start", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const { sectionId } = req.params;
    if (!isOnboardingSectionId(sectionId)) {
      return res.status(400).json({ error: "Seção inválida" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    const progress = { ...(user.onboardingProgress || {}) } as OnboardingProgress;
    // Idempotente: se a seção já foi iniciada antes, não reinicia o
    // cronômetro (evita que recarregar a página "resete" o tempo já
    // decorrido, e também evita que reabrir a seção zere um progresso
    // que já estava contando).
    if (!progress[sectionId]) {
      progress[sectionId] = { startedAt: new Date().toISOString(), completedAt: null };
      await storage.updateUser(user.id, { onboardingProgress: progress });
    }
    res.json({ progress });
  });

  app.post("/api/onboarding/section/:sectionId/complete", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const { sectionId } = req.params;
    if (!isOnboardingSectionId(sectionId)) {
      return res.status(400).json({ error: "Seção inválida" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    const progress = { ...(user.onboardingProgress || {}) } as OnboardingProgress;
    const section = progress[sectionId];
    if (!section) {
      return res.status(400).json({ error: "Seção ainda não foi iniciada" });
    }

    const elapsedSeconds = (Date.now() - new Date(section.startedAt).getTime()) / 1000;
    if (elapsedSeconds < ONBOARDING_MIN_SECONDS_PER_SECTION) {
      return res.status(400).json({
        error: "Tempo mínimo de leitura ainda não atingido",
        remainingSeconds: Math.ceil(ONBOARDING_MIN_SECONDS_PER_SECTION - elapsedSeconds),
      });
    }

    if (!section.completedAt) {
      progress[sectionId] = { ...section, completedAt: new Date().toISOString() };
    }

    const updates: Partial<typeof user> = { onboardingProgress: progress };
    const nowComplete = isOnboardingComplete(progress);
    if (nowComplete && !user.onboardingCompletedAt) {
      updates.onboardingCompletedAt = new Date();
    }

    const updated = await storage.updateUser(user.id, updates);
    res.json({
      completed: Boolean(updated?.onboardingCompletedAt),
      completedAt: updated?.onboardingCompletedAt ?? null,
      progress,
    });
  });

  app.post("/api/admin/create-professor", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const currentUser = await storage.getUser(req.session.userId);
    if (!currentUser || currentUser.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    if (!authorizedProfessorEmails.has(currentUser.email.trim().toLowerCase())) {
      return res.status(403).json({ error: "Apenas professores autorizados podem criar novos professores" });
    }
    
    try {
      const { email, name, password } = req.body;
      
      if (!email || !name || !password) {
        return res.status(400).json({ error: "Email, nome e senha são obrigatórios" });
      }
      
      const existing = await storage.getUserByEmail(email);
      if (existing) {
        return res.status(400).json({ error: "Email já cadastrado" });
      }
      
      const hashedPassword = await bcrypt.hash(password, 10);
      const newProfessor = await storage.createUser({
        email,
        name,
        password: hashedPassword,
        role: "professor",
        status: "approved"
      });
      
      res.json({
        success: true,
        message: "Professor criado com sucesso",
        professor: {
          id: newProfessor.id,
          email: newProfessor.email,
          name: newProfessor.name,
          role: newProfessor.role
        }
      });
    } catch (error) {
      console.error("Erro ao criar professor:", error);
      res.status(500).json({ error: "Erro ao criar professor" });
    }
  });

  app.get("/api/admin/authorized-professors", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const currentUser = await storage.getUser(req.session.userId);
    if (!currentUser || currentUser.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    res.json({
      isAuthorized: authorizedProfessorEmails.has(currentUser.email.trim().toLowerCase())
    });
  });

  app.get("/api/manual/professor", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado. Apenas professores podem acessar este recurso." });
    }

    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const manualPath = path.join(process.cwd(), 'server', 'manual-professor.md');
      const manualContent = await fs.readFile(manualPath, 'utf-8');

      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Manual_Professor_Simula.md"');
      res.send(manualContent);
    } catch (error) {
      console.error("Erro ao servir manual do professor:", error);
      res.status(500).json({ error: "Erro ao carregar manual" });
    }
  });

  // Correções pós-auditoria (2026-09), item 3 relatado pelo professor: o
  // botão de baixar o manual do professor usava a rota acima, que sempre
  // serviu o markdown bruto (.md) em vez de um PDF de verdade — o navegador
  // baixava o arquivo e o sistema operacional abria com o que estivesse
  // associado a .md (no caso, o programa R/RStudio), nunca um leitor de
  // PDF. Esta rota gera um PDF de verdade a partir do mesmo conteúdo,
  // mesmo padrão já usado para o manual do aluno (/api/manual/aluno/pdf).
  app.get("/api/manual/professor/pdf", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado. Apenas professores podem acessar este recurso." });
    }

    try {
      const { generateManualProfessorPDF } = await import('./services/manualProfessorPDF');
      const pdfStream = generateManualProfessorPDF();

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="Manual_Professor_Simula.pdf"');

      pdfStream.pipe(res);
    } catch (error) {
      console.error("Erro ao gerar PDF do manual do professor:", error);
      res.status(500).json({ error: "Erro ao gerar manual em PDF" });
    }
  });

  app.get("/api/manual/aluno/pdf", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    // Manual ilustrado (versão 2026, com capturas das telas atuais). Se o
    // arquivo não estiver presente no deploy, mantém o PDF gerado por código.
    const manualAlunoArquivo = path.join(process.cwd(), 'server', 'assets', 'Manual_do_Aluno_Simula.pdf');
    if (fs.existsSync(manualAlunoArquivo)) {
      // Out/2026: ?inline=1 abre o PDF dentro da tela "Manual do Aluno"
      // (visualizador do navegador); sem o parâmetro, segue como download.
      if (req.query.inline === "1") {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline; filename="Manual_do_Aluno_Simula.pdf"');
        return res.sendFile(manualAlunoArquivo);
      }
      return res.download(manualAlunoArquivo, 'Manual_do_Aluno_Simula.pdf', (err) => {
        if (err && !res.headersSent) {
          console.error("Erro ao enviar o manual do aluno:", err);
          res.status(500).json({ error: "Erro ao enviar o manual em PDF" });
        }
      });
    }

    try {
      const { generateManualAlunoPDF } = await import('./services/manualAlunoPDF');
      const pdfStream = generateManualAlunoPDF();
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="Manual_Aluno_Simula_v1.0.pdf"');
      
      pdfStream.pipe(res);
    } catch (error) {
      console.error("Erro ao gerar PDF do manual do aluno:", error);
      res.status(500).json({ error: "Erro ao gerar manual em PDF" });
    }
  });

  app.get("/api/guia-midias/pdf", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      // Gerado dinamicamente a partir da tabela `midias` (ver
      // server/services/guiaMidiasPDF.ts). O antigo PDF estático nunca foi
      // versionado no git (excluído via .gitignore) e por isso não existia
      // mais em produção — todo download retornava 404. Como o conteúdo
      // agora vem direto do catálogo real, nunca fica desatualizado nem
      // volta a se perder num deploy.
      const { generateGuiaMidiasPDF } = await import('./services/guiaMidiasPDF');
      const { midiaForaDoRS } = await import("@shared/zonasMercado");
      const { regrasDaTurma } = await import("./services/regrasMotor");
      const teamGuia = await storage.getTeamByUser(req.session.userId);
      const classGuia = teamGuia ? await storage.getClass(teamGuia.classId) : undefined;
      const midias = (await storage.getAllMidias()).filter((m: any) =>
        !midiaForaDoRS(m.formato) || (!!classGuia && regrasDaTurma(classGuia).mercadoPorZonas));

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="Guia_Midias_Simula.pdf"');

      const pdfStream = generateGuiaMidiasPDF(midias);
      pdfStream.pipe(res);
    } catch (error) {
      console.error("Erro ao gerar PDF do guia de mídias:", error);
      res.status(500).json({ error: "Erro ao carregar guia de mídias" });
    }
  });

  app.get("/api/classes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    if (user.role === "professor") {
      const classes = await storage.getClassesByProfessor(user.id);
      res.json(classes);
    } else {
      const team = await storage.getTeamByUser(user.id);
      if (!team) {
        return res.json([]);
      }
      const classData = await storage.getClass(team.classId);
      res.json(classData ? [classData] : []);
    }
  });

  app.post("/api/classes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    console.log("[POST /api/classes] User:", user ? { id: user.id, role: user.role, status: user.status } : null);
    if (!user || user.role !== "professor") {
      console.log("[POST /api/classes] Access denied - user role check failed");
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    try {
      const data = insertClassFormSchema.parse({ ...req.body, professorId: user.id });
      if (data.sector && SETORES_FORA_DE_OFERTA.has(data.sector)) {
        return res.status(400).json({ error: "Este setor não está disponível para turmas novas." });
      }

      // Impede que o MESMO professor tenha duas turmas com o mesmo nome
      // (comparação sem diferenciar maiúsculas/minúsculas e ignorando espaços
      // nas pontas). Turmas de professores diferentes podem ter nomes iguais
      // normalmente — a checagem é sempre restrita às turmas do próprio professor.
      const existingClasses = await storage.getClassesByProfessor(user.id);
      const normalizedName = data.name.trim().toLowerCase();
      const duplicate = existingClasses.find(
        (c) => c.name.trim().toLowerCase() === normalizedName
      );
      if (duplicate) {
        // O front-end (toast de erro) só exibe o campo "error", não "details"
        // (ver client/src/lib/queryClient.ts) — por isso a mensagem completa,
        // já com a sugestão, vai toda no campo "error".
        return res.status(400).json({
          error: `Você já tem uma turma chamada "${duplicate.name}". Escolha um nome diferente (ex.: acrescente o semestre ou a turma, como "${data.name} - Turma B").`,
        });
      }

      // Dados reais do setor (out/2026): se o professor não informou, a turma
      // já nasce com tamanho do mercado, crescimento e consumidores potenciais
      // da tabela de setores (server/data/marketData.ts) — ajustáveis depois
      // em Configurar > Configurações de Mercado.
      const setorDaTurma = marketSectors.find((s) => s.id === (data as any).sector);
      if (setorDaTurma) {
        const d: any = data;
        if (!d.marketSize) d.marketSize = setorDaTurma.marketSize;
        if (!d.marketGrowthRate) d.marketGrowthRate = setorDaTurma.growthRate;
        if (!d.targetConsumers && setorDaTurma.consumidoresPotenciais) d.targetConsumers = setorDaTurma.consumidoresPotenciais;
      }

      const newClass = await storage.createClass(data);
      res.json(newClass);
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.error("Erro de validação ao criar turma:", error.errors);
        return res.status(400).json({ 
          error: "Dados inválidos", 
          details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(", ")
        });
      }
      console.error("Erro ao criar turma:", error);
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.get("/api/classes/:id", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    const classData = await storage.getClass(req.params.id);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (user.role === "professor") {
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    } else {
      const team = await storage.getTeamByUser(user.id);
      if (!team || team.classId !== req.params.id) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    }
    
    res.json(classData);
  });

  app.delete("/api/classes/:id", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    const classData = await storage.getClass(req.params.id);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para excluir esta turma" });
    }
    
    const deleted = await storage.deleteClass(req.params.id);
    if (deleted) {
      res.json({ message: "Turma excluída com sucesso" });
    } else {
      res.status(500).json({ error: "Erro ao excluir turma" });
    }
  });

  app.get("/api/classes/:classId/students", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id && !user.isAdmin) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }
    
    const students = await storage.getStudentsByClass(req.params.classId);
    res.json(students.map(semSegredos));
  });

  app.post("/api/classes/:classId/students", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para gerenciar esta turma" });
    }
    
    try {
      const { studentId } = req.body;
      if (!studentId) {
        return res.status(400).json({ error: "ID do aluno é obrigatório" });
      }
      
      await storage.addStudentToClass(req.params.classId, studentId);
      res.json({ message: "Aluno matriculado com sucesso" });
    } catch (error: any) {
      // Grupo F (auditoria de 2026-09): addStudentToClass lança mensagens de
      // negócio específicas e amigáveis (ex.: "Aluno já está matriculado em
      // outra turma"), diferente dos catches genéricos de erro bruto de
      // banco corrigidos nesta mesma rodada de correções — aqui error.message
      // é intencional e deve chegar ao cliente.
      res.status(400).json({ error: error.message || "Erro ao matricular aluno" });
    }
  });

  app.delete("/api/classes/:classId/students/:studentId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para gerenciar esta turma" });
    }
    
    try {
      await storage.removeStudentFromClass(req.params.classId, req.params.studentId);
      res.json({ message: "Aluno removido da turma com sucesso" });
    } catch (error: any) {
      // Grupo F: mesmo caso de addStudentToClass acima — mensagem de negócio
      // intencional, não erro bruto de banco.
      res.status(400).json({ error: error.message || "Erro ao remover aluno" });
    }
  });

  app.get("/api/professor/students/all", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    try {
      const professorClasses = await storage.getClassesByProfessor(req.session.userId);
      const allStudentsWithClasses = [];
      
      for (const classData of professorClasses) {
        const students = await storage.getStudentsByClass(classData.id);
        for (const student of students) {
          allStudentsWithClasses.push({
            ...semSegredos(student),
            className: classData.name,
            classId: classData.id,
          });
        }
      }
      
      res.json(allStudentsWithClasses);
    } catch (error: any) {
      console.error("Erro ao buscar alunos do professor:", error);
      res.status(500).json({ error: "Erro ao buscar alunos" });
    }
  });

  // Endpoint para professor cadastrar aluno diretamente
  app.post("/api/professor/students", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem cadastrar alunos" });
    }
    
    try {
      const { name, email, password, classId } = req.body;
      
      if (!name || !email || !password) {
        return res.status(400).json({ error: "Nome, email e senha são obrigatórios" });
      }
      
      // Verificar se o email já existe
      const existing = await storage.getUserByEmail(email);
      if (existing) {
        return res.status(400).json({ error: "Este email já está cadastrado no sistema" });
      }
      
      // Se classId foi fornecido, verificar se a turma existe e pertence ao professor
      if (classId) {
        const classData = await storage.getClass(classId);
        if (!classData) {
          return res.status(404).json({ error: "Turma não encontrada" });
        }
        if (classData.professorId !== user.id) {
          return res.status(403).json({ error: "Você não tem permissão para adicionar alunos a esta turma" });
        }
      }
      
      // Criar o aluno com status aprovado
      const hashedPassword = await bcrypt.hash(password, 10);
      const newStudent = await storage.createUser({
        name,
        email,
        password: hashedPassword,
        role: "equipe",
        status: "approved"
      });
      
      // Se classId foi fornecido, matricular o aluno na turma
      if (classId) {
        await storage.addStudentToClass(classId, newStudent.id);
      }
      
      res.json({
        success: true,
        message: classId 
          ? "Aluno cadastrado e matriculado com sucesso!" 
          : "Aluno cadastrado com sucesso!",
        student: {
          id: newStudent.id,
          name: newStudent.name,
          email: newStudent.email,
          role: newStudent.role,
          status: newStudent.status
        }
      });
    } catch (error: any) {
      console.error("Erro ao cadastrar aluno:", error);
      res.status(500).json({ error: "Erro ao cadastrar aluno" });
    }
  });

  // Grupo I (out/2026, pedido do professor): o aluno escolhe a própria
  // turma — o professor só diz aos alunos qual é. Não há matrícula nem
  // aprovação do professor. A matrícula feita pelo professor continua
  // existindo como opção. Enquanto o aluno não estiver em uma equipe, pode
  // trocar de turma (para corrigir uma escolha errada).
  app.get("/api/student/available-classes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const turmas = await storage.getAllClasses();
    const nomesProfessores = new Map<string, string>();
    for (const t of turmas) {
      if (!nomesProfessores.has(t.professorId)) {
        const prof = await storage.getUser(t.professorId);
        nomesProfessores.set(t.professorId, prof?.name || "Professor");
      }
    }
    res.json(
      turmas
        .map((t) => ({ id: t.id, name: t.name, professorName: nomesProfessores.get(t.professorId) || "Professor" }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    );
  });

  app.post("/api/student/join-class", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos escolhem turma" });
    }
    const classId = typeof req.body?.classId === "string" ? req.body.classId : "";
    const turma = classId ? await storage.getClass(classId) : undefined;
    if (!turma) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    const equipe = await storage.getTeamByUser(req.session.userId);
    if (equipe) {
      return res.status(400).json({ error: "Você já está em uma equipe. A turma não pode mais ser trocada." });
    }
    try {
      const atual = await storage.getClassByStudent(req.session.userId);
      if (atual?.id === turma.id) {
        return res.json(turma);
      }
      if (atual) {
        await storage.removeStudentFromClass(atual.id, req.session.userId);
      }
      await storage.addStudentToClass(turma.id, req.session.userId);
      res.json(turma);
    } catch (error: any) {
      res.status(400).json({ error: error?.message || "Não foi possível entrar na turma" });
    }
  });

  app.get("/api/student/class", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    const studentClass = await storage.getClassByStudent(req.session.userId);
    if (!studentClass) {
      return res.json(null);
    }
    
    res.json(studentClass);
  });

  app.get("/api/classes/:classId/teams", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    // Antes qualquer usuário autenticado (inclusive um aluno de outra turma)
    // podia listar as equipes — nomes de empresa, orçamento, membros — de
    // qualquer turma só sabendo o classId.
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }
    if (user.role === "equipe") {
      const studentClass = await storage.getClassByStudent(req.session.userId);
      if (!studentClass || studentClass.id !== req.params.classId) {
        return res.status(403).json({ error: "Você não faz parte desta turma" });
      }
    } else if (!user.isAdmin) {
      // Out/2026 (Grupo A): professor só vê equipes das próprias turmas.
      const turma = await storage.getClass(req.params.classId);
      if (!turma || turma.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
      }
    }
    const teams = await storage.getTeamsByClass(req.params.classId);
    res.json(teams);
  });

  app.post("/api/classes/:classId/teams", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    // Grupo C (auditoria de 2026-09): esta rota cria a equipe e já
    // coloca quem chamou como líder/membro (igual a POST /api/teams/create),
    // mas não tinha nenhuma das checagens que essa rota irmã tem — qualquer
    // usuário autenticado (professor, ou aluno de OUTRA turma) podia criar
    // e entrar em uma equipe de qualquer turma só sabendo o classId, e um
    // aluno já matriculado em uma equipe podia criar outra.
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem criar equipes" });
    }
    if (user.status !== "approved") {
      return res.status(403).json({ error: "Sua conta ainda não foi aprovada pelo professor. Aguarde a aprovação para criar equipes." });
    }
    const existingTeam = await storage.getTeamByUser(req.session.userId);
    if (existingTeam) {
      return res.status(400).json({ error: "Você já está em uma equipe" });
    }
    const studentClass = await storage.getClassByStudent(req.session.userId);
    if (!studentClass || studentClass.id !== req.params.classId) {
      return res.status(403).json({ error: "Você não está matriculado nesta turma" });
    }

    try {
      const data = insertTeamSchema.parse({
        ...req.body,
        classId: req.params.classId,
      });

      const classData = await storage.getClass(data.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      const team = await storage.createTeam({
        name: data.name,
        classId: data.classId,
        memberIds: [req.session.userId],
        // Grupo I (out/2026): criar a equipe não torna o aluno líder; a
        // equipe escolhe o líder em consenso (botão "Definir como Líder").
        leaderId: null,
        initialBudget: classData.defaultBudget,
        budget: classData.defaultBudget,
        companyName: null,
        slogan: null,
        logoUrl: null,
        productCategory: null,
        targetAudienceClass: null,
        targetAudienceAge: null,
        targetAudienceProfile: null,
        tamanhoAutorizado: null,
      });
      // Out/2026: equipe criada com a rodada já aberta recebe a verba do
      // motor competitivo e as análises prontas (em segundo plano).
      import("./services/roundAutomation")
        .then(({ integrarEquipeNovaNaRodada }) => integrarEquipeNovaNaRodada(storage, team.id, team.classId))
        .catch(() => {});
      res.json(team);
    } catch (error) {
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.delete("/api/teams/:id", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem excluir equipes" });
    }
    
    const team = await storage.getTeam(req.params.id);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const classData = await storage.getClass(team.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para excluir equipes desta turma" });
    }
    
    const deleted = await storage.deleteTeam(req.params.id);
    if (deleted) {
      res.json({ message: "Equipe excluída com sucesso" });
    } else {
      res.status(500).json({ error: "Erro ao excluir equipe" });
    }
  });

  app.patch("/api/teams/:id/budget", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem ajustar orçamentos" });
    }
    
    const team = await storage.getTeam(req.params.id);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const classData = await storage.getClass(team.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para ajustar orçamentos desta turma" });
    }
    
    try {
      const data = updateTeamBudgetSchema.parse(req.body);
      const updated = await storage.updateTeam(req.params.id, { budget: data.budget });
      if (updated) {
        res.json(updated);
      } else {
        res.status(500).json({ error: "Erro ao atualizar orçamento" });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          error: "Dados inválidos",
          details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        });
      }
      res.status(400).json({ error: "Erro ao atualizar orçamento" });
    }
  });

  app.get("/api/rounds", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }

    const team = await storage.getTeamByUser(user.id);
    if (!team) {
      return res.json([]);
    }
    const rounds = await storage.getRoundsByClass(team.classId);
    res.json(rounds);
  });

  app.get("/api/rounds/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }

    if (user.role === "professor") {
      const classData = await storage.getClass(req.params.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
      }
    } else {
      const team = await storage.getTeamByUser(user.id);
      if (!team || team.classId !== req.params.classId) {
        return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
      }
    }

    const rounds = await storage.getRoundsByClass(req.params.classId);
    res.json(rounds);
  });

  app.post("/api/rounds/:classId/start", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para iniciar rodadas nesta turma" });
    }

    const currentActive = await storage.getCurrentRound(req.params.classId);
    if (currentActive) {
      return res.status(400).json({ error: "Já existe uma rodada ativa" });
    }

    // Out/2026 (Grupo B): sem setor não há produtos nem mercado, e a rodada
    // não conseguiria ser encerrada. Avisa já na abertura.
    if (!classData.sector) {
      return res.status(400).json({ error: MSG_SEM_SETOR });
    }

    // Tamanho das equipes (shared/tamanhoEquipe.ts): com alguma equipe fora
    // do tamanho, a rodada não abre — o jogo fica parado para toda a turma.
    {
      const fora = equipesForaDoTamanho(await storage.getTeamsByClass(req.params.classId), classData);
      if (fora.length > 0) {
        return res.status(400).json({ error: mensagemEquipesForaDoTamanho(fora, classData) });
      }
    }

    const nextRoundNumber = classData.currentRound + 1;
    if (nextRoundNumber > classData.maxRounds) {
      return res.status(400).json({ error: "Número máximo de rodadas atingido" });
    }

    const rodadasDaTurma = await storage.getRoundsByClass(req.params.classId);
    if (anoLetivoEncerrado(rodadasDaTurma)) {
      return res.status(400).json({ error: "O ano letivo desta turma já foi encerrado (a última rodada foi concluída). Para continuar, desmarque a última rodada." });
    }

    // Rodadas semanais (out/2026): ao iniciar na hora, a rodada já nasce
    // com o fechamento escolhido pelo professor no diálogo (Rodada 1: dia e
    // horário, padrão 23h59; demais: horário, padrão 2 horas depois de
    // agora). Sem "scheduledEndAt" no corpo (chamadas antigas), segue como antes.
    let fechamento: Date | null = null;
    if (req.body?.scheduledEndAt) {
      fechamento = fechamentoDaRodada(req.body.scheduledEndAt, nextRoundNumber, new Date(), req.body?.isPractice === true);
      if (!fechamento) {
        return res.status(400).json({ error: "Data de fechamento inválida" });
      }
      if (fechamento <= new Date()) {
        return res.status(400).json({ error: "O fechamento precisa ser num horário futuro" });
      }
    }

    // Se o professor já tinha criado (ou agendado) esta rodada com
    // "Adicionar", ela existe como "locked": antes, criar outra com o mesmo
    // número batia no índice único e o painel mostrava "Já existe uma rodada
    // ativa". Agora a rodada existente é aberta no lugar.
    const rodadaBloqueada = rodadasDaTurma.find((r) => r.roundNumber === nextRoundNumber && r.status === "locked");

    // Dez/2026 (teste DEMO, 09/12): sem "productCount" no corpo, vale a
    // quantidade já agendada na rodada (antes caía para o padrão e a rodada
    // agendada com 2 produtos abria com 1). A tela do professor sempre envia.
    const { productCount, previousProductCount } = await resolveRoundProductCount(
      req.params.classId,
      classData.sector ?? null,
      req.body?.productCount ?? rodadaBloqueada?.productCount
    );

    // Out/2026 (Grupo C): abrir a rodada já agendada de forma atômica. Se
    // o agendador a abriu neste mesmo instante, este pedido para aqui em
    // vez de repetir a abertura (e as tarefas de abertura) em dobro.
    if (rodadaBloqueada) {
      const { abrirRodadaBloqueada } = await import("./services/transicaoDeRodada");
      try {
        if (!(await abrirRodadaBloqueada(rodadaBloqueada.id))) {
          return res.status(409).json({ error: "Esta rodada acabou de ser aberta pelo agendamento. Atualize a página." });
        }
      } catch (error: any) {
        if (error?.code === "23505") {
          return res.status(400).json({ error: "Já existe uma rodada ativa" });
        }
        console.error("[ROUND-START] Erro ao abrir a rodada agendada:", error);
        return res.status(500).json({ error: "Não foi possível abrir a rodada" });
      }
    }

    let round;
    try {
      round = rodadaBloqueada
        ? (await storage.updateRound(rodadaBloqueada.id, {
            status: "active",
            productCount,
            ...(fechamento ? { scheduledEndAt: fechamento } : {}),
            ...(typeof req.body?.isPractice === "boolean" ? { isPractice: req.body.isPractice } : {}),
          }))!
        : await storage.createRound({
            classId: req.params.classId,
            roundNumber: nextRoundNumber,
            status: "active",
            productCount,
            ...(fechamento ? { scheduledEndAt: fechamento } : {}),
            isPractice: req.body?.isPractice === true,
          });
    } catch (error: any) {
      // Grupo D (auditoria de 2026-09): a checagem "já existe rodada ativa?"
      // acima e este createRound não são atômicos — duas chamadas
      // concorrentes (duplo clique em "Iniciar Rodada") podiam ambas passar
      // pela checagem e criar duas rodadas com o mesmo número para a turma.
      // O índice único "rounds_unique_class_round_number" (schema.ts +
      // ensureRoundsUniqueIndex.ts) transforma a segunda tentativa num erro
      // de conflito (23505) em vez de uma duplicata silenciosa; aqui só
      // traduzimos isso para a mesma mensagem amigável da checagem acima.
      if (error?.code === "23505") {
        return res.status(400).json({ error: "Já existe uma rodada ativa" });
      }
      throw error;
    }

    await storage.updateRound(round.id, { startedAt: new Date() });
    await storage.updateClass(req.params.classId, { currentRound: nextRoundNumber });
    await applyProductCountBudgetAdjustment(req.params.classId, previousProductCount, productCount);

    // Gerar análises estratégicas mínimas automaticamente para todas as equipes
    // APENAS na primeira rodada (a partir da Rodada 2, a análise que a
    // equipe deixou salva na rodada anterior passa a valer automaticamente
    // — pedido do professor, 2026-09: ver strategyCarryForward.ts)
    // Executa em background (assíncrono) para não bloquear resposta
    if (nextRoundNumber === 1) {
      (async () => {
        try {
          console.log(`[ROUND-START] Iniciando geração automática de análises mínimas para rodada ${round.roundNumber} (rodada 1)`);
          const { autoGenerateMinimalAnalysesForAllTeams } = await import("./services/autoStrategicGeneration");
          const result = await autoGenerateMinimalAnalysesForAllTeams(storage, round.id);

          if (result.success) {
            console.log(`[ROUND-START] ✓ Análises mínimas geradas: ${result.successCount}/${result.totalTeams} equipes`);
          } else {
            console.warn(`[ROUND-START] ⚠ Falha na geração automática de análises mínimas`);
          }
        } catch (error: any) {
          console.error("[ROUND-START] Erro na geração automática de análises:", error);
          // Não falha a criação da rodada - apenas loga o erro
        }
      })();
    } else {
      // Não chama IA nenhuma — apenas copia (se ainda não existir nesta
      // rodada) a análise que a equipe já tinha na rodada anterior. É uma
      // operação rápida (só leitura/escrita no banco), por isso é aguardada
      // aqui em vez de rodar em background: assim, quando a resposta volta,
      // a rodada já está com as análises herdadas prontas para a tela de
      // Estratégia exibir.
      try {
        console.log(`[ROUND-START] Herdando análises estratégicas da rodada anterior para a rodada ${nextRoundNumber}...`);
        const { carryForwardStrategyAnalyses } = await import("./services/strategyCarryForward");
        const result = await carryForwardStrategyAnalyses(storage, round.id);
        console.log(`[ROUND-START] ✓ Análises herdadas: ${result.carriedCount}/${result.totalTeams} equipes`);
      } catch (error: any) {
        console.error("[ROUND-START] Erro ao herdar análises estratégicas:", error);
        // Não falha a criação da rodada - a equipe ainda pode preencher manualmente
      }
    }

    // Automação de IA na abertura (análises faltantes + eventos de mercado),
    // em segundo plano — ver services/roundAutomation.ts.
    import("./services/roundAutomation")
      .then(({ scheduleRoundOpenedAutomation }) => scheduleRoundOpenedAutomation(storage, round.id))
      .catch((error) => console.error("[ROUND-AUTO] Falha ao iniciar automação de abertura:", error));

    res.json(round);
  });

  app.post("/api/classes/:classId/rounds", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para iniciar rodadas nesta turma" });
    }

    const currentActive = await storage.getCurrentRound(req.params.classId);
    if (currentActive) {
      return res.status(400).json({ error: "Já existe uma rodada ativa" });
    }

    // Out/2026 (Grupo B): sem setor não há produtos nem mercado, e a rodada
    // não conseguiria ser encerrada. Avisa já na abertura.
    if (!classData.sector) {
      return res.status(400).json({ error: MSG_SEM_SETOR });
    }

    // Tamanho das equipes (shared/tamanhoEquipe.ts): com alguma equipe fora
    // do tamanho, a rodada não abre — o jogo fica parado para toda a turma.
    {
      const fora = equipesForaDoTamanho(await storage.getTeamsByClass(req.params.classId), classData);
      if (fora.length > 0) {
        return res.status(400).json({ error: mensagemEquipesForaDoTamanho(fora, classData) });
      }
    }

    const nextRoundNumber = classData.currentRound + 1;
    if (nextRoundNumber > classData.maxRounds) {
      return res.status(400).json({ error: "Número máximo de rodadas atingido" });
    }

    const { productCount, previousProductCount } = await resolveRoundProductCount(
      req.params.classId,
      classData.sector ?? null,
      req.body?.productCount
    );

    let round;
    try {
      round = await storage.createRound({
        classId: req.params.classId,
        roundNumber: nextRoundNumber,
        status: "active",
        productCount,
      });
    } catch (error: any) {
      // Grupo D (auditoria de 2026-09): mesma corrida de "checar depois
      // criar" da rota irmã POST /api/rounds/:classId/start — ver o
      // comentário lá. O índice único "rounds_unique_class_round_number"
      // transforma a segunda tentativa concorrente num conflito (23505)
      // em vez de uma duplicata silenciosa.
      if (error?.code === "23505") {
        return res.status(400).json({ error: "Já existe uma rodada ativa" });
      }
      throw error;
    }

    await storage.updateRound(round.id, { startedAt: new Date() });
    await storage.updateClass(req.params.classId, { currentRound: nextRoundNumber });
    await applyProductCountBudgetAdjustment(req.params.classId, previousProductCount, productCount);

    // Gerar análises estratégicas mínimas automaticamente para todas as equipes
    // APENAS na primeira rodada (a partir da Rodada 2, a análise que a
    // equipe deixou salva na rodada anterior passa a valer automaticamente
    // — pedido do professor, 2026-09: ver strategyCarryForward.ts)
    // Executa em background (assíncrono) para não bloquear resposta
    if (nextRoundNumber === 1) {
      (async () => {
        try {
          console.log(`[ROUND-CREATE] Iniciando geração automática de análises mínimas para rodada ${round.roundNumber} (rodada 1)`);
          const { autoGenerateMinimalAnalysesForAllTeams } = await import("./services/autoStrategicGeneration");
          const result = await autoGenerateMinimalAnalysesForAllTeams(storage, round.id);

          if (result.success) {
            console.log(`[ROUND-CREATE] ✓ Análises mínimas geradas: ${result.successCount}/${result.totalTeams} equipes`);
          } else {
            console.warn(`[ROUND-CREATE] ⚠ Falha na geração automática de análises mínimas`);
          }
        } catch (error: any) {
          console.error("[ROUND-CREATE] Erro na geração automática de análises:", error);
          // Não falha a criação da rodada - apenas loga o erro
        }
      })();
    } else {
      // Mesma lógica da rota irmã POST /api/rounds/:classId/start — ver o
      // comentário lá: só copia (aguardando, por ser rápido) o que a equipe
      // já tinha na rodada anterior, sem chamar IA nenhuma.
      try {
        console.log(`[ROUND-CREATE] Herdando análises estratégicas da rodada anterior para a rodada ${nextRoundNumber}...`);
        const { carryForwardStrategyAnalyses } = await import("./services/strategyCarryForward");
        const result = await carryForwardStrategyAnalyses(storage, round.id);
        console.log(`[ROUND-CREATE] ✓ Análises herdadas: ${result.carriedCount}/${result.totalTeams} equipes`);
      } catch (error: any) {
        console.error("[ROUND-CREATE] Erro ao herdar análises estratégicas:", error);
        // Não falha a criação da rodada - a equipe ainda pode preencher manualmente
      }
    }

    // Automação de IA na abertura (análises faltantes + eventos de mercado),
    // em segundo plano — ver services/roundAutomation.ts.
    import("./services/roundAutomation")
      .then(({ scheduleRoundOpenedAutomation }) => scheduleRoundOpenedAutomation(storage, round.id))
      .catch((error) => console.error("[ROUND-AUTO] Falha ao iniciar automação de abertura:", error));

    res.json(round);
  });

  app.post("/api/rounds/:roundId/end", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const roundToEnd = await storage.getRound(req.params.roundId);
    if (!roundToEnd) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }
    const classForRound = await storage.getClass(roundToEnd.classId);
    if (!classForRound || classForRound.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para encerrar esta rodada" });
    }

    try {
      const { processRoundCompletion } = await import("./services/roundCompletion");
      const result = await processRoundCompletion(storage, req.params.roundId);
      
      if (!result.success) {
        return res.status(400).json({ error: result.error || "Erro ao processar encerramento" });
      }

      const updated = await storage.getRound(req.params.roundId);
      res.json(updated);
    } catch (error: any) {
      console.error("[ROUND_END] Erro ao encerrar rodada:", error);
      res.status(500).json({ error: "Erro ao encerrar rodada" });
    }
  });

  // Adicionar nova rodada (incrementar maxRounds e criar rodada locked)
  app.post("/api/classes/:classId/rounds/add", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para adicionar rodadas nesta turma" });
    }

    // Get all existing rounds
    const existingRounds = await storage.getRoundsByClass(req.params.classId);
    const newRoundNumber = existingRounds.length + 1;

    // Create new locked round
    let round;
    try {
      // Nov/2026: herda a quantidade de produtos da última rodada da turma
      // (antes nascia sempre com 1).
      const ultimaRodada = [...existingRounds].sort((a, b) => b.roundNumber - a.roundNumber)[0];
      round = await storage.createRound({
        classId: req.params.classId,
        roundNumber: newRoundNumber,
        status: "locked",
        productCount: ultimaRodada?.productCount ?? 1,
      });
    } catch (error: any) {
      // Grupo D (auditoria de 2026-09): mesma corrida de "ler depois criar"
      // das rotas de início de rodada — duas chamadas concorrentes podiam
      // calcular o mesmo newRoundNumber e violar o índice único
      // "rounds_unique_class_round_number".
      if (error?.code === "23505") {
        return res.status(400).json({ error: "Uma rodada com esse número já foi adicionada — atualize a página e tente novamente" });
      }
      throw error;
    }

    // Update maxRounds if needed
    if (newRoundNumber > classData.maxRounds) {
      await storage.updateClass(req.params.classId, { maxRounds: newRoundNumber });
    }

    res.json({ 
      success: true, 
      round, 
      message: `Rodada ${newRoundNumber} adicionada com sucesso`,
      newMaxRounds: Math.max(classData.maxRounds, newRoundNumber)
    });
  });

  // Remover última rodada (somente se locked e sem dados)
  app.delete("/api/classes/:classId/rounds/:roundNumber", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para remover rodadas desta turma" });
    }

    const roundNumber = parseInt(req.params.roundNumber);
    if (isNaN(roundNumber)) {
      return res.status(400).json({ error: "Número de rodada inválido" });
    }

    // Get all rounds and find the one to delete
    const allRounds = await storage.getRoundsByClass(req.params.classId);
    const roundToDelete = allRounds.find(r => r.roundNumber === roundNumber);
    
    if (!roundToDelete) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }

    // Only allow deleting the last round
    const maxRoundNumber = Math.max(...allRounds.map(r => r.roundNumber));
    if (roundNumber !== maxRoundNumber) {
      return res.status(400).json({ error: "Apenas a última rodada pode ser removida" });
    }

    // Check if round is locked (not active or completed)
    if (roundToDelete.status !== "locked") {
      return res.status(400).json({ 
        error: `Não é possível remover uma rodada ${roundToDelete.status === "active" ? "ativa" : "concluída"}` 
      });
    }

    // Cannot delete if it's the current round or below
    if (roundNumber <= classData.currentRound) {
      return res.status(400).json({ error: "Não é possível remover rodadas já iniciadas ou abaixo da rodada atual" });
    }

    // Check for dependencies
    const dependencies = await storage.getRoundDependencies(roundToDelete.id);
    if (dependencies.hasDependencies) {
      return res.status(400).json({ 
        error: "Rodada possui dados associados", 
        details: dependencies.details 
      });
    }

    // Delete the round
    await storage.deleteRound(roundToDelete.id);

    // Update maxRounds
    const newMaxRounds = allRounds.length - 1;
    await storage.updateClass(req.params.classId, { maxRounds: newMaxRounds });

    res.json({ 
      success: true, 
      message: `Rodada ${roundNumber} removida com sucesso`,
      newMaxRounds
    });
  });

  // Verificar dependências de uma rodada
  app.get("/api/rounds/:roundId/dependencies", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const round = await storage.getRound(req.params.roundId);
    if (!round) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }

    const classForRound = await storage.getClass(round.classId);
    if (!classForRound || classForRound.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta rodada" });
    }

    const dependencies = await storage.getRoundDependencies(req.params.roundId);
    res.json(dependencies);
  });

  // Log de acesso a uma rodada (estudante ou professor)
  app.post("/api/classes/:classId/log-access", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    // Auditoria (2026-09, segunda rodada): antes, qualquer usuário
    // autenticado podia registrar um log de acesso para QUALQUER turma, só
    // sabendo o classId — um aluno (ou professor) de outra turma podia
    // poluir o relatório de auditoria de acessos de um professor (GET
    // .../round-access-logs, que É corretamente restrito por posse) com
    // entradas falsas. Agora exige a mesma relação de posse usada nas
    // rotas irmãs (Grupo C): professor dono da turma, ou aluno pertencente
    // a ela.
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    if (user.role === "professor") {
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para registrar acesso nesta turma" });
      }
    } else {
      const studentClass = await storage.getClassByStudent(req.session.userId);
      if (!studentClass || studentClass.id !== req.params.classId) {
        return res.status(403).json({ error: "Você não faz parte desta turma" });
      }
    }

    const { roundId, action } = req.body;
    if (!roundId || !action) {
      return res.status(400).json({ error: "roundId e action são obrigatórios" });
    }

    try {
      await storage.logRoundAccess(roundId, req.params.classId, req.session.userId, user.role, action);
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao registrar log:", error);
      res.status(500).json({ error: "Erro ao registrar log" });
    }
  });

  // Relatório de Acessos às Rodadas
  app.get("/api/classes/:classId/round-access-logs", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar este relatório" });
    }

    const logs = await storage.getRoundAccessLogs(req.params.classId);
    res.json(logs);
  });

  // Exportação em CSV do log de atividades (auditoria) — opcionalmente filtrado por equipe e/ou rodada
  app.get("/api/classes/:classId/round-access-logs/export", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar este relatório" });
    }

    const { teamId, roundNumber } = req.query;
    let logs = await storage.getRoundAccessLogs(req.params.classId);

    if (teamId && typeof teamId === "string") {
      logs = logs.filter((log: any) => log.teamId === teamId);
    }
    if (roundNumber && typeof roundNumber === "string") {
      logs = logs.filter((log: any) => String(log.roundNumber) === roundNumber);
    }

    // Ordena cronologicamente (mais antigo primeiro) para leitura como linha do tempo
    logs = [...logs].sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const escapeCsv = (value: any): string => {
      const str = value === null || value === undefined ? "" : String(value);
      if (str.includes(",") || str.includes("\"") || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = ["Data/Hora", "Rodada", "Equipe", "Usuário", "Papel na Equipe", "Ação"];
    const rows = logs.map((log: any) => [
      log.timestamp ? new Date(log.timestamp).toLocaleString("pt-BR") : "",
      log.roundNumber,
      log.teamName || "Sem equipe",
      log.userName || "",
      log.isLeader ? "Líder" : "Membro",
      log.action,
    ]);

    const csvLines = [header, ...rows].map(cols => cols.map(escapeCsv).join(","));
    const csv = "﻿" + csvLines.join("\r\n"); // BOM para acentuação correta no Excel

    const teamLabel = rows.length > 0 && teamId ? rows[0][2] : "turma";
    const filename = `log-atividades-${teamLabel}${roundNumber ? `-rodada-${roundNumber}` : ""}.csv`.replace(/[^a-zA-Z0-9_.-]/g, "_");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
  });

  // Enviar email para equipes
  app.post("/api/classes/:classId/send-email", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para enviar emails nesta turma" });
    }

    const { teamIds, subject, message } = req.body;
    if (!subject || !message) {
      return res.status(400).json({ error: "Assunto e mensagem são obrigatórios" });
    }

    if (!teamIds || !Array.isArray(teamIds) || teamIds.length === 0) {
      return res.status(400).json({ error: "Selecione pelo menos uma equipe" });
    }

    // Dez/2026: anexos opcionais — só PDF, até 10 MB no total por e-mail.
    const LIMITE_ANEXOS_BYTES = 10 * 1024 * 1024;
    const anexos: { filename: string; content: Buffer }[] = [];
    const anexosRecebidos = req.body.attachments;
    if (anexosRecebidos !== undefined && anexosRecebidos !== null) {
      if (!Array.isArray(anexosRecebidos) || anexosRecebidos.length > 5) {
        return res.status(400).json({ error: "Anexos inválidos (máximo de 5 arquivos PDF)" });
      }
      let totalBytes = 0;
      for (const a of anexosRecebidos) {
        const nome = typeof a?.filename === "string" ? a.filename.trim() : "";
        if (!nome || !/\.pdf$/i.test(nome) || typeof a?.content !== "string") {
          return res.status(400).json({ error: "Somente arquivos PDF podem ser anexados" });
        }
        const buffer = Buffer.from(a.content, "base64");
        if (buffer.length === 0 || buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
          return res.status(400).json({ error: `O arquivo "${nome}" não é um PDF válido` });
        }
        totalBytes += buffer.length;
        anexos.push({ filename: nome.replace(/[\\/\r\n"]/g, "_").slice(0, 150), content: buffer });
      }
      if (totalBytes > LIMITE_ANEXOS_BYTES) {
        return res.status(400).json({ error: "Os anexos passam de 10 MB no total" });
      }
    }

    try {
      const results: { teamId: string; teamName: string; success: boolean; error?: string }[] = [];

      // Função auxiliar para delay (respeitar rate limit do Resend: 2 req/sec)
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

      for (const teamId of teamIds) {
        const team = await storage.getTeam(teamId);
        if (!team) {
          results.push({ teamId, teamName: "Desconhecida", success: false, error: "Equipe não encontrada" });
          continue;
        }

        if (team.classId !== req.params.classId) {
          results.push({ teamId, teamName: team.name, success: false, error: "Equipe não pertence a esta turma" });
          continue;
        }

        // Get team members emails
        const teamMembers = team.memberIds || [];
        const memberEmails: string[] = [];
        
        for (const memberId of teamMembers) {
          const member = await storage.getUser(memberId);
          if (member && member.email) {
            memberEmails.push(member.email);
          }
        }

        if (memberEmails.length === 0) {
          results.push({ teamId, teamName: team.name, success: false, error: "Nenhum email encontrado" });
          continue;
        }

        const result = await sendTeamEmail(
          memberEmails,
          user.email,
          subject,
          message,
          team.name,
          classData.name,
          anexos
        );

        results.push({ 
          teamId, 
          teamName: team.name, 
          success: result.success, 
          error: result.error 
        });

        // Adiciona delay de 1000ms entre envios para evitar rate limit (Resend limite é 2/s)
        if (teamIds.indexOf(teamId) < teamIds.length - 1) {
          await delay(1000);
        }
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;

      res.json({
        success: successCount > 0,
        message: `Email enviado para ${successCount} equipe(s)${failCount > 0 ? `, ${failCount} falha(s)` : ''}`,
        results
      });
    } catch (error: any) {
      console.error("Erro ao enviar emails:", error);
      res.status(500).json({ error: "Erro ao enviar emails" });
    }
  });

  // Rodadas semanais (out/2026): o professor marca qual rodada é a última do
  // ano letivo. Só uma rodada por turma pode ter a marca; ao marcar uma, a
  // anterior é desmarcada. Quando a rodada marcada é concluída, a turma não
  // abre mais rodadas (rotas de início e agendador checam
  // anoLetivoEncerrado).
  // Rodada de teste (out/2026): "Iniciar o jogo". Apaga tudo o que as
  // rodadas de teste geraram (decisões, resultados, eventos, análises,
  // boletins, feedbacks etc. — qualquer tabela com coluna round_id), apaga
  // as próprias rodadas de teste, renumera as rodadas futuras ainda
  // bloqueadas, zera a rodada atual da turma e devolve a verba inicial às
  // equipes. Alunos, equipes e configuração de mercado ficam intactos.
  // Recusa se houver rodada aberta ou se alguma rodada que não é de teste
  // já tiver sido aberta (o jogo de verdade já começou).
  app.post("/api/classes/:classId/iniciar-jogo", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    try {
      const classData = await storage.getClass(req.params.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para alterar esta turma" });
      }
      const rodadas = await storage.getRoundsByClass(req.params.classId);
      if (rodadas.some((r) => r.status === "active")) {
        return res.status(400).json({ error: "Há uma rodada aberta. Encerre-a antes de iniciar o jogo." });
      }
      const realJaAberta = rodadas.find((r) => !r.isPractice && r.status !== "locked");
      if (realJaAberta) {
        return res.status(400).json({ error: `A Rodada ${realJaAberta.roundNumber} (que não é de teste) já foi aberta: o jogo já começou.` });
      }
      const teste = rodadas.filter((r) => r.isPractice);
      if (teste.length === 0) {
        return res.status(400).json({ error: "Esta turma não tem demonstração do jogo para apagar." });
      }
      const { iniciarJogoDaTurma, IniciarJogoRecusado } = await import("./iniciarJogo");
      try {
        const resumo = await iniciarJogoDaTurma(req.params.classId, teste.map((r) => r.id));
        res.json(resumo);
      } catch (error: any) {
        if (error instanceof IniciarJogoRecusado) {
          return res.status(400).json({ error: error.message });
        }
        throw error;
      }
    } catch (error: any) {
      console.error("Erro ao iniciar o jogo:", error);
      res.status(500).json({ error: "Erro ao iniciar o jogo" });
    }
  });

  app.post("/api/rounds/:roundId/last-round", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    try {
      const round = await storage.getRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      const classForRound = await storage.getClass(round.classId);
      if (!classForRound || classForRound.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para alterar esta rodada" });
      }
      const marcar = req.body?.isLastRound === true;
      const rodadas = await storage.getRoundsByClass(round.classId);
      if (marcar) {
        const posteriorAberta = rodadas.find((r) => r.roundNumber > round.roundNumber && r.status !== "locked");
        if (posteriorAberta) {
          return res.status(400).json({ error: `A Rodada ${posteriorAberta.roundNumber} já foi aberta; marque ela (ou uma seguinte) como a última` });
        }
        for (const r of rodadas) {
          if (r.id !== round.id && r.isLastRound) await storage.updateRound(r.id, { isLastRound: false });
        }
      }
      const updated = await storage.updateRound(round.id, { isLastRound: marcar });
      res.json(updated);
    } catch (error: any) {
      console.error("Erro ao marcar última rodada:", error);
      res.status(500).json({ error: "Erro ao marcar a última rodada" });
    }
  });

  app.post("/api/rounds/:roundId/schedule", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    try {
      const round = await storage.getRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }

      const classForRound = await storage.getClass(round.classId);
      if (!classForRound || classForRound.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para agendar esta rodada" });
      }
      if (!classForRound.sector && req.body?.clear !== true) {
        return res.status(400).json({ error: MSG_SEM_SETOR });
      }

      const { scheduledStartAt, scheduledEndAt, clear } = req.body;
      // Rodada de teste (out/2026): só pode ser marcada/desmarcada antes de abrir.
      const isPractice = typeof req.body?.isPractice === "boolean" && round.status === "locked" ? req.body.isPractice : undefined;

      // "clear: true" remove o agendamento por completo (usado pelo botão
      // "Remover Agendamento"). Sem essa flag, o app sempre enviava as duas
      // datas como null nesse caso e caía direto na validação abaixo, que
      // rejeitava com 400 — tornando o botão permanentemente inoperante.
      if (clear === true) {
        if (round.status !== "locked") {
          return res.status(400).json({ error: "Só é possível remover o agendamento de uma rodada que ainda não foi aberta" });
        }
        const updated = await storage.updateRound(req.params.roundId, {
          scheduledStartAt: null,
          scheduledEndAt: null,
        });
        return res.json(updated);
      }

      if (round.status === "completed") {
        return res.status(400).json({ error: "Esta rodada já foi concluída" });
      }

      if (!scheduledStartAt && !scheduledEndAt) {
        return res.status(400).json({ error: "Pelo menos uma data de agendamento deve ser fornecida" });
      }

      // Rodadas semanais (out/2026, shared/rodadaSemanal.ts): o painel envia
      // o dia e o HORÁRIO de abertura e de fechamento escolhidos pelo
      // professor (instantes ISO com fuso de Brasília). Se vier só o dia
      // (AAAA-MM-DD, versão antiga do painel), aplica o padrão: abertura às
      // 20h50; fechamento às 23h59min59s na Rodada 1 e 2 horas depois da
      // abertura nas demais. Numa rodada já aberta, só o fechamento muda.
      let startDate: Date | null = null;
      let endDate: Date | null = null;

      if (round.status === "locked" && scheduledStartAt) {
        startDate = aberturaDaRodada(scheduledStartAt);
        if (!startDate) return res.status(400).json({ error: "Data de abertura inválida" });
      }
      const aberturaBase = startDate
        ?? (round.status === "active" && round.startedAt ? new Date(round.startedAt) : null)
        ?? (round.scheduledStartAt ? new Date(round.scheduledStartAt) : null);
      if (scheduledEndAt) {
        endDate = fechamentoDaRodada(scheduledEndAt, round.roundNumber, aberturaBase, isPractice ?? round.isPractice);
        if (!endDate) return res.status(400).json({ error: "Data de fechamento inválida" });
      } else if (startDate && !rodadaDeAdaptacao(round.roundNumber, isPractice ?? round.isPractice)) {
        endDate = fechamentoPadrao(startDate, round.roundNumber, undefined, isPractice ?? round.isPractice);
      }

      const inicioEfetivo = startDate
        ?? (round.status === "active" && round.startedAt ? new Date(round.startedAt) : null)
        ?? (round.scheduledStartAt ? new Date(round.scheduledStartAt) : null);
      const fimEfetivo = endDate ?? (round.scheduledEndAt ? new Date(round.scheduledEndAt) : null);

      if (inicioEfetivo && fimEfetivo && inicioEfetivo >= fimEfetivo) {
        return res.status(400).json({ error: "O fechamento deve ser posterior à abertura" });
      }
      if (round.status === "active" && endDate && endDate <= new Date()) {
        return res.status(400).json({ error: "O novo fechamento já passou — escolha um horário futuro" });
      }
      // Out/2026 (Grupo C): uma rodada ainda não aberta também não pode ser
      // agendada com fechamento no passado (o agendador não a abriria).
      if (round.status === "locked" && fimEfetivo && fimEfetivo <= new Date()) {
        return res.status(400).json({ error: "O fechamento escolhido já passou — escolha datas futuras" });
      }

      // Duas rodadas da mesma turma não podem ocupar a mesma semana: o
      // agendador só abre uma rodada por vez, e a segunda ficaria parada.
      if (inicioEfetivo && fimEfetivo) {
        const outras = (await storage.getRoundsByClass(round.classId)).filter((r) => r.id !== round.id && r.status !== "completed");
        const conflito = outras.find((r) => {
          const ini = r.status === "active" && r.startedAt ? new Date(r.startedAt) : r.scheduledStartAt ? new Date(r.scheduledStartAt) : null;
          const fim = r.scheduledEndAt ? new Date(r.scheduledEndAt) : null;
          return ini && fim && ini < fimEfetivo && inicioEfetivo < fim;
        });
        if (conflito) {
          return res.status(400).json({
            error: `Essas datas se sobrepõem às da Rodada ${conflito.roundNumber} (${formatarSemanaDaRodada(conflito.scheduledStartAt ?? conflito.startedAt!, conflito.scheduledEndAt!)})`,
          });
        }
      }

      const updates: any = {};
      if (startDate) updates.scheduledStartAt = startDate;
      if (endDate) updates.scheduledEndAt = endDate;
      if (isPractice !== undefined) updates.isPractice = isPractice;
      // Nov/2026: a quantidade de produtos é escolhida junto com as datas.
      // Antes, a rodada agendada abria com o número gravado ao ser criada
      // (1), e o professor precisava abrir na mão para jogar com mais.
      if (req.body?.productCount !== undefined && req.body?.productCount !== null && round.status === "locked") {
        const n = Number(req.body.productCount);
        const produtosDoSetor = classForRound.sector ? await storage.getProductsBySector(classForRound.sector) : [];
        const maximo = Math.max(1, produtosDoSetor.length);
        if (!Number.isInteger(n) || n < 1 || n > maximo) {
          return res.status(400).json({ error: `Quantidade de produtos inválida: escolha de 1 a ${maximo}.` });
        }
        updates.productCount = n;
      }

      const updated = await storage.updateRound(req.params.roundId, updates);
      res.json(updated);
    } catch (error: any) {
      console.error("Erro ao agendar rodada:", error);
      res.status(500).json({ error: "Erro ao agendar rodada" });
    }
  });

  app.post("/api/rounds/:roundId/process", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    try {
      const round = await storage.getRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }

      const classData = await storage.getClass(round.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      // Grupo C (auditoria de 2026-09): faltava a checagem de propriedade
      // (professor logado é dono da turma da rodada) que já existe no
      // endpoint irmão POST /api/rounds/:roundId/end — sem ela, qualquer
      // professor autenticado podia forçar o processamento/fechamento de
      // rodadas de turmas de OUTROS professores.
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para processar esta rodada" });
      }

      // Grupo D (auditoria de 2026-09): esta rota reimplementava, de forma
      // divergente e sem uso pelo front-end (nenhuma tela chama
      // "/rounds/:roundId/process"), toda a lógica de fechamento de rodada
      // já existente em services/roundCompletion.ts — sem gerar eventos de
      // mercado automáticos, sem suportar o motor V2, sem checar
      // round.status === "active" antes de marcar a rodada como concluída,
      // e sem a proteção atômica contra chamadas concorrentes. Como ainda
      // assim ficava exposta (qualquer professor dono da turma podia
      // chamá-la diretamente, por exemplo via curl/Postman, inclusive numa
      // rodada ainda em andamento), passa a delegar para a mesma função
      // usada por POST /api/rounds/:roundId/end, eliminando a divergência.
      const { processRoundCompletion } = await import("./services/roundCompletion");
      const result = await processRoundCompletion(storage, req.params.roundId);

      if (!result.success) {
        return res.status(400).json({ error: result.error || "Erro ao processar rodada" });
      }

      res.json({
        success: true,
        message: "Rodada processada com sucesso.",
      });
    } catch (error: any) {
      console.error("[PROCESS-ROUND] Error:", error);
      res.status(500).json({ error: "Erro ao processar rodada" });
    }
  });

  // Auditoria (2026-09, segunda rodada): GET /api/classes/available foi
  // removida — retornava TODAS as turmas de TODOS os professores para
  // qualquer usuário autenticado (inclusive alunos), sem nenhuma checagem
  // de posse. Não há nenhuma chamada a ela em client/src (busca no
  // repositório inteiro não encontrou nenhum uso), então era código morto
  // que só expunha dados de outras turmas sem necessidade.

  app.get("/api/teams/class/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const classId = req.params.classId;
    const classData = await storage.getClass(classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    // Grupo C (auditoria de 2026-09): esta rota é irmã de
    // GET /api/classes/:classId/teams, que já tinha sido corrigida
    // porque qualquer usuário autenticado (inclusive um aluno de outra
    // turma) conseguia listar as equipes de qualquer turma só sabendo o
    // classId. Esta rota tinha exatamente o mesmo problema.
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }
    if (user.role === "equipe") {
      const studentClass = await storage.getClassByStudent(req.session.userId);
      if (!studentClass || studentClass.id !== classId) {
        return res.status(403).json({ error: "Você não faz parte desta turma" });
      }
    } else if (!user.isAdmin && classData.professorId !== user.id) {
      // Out/2026 (Grupo A): professor só vê equipes das próprias turmas.
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }

    const teams = await storage.getTeamsByClass(classId);
    res.json(teams);
  });

  app.post("/api/teams/create", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem criar equipes" });
    }
    
    if (user.status !== "approved") {
      return res.status(403).json({ error: "Sua conta ainda não foi aprovada pelo professor. Aguarde a aprovação para criar equipes." });
    }
    
    const existingTeam = await storage.getTeamByUser(req.session.userId);
    if (existingTeam) {
      return res.status(400).json({ error: "Você já está em uma equipe" });
    }
    
    const studentClass = await storage.getClassByStudent(req.session.userId);
    if (!studentClass) {
      return res.status(403).json({ error: "Você não está matriculado em nenhuma turma" });
    }
    
    try {
      const data = insertTeamSchema.parse(req.body);
      
      const team = await storage.createTeam({
        name: data.name,
        classId: studentClass.id,
        memberIds: [req.session.userId],
        // Grupo I (out/2026): criar a equipe não torna o aluno líder; a
        // equipe escolhe o líder em consenso (botão "Definir como Líder").
        leaderId: null,
        initialBudget: studentClass.defaultBudget,
        budget: studentClass.defaultBudget,
        companyName: null,
        slogan: null,
        logoUrl: null,
        productCategory: null,
        targetAudienceClass: null,
        targetAudienceAge: null,
        targetAudienceProfile: null,
        tamanhoAutorizado: null,
      });
      // Out/2026: equipe criada com a rodada já aberta recebe a verba do
      // motor competitivo e as análises prontas (em segundo plano).
      import("./services/roundAutomation")
        .then(({ integrarEquipeNovaNaRodada }) => integrarEquipeNovaNaRodada(storage, team.id, team.classId))
        .catch(() => {});
      res.json(team);
    } catch (error) {
      res.status(400).json({ error: "Erro ao criar equipe" });
    }
  });

  app.post("/api/teams/join", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem entrar em equipes" });
    }
    
    if (user.status !== "approved") {
      return res.status(403).json({ error: "Sua conta ainda não foi aprovada pelo professor. Aguarde a aprovação para entrar em equipes." });
    }
    
    const existingTeam = await storage.getTeamByUser(req.session.userId);
    if (existingTeam) {
      return res.status(400).json({ error: "Você já está em uma equipe" });
    }
    
    const { teamId } = req.body;
    if (!teamId) {
      return res.status(400).json({ error: "ID da equipe não fornecido" });
    }
    
    const team = await storage.getTeam(teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const studentClass = await storage.getClassByStudent(req.session.userId);
    if (!studentClass) {
      return res.status(403).json({ error: "Você não está matriculado em nenhuma turma" });
    }
    
    if (studentClass.id !== team.classId) {
      return res.status(403).json({ error: "Você só pode entrar em equipes da mesma turma em que está matriculado" });
    }

    const maximo = maximoDaEquipe(team, studentClass);
    if ((team.memberIds?.length ?? 0) >= maximo) {
      return res.status(400).json({ error: `Esta equipe já tem ${maximo} alunos, o máximo permitido. Escolha outra equipe ou crie uma nova.` });
    }

    try {
      const updatedTeam = await storage.addMemberToTeam(teamId, req.session.userId);
      // Duas entradas no mesmo instante podiam passar da checagem acima.
      if (updatedTeam && (updatedTeam.memberIds?.length ?? 0) > maximo) {
        await storage.removeMemberFromTeam(teamId, req.session.userId);
        return res.status(400).json({ error: `Esta equipe já tem ${maximo} alunos, o máximo permitido. Escolha outra equipe ou crie uma nova.` });
      }
      res.json(updatedTeam);
    } catch (error) {
      res.status(400).json({ error: "Erro ao entrar na equipe" });
    }
  });

  app.get("/api/teams/:teamId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeam(req.params.teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    // Antes qualquer usuário autenticado podia consultar qualquer equipe
    // (orçamento, nome da empresa etc.) só sabendo o teamId — inclusive um
    // aluno de uma equipe concorrente.
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }
    if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
      return res.status(403).json({ error: "Você não faz parte desta equipe" });
    }
    if (user.role !== "equipe" && !user.isAdmin) {
      const turma = await storage.getClass(team.classId);
      if (!turma || turma.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para acessar esta equipe" });
      }
    }

    res.json(team);
  });

  app.get("/api/teams/:teamId/members", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeam(req.params.teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    // Mesmo problema do endpoint acima: sem isso, qualquer aluno conseguia
    // listar nomes e emails dos membros de uma equipe concorrente.
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }
    if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
      return res.status(403).json({ error: "Você não faz parte desta equipe" });
    }
    if (user.role !== "equipe" && !user.isAdmin) {
      const turma = await storage.getClass(team.classId);
      if (!turma || turma.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para acessar esta equipe" });
      }
    }

    const members = await Promise.all(
      team.memberIds.map(id => storage.getUser(id))
    );

    // Out/2026 (Grupo A): sem hashes de senha na resposta.
    res.json(members.filter((m): m is NonNullable<typeof m> => m !== undefined).map(semSegredos));
  });

  app.post("/api/teams/:teamId/members", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem adicionar membros" });
    }
    
    const team = await storage.getTeam(req.params.teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const classData = await storage.getClass(team.classId);
    if (!classData || classData.professorId !== req.session.userId) {
      return res.status(403).json({ error: "Você não tem permissão para gerenciar esta equipe" });
    }
    
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email do membro é obrigatório" });
    }
    
    const member = await storage.getUserByEmail(email);
    if (!member) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    if (member.role !== "equipe") {
      return res.status(400).json({ error: "Apenas alunos podem ser adicionados a equipes" });
    }
    
    const existingTeam = await storage.getTeamByUser(member.id);
    if (existingTeam) {
      return res.status(400).json({ error: "Este usuário já está em uma equipe" });
    }
    
    const memberClass = await storage.getClassByStudent(member.id);
    if (!memberClass) {
      return res.status(400).json({ error: "Este aluno não está matriculado em nenhuma turma" });
    }
    
    if (memberClass.id !== team.classId) {
      return res.status(400).json({ error: "Este aluno não está matriculado na mesma turma desta equipe" });
    }
    
    const maximo = maximoDaEquipe(team, classData);
    if ((team.memberIds?.length ?? 0) >= maximo) {
      return res.status(400).json({ error: `Esta equipe já tem ${maximo} alunos, o máximo permitido.${turmaComEquipesDeTres(classData) && maximo < 4 ? " Para uma equipe de 4 alunos, autorize antes no cartão Tamanho das equipes." : ""}` });
    }

    const updatedTeam = await storage.addMemberToTeam(req.params.teamId, member.id);
    res.json(updatedTeam);
  });

  // Pendências 18 e 26 (professor, 13/12/2026): só o professor autoriza uma
  // equipe fora do padrão de 3 alunos (4 alunos ou 1 aluno sozinho).
  app.post("/api/professor/teams/:teamId/tamanho", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") return res.status(403).json({ error: "Acesso negado - apenas professores" });
    const team = await storage.getTeam(req.params.teamId);
    const classData = team ? await storage.getClass(team.classId) : undefined;
    if (!team || !classData || classData.professorId !== user.id) return res.status(404).json({ error: "Equipe não encontrada nas suas turmas" });
    if (!turmaComEquipesDeTres(classData)) return res.status(400).json({ error: "Nesta turma, as equipes têm de 3 a 5 alunos e não precisam de autorização." });
    const tamanho = req.body?.tamanho ?? null;
    if (tamanho !== null && !(TAMANHOS_AUTORIZAVEIS as readonly unknown[]).includes(tamanho)) {
      return res.status(400).json({ error: "A autorização vale para 4 alunos ou 1 aluno." });
    }
    res.json(await storage.updateTeam(team.id, { tamanhoAutorizado: tamanho }));
  });

  app.delete("/api/teams/:teamId/members/:userId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem remover membros" });
    }
    
    const team = await storage.getTeam(req.params.teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const classData = await storage.getClass(team.classId);
    if (!classData || classData.professorId !== req.session.userId) {
      return res.status(403).json({ error: "Você não tem permissão para gerenciar esta equipe" });
    }
    
    const memberToRemove = await storage.getUser(req.params.userId);
    if (!memberToRemove) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    if (!team.memberIds.includes(req.params.userId)) {
      return res.status(400).json({ error: "Este usuário não está nesta equipe" });
    }
    
    const updatedTeam = await storage.removeMemberFromTeam(req.params.teamId, req.params.userId);
    res.json(updatedTeam);
  });

  app.get("/api/team/current", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem acessar equipes" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    
    res.json(team);
  });

  // Out/2026 (motor competitivo): parâmetros para a tela de decisões mostrar
  // o custo de distribuição junto com a comunicação. Somente leitura.
  // Dez/2026 (item 11.1, turmas novas): pedido de aporte de verba à diretoria.
  async function contextoDoAporte(userId: string) {
    const team = await storage.getTeamByUser(userId);
    if (!team) return { erro: { status: 404, msg: "Você não está em uma equipe" } } as const;
    const classData = await storage.getClass(team.classId);
    const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
    if (!classData || !turmaComRegrasDez2026(classData)) return { team, classData, ativo: false } as const;
    const round = await storage.getCurrentRound(team.classId);
    const rodadaValendo = !!round && round.status === "active" && !(round as any).isPractice;
    return { team, classData, round, rodadaValendo, ativo: true } as const;
  }

  async function verbaInicialDaEquipe(classId: string, teamId: string, fallback: number): Promise<number> {
    const r = await pool.query<{ estado: any }>(
      `SELECT ms.estado FROM market_states ms JOIN rounds r ON r.id = ms.round_id WHERE r.class_id = $1 ORDER BY r.round_number DESC LIMIT 1`,
      [classId],
    ).catch(() => ({ rows: [] as { estado: any }[] }));
    const v = Number(r.rows[0]?.estado?.equipes?.[teamId]?.verbaInicial);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  }

  // Dez/2026 (itens 11.2 e 11.3; turmas novas): memorando da diretoria e
  // carta do conselho (server/services/memorandoDiretoria.ts).
  app.get("/api/team/comunicados", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team) return res.json({ ativo: false, comunicados: [] });
      const md = await import("./services/memorandoDiretoria");
      const comunicados = await md.comunicadosDaEquipe(storage, team);
      const registros = await md.registrosDaEquipe(team.id);
      res.json({
        ativo: comunicados.length > 0,
        souLider: team.leaderId === req.session.userId,
        respostaMin: md.RESPOSTA_CONSELHO_MIN,
        comunicados: comunicados.map((c) => {
          const resp = registros.find((x) => x.comunicadoId === c.id && x.tipo === "resposta");
          return { ...c, aberto: registros.some((x) => x.comunicadoId === c.id && x.tipo === "aberto" && x.userId === req.session.userId), resposta: resp ? { texto: resp.texto, em: resp.createdAt } : null };
        }).reverse(),
      });
    } catch (error) {
      console.error("Erro ao montar comunicados da diretoria:", error);
      res.status(500).json({ error: "Erro ao carregar os comunicados" });
    }
  });

  app.post("/api/team/comunicados/:id/aberto", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team) return res.status(404).json({ error: "Você não está em uma equipe" });
      const md = await import("./services/memorandoDiretoria");
      const c = (await md.comunicadosDaEquipe(storage, team)).find((x) => x.id === req.params.id);
      if (!c) return res.status(404).json({ error: "Comunicado não encontrado" });
      // "Ver como equipe" (professor) não conta como abertura de aluno.
      if (team.memberIds?.includes(req.session.userId)) await md.registrarAbertura(team.id, c.id, req.session.userId);
      res.json({ ok: true });
    } catch (error) {
      console.error("Erro ao registrar abertura de comunicado:", error);
      res.status(500).json({ error: "Erro ao registrar a abertura" });
    }
  });

  app.post("/api/team/comunicados/:id/resposta", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team) return res.status(404).json({ error: "Você não está em uma equipe" });
      if (recusaSeNaoLider(team, req.session.userId, res)) return;
      const md = await import("./services/memorandoDiretoria");
      const c = (await md.comunicadosDaEquipe(storage, team)).find((x) => x.id === req.params.id);
      if (!c || !c.exigeResposta) return res.status(404).json({ error: "Carta do conselho não encontrada" });
      const texto = typeof req.body?.texto === "string" ? req.body.texto.trim() : "";
      if (texto.length < md.RESPOSTA_CONSELHO_MIN) return res.status(400).json({ error: `Escreva a resposta ao conselho com ao menos ${md.RESPOSTA_CONSELHO_MIN} caracteres.` });
      const ok = await md.registrarResposta(team.id, c.id, req.session.userId, texto);
      if (!ok) return res.status(409).json({ error: "A equipe já respondeu a esta carta." });
      res.json({ ok: true });
    } catch (error) {
      console.error("Erro ao registrar resposta ao conselho:", error);
      res.status(500).json({ error: "Erro ao registrar a resposta" });
    }
  });

  app.get("/api/professor/comunicados/:classId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") return res.status(403).json({ error: "Acesso negado - apenas professores" });
    const classData = await storage.getClass(req.params.classId);
    if (!classData || classData.professorId !== user.id) return res.status(403).json({ error: "Acesso negado - não é sua turma" });
    try {
      const md = await import("./services/memorandoDiretoria");
      const out = [];
      for (const t of await storage.getTeamsByClass(classData.id)) {
        const comunicados = await md.comunicadosDaEquipe(storage, t);
        if (comunicados.length === 0) continue;
        const registros = await md.registrosDaEquipe(t.id);
        const nomes = new Map<string, string>();
        for (const id of t.memberIds ?? []) { const u = await storage.getUser(id); if (u) nomes.set(id, u.name || u.email); }
        out.push({
          teamId: t.id,
          equipe: t.companyName || t.name,
          membros: (t.memberIds ?? []).length,
          intervencao: await md.situacaoDaIntervencao(storage, t),
          comunicados: comunicados.map((c) => {
            const resp = registros.find((x) => x.comunicadoId === c.id && x.tipo === "resposta");
            return {
              id: c.id, tipo: c.tipo, roundId: c.roundId, roundNumber: c.roundNumber, titulo: c.titulo,
              abriram: registros.filter((x) => x.comunicadoId === c.id && x.tipo === "aberto").map((x) => nomes.get(x.userId) ?? "Membro"),
              resposta: resp ? { texto: resp.texto, autor: nomes.get(resp.userId) ?? "Líder", em: resp.createdAt } : null,
              exigeResposta: c.exigeResposta,
            };
          }),
        });
      }
      res.json(out);
    } catch (error) {
      console.error("Erro ao listar comunicados da turma:", error);
      res.status(500).json({ error: "Erro ao listar comunicados" });
    }
  });

  app.get("/api/team/aporte", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoDoAporte(req.session.userId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro.status).json({ error: ctx.erro.msg });
      if (!ctx.ativo) return res.json({ ativo: false });
      const ap = await import("./services/aporteVerba");
      const aportes = await ap.aportesDaEquipe(ctx.team.id);
      const verbaIni = await verbaInicialDaEquipe(ctx.team.classId, ctx.team.id, ctx.team.initialBudget ?? 0);
      const rodada = ctx.round?.roundNumber ?? 0;
      res.json({
        ativo: true,
        rodadaValendo: ctx.rodadaValendo,
        roundId: ctx.round?.id ?? null,
        rodada,
        souLider: ctx.team.leaderId === req.session.userId,
        intervencao: await (await import("./services/memorandoDiretoria")).situacaoDaIntervencao(storage, ctx.team),
        teto: Math.round(verbaIni * ap.APORTE_TETO_PCT_VERBA_INICIAL),
        parcelas: ap.APORTE_PARCELAS,
        selicAA: ap.SELIC_META_AA,
        jurosSemanalPct: ap.JURO_SEMANAL * 100,
        justificativaMin: ap.APORTE_JUSTIFICATIVA_MIN,
        destinos: ap.DESTINOS_APORTE,
        emAberto: ap.temAporteEmAberto(aportes, rodada),
        aportes: aportes.map((a) => ({ ...a, ...(a.status === "aceito" ? { situacao: Array.from({ length: ap.APORTE_PARCELAS }, (_, k) => ({ rodada: a.roundNumber + k, ...ap.situacaoNoFechamento(a, a.roundNumber + k) })) } : {}) })),
      });
    } catch (error) {
      console.error("Erro ao consultar aporte:", error);
      res.status(500).json({ error: "Erro ao consultar aporte" });
    }
  });

  app.post("/api/team/aporte", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoDoAporte(req.session.userId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro.status).json({ error: ctx.erro.msg });
      if (!ctx.ativo) return res.status(403).json({ error: "O pedido de aporte não está disponível nesta turma." });
      if (recusaSeNaoLider(ctx.team, req.session.userId, res)) return;
      if (!ctx.rodadaValendo || !ctx.round) return res.status(409).json({ error: "O pedido de aporte só pode ser feito com uma rodada aberta." });
      {
        // Dez/2026 (carta do conselho): sob intervenção, não há aporte.
        const { situacaoDaIntervencao } = await import("./services/memorandoDiretoria");
        const interv = await situacaoDaIntervencao(storage, ctx.team);
        if (interv.ativa) return res.status(409).json({ error: `Intervenção do conselho nos gastos desde a carta da Rodada ${interv.desdeRodada}: o departamento de marketing não pode pedir aporte até a empresa fechar uma rodada com lucro líquido igual ou maior que zero.` });
      }
      const ap = await import("./services/aporteVerba");
      const { valor, destinos, justificativa } = req.body ?? {};
      const invalido = ap.validarPedido(valor, destinos, justificativa);
      if (invalido) return res.status(400).json({ error: invalido });
      const aportes = await ap.aportesDaEquipe(ctx.team.id);
      const verbaIni = await verbaInicialDaEquipe(ctx.team.classId, ctx.team.id, ctx.team.initialBudget ?? 0);
      const decisao = ap.decidirAporte({ valor, destinos, justificativa, verbaInicial: verbaIni, aportes, rodada: ctx.round.roundNumber, roundId: ctx.round.id });
      // Caixa da empresa no último resultado: negativo = a empresa precisa tomar empréstimo (juros).
      const ultimo = await storage.getPreviousRoundResult(ctx.team.id, ctx.round.id).catch(() => undefined);
      const financiado = Number((ultimo as any)?.caixa ?? 0) < 0;
      const aporte = await ap.registrarPedido({
        teamId: ctx.team.id, classId: ctx.team.classId, roundId: ctx.round.id, roundNumber: ctx.round.roundNumber,
        valorPedido: valor, valorOferecido: decisao.valorOferecido, destinos, justificativa,
        status: decisao.status, motivo: decisao.motivo, financiado: decisao.status === "proposto" && financiado,
      });
      res.json(aporte);
    } catch (error) {
      console.error("Erro ao registrar pedido de aporte:", error);
      res.status(500).json({ error: "Erro ao registrar pedido de aporte" });
    }
  });

  app.post("/api/team/aporte/:id/responder", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoDoAporte(req.session.userId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro.status).json({ error: ctx.erro.msg });
      if (!ctx.ativo) return res.status(403).json({ error: "O pedido de aporte não está disponível nesta turma." });
      if (recusaSeNaoLider(ctx.team, req.session.userId, res)) return;
      const ap = await import("./services/aporteVerba");
      const pendente = (await ap.aportesDaEquipe(ctx.team.id)).find((a) => a.id === req.params.id);
      if (!pendente || pendente.status !== "proposto") return res.status(409).json({ error: "Esta proposta já foi respondida." });
      if (!ctx.rodadaValendo || ctx.round?.id !== pendente.roundId) return res.status(409).json({ error: "A rodada do pedido já foi encerrada; a proposta expirou." });
      const aceitar = req.body?.aceitar === true;
      const aporte = await ap.responderProposta(req.params.id, ctx.team.id, aceitar);
      if (!aporte) return res.status(409).json({ error: "Esta proposta já foi respondida." });
      if (aceitar) {
        await storage.updateTeam(ctx.team.id, { budget: (ctx.team.budget ?? 0) + aporte.valorOferecido });
      }
      res.json(aporte);
    } catch (error) {
      console.error("Erro ao responder proposta de aporte:", error);
      res.status(500).json({ error: "Erro ao responder proposta de aporte" });
    }
  });

  app.get("/api/professor/aportes/:classId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") return res.status(403).json({ error: "Acesso negado - apenas professores" });
    const classData = await storage.getClass(req.params.classId);
    if (!classData) return res.status(404).json({ error: "Turma não encontrada" });
    if (classData.professorId !== user.id) return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    try {
      const ap = await import("./services/aporteVerba");
      const teams = await storage.getTeamsByClass(classData.id);
      const nome = new Map(teams.map((t) => [t.id, t.companyName ? `${t.name} (${t.companyName})` : t.name]));
      res.json((await ap.aportesDaTurma(classData.id)).map((a) => ({ ...a, equipe: nome.get(a.teamId) ?? a.teamId })));
    } catch (error) {
      console.error("Erro ao listar aportes:", error);
      res.status(500).json({ error: "Erro ao listar aportes" });
    }
  });

  app.get("/api/team/custos-da-decisao", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    try {
      res.json(await parametrosDeCustoDaEquipe(storage, team));
    } catch (error) {
      console.error("Erro ao calcular parâmetros de custo:", error);
      res.json({ ativo: false, receitaReferencia: 0, custoCobertura: {}, custoPorCanal: 0 });
    }
  });

  app.get("/api/team/current-round-status", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem acessar este recurso" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.json({
        teamId: null,
        roundNumber: null,
        hasSwot: false,
        hasPorter: false,
        hasBcg: false,
        hasPestel: false,
        hasSegmentation: false,
        hasMarketingMixDraft: false,
        isSubmitted: false,
        hasResults: false,
        progress: 0,
        nextAction: null,
        noTeam: true
      });
    }

    const currentRound = await storage.getCurrentRound(team.classId);
    if (!currentRound) {
      return res.status(404).json({ error: "Nenhuma rodada ativa encontrada" });
    }

    const [swotList, porterList, bcgList, pestelList, segmentationList, mixList, result, classData] = await Promise.all([
      storage.getSwotAnalysesByTeamAndRound(team.id, currentRound.id),
      storage.getPorterAnalysesByTeamAndRound(team.id, currentRound.id),
      storage.getBcgAnalyses(team.id, currentRound.id),
      storage.getPestelAnalysesByTeamAndRound(team.id, currentRound.id),
      storage.getMarketSegmentationsByTeamAndRound(team.id, currentRound.id),
      storage.getMarketingMixesByTeamAndRound(team.id, currentRound.id),
      storage.getResult(team.id, currentRound.id),
      storage.getClass(team.classId)
    ]);

    // Bug corrigido (2026-09): antes, o card "Roteiro da Rodada" do
    // Dashboard marcava cada ferramenta como concluída só por existir uma
    // linha salva (mesmo vazia/placeholder) — igual ao que a auditoria do
    // professor encontrou ao revisar a Segmentação de Mercado, só que
    // aqui valia para as 5 ferramentas. Agora reusa a mesma validação de
    // conteúdo (isXComplete) já usada no cálculo de Alinhamento
    // Estratégico, então o checklist só marca "concluído" quando a equipe
    // de fato preencheu a análise. Isso é só a exibição do checklist —
    // não muda a regra de envio da decisão (ainda exige apenas que a
    // linha exista, ver isSegmentationComplete abaixo para a exceção
    // já existente da Segmentação).
    const hasSwot = swotList.some(isSwotComplete);
    const hasPorter = porterList.some(isPorterComplete);
    const hasBcg = bcgList.some(isBcgComplete);
    const hasPestel = pestelList.some(isPestelComplete);
    const { produtosComSegmentacaoObrigatoria } = await import("./services/segmentacaoObrigatoria");
    const produtosSegChecklist = await produtosComSegmentacaoObrigatoria(storage, classData, currentRound, team.id);
    const hasSegmentation = isSegmentationComplete(segmentationList, classData?.businessType, produtosSegChecklist);
    const hasMarketingMixDraft = mixList.length > 0;
    const isSubmitted = mixList.some(m => m.submittedAt !== null);
    const hasResults = result !== undefined;

    // Percurso obrigatório da rodada (out/2026 — services/teamJourney.ts):
    // a ordem e o progresso do Roteiro seguem as etapas do menu.
    const { computeJourney } = await import("./services/teamJourney");
    const journey = await computeJourney(storage, team, currentRound, isSegmentationComplete);
    const stepDone = (key: string) => journey.steps.find((s) => s.key === key)?.done ?? false;
    const feedbackRequired = journey.steps.find((s) => s.key === "feedback")?.required ?? false;

    const progressItems = [
      ...(feedbackRequired ? [stepDone("feedback")] : []),
      stepDone("mercado"),
      hasSwot, hasPorter, hasBcg, hasPestel, hasSegmentation,
      stepDone("identidade"),
      hasMarketingMixDraft,
      isSubmitted,
      hasResults,
    ];
    const progress = Math.round((progressItems.filter(Boolean).length / progressItems.length) * 100);

    type NextActionKey = "feedback" | "mercado" | "swot" | "porter" | "bcg" | "pestel" | "segmentation" | "identidade" | "mix" | "submit" | "results";
    interface NextAction {
      key: NextActionKey;
      title: string;
      description: string;
      href: string;
    }

    let nextAction: NextAction;
    if (feedbackRequired && !stepDone("feedback")) {
      nextAction = { key: "feedback", title: "Relatório gerencial", description: "Leia o relatório gerencial da rodada anterior e confirme em \"Li e entendi\".", href: "/feedback" };
    } else if (!stepDone("mercado")) {
      nextAction = { key: "mercado", title: "Mercado do mês", description: "Leia o Simula+ News e a Análise de Mercado e confirme em \"Li e entendi\".", href: "/mercado" };
    } else if (!hasSwot) {
      nextAction = { key: "swot", title: "Análise SWOT", description: "Identifique forças, fraquezas, oportunidades e ameaças.", href: "/estrategia" };
    } else if (!hasPorter) {
      nextAction = { key: "porter", title: "Forças de Porter", description: "Analise as 5 forças competitivas do mercado.", href: "/estrategia" };
    } else if (!hasBcg) {
      nextAction = { key: "bcg", title: "Matriz BCG", description: "Classifique seus produtos no portfólio.", href: "/estrategia" };
    } else if (!hasPestel) {
      nextAction = { key: "pestel", title: "Análise PESTEL", description: "Avalie fatores externos que impactam o negócio.", href: "/estrategia" };
    } else if (!hasSegmentation) {
      nextAction = { key: "segmentation", title: "Segmentação de Mercado", description: "Defina os segmentos de clientes que sua empresa vai atender.", href: "/estrategia" };
    } else if (!stepDone("identidade")) {
      nextAction = { key: "identidade", title: "Identidade da Empresa", description: "Defina o nome e o slogan da empresa.", href: "/empresa" };
    } else if (!hasMarketingMixDraft) {
      nextAction = { key: "mix", title: "Decisões 4Ps", description: "Defina produto, preço, praça e promoção.", href: "/decisoes" };
    } else if (!isSubmitted) {
      nextAction = { key: "submit", title: "Submeter Rodada", description: "Envie suas decisões para processamento.", href: "/decisoes" };
    } else {
      nextAction = { key: "results", title: "Ver Resultados", description: "Confira o desempenho da sua equipe.", href: "/analises" };
    }

    res.json({
      teamId: team.id,
      roundNumber: currentRound.roundNumber,
      hasSwot,
      hasPorter,
      hasBcg,
      hasPestel,
      hasSegmentation,
      hasMarketingMixDraft,
      isSubmitted,
      hasResults,
      progress,
      nextAction,
      journey,
      // Prazo de fechamento da rodada (meia-noite de Brasília), usado pelo
      // front-end para exibir um contador visível de tempo restante.
      scheduledEndAt: currentRound.scheduledEndAt ?? null,
      // Rodada de teste (out/2026): o painel do aluno mostra um aviso fixo.
      isPractice: currentRound.isPractice === true
    });
  });

  // Fechamento anual (services/annualReview.ts): relatório do ano, perguntas
  // reflexivas e respostas da equipe. Acesso: membros da equipe e o
  // professor da turma.
  async function canAccessTeam(userId: string, teamId: string) {
    const user = await storage.getUser(userId);
    const team = await storage.getTeam(teamId);
    if (!user || !team) return { ok: false as const, status: 404 };
    if (user.role === "equipe") {
      const mine = await storage.getTeamByUser(userId);
      return mine?.id === team.id ? { ok: true as const, user, team } : { ok: false as const, status: 403 };
    }
    const classData = await storage.getClass(team.classId);
    return classData?.professorId === user.id ? { ok: true as const, user, team } : { ok: false as const, status: 403 };
  }

  app.get("/api/annual-review/team/:teamId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const access = await canAccessTeam(req.session.userId, req.params.teamId);
    if (!access.ok) {
      return res.status(access.status).json({ error: "Acesso negado" });
    }
    const { buildTeamReviews } = await import("./services/annualReview");
    res.json(await buildTeamReviews(storage, access.team));
  });

  app.put("/api/annual-review/team/:teamId/:year", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const access = await canAccessTeam(req.session.userId, req.params.teamId);
    if (!access.ok || access.user.role !== "equipe") {
      return res.status(403).json({ error: "Só a equipe pode responder a própria reflexão" });
    }
    const year = Number(req.params.year);
    const { buildTeamReviews, saveReflection } = await import("./services/annualReview");
    const reviews = await buildTeamReviews(storage, access.team);
    if (!reviews.some((r) => r.year === year)) {
      return res.status(400).json({ error: "Este ano ainda não foi encerrado" });
    }
    const answers = req.body?.answers && typeof req.body.answers === "object" ? req.body.answers : {};
    const submit = req.body?.submit === true;
    if (submit) {
      const review = reviews.find((r) => r.year === year)!;
      const faltando = review.questions.filter((q) => !String(answers[q.id] ?? "").trim());
      if (faltando.length > 0) {
        return res.status(400).json({ error: "Responda todas as perguntas antes de enviar." });
      }
    }
    const result = await saveReflection({ teamId: access.team.id, classId: access.team.classId, year, answers, submit, userId: access.user.id });
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.json(await buildTeamReviews(storage, access.team));
  });

  app.get("/api/annual-review/class/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    const classData = await storage.getClass(req.params.classId);
    if (!user || user.role !== "professor" || !classData || classData.professorId !== user.id) {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { buildTeamReviews } = await import("./services/annualReview");
    const teams = await storage.getTeamsByClass(req.params.classId);
    const out = [];
    for (const team of teams) {
      out.push({ teamId: team.id, teamName: team.name, companyName: team.companyName, reviews: await buildTeamReviews(storage, team) });
    }
    res.json(out);
  });

  // Conjuntura Brasil (services/conjuntura.ts): fatos econômicos e políticos
  // atuais + indicadores oficiais do Banco Central. Leitura: professor da
  // turma e alunos da turma. Edição: professor da turma.
  async function podeVerTurma(userId: string, classId: string) {
    const user = await storage.getUser(userId);
    const classData = await storage.getClass(classId);
    if (!user || !classData) return { ok: false as const, status: 404, user: null };
    if (user.role === "equipe") {
      const team = await storage.getTeamByUser(userId);
      return team?.classId === classId ? { ok: true as const, user, classData } : { ok: false as const, status: 403, user };
    }
    const dono = classData.professorId === user.id || !!(user as any).isAdmin;
    return dono ? { ok: true as const, user, classData } : { ok: false as const, status: 403, user };
  }

  async function respostaConjuntura(classId: string | null) {
    const { getConjunturaDaTurma, getIndicadoresAtuais } = await import("./services/conjuntura");
    const { lerMetaIndicadores } = await import("./services/economic");
    const [conjuntura, indicadores] = await Promise.all([getConjunturaDaTurma(classId), getIndicadoresAtuais().catch(() => undefined)]);
    return { ...conjuntura, indicadores: indicadores ? { ...indicadores, meta: lerMetaIndicadores(indicadores.source) } : null };
  }

  app.get("/api/conjuntura/minha", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    res.json(await respostaConjuntura(team?.classId ?? null));
  });

  app.get("/api/conjuntura/class/:classId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const acesso = await podeVerTurma(req.session.userId, req.params.classId);
    if (!acesso.ok) return res.status(acesso.status).json({ error: "Acesso negado" });
    res.json(await respostaConjuntura(req.params.classId));
  });

  app.put("/api/conjuntura/class/:classId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const acesso = await podeVerTurma(req.session.userId, req.params.classId);
    if (!acesso.ok || acesso.user?.role === "equipe") return res.status(403).json({ error: "Acesso negado" });
    const texto = req.body?.texto;
    if (texto !== null && typeof texto !== "string") return res.status(400).json({ error: "Texto inválido" });
    const { salvarConjunturaDaTurma } = await import("./services/conjuntura");
    await salvarConjunturaDaTurma(req.params.classId, texto, req.session.userId);
    res.json(await respostaConjuntura(req.params.classId));
  });

  // Botão "Li e entendi" das etapas de leitura do percurso da rodada
  // (services/teamJourney.ts). Qualquer membro da equipe pode confirmar;
  // a confirmação vale para a equipe toda. Respeita a ordem das etapas.
  // Pendência 15: a página do Simula+ News registra que todas as matérias da
  // edição da rodada ativa foram abertas por um membro da equipe.
  app.post("/api/team/news-lido", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.status(404).json({ error: "Você não está em uma equipe" });
    const round = await storage.getCurrentRound(team.classId);
    if (!round || round.id !== String(req.body?.roundId ?? "")) return res.status(400).json({ error: "Rodada não está ativa" });
    const { saveAck } = await import("./services/teamJourney");
    await saveAck(team.id, round.id, "news", req.session.userId);
    await storage.logRoundAccess(round.id, team.classId, req.session.userId, "equipe", "news_lido");
    res.json({ ok: true });
  });

  app.post("/api/team/journey/ack", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem confirmar etapas" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    const step = req.body?.step;
    if (step !== "feedback" && step !== "mercado") {
      return res.status(400).json({ error: "Etapa inválida" });
    }
    const round = await storage.getCurrentRound(team.classId);
    if (!round) {
      return res.status(400).json({ error: "Nenhuma rodada ativa" });
    }
    const { computeJourney, saveAck } = await import("./services/teamJourney");
    const before = await computeJourney(storage, team, round, isSegmentationComplete);
    const target = before.steps.find((s) => s.key === step);
    if (target?.locked) {
      return res.status(400).json({ error: "Conclua a etapa anterior antes desta." });
    }
    if (target?.note) {
      return res.status(400).json({ error: target.note });
    }
    if (target?.verificacao) {
      return res.status(400).json({ error: "Nesta turma, a etapa é concluída respondendo às perguntas sobre o relatório gerencial." });
    }
    // Pendência 15: leitura obrigatória de todas as matérias do Simula+ News.
    if (target?.noticiasPendentes) {
      return res.status(400).json({ error: "Abra todas as matérias da edição do Simula+ News antes de confirmar esta etapa." });
    }
    await saveAck(team.id, round.id, step, user.id);
    const journey = await computeJourney(storage, team, round, isSegmentationComplete);
    res.json({ journey });
  });

  // Dez/2026 (item 11.4): verificação de leitura do relatório gerencial
  // (services/verificacaoLeitura.ts), só nas turmas novas. Cada aluno
  // responde por si; a etapa 1 da equipe é concluída quando um membro acerta
  // todas as perguntas.
  const contextoVerificacao = async (userId: string) => {
    const team = await storage.getTeamByUser(userId);
    if (!team) return { erro: { status: 404, msg: "Você não está em uma equipe" } } as const;
    const classData = await storage.getClass(team.classId);
    const round = await storage.getCurrentRound(team.classId);
    const vl = await import("./services/verificacaoLeitura");
    const relRound = await vl.relatorioDaVerificacao(storage, classData, team, round);
    return { team, classData: classData!, round, relRound, vl } as const;
  };

  app.get("/api/team/verificacao-leitura", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoVerificacao(req.session.userId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro.status).json({ error: ctx.erro.msg });
      const { team, classData, round, relRound, vl } = ctx as any;
      if (!relRound || !round) return res.json({ ativo: false });
      const userId = req.session.userId;
      const tentativas = await vl.tentativasDoAluno(userId, relRound.id);
      const aprovado = tentativas.some((t: any) => t.aprovado);
      const base = { ativo: true, rodadaRelatorio: relRound.roundNumber, tentativas: tentativas.length, aprovado, ultima: tentativas[tentativas.length - 1] ?? null };
      if (aprovado) return res.json(base);
      const { montarRelatorioGerencial } = await import("./services/relatorioGerencial");
      const dados = await montarRelatorioGerencial(storage, classData, team, relRound);
      const tentativa = tentativas.length + 1;
      res.json({ ...base, tentativa, perguntas: vl.semGabarito(vl.perguntasDaTentativa(dados, userId, relRound.id, tentativa)) });
    } catch (error) {
      console.error("Erro ao montar a verificação de leitura:", error);
      res.status(500).json({ error: "Não foi possível montar as perguntas sobre o relatório." });
    }
  });

  app.post("/api/team/verificacao-leitura", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoVerificacao(req.session.userId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro.status).json({ error: ctx.erro.msg });
      const { team, classData, round, relRound, vl } = ctx as any;
      if (!relRound || !round) return res.status(400).json({ error: "Não há relatório para conferir nesta rodada." });
      const userId = req.session.userId;
      if (!team.memberIds?.includes(userId)) return res.status(403).json({ error: "Só os membros da equipe respondem às perguntas." });
      const tentativas = await vl.tentativasDoAluno(userId, relRound.id);
      if (tentativas.some((t: any) => t.aprovado)) return res.status(409).json({ error: "Você já acertou as perguntas deste relatório." });
      const tentativa = tentativas.length + 1;
      if (Number(req.body?.tentativa) !== tentativa) return res.status(409).json({ error: "As perguntas mudaram. Recarregue a página e responda de novo." });
      const respostas: Record<string, number> = {};
      for (const [k, v] of Object.entries(req.body?.respostas ?? {})) if (Number.isInteger(v)) respostas[k] = v as number;
      const { montarRelatorioGerencial } = await import("./services/relatorioGerencial");
      const dados = await montarRelatorioGerencial(storage, classData, team, relRound);
      const lista = vl.perguntasDaTentativa(dados, userId, relRound.id, tentativa);
      const { acertos, erradas } = vl.corrigir(lista, respostas);
      const aprovado = erradas.length === 0;
      const ok = await vl.gravarTentativa({ teamId: team.id, roundId: round.id, relatorioRoundId: relRound.id, userId, tentativa, acertos, total: lista.length, aprovado });
      if (!ok) return res.status(409).json({ error: "Esta tentativa já foi registrada. Recarregue a página." });
      if (aprovado) {
        const { saveAck } = await import("./services/teamJourney");
        await saveAck(team.id, round.id, "feedback", userId);
      }
      res.json({ aprovado, acertos, total: lista.length, erradas });
    } catch (error) {
      console.error("Erro ao corrigir a verificação de leitura:", error);
      res.status(500).json({ error: "Não foi possível registrar as respostas." });
    }
  });

  const professorDaTurma = async (req: any, res: any) => {
    if (!req.session.userId) { res.status(401).json({ error: "Não autenticado" }); return null; }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") { res.status(403).json({ error: "Acesso negado - apenas professores" }); return null; }
    const classData = await storage.getClass(req.params.classId);
    if (!classData || classData.professorId !== user.id) { res.status(403).json({ error: "Acesso negado - não é sua turma" }); return null; }
    return { user, classData };
  };

  // Dez/2026 (pedido do professor em 13/12): o que cada aluno fez em cada
  // rodada, com X, data e horário; PDF por rodada quando o professor pedir.
  app.get("/api/professor/registro-atividades/:classId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const { registroDaTurma } = await import("./services/registroAtividades");
      res.json(await registroDaTurma(storage, ok.classData));
    } catch (error) {
      console.error("Erro ao montar o registro de atividades:", error);
      res.status(500).json({ error: "Não foi possível montar o registro de atividades." });
    }
  });

  app.get("/api/professor/registro-atividades/:classId/:rodada/pdf", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const { registroDaTurma, gerarRegistroPDF } = await import("./services/registroAtividades");
      const registro = (await registroDaTurma(storage, ok.classData)).find((r) => String(r.rodada) === req.params.rodada);
      if (!registro) return res.status(404).json({ error: "Rodada não encontrada" });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="Registro_de_atividades_R${registro.rodada}.pdf"`);
      gerarRegistroPDF({ turma: ok.classData.name, professor: ok.user.name || "Professor", registro }).pipe(res);
    } catch (error) {
      console.error("Erro ao gerar o PDF do registro de atividades:", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar o PDF." });
    }
  });

  // Dez/2026 (pendência 24): termos de compromisso da turma, na área do professor.
  app.get("/api/professor/termos-compromisso/:classId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const tc = await import("./services/termoCompromisso");
      const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
      if (!turmaComRegrasDez2026(ok.classData)) return res.json({ ativo: false, alunos: [] });
      const termos = await tc.termosDaTurma(ok.classData.id);
      const ids = new Set<string>();
      for (const t of await storage.getTeamsByClass(ok.classData.id)) for (const id of t.memberIds ?? []) ids.add(id);
      const { pool: pg } = await import("./pg-storage");
      for (const r of (await pg.query(`SELECT student_id FROM class_students WHERE class_id = $1`, [ok.classData.id])).rows) ids.add(r.student_id);
      for (const t of termos) ids.add(t.userId);
      const alunos = [];
      for (const id of Array.from(ids)) {
        const u = await storage.getUser(id);
        if (!u || u.role !== "equipe") continue;
        const t = termos.find((x) => x.userId === id);
        alunos.push({ userId: id, cadastro: u.name || u.email, nome: t?.nome ?? null, aceitoEm: t?.aceitoEm ?? null });
      }
      alunos.sort((a, b) => a.cadastro.localeCompare(b.cadastro, "pt-BR"));
      res.json({ ativo: true, alunos });
    } catch (error) {
      console.error("Erro ao listar os termos de compromisso:", error);
      res.status(500).json({ error: "Erro ao listar os termos" });
    }
  });

  // Pendência 28 (professor, 10/12/2026): prova de recuperação da etapa (DOCX)
  // e gabarito (PDF), com os dados da equipe. ?arquivo=prova | gabarito
  // Pendência 22: e-mails de atenção da última rodada encerrada. Só saem com
  // a aprovação do professor (um clique por equipe).
  app.get("/api/professor/emails-atencao/:classId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const { filaDeAtencao } = await import("./services/emailsDeAtencao");
      res.json(await filaDeAtencao(storage, ok.classData));
    } catch (e) {
      console.error("[emails-atencao]", e);
      res.status(500).json({ error: "Não foi possível montar os e-mails de atenção." });
    }
  });

  app.post("/api/professor/emails-atencao/:classId/:teamId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    const acao = req.body?.acao;
    if (acao !== "enviar" && acao !== "descartar") return res.status(400).json({ error: "Ação inválida" });
    try {
      const ea = await import("./services/emailsDeAtencao");
      const fila = await ea.filaDeAtencao(storage, ok.classData);
      const item = fila.emails.find((e) => e.teamId === req.params.teamId);
      if (!fila.roundId || !item || fila.roundId !== req.body?.roundId) {
        return res.status(409).json({ error: "A lista mudou. Atualize a página." });
      }
      const assunto = String(req.body?.assunto ?? "").trim();
      const mensagem = String(req.body?.mensagem ?? "").trim();
      if (acao === "enviar" && (!assunto || !mensagem)) return res.status(400).json({ error: "Assunto e mensagem são obrigatórios" });
      const { DOMINIO_DEMO } = await import("./services/turmaDemonstracao");
      const emails: string[] = [];
      if (acao === "enviar") {
        const team = await storage.getTeam(item.teamId);
        for (const id of team?.memberIds ?? []) {
          const u = await storage.getUser(id);
          if (u?.email && !u.email.toLowerCase().endsWith(DOMINIO_DEMO)) emails.push(u.email);
        }
        if (emails.length === 0) return res.status(400).json({ error: "Nenhum e-mail válido na equipe (alunos fictícios não recebem e-mail)." });
      }
      if (!(await ea.reservar(fila.roundId, item.teamId, acao === "enviar" ? "enviado" : "descartado"))) {
        return res.status(409).json({ error: "Este e-mail já foi enviado ou descartado." });
      }
      if (acao === "enviar") {
        const semHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        let r: { success: boolean; error?: string };
        try {
          r = await sendTeamEmail(emails, ok.user.email, assunto.replace(/[<>\r\n]/g, " "), semHtml(mensagem), semHtml(item.equipe), semHtml(ok.classData.name));
        } catch (e: any) {
          r = { success: false, error: e?.message };
        }
        if (!r.success) {
          await ea.liberar(fila.roundId, item.teamId);
          return res.status(502).json({ error: `O e-mail não foi enviado: ${r.error ?? "falha no serviço de e-mail"}` });
        }
      }
      res.json({ ok: true });
    } catch (e) {
      console.error("[emails-atencao]", e);
      res.status(500).json({ error: "Não foi possível concluir a ação." });
    }
  });

  // Pendência 20: nota de cada rodada encerrada, para o painel do aluno. Mesma
  // conta do relatório gerencial. Só turmas novas.
  app.get("/api/team/notas-por-rodada", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    const classData = team ? await storage.getClass(team.classId) : undefined;
    const { turmaComFuncoesNaEquipe } = await import("@shared/regrasTurma");
    if (!team || !classData || !turmaComFuncoesNaEquipe(classData)) return res.json({ ativo: false, notas: [] });
    try {
      const { notasPorRodada } = await import("./services/relatorioGerencial");
      res.json({ ativo: true, notas: await notasPorRodada(storage, classData, team) });
    } catch (e) {
      console.error("[notas-por-rodada]", e);
      res.status(500).json({ error: "Não foi possível carregar as notas." });
    }
  });

  // Pendência 12: avaliação da aprendizagem (0 a 10) sugerida por equipe e
  // por aluno; o professor pode fixar outra nota para a equipe.
  app.get("/api/professor/avaliacao/:classId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const { avaliarTurma } = await import("./services/avaliacaoAprendizagem");
      res.json(await avaliarTurma(storage, ok.classData));
    } catch (e: any) {
      console.error("[avaliacao]", e);
      res.status(500).json({ error: "Não foi possível calcular a avaliação." });
    }
  });

  app.post("/api/professor/avaliacao/:classId/:teamId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    const team = await storage.getTeam(req.params.teamId);
    if (!team || team.classId !== ok.classData.id) return res.status(404).json({ error: "Equipe não encontrada nesta turma" });
    const bruto = req.body?.nota;
    let nota: number | null = null;
    if (bruto !== null && bruto !== undefined && bruto !== "") {
      nota = Number(String(bruto).replace(",", "."));
      if (!Number.isFinite(nota) || nota < 0 || nota > 10) return res.status(400).json({ error: "A nota deve estar entre 0 e 10." });
      nota = Math.round(nota * 10) / 10;
    }
    const { fixarNota } = await import("./services/avaliacaoAprendizagem");
    await fixarNota(ok.classData.id, team.id, nota, ok.user.id);
    res.json({ ok: true, nota });
  });

  app.get("/api/professor/prova-recuperacao/:classId/:teamId/:etapa", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const etapa = req.params.etapa === "2" ? 2 : req.params.etapa === "1" ? 1 : null;
      if (!etapa) return res.status(400).json({ error: "Etapa inválida (1 ou 2)." });
      const team = await storage.getTeam(req.params.teamId);
      if (!team || team.classId !== ok.classData.id) return res.status(404).json({ error: "Equipe não encontrada nesta turma." });
      const pr = await import("./services/provaRecuperacao");
      const prova = await pr.montarProva(storage, ok.classData, team, etapa);
      if ("erro" in prova) return res.status(400).json({ error: prova.erro });
      const nomeArq = `${prova.empresa}_Etapa_${etapa}`.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "_");
      if (req.query.arquivo === "gabarito") {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Gabarito_recuperacao_${nomeArq}.pdf"`);
        pr.gerarGabaritoPDF(prova).pipe(res);
      } else {
        const buf = await pr.gerarProvaDOCX(prova);
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        res.setHeader("Content-Disposition", `attachment; filename="Prova_recuperacao_${nomeArq}.docx"`);
        res.send(buf);
      }
    } catch (error) {
      console.error("Erro ao gerar a prova de recuperação:", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar a prova." });
    }
  });

  app.get("/api/professor/termo-compromisso/:classId/:userId", async (req, res) => {
    const ok = await professorDaTurma(req, res);
    if (!ok) return;
    try {
      const tc = await import("./services/termoCompromisso");
      const termo = await tc.termoDoAluno(req.params.userId, ok.classData.id);
      if (!termo) return res.status(404).json({ error: "Este aluno ainda não aceitou o termo." });
      const { gerarTermoCompromissoPDF } = await import("./services/termoCompromissoPDF");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="Termo_compromisso_${termo.nome.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "_")}.pdf"`);
      gerarTermoCompromissoPDF(termo, tc.termoIntegro(termo)).pipe(res);
    } catch (error) {
      console.error("Erro ao gerar o PDF do termo (professor):", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar o PDF." });
    }
  });

  // Correção da identidade de uma equipe pelo professor da turma (a equipe
  // não pode mais alterá-la depois de criada). clearLogo libera um novo
  // envio de logomarca pela equipe.
  app.patch("/api/professor/teams/:teamId/identity", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const team = await storage.getTeam(req.params.teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    const classData = await storage.getClass(team.classId);
    if (!classData || classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para alterar esta equipe" });
    }
    const companyName = typeof req.body?.companyName === "string" ? req.body.companyName.trim().slice(0, 100) : undefined;
    const slogan = typeof req.body?.slogan === "string" ? req.body.slogan.trim().slice(0, 200) : undefined;
    const updates: Record<string, any> = {};
    if (companyName !== undefined) updates.companyName = companyName || null;
    if (slogan !== undefined) updates.slogan = slogan || null;
    if (req.body?.clearLogo === true) updates.logoUrl = null;
    const updatedTeam = await storage.updateTeam(team.id, updates);
    res.json(updatedTeam);
  });

  app.patch("/api/team/identity", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem atualizar identidade da empresa" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    if (recusaSeNaoLider(team, req.session.userId!, res)) return;
    
    const { companyName, slogan } = req.body;
    if (!companyName || !slogan) {
      return res.status(400).json({ error: "Nome da empresa e slogan são obrigatórios" });
    }

    // Regra do professor (out/2026): depois de criada, a identidade da
    // empresa não pode ser alterada pela equipe — só pelo professor
    // (PATCH /api/professor/teams/:teamId/identity).
    if (team.companyName?.trim() && team.slogan?.trim()) {
      return res.status(403).json({ error: "A identidade da empresa já foi definida e não pode ser alterada. Em caso de erro, fale com o professor." });
    }
    
    const updatedTeam = await storage.updateTeam(team.id, {
      companyName,
      slogan,
    });
    
    res.json(updatedTeam);
  });

  app.post("/api/team/logo", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem atualizar logo" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    if (recusaSeNaoLider(team, req.session.userId!, res)) return;
    
    const { logoUrl } = req.body;
    if (!logoUrl) {
      return res.status(400).json({ error: "URL do logo é obrigatória" });
    }

    // Dez/2026 (professor em 09/12): nas turmas novas a logomarca pode ser trocada.
    if (team.logoUrl) {
      const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
      if (!turmaComRegrasDez2026(await storage.getClass(team.classId))) {
        return res.status(403).json({ error: "A logomarca já foi definida e não pode ser trocada. Em caso de erro, fale com o professor." });
      }
    }

    const updatedTeam = await storage.updateTeam(team.id, {
      logoUrl,
    });
    
    res.json(updatedTeam);
  });

  app.post("/api/team/logo/upload", (req, res) => {
    uploadLogo.single('logo')(req, res, async (err) => {
      try {
        // Trata erros do multer (validação de arquivo)
        if (err) {
          if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
              return res.status(400).json({ error: "Arquivo muito grande. O tamanho máximo é 2MB." });
            }
            return res.status(400).json({ error: `Erro no upload: ${err.message}` });
          }
          return res.status(400).json({ error: err.message });
        }

        if (!req.session.userId) {
          return res.status(401).json({ error: "Não autenticado" });
        }

        const user = await storage.getUser(req.session.userId);
        if (!user || user.role !== "equipe") {
          return res.status(403).json({ error: "Apenas alunos podem fazer upload de logo" });
        }

        const team = await storage.getTeamByUser(req.session.userId);
        if (!team) {
          return res.status(404).json({ error: "Você não está em uma equipe" });
        }
        if (recusaSeNaoLider(team, req.session.userId!, res)) return;

        if (!req.file) {
          return res.status(400).json({ error: "Nenhum arquivo foi enviado" });
        }

        // Dez/2026 (professor em 09/12): nas turmas novas a logomarca pode ser
        // trocada; o nome da empresa continua travado depois de definido.
        if (team.logoUrl) {
          const { turmaComRegrasDez2026 } = await import("@shared/regrasTurma");
          if (!turmaComRegrasDez2026(await storage.getClass(team.classId))) {
            return res.status(403).json({ error: "A logomarca já foi definida e não pode ser trocada. Em caso de erro, fale com o professor." });
          }
        }

        // Converte a imagem para base64 e guarda direto no banco (ver comentário
        // acima, na configuração do multer, sobre por que não salva mais em disco).
        const logoUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

        // Atualiza o banco de dados
        const updatedTeam = await storage.updateTeam(team.id, { logoUrl });

        res.json(updatedTeam);
      } catch (error: any) {
        console.error('Erro no upload:', error);
        res.status(500).json({ error: "Erro ao fazer upload do logo" });
      }
    });
  });

  app.patch("/api/team/market", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem configurar o mercado" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    
    const { productCategory, targetAudienceClass, targetAudienceAge, targetAudienceProfile } = req.body;
    
    const updatedTeam = await storage.updateTeam(team.id, {
      productCategory,
      targetAudienceClass,
      targetAudienceAge,
      targetAudienceProfile,
    });
    
    res.json(updatedTeam);
  });

  app.patch("/api/team/leader", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Apenas alunos podem definir o líder" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    
    try {
      const { leaderId } = updateTeamLeaderSchema.parse(req.body);
      
      if (!team.memberIds.includes(leaderId)) {
        return res.status(400).json({ error: "O líder deve ser um membro da equipe" });
      }
      
      const updatedTeam = await storage.updateTeamLeader(team.id, leaderId);
      res.json(updatedTeam);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          error: "Dados inválidos", 
          details: error.errors 
        });
      }
      throw error;
    }
  });

  app.get("/api/team/members", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Você não está em uma equipe" });
    }
    
    const members = await Promise.all(
      team.memberIds.map(async (memberId) => {
        const user = await storage.getUser(memberId);
        if (!user) return null;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      })
    );
    
    res.json(members.filter(Boolean));
  });

  app.get("/api/market/sectors", async (req, res) => {
    res.json(marketSectors.map((s) => ({ ...s, disponivel: !SETORES_FORA_DE_OFERTA.has(s.id) })));
  });

  app.get("/api/market/sectors/:id", async (req, res) => {
    const sector = marketSectors.find(s => s.id === req.params.id);
    if (!sector) {
      return res.status(404).json({ error: "Setor não encontrado" });
    }
    res.json(sector);
  });

  app.get("/api/market/audiences", async (req, res) => {
    res.json(targetAudiences);
  });

  app.get("/api/market/business-types", async (req, res) => {
    res.json(businessTypes);
  });

  app.get("/api/market/competition-levels", async (req, res) => {
    res.json(competitionLevels);
  });

  app.patch("/api/classes/:id", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classId = req.params.id;
    const classData = await storage.getClass(classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para editar esta turma" });
    }
    
    try {
      if (typeof req.body?.sector === "string" && req.body.sector !== classData.sector && SETORES_FORA_DE_OFERTA.has(req.body.sector)) {
        return res.status(400).json({ error: "Este setor não está disponível para turmas novas." });
      }
      const { maxRounds } = req.body;
      if (maxRounds !== undefined) {
        // Out/2026 (Grupo F): até 52 rodadas (um ano letivo de rodadas semanais).
        if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 52) {
          return res.status(400).json({ error: "O total de rodadas deve ser um número inteiro entre 1 e 52" });
        }
        if (maxRounds < classData.currentRound) {
          return res.status(400).json({ error: `maxRounds não pode ser menor que a rodada atual (${classData.currentRound})` });
        }
      }
      
      const updateData: any = {};
      if (maxRounds !== undefined) updateData.maxRounds = maxRounds;
      
      const updated = await storage.updateClass(classId, updateData);
      res.json(updated);
    } catch (error) {
      console.error("Erro ao atualizar turma:", error);
      res.status(400).json({ error: "Erro ao atualizar turma" });
    }
  });

  app.patch("/api/classes/:id/market", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    const classId = req.params.id;
    const classData = await storage.getClass(classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para editar esta turma" });
    }
    
    try {
      const data = updateClassMarketSchema.parse(req.body);
      const updated = await storage.updateClass(classId, data);
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          error: "Dados inválidos",
          details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        });
      }
      res.status(400).json({ error: "Erro ao atualizar configurações de mercado" });
    }
  });

  app.get("/api/rounds/active/current", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      // Return a structured response even when no team exists
      return res.json({
        round: null,
        decisionsAllowed: false,
        reason: "no_team",
        message: "Você ainda não está em uma equipe. Entre em contato com seu professor."
      });
    }
    
    const activeRound = await storage.getCurrentRound(team.classId);
    
    if (!activeRound) {
      // No active round - check if there are any rounds at all
      const allRounds = await storage.getRoundsByClass(team.classId);
      const hasCompletedRounds = allRounds.some(r => r.status === "completed");
      const hasLockedRounds = allRounds.some(r => r.status === "locked");
      
      return res.json({
        round: null,
        decisionsAllowed: false,
        reason: "no_active_round",
        message: hasCompletedRounds 
          ? "Nenhuma rodada ativa no momento. Aguarde o professor iniciar a próxima rodada."
          : hasLockedRounds
            ? "A próxima rodada ainda não foi iniciada. Aguarde o professor ativar a rodada."
            : "Nenhuma rodada configurada para esta turma. Aguarde o professor configurar as rodadas."
      });
    }
    
    // Round is active - decisions are allowed
    // Clean canonical shape without legacy top-level fields
    res.json({
      round: activeRound,
      decisionsAllowed: true,
      reason: "round_active",
      message: `Rodada ${activeRound.roundNumber} está ativa. Você pode tomar suas decisões.`
    });
  });

  app.get("/api/event-templates", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado. Apenas professores podem acessar templates de eventos." });
    }
    
    try {
      const { eventGenerator } = await import("./services/eventGenerator");
      const typeParam = req.query.type as string | undefined;
      
      if (typeParam) {
        if (!["economico", "tecnologico", "social", "competitivo", "regulatorio"].includes(typeParam)) {
          return res.status(400).json({ error: "Tipo de evento inválido" });
        }
        const templates = eventGenerator.getEventTemplatesByType(typeParam as any);
        res.json(templates);
      } else {
        const templates = eventGenerator.getAllEventTemplates();
        res.json(templates);
      }
    } catch (error) {
      console.error("Erro ao buscar templates de eventos:", error);
      res.status(500).json({ error: "Erro ao buscar templates de eventos" });
    }
  });

  // Boletins mensais de mercado da turma (services/marketBulletin.ts),
  // com o número da rodada (mês) de cada um. Mesma regra de acesso da rota
  // de eventos da turma.
  app.get("/api/market-bulletins/class/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    if (user.role === "equipe") {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team || team.classId !== req.params.classId) {
        return res.status(403).json({ error: "Você não tem acesso a esta turma" });
      }
    } else if (user.role === "professor" && classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem acesso a esta turma" });
    }
    const { getBulletinsByClass, ensureBulletinForRound } = await import("./services/marketBulletin");
    const rounds = await storage.getRoundsByClass(req.params.classId);

    // Rede de segurança: se a rodada ativa ainda não tem boletim (aberta
    // antes desta função existir, ou a geração na abertura falhou), gera
    // agora. ensureBulletinForRound não duplica (round_id é único).
    const activeRound = rounds.find((r) => r.status === "active");
    let bulletins = await getBulletinsByClass(req.params.classId);
    if (activeRound && !bulletins.some((b) => b.roundId === activeRound.id)) {
      const events = await storage.getMarketEventsByRound(activeRound.id);
      await ensureBulletinForRound({
        classId: classData.id,
        roundId: activeRound.id,
        roundNumber: activeRound.roundNumber,
        sectorId: classData.sector,
        businessType: classData.businessType,
        events,
      });
      bulletins = await getBulletinsByClass(req.params.classId);
    }

    // Nov/2026 (pedido do professor, 18/11): o boletim é gerado 180 minutos
    // antes da abertura; o aluno só o vê quando a rodada abre. O professor
    // (inclusive em "Ver como equipe") vê antes, para conferir.
    if (user.role === "equipe" && !req.session.verComoEquipe) {
      const liberadas = new Set(rounds.filter((r) => r.status === "active" || r.status === "completed").map((r) => r.id));
      bulletins = bulletins.filter((b) => liberadas.has(b.roundId));
    }

    res.json(
      bulletins
        .map((b) => ({ ...b, roundNumber: rounds.find((r) => r.id === b.roundId)?.roundNumber ?? null }))
        .sort((a, b) => (a.roundNumber ?? 0) - (b.roundNumber ?? 0)),
    );
  });

  // Adequação ao mercado do mês de uma equipe numa rodada: recalcula, pela
  // mesma regra usada no encerramento, o ajuste de cada produto enviado.
  app.get("/api/market-fit/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    const team = await storage.getTeam(req.params.teamId);
    if (!user || !team) {
      return res.status(404).json({ error: "Não encontrado" });
    }
    if (user.role === "equipe") {
      const myTeam = await storage.getTeamByUser(req.session.userId);
      if (!myTeam || myTeam.id !== team.id) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    } else {
      const classData = await storage.getClass(team.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    }
    const { getBulletinByRound, computeMarketFit, precoMedioDaCategoria } = await import("./services/marketBulletin");
    const bulletin = await getBulletinByRound(req.params.roundId);
    if (!bulletin) {
      return res.json({ bulletin: null, products: [] });
    }
    // Out/2026: no motor competitivo (v3) o boletim age sobre o mercado
    // inteiro (demanda e sensibilidade a preço), sem o ajuste individual de
    // até 12% do motor anterior — a tela mostra só o boletim.
    const resultadoDaRodada = await storage.getResult(team.id, req.params.roundId);
    if (String(resultadoDaRodada?.engineVersion ?? "").startsWith("v3")) {
      return res.json({ bulletin, products: [], motorCompetitivo: true });
    }
    const classData = await storage.getClass(team.classId);
    const mixes = (await storage.getMarketingMixesByTeamAndRound(team.id, req.params.roundId)).filter((m) => m.submittedAt !== null);
    const products = [];
    for (const mix of mixes) {
      const product = mix.productId ? await storage.getProduct(mix.productId) : undefined;
      const fit = computeMarketFit(bulletin, mix, precoMedioDaCategoria(classData?.sector, product ?? null));
      products.push({ productId: mix.productId, productName: product?.name ?? "Produto", ...fit });
    }
    res.json({ bulletin, products });
  });

  app.get("/api/events/class/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (user.role === "equipe") {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team || team.classId !== req.params.classId) {
        return res.status(403).json({ error: "Você não tem acesso aos eventos desta turma" });
      }
    } else if (user.role === "professor" && classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem acesso aos eventos desta turma" });
    }
    
    const allEvents = await storage.getAllMarketEvents();
    const classEvents = allEvents.filter(e => e.classId === req.params.classId);
    
    if (user.role === "professor") {
      res.json(classEvents);
    } else {
      const activeEvents = classEvents.filter(e => e.active);
      res.json(activeEvents);
    }
  });

  app.get("/api/market-events/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    const round = await storage.getRound(req.params.roundId);
    if (!round) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }

    if (user.role === "professor") {
      const classData = await storage.getClass(round.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }
    } else {
      const studentClass = await storage.getClassByStudent(req.session.userId);
      if (!studentClass || studentClass.id !== round.classId) {
        return res.status(403).json({ error: "Acesso negado - você não faz parte desta turma" });
      }
    }

    const events = await storage.getMarketEventsByRound(req.params.roundId);

    if (user.role === "professor") {
      res.json(events);
    } else {
      const activeEvents = events.filter(e => e.active);
      res.json(activeEvents);
    }
  });

  app.post("/api/market-events", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    try {
      const data = insertMarketEventSchema.parse(req.body);
      
      const classData = await storage.getClass(data.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para criar eventos nesta turma" });
      }
      
      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== data.classId) {
        return res.status(403).json({ error: "A rodada não pertence a esta turma" });
      }
      
      const event = await storage.createMarketEvent(data);
      res.json(event);
    } catch (error) {
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.patch("/api/market-events/:eventId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    try {
      const existingEvent = await storage.getMarketEvent(req.params.eventId);
      if (!existingEvent) {
        return res.status(404).json({ error: "Evento não encontrado" });
      }
      
      const classData = await storage.getClass(existingEvent.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para atualizar este evento" });
      }
      
      if (req.body.roundId || req.body.classId) {
        return res.status(403).json({ error: "Não é permitido alterar a turma ou rodada do evento após criação" });
      }
      
      const { classId, roundId, ...allowedUpdates } = req.body;
      
      const updated = await storage.updateMarketEvent(req.params.eventId, allowedUpdates);
      res.json(updated);
    } catch (error) {
      res.status(400).json({ error: "Erro ao atualizar evento" });
    }
  });

  // PATCH: Salva rascunho do marketing mix (sem submittedAt) - permite múltiplas edições
  // Out/2026 (Grupo B): rotas antigas do Mix de Marketing desativadas.
  // Nenhuma tela as usa; elas não tinham as validações atuais (preço,
  // verba, etapas da rodada, decisão já enviada) e permitiam contorná-las.
  // A rota em uso é POST /api/marketing-mix/product.
  for (const [metodo, caminho] of [["patch", "/api/marketing-mix/draft"], ["post", "/api/marketing-mix/submit"], ["post", "/api/marketing-mix"], ["get", "/api/marketing-mix/current"]] as const) {
    app[metodo](caminho, (_req, res) => {
      res.status(410).json({ error: "Rota desativada. Use a tela Mix de Marketing." });
    });
  }

  app.patch("/api/marketing-mix/draft", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    if (!team.leaderId) {
      return res.status(403).json({ error: MSG_SEM_LIDER });
    }
    if (team.leaderId !== req.session.userId) {
      return res.status(403).json({ error: "Apenas o líder da equipe pode editar decisões de marketing mix" });
    }
    
    const activeRound = await storage.getCurrentRound(team.classId);
    if (!activeRound) {
      return res.status(400).json({ error: "Não há rodada ativa para salvar decisões" });
    }

    // ⚠️ VALIDAÇÃO OBRIGATÓRIA: Verificar se todas as análises estratégicas foram completadas
    const [swot, porter, bcgList, pestel, segmentationList, classDataForGate] = await Promise.all([
      storage.getSwotAnalysis(team.id, activeRound.id),
      storage.getPorterAnalysis(team.id, activeRound.id),
      storage.getBcgAnalyses(team.id, activeRound.id),
      storage.getPestelAnalysis(team.id, activeRound.id),
      storage.getMarketSegmentationsByTeamAndRound(team.id, activeRound.id),
      storage.getClass(team.classId),
    ]);

    const missingAnalyses = [];
    if (!swot) missingAnalyses.push("Análise SWOT");
    if (!porter) missingAnalyses.push("5 Forças de Porter");
    if (!bcgList || bcgList.length === 0) missingAnalyses.push("Matriz BCG");
    if (!pestel) missingAnalyses.push("Análise PESTEL");
    const { produtosComSegmentacaoObrigatoria } = await import("./services/segmentacaoObrigatoria");
    const produtosSegRascunho = await produtosComSegmentacaoObrigatoria(storage, classDataForGate, activeRound, team.id);
    if (!isSegmentationComplete(segmentationList, classDataForGate?.businessType, produtosSegRascunho)) {
      missingAnalyses.push(produtosSegRascunho ? "Segmentação de Mercado de todos os produtos" : "Segmentação de Mercado");
    }

    if (missingAnalyses.length > 0) {
      return res.status(400).json({
        error: "⚠️ ETAPA OBRIGATÓRIA: Complete todas as Análises Estratégicas primeiro!",
        details: `Você deve completar as seguintes análises antes de configurar o Marketing Mix: ${missingAnalyses.join(", ")}.`,
        missingAnalyses,
        nextStep: "Acesse 'Análises Estratégicas' no menu e complete todas as 5 ferramentas: SWOT, Porter, BCG, PESTEL e Segmentação de Mercado."
      });
    }

    // Verifica se já foi submetida (não pode editar após submissão)
    const existing = await storage.getMarketingMix(team.id, activeRound.id);
    if (existing?.submittedAt) {
      return res.status(400).json({ 
        error: "Decisão já submetida",
        details: "Não é possível editar decisões após a submissão final. Aguarde a próxima rodada."
      });
    }
    
    try {
      const data = insertMarketingMixSchema.parse({
        ...req.body,
        teamId: team.id,
        roundId: activeRound.id,
      });
      
      const classData = await storage.getClass(team.classId);
      const sector = classData?.sector ? marketSectors.find(s => s.id === classData.sector) : undefined;
      
      const estimatedCost = await custoEstimadoDaDecisao(storage, team, data as any, classData ?? undefined, () => calculateMarketingSpend(
        data as any,
        sector?.averageMargin
      ));
      
      let result;
      if (existing) {
        // Atualiza rascunho existente (sem submittedAt)
        result = await storage.updateMarketingMix(existing.id, {
          ...data,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
        });
      } else {
        // Cria novo rascunho (sem submittedAt)
        result = await storage.createMarketingMix({
          ...data,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
        });
      }

      await storage.logRoundAccess(activeRound.id, team.classId, req.session.userId, "equipe", "marketing_mix_draft_saved");

      res.json(result);
    } catch (error) {
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  // POST: Submete decisão final do marketing mix (adiciona submittedAt e bloqueia edições)
  app.post("/api/marketing-mix/submit", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    if (!team.leaderId) {
      return res.status(403).json({ error: MSG_SEM_LIDER });
    }
    if (team.leaderId !== req.session.userId) {
      return res.status(403).json({ error: "Apenas o líder da equipe pode submeter decisões de marketing mix" });
    }
    
    const activeRound = await storage.getCurrentRound(team.classId);
    if (!activeRound) {
      return res.status(400).json({ error: "Não há rodada ativa para submeter decisões" });
    }
    
    const existing = await storage.getMarketingMix(team.id, activeRound.id);
    if (!existing) {
      return res.status(400).json({ 
        error: "Nenhum rascunho encontrado",
        details: "Salve suas decisões antes de submeter."
      });
    }
    if (!(Number(existing.priceValue) > 0)) {
      return res.status(400).json({
        error: "Preço não definido",
        details: "Defina o preço de venda do produto antes de enviar a decisão.",
      });
    }
    
    if (existing.submittedAt) {
      return res.status(400).json({ 
        error: "Decisão já submetida",
        details: "Esta decisão já foi enviada anteriormente."
      });
    }
    
    try {
      const classData = await storage.getClass(team.classId);
      const sector = classData?.sector ? marketSectors.find(s => s.id === classData.sector) : undefined;

      // Pendências 13/18/25: cada parte da rodada entregue pelo membro responsável.
      {
        const { partesPendentes } = await import("./services/funcoesEquipe");
        const pend = await partesPendentes(storage, team, activeRound);
        if (pend && pend.length > 0) {
          return res.status(400).json({ error: "Partes da equipe não entregues", details: `Falta entregar nesta rodada: ${pend.join(", ")}.` });
        }
      }

      // Pendência 27: cobertura em três níveis, avanço de um nível por rodada.
      {
        const { erroDeCoberturaNoEnvio } = await import("./services/coberturaZonas");
        const erro = await erroDeCoberturaNoEnvio(storage, classData, team, activeRound, existing.productId, existing.distributionCoverage);
        if (erro) return res.status(400).json({ error: "Cobertura não permitida nesta rodada", details: erro });
      }

      const estimatedCost = await custoEstimadoDaDecisao(storage, team, existing as any, classData ?? undefined, () => calculateMarketingSpend(
        existing as any,
        sector?.averageMargin
      ));
      
      // Validação de orçamento na submissão final
      if (estimatedCost > team.budget) {
        return res.status(400).json({ 
          error: "Orçamento insuficiente",
          details: `Esta decisão custaria aproximadamente R$ ${estimatedCost.toFixed(2)}, mas você tem apenas R$ ${team.budget.toFixed(2)} disponível. Ajuste suas decisões para reduzir custos.`,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
          availableBudget: Math.round(team.budget * 100) / 100
        });
      }
      
      // Validação OBRIGATÓRIA de Ferramentas Estratégicas
      const [swot, porter, bcgList, pestel, segmentationList] = await Promise.all([
        storage.getSwotAnalysis(team.id, activeRound.id),
        storage.getPorterAnalysis(team.id, activeRound.id),
        storage.getBcgAnalyses(team.id, activeRound.id),
        storage.getPestelAnalysis(team.id, activeRound.id),
        storage.getMarketSegmentationsByTeamAndRound(team.id, activeRound.id),
      ]);

      const missingTools: string[] = [];
      
      // SWOT: Exigir pelo menos 1 item em CADA categoria
      if (!swot || 
          swot.strengths.length < 1 || 
          swot.weaknesses.length < 1 || 
          swot.opportunities.length < 1 || 
          swot.threats.length < 1) {
        missingTools.push("SWOT (mínimo 1 item por categoria: Forças, Fraquezas, Oportunidades, Ameaças)");
      }
      
      // Porter: Exigir que pelo menos UMA nota válida (>15 caracteres, não placeholder)
      const isValidPorterNote = (note: string | null): boolean => {
        if (!note) return false;
        const trimmed = note.trim();
        if (trimmed.length < 15) return false;
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) return false;
        if (trimmed.toLowerCase().includes("analise") && trimmed.length < 25) return false;
        return true;
      };
      
      const hasValidPorterNotes = porter && (
        isValidPorterNote(porter.rivalryNotes) ||
        isValidPorterNote(porter.supplierNotes) ||
        isValidPorterNote(porter.buyerNotes) ||
        isValidPorterNote(porter.substitutesNotes) ||
        isValidPorterNote(porter.newEntryNotes)
      );
      
      if (!porter || !hasValidPorterNotes) {
        missingTools.push("Porter (mínimo 1 nota válida em qualquer força)");
      }
      
      // BCG: Exigir nome do produto e notas válidas
      const hasValidBcg = bcgList && bcgList.length > 0 && bcgList.some(bcg => {
        if (!bcg.productName || bcg.productName.trim().length === 0) return false;
        if (bcg.productName.toLowerCase() === "seu produto") return false;
        if (!bcg.notes) return false;
        const trimmedNotes = bcg.notes.trim();
        if (trimmedNotes.length < 15) return false;
        if (trimmedNotes.startsWith("[") && trimmedNotes.endsWith("]")) return false;
        if (trimmedNotes.toLowerCase().includes("justifique") && trimmedNotes.length < 25) return false;
        return true;
      });
      
      if (!hasValidBcg) {
        missingTools.push("BCG (mínimo 1 produto com nome e justificativa válida)");
      }
      
      // PESTEL: Exigir pelo menos 1 item válido em CADA categoria
      const isValidPestelArray = (arr: string[]): boolean => {
        if (arr.length < 1) return false;
        return arr.some(item => {
          const trimmed = item.trim();
          return trimmed.length > 5 && !trimmed.startsWith("[") && !trimmed.endsWith("]");
        });
      };
      
      if (!pestel ||
          !isValidPestelArray(pestel.political) ||
          !isValidPestelArray(pestel.economic) ||
          !isValidPestelArray(pestel.social) ||
          !isValidPestelArray(pestel.technological) ||
          !isValidPestelArray(pestel.environmental) ||
          !isValidPestelArray(pestel.legal)) {
        missingTools.push("PESTEL (mínimo 1 item válido em cada categoria)");
      }

      // Segmentação de Mercado: exige a(s) linha(s) correspondente(s) ao
      // businessType da turma (as duas, em turma híbrida), cada uma com
      // pelo menos 1 item válido em cada categoria do seu formulário.
      const { produtosComSegmentacaoObrigatoria } = await import("./services/segmentacaoObrigatoria");
      const produtosSegSubmit = await produtosComSegmentacaoObrigatoria(storage, classData, activeRound, team.id);
      if (!isSegmentationComplete(segmentationList, classData?.businessType, produtosSegSubmit)) {
        missingTools.push(produtosSegSubmit
          ? "Segmentação de Mercado de cada produto (mínimo 1 opção em cada critério)"
          : "Segmentação de Mercado (mínimo 1 item válido em cada categoria)");
      }

      // Dez/2026 (professor em 09/12, opção 2): nas turmas novas, a declaração
      // de posicionamento de cada produto é obrigatória para enviar (não vale nota).
      {
        const { faltaPosicionamento } = await import("./services/posicionamento");
        if (classData && await faltaPosicionamento(storage, classData, team, activeRound)) {
          missingTools.push("Posicionamento de cada produto (declaração e proposta de valor)");
        }
      }

      if (missingTools.length > 0) {
        return res.status(400).json({
          error: "Ferramentas estratégicas obrigatórias não preenchidas",
          details: `As ferramentas estratégicas (SWOT, Porter, BCG, PESTEL e Segmentação de Mercado) são obrigatórias. Cada tópico deve ter pelo menos 1 informação. A falta de preenchimento gera penalização automática de -10% no desempenho da rodada. Complete as seguintes ferramentas: ${missingTools.join(", ")}`,
          missingTools: missingTools,
          warning: "⚠️ Ferramentas incompletas resultam em -10% de penalização no desempenho final"
        });
      }
      
      // Auditoria (2026-09, segunda rodada): entre a leitura da rodada ativa
      // (no início desta rota) e esta gravação, o professor pode ter
      // encerrado a rodada (manualmente ou via roundScheduler) — sem essa
      // checagem, a decisão seria marcada como submetida DEPOIS de os
      // resultados da rodada já terem sido calculados sem ela. Ver
      // storage.finalizeMarketingMixSubmission.
      const result = await storage.finalizeMarketingMixSubmission(existing.id, activeRound.id, {
        estimatedCost: Math.round(estimatedCost * 100) / 100,
        submittedAt: new Date(),
      });

      if (!result) {
        return res.status(400).json({
          error: "Rodada não está mais ativa",
          details: "A rodada foi encerrada antes que sua submissão fosse concluída. Verifique com o professor se uma nova rodada já está disponível."
        });
      }

      await storage.logRoundAccess(activeRound.id, team.classId, req.session.userId, "equipe", "round_submitted");

      // Envia email de confirmação
      const leader = await storage.getUser(req.session.userId);
      if (leader && leader.email && result) {
        await emailService.sendDecisionSubmittedEmail(
          team.name,
          activeRound.roundNumber,
          leader.email,
          existing.productQuality || "medio",
          existing.priceValue,
          existing.distributionChannels,
          existing.promotionMix,
          Math.round(estimatedCost * 100) / 100
        );
      }

      res.json(result);
    } catch (error) {
      res.status(400).json({ error: "Erro ao submeter decisão" });
    }
  });

  // Mantém POST legado para compatibilidade (redireciona para draft)
  app.post("/api/marketing-mix", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    if (!team.leaderId) {
      return res.status(403).json({ error: MSG_SEM_LIDER });
    }
    if (team.leaderId !== req.session.userId) {
      return res.status(403).json({ error: "Apenas o líder da equipe pode enviar decisões de marketing mix" });
    }
    
    const activeRound = await storage.getCurrentRound(team.classId);
    if (!activeRound) {
      return res.status(400).json({ error: "Não há rodada ativa para enviar decisões" });
    }

    // Pendências 13/18/25: cada parte da rodada entregue pelo membro responsável.
    {
      const { partesPendentes } = await import("./services/funcoesEquipe");
      const pend = await partesPendentes(storage, team, activeRound);
      if (pend && pend.length > 0) {
        return res.status(400).json({ error: "Partes da equipe não entregues", details: `Falta entregar nesta rodada: ${pend.join(", ")}.` });
      }
    }

    try {
      const data = insertMarketingMixSchema.parse({
        ...req.body,
        teamId: team.id,
        roundId: activeRound.id,
      });
      
      const classData = await storage.getClass(team.classId);
      const sector = classData?.sector ? marketSectors.find(s => s.id === classData.sector) : undefined;
      
      const estimatedCost = await custoEstimadoDaDecisao(storage, team, data as any, classData ?? undefined, () => calculateMarketingSpend(
        data as any,
        sector?.averageMargin
      ));
      
      const existing = await storage.getMarketingMix(team.id, activeRound.id);
      
      let result;
      if (existing) {
        // Auditoria (2026-09, segunda rodada): mesma corrida de
        // "rodada podia ter sido encerrada entre a leitura acima e esta
        // gravação" da rota principal (POST /api/marketing-mix/submit) —
        // ver storage.finalizeMarketingMixSubmission.
        result = await storage.finalizeMarketingMixSubmission(existing.id, activeRound.id, {
          ...data,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
          submittedAt: new Date(),
        } as any);
        if (!result) {
          return res.status(400).json({ error: "Rodada não está mais ativa" });
        }
      } else {
        result = await storage.createMarketingMix({
          ...data,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
          submittedAt: new Date(),
        } as any);
      }

      res.json(result);
    } catch (error) {
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.get("/api/marketing-mix/current", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    
    const activeRound = await storage.getCurrentRound(team.classId);
    if (!activeRound) {
      return res.json(null);
    }
    
    const mix = await storage.getMarketingMix(team.id, activeRound.id);
    res.json(mix || null);
  });

  app.get("/api/classes/:classId/marketing-mixes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem acessar" });
    }
    
    const { classId } = req.params;
    const targetClass = await storage.getClass(classId);
    
    if (!targetClass) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    
    if (targetClass.professorId !== req.session.userId) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }
    
    const mixes = await storage.getMarketingMixesByClass(classId);
    const teams = await storage.getTeamsByClass(classId);
    const rounds = await storage.getRoundsByClass(classId);
    
    const mixesWithDetails = mixes.map(mix => {
      const team = teams.find(t => t.id === mix.teamId);
      const round = rounds.find(r => r.id === mix.roundId);
      return {
        ...mix,
        teamName: team?.name,
        roundNumber: round?.roundNumber,
      };
    });
    
    res.json(mixesWithDetails);
  });

  app.get("/api/admin/users", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    
    // Buscar alunos das turmas do professor E alunos disponíveis (não matriculados em nenhuma turma)
    const enrolledStudents = await storage.getStudentsByProfessorClasses(req.session.userId);
    const availableStudents = await storage.getAvailableStudentsForEnrollment();
    
    // Combinar ambas as listas, removendo duplicatas
    const allStudentsMap = new Map<string, any>();
    [...enrolledStudents, ...availableStudents].forEach(u => {
      if (!allStudentsMap.has(u.id)) {
        allStudentsMap.set(u.id, {
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          status: u.status,
        });
      }
    });
    
    // Ordenar alfabeticamente por nome
    const sanitized = Array.from(allStudentsMap.values())
      .sort((a, b) => a.name.localeCompare(b.name));
    
    res.json(sanitized);
  });
  
  // Endpoint para limpeza manual de duplicatas (apenas professor autorizado)
  app.post("/api/admin/clean-duplicates", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor" || !user.isAdmin) {
      return res.status(403).json({ error: "Acesso negado: apenas o administrador do sistema" });
    }
    
    try {
      await storage.removeDuplicateUsers();
      res.json({ message: "Duplicatas removidas com sucesso" });
    } catch (error: any) {
      console.error("Erro ao remover usuários duplicados:", error);
      res.status(500).json({ error: "Erro ao remover duplicatas" });
    }
  });

  app.delete("/api/admin/users/:userId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const currentUser = await storage.getUser(req.session.userId);
    if (!currentUser || currentUser.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado. Apenas professores podem excluir usuários." });
    }
    
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ error: "ID do usuário não fornecido" });
    }
    
    if (userId === req.session.userId) {
      return res.status(400).json({ error: "Você não pode excluir a si mesmo" });
    }
    
    const targetUser = await storage.getUser(userId);
    if (!targetUser) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }
    
    // Out/2026 (Grupo A): um professor só exclui aluno das próprias turmas
    // (ou ainda sem turma); o administrador exclui qualquer aluno.
    if (targetUser.role === "equipe" && !currentUser.isAdmin) {
      const turmaDoAluno = await storage.getClassByStudent(targetUser.id);
      if (turmaDoAluno && turmaDoAluno.professorId !== currentUser.id) {
        return res.status(403).json({ error: "Você só pode excluir alunos das suas turmas" });
      }
    }

    if (targetUser.role === "professor") {
      if (authorizedProfessorEmails.has(targetUser.email.trim().toLowerCase())) {
        return res.status(400).json({ error: "Não é permitido excluir professores autorizados" });
      }
      
      if (!authorizedProfessorEmails.has(currentUser.email.trim().toLowerCase())) {
        return res.status(403).json({ error: "Apenas professores autorizados podem excluir outros professores" });
      }
    }
    
    const userClasses = await storage.getClassesByProfessor(userId);
    if (userClasses.length > 0) {
      return res.status(400).json({ error: "Este professor possui turmas e não pode ser excluído" });
    }
    
    const deleted = await storage.deleteUser(userId);
    if (!deleted) {
      return res.status(500).json({ error: "Erro ao excluir usuário" });
    }
    
    res.status(204).send();
  });

  // Cada professor só deve ver dados das próprias turmas neste painel. As
  // rotas abaixo antes chamavam storage.getAll*() sem filtrar, retornando
  // literalmente todas as turmas/equipes/rodadas/mixes/eventos do sistema
  // inteiro para qualquer professor autenticado — um vazamento entre
  // turmas de professores diferentes. Este helper resolve o conjunto de
  // classId/teamId que pertencem ao professor logado.
  async function getProfessorScope(professorId: string) {
    const myClasses = await storage.getClassesByProfessor(professorId);
    const classIds = new Set(myClasses.map(c => c.id));
    const myTeams = (await storage.getAllTeams()).filter(t => classIds.has(t.classId));
    const teamIds = new Set(myTeams.map(t => t.id));
    return { classIds, teamIds };
  }

  app.get("/api/admin/teams", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { classIds } = await getProfessorScope(user.id);
    const teams = (await storage.getAllTeams()).filter(t => classIds.has(t.classId));
    res.json(teams);
  });

  app.get("/api/admin/rounds", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { classIds } = await getProfessorScope(user.id);
    const rounds = (await storage.getAllRounds()).filter(r => classIds.has(r.classId));
    res.json(rounds);
  });

  app.get("/api/admin/marketing-mixes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { teamIds } = await getProfessorScope(user.id);
    const mixes = (await storage.getAllMarketingMixes()).filter(m => teamIds.has(m.teamId));
    res.json(mixes);
  });

  app.get("/api/admin/market-events", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { classIds } = await getProfessorScope(user.id);
    const events = (await storage.getAllMarketEvents()).filter(e => classIds.has(e.classId));
    res.json(events);
  });

  app.get("/api/results/round/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Usuário não encontrado" });
    }

    if (user.role === "professor") {
      const round = await storage.getRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      const classData = await storage.getClass(round.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }
    }

    const results = await storage.getResultsByRound(req.params.roundId);

    const resultsWithTeams = await Promise.all(
      results.map(async (result) => {
        const team = await storage.getTeam(result.teamId);
        return {
          ...result,
          teamName: team?.name || "Equipe Desconhecida",
          companyName: team?.companyName,
        };
      })
    );

    const ranked = resultsWithTeams.sort((a, b) => b.profit - a.profit);

    if (user.role === "professor") {
      res.json(ranked);
    } else {
      const userTeam = await storage.getTeamByUser(req.session.userId);
      if (!userTeam) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }
      
      const teamResult = ranked.find(r => r.teamId === userTeam.id);
      if (!teamResult) {
        return res.status(404).json({ error: "Resultado não encontrado para esta rodada" });
      }
      
      res.json([teamResult]);
    }
  });

  app.get("/api/results/team/:teamId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    const team = await storage.getTeam(req.params.teamId);

    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    if (user?.role === "equipe") {
      const userTeam = await storage.getTeamByUser(req.session.userId);
      if (!userTeam || userTeam.id !== req.params.teamId) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    } else if (user?.role === "professor") {
      const classData = await storage.getClass(team.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }
    }

    const allResults = await storage.getAllResults();
    const teamResults = allResults.filter(r => r.teamId === req.params.teamId);

    res.json(teamResults);
  });

  app.get("/api/results/team/:teamId/round/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    const team = await storage.getTeam(req.params.teamId);

    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    if (user?.role === "equipe") {
      const userTeam = await storage.getTeamByUser(req.session.userId);
      if (!userTeam || userTeam.id !== req.params.teamId) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    } else if (user?.role === "professor") {
      const classData = await storage.getClass(team.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }
    }

    const result = await storage.getResult(req.params.teamId, req.params.roundId);

    if (!result) {
      return res.status(404).json({ error: "Resultado não encontrado para esta rodada" });
    }

    res.json(result);
  });

  app.get("/api/alignment/score/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    const team = await storage.getTeam(req.params.teamId);

    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    if (user?.role === "equipe") {
      const userTeam = await storage.getTeamByUser(req.session.userId);
      if (!userTeam || userTeam.id !== req.params.teamId) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    } else if (user?.role === "professor") {
      const classData = await storage.getClass(team.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }
    }

    const result = await storage.getResult(req.params.teamId, req.params.roundId);
    
    if (!result) {
      return res.status(404).json({ error: "Resultado não encontrado para esta rodada" });
    }

    res.json({
      teamId: result.teamId,
      roundId: result.roundId,
      alignmentScore: result.alignmentScore ?? null,
      alignmentIssues: result.alignmentIssues ?? [],
      calculatedAt: result.calculatedAt,
      // Dez/2026: turmas novas usam o efeito contínuo do alinhamento.
      modificadorAlinhamento: (await import("@shared/regrasTurma")).turmaComRegrasDez2026(await storage.getClass(team.classId)) ? "continuo" : "faixas",
    });
  });

  app.get("/api/alignment/class/:classId/round/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    
    if (user?.role !== "professor") {
      return res.status(403).json({ error: "Apenas professores podem acessar este recurso" });
    }

    const classData = await storage.getClass(req.params.classId);

    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Acesso negado - não é sua turma" });
    }

    const round = await storage.getRound(req.params.roundId);

    if (!round) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }

    const allTeams = await storage.getTeamsByClass(req.params.classId);
    const teamResults = await storage.getResultsByClassAndRound(req.params.classId, req.params.roundId);
    
    const resultsMap = new Map(teamResults.map(({ result, team }) => [team.id, result]));

    const response = allTeams.map(team => {
      const result = resultsMap.get(team.id);
      const score = result?.alignmentScore ?? null;
      const scoreLevel = score !== null ? getAlignmentScoreLevel(score) : null;
      
      const hasSwot = result ? true : false;
      const hasMarketingMix = result ? true : false;
      
      return {
        teamId: team.id,
        teamName: team.name,
        alignmentScore: score,
        scoreLevel: scoreLevel?.label ?? null,
        alignmentIssues: result?.alignmentIssues ?? [],
        calculatedAt: result?.calculatedAt ?? null,
        hasSubmission: !!result,
      };
    });

    response.sort((a, b) => {
      if (a.alignmentScore === null && b.alignmentScore === null) return 0;
      if (a.alignmentScore === null) return -1;
      if (b.alignmentScore === null) return 1;
      return a.alignmentScore - b.alignmentScore;
    });

    res.json(response);
  });

  function calculateStringSimilarity(original: string, edited: string): number {
    if (!original || !edited) return 0;
    if (original === edited) return 100;

    const normalize = (str: string) => str.toLowerCase().trim().replace(/\s+/g, ' ');
    const origNorm = normalize(original);
    const editNorm = normalize(edited);

    if (origNorm === editNorm) return 100;

    const levenshtein = (a: string, b: string): number => {
      const matrix: number[][] = [];
      
      for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
      }
      
      for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
      }
      
      for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
          if (b.charAt(i - 1) === a.charAt(j - 1)) {
            matrix[i][j] = matrix[i - 1][j - 1];
          } else {
            matrix[i][j] = Math.min(
              matrix[i - 1][j - 1] + 1,
              matrix[i][j - 1] + 1,
              matrix[i - 1][j] + 1
            );
          }
        }
      }
      
      return matrix[b.length][a.length];
    };

    const distance = levenshtein(origNorm, editNorm);
    const maxLength = Math.max(origNorm.length, editNorm.length);
    const similarity = maxLength > 0 ? ((maxLength - distance) / maxLength) * 100 : 0;

    return Math.max(0, Math.min(100, Math.round(similarity)));
  }

  function calculateContentSimilarity(original: any, edited: any): number {
    const origStr = JSON.stringify(original);
    const editStr = JSON.stringify(edited);
    return calculateStringSimilarity(origStr, editStr);
  }

  // Out/2026: relatório de semelhança — só o professor vê, sem efeito na
  // nota nem no resultado (substitui a penalidade automática por conteúdo
  // da IA). Para cada equipe: semelhança da Segmentação com a das outras
  // equipes na mesma rodada, com a da própria equipe na rodada anterior e,
  // nas ferramentas que a equipe escreve, a parte não editada de um texto
  // sugerido pelo sistema (quando houver).
  app.get("/api/classes/:classId/relatorio-semelhanca", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    const classData = await storage.getClass(req.params.classId);
    if (!classData) return res.status(404).json({ error: "Turma não encontrada" });
    if (classData.professorId !== user.id) return res.status(403).json({ error: "Acesso negado - não é sua turma" });
    const roundId = typeof req.query.roundId === "string" ? req.query.roundId : undefined;
    const round = roundId ? await storage.getRound(roundId) : undefined;
    if (!round || round.classId !== classData.id) return res.status(400).json({ error: "Informe uma rodada da turma" });

    try {
      const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes, MARCA_ANALISES_IA } = await import("./services/analisesDaIA");
      const analisesProntas = await turmaComAnalisesDaIA(storage, classData.id);
      // Dez/2026 (item 10; turmas novas): SWOT, 5 Forças e PESTEL são escritas
      // pelas equipes; o relatório compara o texto delas entre equipes e com a
      // rodada anterior (auditoria de 08/12/2026, ponto 10).
      const analisesDasEquipes = await turmaComAnalisesDasEquipes(storage, classData.id);
      const teams = await storage.getTeamsByClass(classData.id);
      const rodadas = await storage.getRoundsByClass(classData.id);
      const anterior = rodadas
        .filter((r) => r.roundNumber < round.roundNumber && r.isPractice === round.isPractice)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0];

      const textoSeg = (lista: any[]) =>
        lista
          .map((s) => [s.demographic, s.geographic, s.psychographic, s.behavioral, s.firmographic, s.buyingCenter].flat().filter(Boolean).join(" "))
          .join(" ")
          .trim();

      const segs = new Map<string, string>();
      for (const t of teams) segs.set(t.id, textoSeg(await storage.getMarketSegmentationsByTeamAndRound(t.id, round.id)));

      // Nov/2026 (a partir da R3): nas turmas com segmentação por produto, as
      // rodadas iniciadas desde SEMELHANCA_POR_PRODUTO_DESDE comparam as
      // opções marcadas produto a produto (mesmo produto entre equipes e com
      // a rodada anterior). Rodadas antigas seguem comparando o texto.
      const { produtosComSegmentacaoObrigatoria } = await import("./services/segmentacaoObrigatoria");
      const produtosSeg = await produtosComSegmentacaoObrigatoria(storage, classData, round);
      const modoPorProduto = !!produtosSeg && (!round.startedAt || new Date(round.startedAt) >= SEMELHANCA_POR_PRODUTO_DESDE);
      const nomesProdutos = new Map<string, string>();
      if (modoPorProduto && classData.sector) {
        for (const p of await storage.getProductsBySector(classData.sector)) nomesProdutos.set(p.id, p.name);
      }
      const opcoesDoProduto = (lista: any[], productId: string): string[] => {
        const linha = lista.find((s) => s.segmentType === "b2c" && s.productId === productId);
        return linha ? [linha.demographic, linha.geographic, linha.psychographic, linha.behavioral].flat().filter(Boolean) : [];
      };
      const segsRodada = new Map<string, any[]>();
      const segsAnterior = new Map<string, any[]>();
      if (modoPorProduto) {
        for (const t of teams) {
          segsRodada.set(t.id, await storage.getMarketSegmentationsByTeamAndRound(t.id, round.id));
          segsAnterior.set(t.id, anterior ? await storage.getMarketSegmentationsByTeamAndRound(t.id, anterior.id) : []);
        }
      }

      const textosAnalises = async (teamId: string, rId: string): Promise<Record<string, string>> => {
        const [sw, po, pe] = await Promise.all([
          storage.getSwotAnalysis(teamId, rId),
          storage.getPorterAnalysis(teamId, rId),
          storage.getPestelAnalysis(teamId, rId),
        ]);
        const junta = (o: any, chaves: string[]) => (o ? chaves.map((k) => o[k]).flat().filter(Boolean).join(" ").trim() : "");
        return {
          SWOT: junta(sw, ["strengths", "weaknesses", "opportunities", "threats"]),
          "5 Forças": junta(po, ["rivalryNotes", "supplierNotes", "buyerNotes", "substitutesNotes", "newEntryNotes"]),
          PESTEL: junta(pe, ["political", "economic", "social", "technological", "environmental", "legal"]),
        };
      };
      const analisesRodada = new Map<string, Record<string, string>>();
      const analisesAnterior = new Map<string, Record<string, string>>();
      if (analisesDasEquipes) {
        for (const t of teams) {
          analisesRodada.set(t.id, await textosAnalises(t.id, round.id));
          analisesAnterior.set(t.id, anterior ? await textosAnalises(t.id, anterior.id) : {});
        }
      }

      const linhas = [];
      for (const t of teams) {
        const meu = segs.get(t.id) ?? "";
        let analisesEquipe: { ferramenta: string; preenchida: boolean; maior: number; equipe: string | null; anterior: number | null }[] | undefined;
        if (analisesDasEquipes) {
          const minhas = analisesRodada.get(t.id) ?? {};
          analisesEquipe = ["SWOT", "5 Forças", "PESTEL"].map((ferramenta) => {
            const texto = minhas[ferramenta] ?? "";
            let maiorA = { valor: 0, equipe: null as string | null };
            for (const outra of teams) {
              if (outra.id === t.id || !texto) continue;
              const v = semelhancaTextual(texto, analisesRodada.get(outra.id)?.[ferramenta] ?? "");
              if (v > maiorA.valor) maiorA = { valor: v, equipe: outra.companyName || outra.name };
            }
            const antes = analisesAnterior.get(t.id)?.[ferramenta] ?? "";
            return {
              ferramenta,
              preenchida: texto.length > 0,
              maior: maiorA.valor,
              equipe: maiorA.valor > 0 ? maiorA.equipe : null,
              anterior: anterior && texto && antes ? semelhancaTextual(texto, antes) : null,
            };
          });
        }
        let porProduto: { produto: string; maior: number; equipe: string | null; anterior: number | null }[] | undefined;
        if (modoPorProduto && produtosSeg) {
          porProduto = [];
          for (const pid of produtosSeg) {
            const minhas = opcoesDoProduto(segsRodada.get(t.id) ?? [], pid);
            if (minhas.length === 0) continue;
            let maiorP = { valor: 0, equipe: null as string | null };
            for (const outra of teams) {
              if (outra.id === t.id) continue;
              const v = semelhancaDeOpcoes(minhas, opcoesDoProduto(segsRodada.get(outra.id) ?? [], pid));
              if (v > maiorP.valor) maiorP = { valor: v, equipe: outra.companyName || outra.name };
            }
            const antes = opcoesDoProduto(segsAnterior.get(t.id) ?? [], pid);
            porProduto.push({
              produto: nomesProdutos.get(pid) ?? "Produto",
              maior: maiorP.valor,
              equipe: maiorP.valor > 0 ? maiorP.equipe : null,
              anterior: anterior && antes.length ? semelhancaDeOpcoes(minhas, antes) : null,
            });
          }
        }
        let maior = { valor: 0, equipe: null as string | null };
        for (const outra of teams) {
          if (outra.id === t.id) continue;
          const v = semelhancaTextual(meu, segs.get(outra.id) ?? "");
          if (v > maior.valor) maior = { valor: v, equipe: outra.companyName || outra.name };
        }
        const textoAnterior = anterior ? textoSeg(await storage.getMarketSegmentationsByTeamAndRound(t.id, anterior.id)) : "";
        const ferramentas: { ferramenta: string; percentualSugestaoNaoEditada: number }[] = [];
        const segLista = await storage.getMarketSegmentationsByTeamAndRound(t.id, round.id);
        const comSugestao = segLista.filter((s) => s.originalAIContent && (s.originalAIContent as any)?.marca !== MARCA_ANALISES_IA);
        if (comSugestao.length) {
          ferramentas.push({ ferramenta: "Segmentação", percentualSugestaoNaoEditada: Math.round(comSugestao.reduce((a, s) => a + (s.aiGeneratedPercentage || 0), 0) / comSugestao.length) });
        }
        if (!analisesProntas) {
          const [sw, po, pe, bc] = await Promise.all([
            storage.getSwotAnalysis(t.id, round.id),
            storage.getPorterAnalysis(t.id, round.id),
            storage.getPestelAnalysis(t.id, round.id),
            storage.getBcgAnalyses(t.id, round.id),
          ]);
          if (sw?.originalAIContent) ferramentas.push({ ferramenta: "SWOT", percentualSugestaoNaoEditada: Math.round(sw.aiGeneratedPercentage || 0) });
          if (po?.originalAIContent) ferramentas.push({ ferramenta: "Porter", percentualSugestaoNaoEditada: Math.round(po.aiGeneratedPercentage || 0) });
          if (pe?.originalAIContent) ferramentas.push({ ferramenta: "PESTEL", percentualSugestaoNaoEditada: Math.round(pe.aiGeneratedPercentage || 0) });
          if (bc[0]?.originalAIContent) ferramentas.push({ ferramenta: "BCG", percentualSugestaoNaoEditada: Math.round(bc[0].aiGeneratedPercentage || 0) });
        }
        linhas.push({
          teamId: t.id,
          equipe: t.companyName || t.name,
          segmentacaoPreenchida: porProduto ? porProduto.length > 0 : meu.length > 0,
          porProduto,
          maiorSemelhancaOutraEquipe: maior.valor,
          equipeMaisSemelhante: maior.equipe,
          semelhancaRodadaAnterior: anterior && meu && textoAnterior ? semelhancaTextual(meu, textoAnterior) : null,
          ferramentas,
          analisesEquipe,
        });
      }
      res.json({ roundId: round.id, roundNumber: round.roundNumber, analisesProntas, analisesDasEquipes, modoPorProduto, linhas });
    } catch (error: any) {
      console.error("Erro no relatório de semelhança:", error);
      res.status(500).json({ error: "Erro ao montar o relatório de semelhança" });
    }
  });

  app.post("/api/strategic-tools/track-edits", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const { toolType, teamId, roundId, originalContent, editedContent } = req.body;

    if (!toolType || !teamId || !roundId) {
      return res.status(400).json({ error: "Dados incompletos" });
    }

    const team = await storage.getTeam(teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    const userTeam = await storage.getTeamByUser(req.session.userId);
    if (!userTeam || userTeam.id !== teamId) {
      return res.status(403).json({ error: "Acesso negado" });
    }

    // Out/2026: análises entregues prontas não registram edição da equipe.
    if (["swot", "porter", "bcg", "pestel"].includes(toolType)) {
      const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
      if (await turmaComAnalisesDaIA(storage, team.classId) && (toolType === "bcg" || !(await turmaComAnalisesDasEquipes(storage, team.classId)))) {
        return res.json({ success: true, ignored: true });
      }
    }

    let updateData: any = {
      editedByUser: true,
    };

    if (originalContent && editedContent) {
      const aiGeneratedPercentage = calculateContentSimilarity(originalContent, editedContent);
      
      updateData.aiGeneratedPercentage = Math.max(0, Math.min(100, aiGeneratedPercentage));
      updateData.originalAIContent = originalContent;
    }

    try {
      let analysisFound = false;

      if (toolType === "swot") {
        const existing = await storage.getSwotAnalysis(teamId, roundId);
        if (!existing) {
          return res.status(404).json({ error: "Análise SWOT não encontrada para esta equipe/rodada" });
        }
        await storage.updateSwotAnalysis(existing.id, updateData);
        analysisFound = true;
      } else if (toolType === "porter") {
        const existing = await storage.getPorterAnalysis(teamId, roundId);
        if (!existing) {
          return res.status(404).json({ error: "Análise de Porter não encontrada para esta equipe/rodada" });
        }
        await storage.updatePorterAnalysis(existing.id, updateData);
        analysisFound = true;
      } else if (toolType === "bcg") {
        const existing = await storage.getBcgAnalyses(teamId, roundId);
        if (existing.length === 0) {
          return res.status(404).json({ error: "Análise BCG não encontrada para esta equipe/rodada" });
        }
        for (const bcgItem of existing) {
          await storage.updateBcgAnalysis(bcgItem.id, updateData);
        }
        analysisFound = true;
      } else if (toolType === "pestel") {
        const existing = await storage.getPestelAnalysis(teamId, roundId);
        if (!existing) {
          return res.status(404).json({ error: "Análise PESTEL não encontrada para esta equipe/rodada" });
        }
        await storage.updatePestelAnalysis(existing.id, updateData);
        analysisFound = true;
      } else if (toolType === "segmentacao_b2c" || toolType === "segmentacao_b2b") {
        const segmentType = toolType === "segmentacao_b2b" ? "b2b" : "b2c";
        const existing = await storage.getMarketSegmentation(teamId, roundId, segmentType);
        if (!existing) {
          return res.status(404).json({ error: "Análise de Segmentação de Mercado não encontrada para esta equipe/rodada" });
        }
        await storage.updateMarketSegmentation(existing.id, updateData);
        analysisFound = true;
      } else {
        return res.status(400).json({ error: "Tipo de ferramenta inválido. Use: swot, porter, bcg, pestel, segmentacao_b2c ou segmentacao_b2b" });
      }

      if (analysisFound) {
        res.json({ success: true, message: "Edição rastreada com sucesso" });
      }
    } catch (error) {
      console.error("Erro ao rastrear edição:", error);
      res.status(500).json({ error: "Erro ao rastrear edição" });
    }
  });

  app.get("/api/insights/market/:teamId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    const team = await storage.getTeam(req.params.teamId);
    
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    if (user?.role === "equipe") {
      const userTeam = await storage.getTeamByUser(req.session.userId);
      if (!userTeam || userTeam.id !== req.params.teamId) {
        return res.status(403).json({ error: "Acesso negado" });
      }
    }

    const classData = await storage.getClass(team.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (user?.role === "professor" && classData.professorId !== user.id) {
      return res.status(403).json({ error: "Acesso negado - não é sua turma" });
    }

    const sector = marketSectors.find(s => s.id === classData.sector);
    if (!sector) {
      return res.status(404).json({ error: "Setor não encontrado" });
    }

    const allResults = await storage.getAllResults();
    const teamResults = allResults.filter(r => r.teamId === team.id).sort((a, b) => 
      new Date(a.calculatedAt).getTime() - new Date(b.calculatedAt).getTime()
    );
    
    if (teamResults.length === 0) {
      return res.json(null);
    }

    const latestResult = teamResults[teamResults.length - 1];

    const profitabilityLevel = 
      latestResult.margin >= sector.averageMargin * 1.2 ? "excelente" :
      latestResult.margin >= sector.averageMargin ? "bom" :
      latestResult.margin >= sector.averageMargin * 0.7 ? "regular" : "baixo";

    const efficiencyLevel =
      latestResult.roi >= 60 ? "excelente" :
      latestResult.roi >= 40 ? "bom" :
      latestResult.roi >= 20 ? "regular" : "baixo";

    const customerEngagementLevel =
      turmaComNpsDoMercado(classData) ? faixaDoNps(latestResult.nps, sector.id) :
      latestResult.nps >= 50 ? "excelente" :
      latestResult.nps >= 20 ? "bom" :
      latestResult.nps >= 0 ? "regular" : "baixo";

    const marketPositionLevel =
      latestResult.marketShare >= 30 ? "excelente" :
      latestResult.marketShare >= 20 ? "bom" :
      latestResult.marketShare >= 10 ? "regular" : "baixo";

    const marketSharePosition =
      latestResult.marketShare >= 30 ? "Líder de mercado" :
      latestResult.marketShare >= 20 ? "Forte presença" :
      latestResult.marketShare >= 10 ? "Presença moderada" : "Entrada no mercado";

    const avgTicket = sector.categories[0]?.averagePrice || 100;
    const pricePositioning =
      latestResult.ticketMedio >= avgTicket * 1.3 ? "Premium" :
      latestResult.ticketMedio >= avgTicket * 0.9 ? "Competitivo" : "Penetração";

    const brandStrength =
      latestResult.brandPerception >= 80 ? "Muito forte" :
      latestResult.brandPerception >= 60 ? "Forte" :
      latestResult.brandPerception >= 40 ? "Moderada" : "Fraca";

    // Buscar eventos de mercado relevantes
    const rounds = await storage.getRoundsByClass(classData.id);
    const latestRound = rounds
      .sort((a, b) => b.roundNumber - a.roundNumber)
      .find(r => r.id === latestResult.roundId);
    
    const marketEvents = latestRound 
      ? await storage.getMarketEventsByRound(latestRound.id)
      : [];

    // Out/2026 (decisão do professor): o sistema não dá recomendações de
    // ação ao aluno — ele interpreta os dados e decide. A geração antiga
    // fica desligada (e sem custo de IA); a tela esconde o cartão vazio.
    const RECOMENDACOES_AO_ALUNO = false;
    let recommendations: any[] = [];
    if (RECOMENDACOES_AO_ALUNO) {
    let usedFallback = false;
    
    try {
      const { generateRecommendations } = await import("./services/aiRecommendations");
      const aiRecs = await generateRecommendations({
        result: latestResult,
        classData,
        teamData: team,
        marketEvents,
        previousResults: teamResults.slice(0, -1), // Todos menos o último
      });
      
      recommendations = aiRecs.map(rec => ({
        priority: rec.priority,
        category: rec.category,
        title: rec.title,
        description: rec.description,
        actionableSteps: rec.actionableSteps,
        expectedImpact: rec.expectedImpact,
      }));
    } catch (error) {
      console.error("Erro ao gerar recomendações com IA, usando fallback:", error);
      usedFallback = true;
    }
    
    // Se IA falhou ou retornou vazio, usar fallback baseado em regras
    if (usedFallback || recommendations.length === 0) {
      if (recommendations.length === 0) {
        console.warn("IA retornou array vazio, usando fallback");
      }
      
      // Fallback para recomendações baseadas em regras
      if (latestResult.margin < sector.averageMargin * 0.8) {
        recommendations.push({
          priority: "alta",
          category: "Lucratividade",
          title: "Melhorar margem de lucro",
          description: `Sua margem (${latestResult.margin.toFixed(1)}%) está abaixo da média do setor (${sector.averageMargin}%). Considere revisar custos operacionais ou ajustar precificação.`,
          actionableSteps: ["Analisar custos operacionais", "Revisar estratégia de precificação"],
          expectedImpact: "Aumento da margem de lucro"
        });
      }

      if (latestResult.razaoLtvCac < 3) {
        recommendations.push({
          priority: "alta",
          category: "Eficiência",
          title: "Otimizar aquisição de clientes",
          description: `Razão LTV/CAC de ${latestResult.razaoLtvCac.toFixed(2)} está abaixo do ideal (>3). Reduza CAC ou aumente LTV através de fidelização.`,
          actionableSteps: ["Otimizar campanhas de marketing", "Implementar programa de fidelidade"],
          expectedImpact: "Melhoria na razão LTV/CAC"
        });
      }

      if (latestResult.nps < 20) {
        recommendations.push({
          priority: "alta",
          category: "Satisfação",
          title: "Aumentar satisfação do cliente",
          description: `NPS de ${latestResult.nps.toFixed(0)} indica baixa lealdade. Foque em melhorar qualidade do produto e atendimento.`,
          actionableSteps: ["Melhorar qualidade do produto", "Aprimorar atendimento ao cliente"],
          expectedImpact: "Aumento do NPS e retenção"
        });
      }

      if (recommendations.length === 0) {
        recommendations.push({
          priority: "baixa",
          category: "Manutenção",
          title: "Manter performance",
          description: "Sua equipe está performando bem! Continue monitorando KPIs e ajustando estratégias conforme necessário.",
          actionableSteps: ["Monitorar KPIs regularmente", "Ajustar estratégias conforme necessário"],
          expectedImpact: "Manutenção da performance"
        });
      }
    }
    }

    const insights = {
      sectorInfo: {
        name: sector.name,
        description: sector.description,
        averageMargin: sector.averageMargin,
        growthTrend: sector.growthRate >= 7 ? "Alto crescimento" : sector.growthRate >= 4 ? "Crescimento moderado" : "Crescimento estável",
        mainChallenges: sector.challenges,
        opportunities: sector.opportunities,
      },
      teamPerformance: {
        profitabilityLevel,
        efficiencyLevel,
        customerEngagementLevel,
        marketPositionLevel,
      },
      competitiveAnalysis: {
        marketSharePosition,
        pricePositioning,
        brandStrength,
      },
      recommendations: recommendations.slice(0, 5),
    };

    res.json(insights);
  });

  // Nov/2026 (correções da Rodada 3): relatório didático do professor, por
  // equipe, de uma rodada encerrada. Calculado na hora a partir do que já está
  // gravado; só leitura (não grava nem altera resultados).
  // Dez/2026: turma de demonstração (alunos e equipes fictícios) — só professor.
  app.post("/api/professor/turma-demonstracao", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    try {
      const setorPedido = typeof req.body?.setor === "string" ? req.body.setor : "eletronicos";
      if (SETORES_FORA_DE_OFERTA.has(setorPedido)) {
        return res.status(400).json({ error: "Este setor não está disponível para turmas novas." });
      }
      const { criarTurmaDemonstracao } = await import("./services/turmaDemonstracao");
      res.json(await criarTurmaDemonstracao(storage, user, req.body ?? {}));
    } catch (error: any) {
      console.error("Erro ao criar turma de demonstração:", error);
      res.status(500).json({ error: "Não foi possível criar a turma de demonstração." });
    }
  });

  app.delete("/api/professor/turma-demonstracao/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    try {
      const { apagarTurmaDemonstracao } = await import("./services/turmaDemonstracao");
      const r = await apagarTurmaDemonstracao(storage, user, req.params.classId);
      if (!r.ok) return res.status(r.status).json({ error: r.erro });
      res.json(r);
    } catch (error: any) {
      console.error("Erro ao apagar turma de demonstração:", error);
      res.status(500).json({ error: "Não foi possível apagar a turma de demonstração." });
    }
  });

  // Dez/2026 (item 6.3): simulação completa do mercado — só leitura, só professor.
  // Reprocessa uma rodada encerrada e compara com o resultado gravado. Não grava nada.
  app.get("/api/professor/simulacao/:classId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== classData.id) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }
    if (round.status !== "completed" || round.isPractice) {
      return res.status(409).json({ error: "A simulação só vale para rodadas encerradas que contam nota." });
    }
    try {
      const { rodadaNoMotorCompetitivo } = await import("./services/roundCompletionCompetitive");
      if (!(await rodadaNoMotorCompetitivo(storage, round))) {
        return res.status(409).json({ error: "Esta rodada não foi calculada pelo motor de mercado competitivo." });
      }
      const { simularRodada } = await import("./services/simulacaoMercado");
      const variante = typeof req.query.variante === "string" && req.query.variante ? req.query.variante : null;
      const { VARIANTES } = await import("./services/regrasMotor");
      if (variante && !VARIANTES.some((v) => v.id === variante)) {
        return res.status(400).json({ error: "Regra alternativa desconhecida." });
      }
      res.json(await simularRodada(storage, classData, round, variante));
    } catch (error: any) {
      console.error("Erro na simulação da rodada:", error);
      res.status(500).json({ error: "Não foi possível simular esta rodada." });
    }
  });

  app.get("/api/professor/relatorio/:classId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }
    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== classData.id) {
      return res.status(404).json({ error: "Rodada não encontrada" });
    }
    if (round.status !== "completed") {
      return res.status(409).json({ error: "O relatório fica disponível depois que a rodada é encerrada." });
    }
    try {
      const { montarRelatorioDaRodada } = await import("./services/relatorioProfessor");
      res.json(await montarRelatorioDaRodada(storage, classData, round));
    } catch (error: any) {
      console.error("Erro ao montar o relatório do professor:", error);
      res.status(500).json({ error: "Não foi possível montar o relatório desta rodada." });
    }
  });

  // Nov/2026 (correções da Rodada 3): análise de concorrentes da equipe,
  // calculada a partir do mercado da rodada anterior e de marcas reais com
  // fonte. Só leitura.
  // Nov/2026: relatório gerencial da rodada em PDF (substitui o feedback da IA).
  // Montado só com os números gravados no fechamento; nada é alterado.
  const enviarRelatorioGerencial = async (res: any, classData: any, team: any, round: any) => {
    const { montarRelatorioGerencial } = await import("./services/relatorioGerencial");
    const { gerarRelatorioGerencialPDF } = await import("./services/relatorioGerencialPDF");
    const dados = await montarRelatorioGerencial(storage, classData, team, round);
    const nome = `Relatorio_gerencial_R${round.roundNumber}_${String(dados.empresa).normalize("NFD").replace(/[^A-Za-z0-9]+/g, "_")}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nome}"`);
    gerarRelatorioGerencialPDF(dados).pipe(res);
  };

  app.get("/api/professor/relatorio-gerencial/:classId/:roundId/:teamId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") return res.status(403).json({ error: "Acesso negado - apenas professores" });
    const classData = await storage.getClass(req.params.classId);
    if (!classData) return res.status(404).json({ error: "Turma não encontrada" });
    if (classData.professorId !== user.id) return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== classData.id) return res.status(404).json({ error: "Rodada não encontrada" });
    if (round.status !== "completed") return res.status(409).json({ error: "O relatório fica disponível depois que a rodada é encerrada." });
    const team = await storage.getTeam(req.params.teamId);
    if (!team || team.classId !== classData.id) return res.status(404).json({ error: "Equipe não encontrada" });
    try {
      await enviarRelatorioGerencial(res, classData, team, round);
    } catch (error: any) {
      console.error("Erro ao gerar o relatório gerencial (professor):", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar o relatório desta rodada." });
    }
  });

  app.get("/api/team/relatorio-gerencial/pendente", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    // No modo "Ver como equipe" o professor nunca é bloqueado.
    if (req.session.verComoEquipe) return res.json({ pendente: null });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.json({ pendente: null });
    try {
      const { relatorioPendenteDoAluno } = await import("./services/relatorioGerencial");
      res.json({ pendente: await relatorioPendenteDoAluno(storage, team, req.session.userId) });
    } catch (error: any) {
      console.error("Erro ao verificar o relatório pendente:", error);
      res.json({ pendente: null });
    }
  });

  // Lista das rodadas encerradas com relatório disponível para a equipe.
  app.get("/api/team/relatorios-gerenciais", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.json([]);
    const rodadas = (await storage.getRoundsByClass(team.classId))
      .filter((r) => r.status === "completed" && !r.isPractice)
      .sort((a, b) => b.roundNumber - a.roundNumber);
    const lista = [];
    for (const r of rodadas) {
      const tem = (await storage.getResultsByRound(r.id)).some((x: any) => x.teamId === team.id);
      if (tem) lista.push({ roundId: r.id, rodada: r.roundNumber, encerradaEm: r.endedAt });
    }
    res.json(lista);
  });

  // Nov/2026 (aprovado pelo professor em 24/11): incoerências da última rodada
  // encerrada, marcando as que se repetem da anterior. Mesmos dados do resumo
  // do relatório gerencial; só leitura.
  app.get("/api/team/incoerencias-repetidas", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.json(null);
    const classData = await storage.getClass(team.classId);
    if (!classData) return res.json(null);
    try {
      const rodadas = (await storage.getRoundsByClass(team.classId))
        .filter((r) => r.status === "completed" && !r.isPractice)
        .sort((a, b) => b.roundNumber - a.roundNumber);
      for (const r of rodadas) {
        const tem = (await storage.getResultsByRound(r.id)).some((x: any) => x.teamId === team.id);
        if (!tem) continue;
        const { montarRelatorioGerencial } = await import("./services/relatorioGerencial");
        const dados = await montarRelatorioGerencial(storage, classData, team, r);
        return res.json({ rodada: r.roundNumber, ...dados.resumo });
      }
      res.json(null);
    } catch (error: any) {
      console.error("Erro ao montar as incoerências repetidas:", error);
      res.json(null);
    }
  });

  app.get("/api/team/relatorio-gerencial/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.status(404).json({ error: "Equipe não encontrada" });
    const classData = await storage.getClass(team.classId);
    if (!classData) return res.status(404).json({ error: "Turma não encontrada" });
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== team.classId) return res.status(404).json({ error: "Rodada não encontrada" });
    if (round.status !== "completed" || round.isPractice) return res.status(409).json({ error: "O relatório fica disponível depois que a rodada é encerrada." });
    try {
      const quemBaixa = req.session.userId; // lido antes do envio: no modo "Ver como equipe" a sessão volta ao professor no fim da resposta
      await enviarRelatorioGerencial(res, classData, team, round);
      // No modo "Ver como equipe" o professor baixa sem registrar em nome do
      // aluno; só em turma DEMO, como membro fictício, o registro é gravado.
      if (!req.session.verComoEquipe || req.session.verComoEquipe.membroId) {
        await storage.logRoundAccess(round.id, team.classId, quemBaixa, "equipe", "relatorio_baixado");
      }
    } catch (error: any) {
      console.error("Erro ao gerar o relatório gerencial (equipe):", error);
      if (!res.headersSent) res.status(500).json({ error: "Não foi possível gerar o relatório desta rodada." });
    }
  });

  app.get("/api/team/analise-concorrentes", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    const classData = await storage.getClass(team.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }
    try {
      const { montarAnaliseConcorrentes } = await import("./services/analiseConcorrentes");
      res.json(await montarAnaliseConcorrentes(storage, classData, team));
    } catch (error: any) {
      console.error("Erro ao montar a análise de concorrentes:", error);
      res.status(500).json({ error: "Não foi possível montar a análise de concorrentes." });
    }
  });

  app.get("/api/professor/analytics/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta turma" });
    }

    // Buscar dados da turma
    const teams = await storage.getTeamsByClass(req.params.classId);
    const rounds = await storage.getRoundsByClass(req.params.classId);
    const completedRounds = rounds.filter(r => r.status === "completed");
    const allResults = await storage.getAllResults();
    
    // Filtrar resultados desta turma
    const classResults = allResults.filter(result => 
      teams.some(team => team.id === result.teamId)
    );

    // Métricas gerais da turma
    const totalTeams = teams.length;
    const totalStudents = teams.reduce((sum, team) => sum + team.memberIds.length, 0);
    const averageBudget = teams.length > 0 
      ? teams.reduce((sum, team) => sum + team.budget, 0) / teams.length 
      : 0;

    // Evolução temporal dos KPIs (por rodada)
    const kpiEvolution = completedRounds.map(round => {
      const roundResults = classResults.filter(r => r.roundId === round.id);
      
      if (roundResults.length === 0) {
        return {
          roundNumber: round.roundNumber,
          roundId: round.id,
          avgProfit: 0,
          avgRevenue: 0,
          avgMarketShare: 0,
          avgNPS: 0,
          avgROI: 0,
          teamsSubmitted: 0,
        };
      }

      return {
        roundNumber: round.roundNumber,
        roundId: round.id,
        avgProfit: roundResults.reduce((sum, r) => sum + r.profit, 0) / roundResults.length,
        avgRevenue: roundResults.reduce((sum, r) => sum + r.revenue, 0) / roundResults.length,
        avgMarketShare: roundResults.reduce((sum, r) => sum + r.marketShare, 0) / roundResults.length,
        avgNPS: roundResults.reduce((sum, r) => sum + r.nps, 0) / roundResults.length,
        avgROI: roundResults.reduce((sum, r) => sum + r.roi, 0) / roundResults.length,
        teamsSubmitted: roundResults.length,
      };
    });

    // Rankings das equipes (baseado na última rodada completa)
    const lastCompletedRound = completedRounds[completedRounds.length - 1];
    let rankings = {
      byProfit: [] as any[],
      byMarketShare: [] as any[],
      byNPS: [] as any[],
      byROI: [] as any[],
    };

    if (lastCompletedRound) {
      const lastRoundResults = classResults
        .filter(r => r.roundId === lastCompletedRound.id)
        .map(result => {
          const team = teams.find(t => t.id === result.teamId);
          return {
            teamId: result.teamId,
            teamName: team?.name || "Equipe Desconhecida",
            companyName: team?.companyName,
            profit: result.profit,
            marketShare: result.marketShare,
            nps: result.nps,
            roi: result.roi,
            revenue: result.revenue,
            margin: result.margin,
          };
        });

      rankings.byProfit = [...lastRoundResults].sort((a, b) => b.profit - a.profit).slice(0, 10);
      rankings.byMarketShare = [...lastRoundResults].sort((a, b) => b.marketShare - a.marketShare).slice(0, 10);
      rankings.byNPS = [...lastRoundResults].sort((a, b) => b.nps - a.nps).slice(0, 10);
      rankings.byROI = [...lastRoundResults].sort((a, b) => b.roi - a.roi).slice(0, 10);
    }

    // Indicadores de engajamento
    const engagementMetrics = await Promise.all(
      teams.map(async (team) => {
        const teamRounds = completedRounds.length;
        const marketingMixes = await Promise.all(
          completedRounds.map(round => storage.getMarketingMix(team.id, round.id))
        );
        
        const submittedMixes = marketingMixes.filter(mix => mix && mix.submittedAt).length;
        const submissionRate = teamRounds > 0 ? (submittedMixes / teamRounds) * 100 : 0;

        // Checar conclusão de ferramentas estratégicas na última rodada
        let toolsCompleted = 0;
        if (lastCompletedRound) {
          const [swot, porter, bcg, pestel, segmentationList] = await Promise.all([
            storage.getSwotAnalysis(team.id, lastCompletedRound.id),
            storage.getPorterAnalysis(team.id, lastCompletedRound.id),
            storage.getBcgAnalyses(team.id, lastCompletedRound.id),
            storage.getPestelAnalysis(team.id, lastCompletedRound.id),
            storage.getMarketSegmentationsByTeamAndRound(team.id, lastCompletedRound.id),
          ]);

          if (swot) toolsCompleted++;
          if (porter) toolsCompleted++;
          if (bcg && bcg.length > 0) toolsCompleted++;
          if (pestel) toolsCompleted++;
          if (isSegmentationComplete(segmentationList, classData.businessType)) toolsCompleted++;
        }

        return {
          teamId: team.id,
          teamName: team.name,
          submissionRate,
          strategicToolsCompleted: toolsCompleted,
          totalMembers: team.memberIds.length,
        };
      })
    );

    const avgSubmissionRate = engagementMetrics.length > 0
      ? engagementMetrics.reduce((sum, m) => sum + m.submissionRate, 0) / engagementMetrics.length
      : 0;

    const avgToolsCompleted = engagementMetrics.length > 0
      ? engagementMetrics.reduce((sum, m) => sum + m.strategicToolsCompleted, 0) / engagementMetrics.length
      : 0;

    const analytics = {
      classInfo: {
        id: classData.id,
        name: classData.name,
        sector: classData.sector,
        totalTeams,
        totalStudents,
        totalRounds: rounds.length,
        completedRounds: completedRounds.length,
        averageBudget,
      },
      kpiEvolution,
      rankings,
      engagement: {
        overall: {
          avgSubmissionRate,
          avgToolsCompleted,
        },
        byTeam: engagementMetrics,
      },
    };

    res.json(analytics);
  });

  // Endpoint para professor visualizar análises estratégicas de uma equipe específica
  app.get("/api/professor/strategy/team/:teamId/round/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    const { teamId, roundId } = req.params;

    // Verificar se a equipe existe e pertence a uma turma do professor
    const team = await storage.getTeam(teamId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    const classData = await storage.getClass(team.classId);
    if (!classData || classData.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para acessar esta equipe" });
    }

    const [swot, porter, bcgList, pestel, segmentationList] = await Promise.all([
      storage.getSwotAnalysis(teamId, roundId),
      storage.getPorterAnalysis(teamId, roundId),
      storage.getBcgAnalyses(teamId, roundId),
      storage.getPestelAnalysis(teamId, roundId),
      storage.getMarketSegmentationsByTeamAndRound(teamId, roundId),
    ]);

    const segmentation = {
      b2c: segmentationList.find(s => s.segmentType === "b2c" && !s.productId),
      b2b: segmentationList.find(s => s.segmentType === "b2b" && !s.productId),
      // E1 (nov/2026): segmentação por produto (tópicos).
      porProduto: segmentationList.filter(s => !!s.productId),
    };

    // Out/2026: indica à tela que SWOT, Porter, BCG e PESTEL são entregues
    // prontas (somente leitura). Campo novo; os demais seguem iguais.
    const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
    const analisesDaIA = await turmaComAnalisesDaIA(storage, team.classId);
    const analisesDasEquipes = await turmaComAnalisesDasEquipes(storage, team.classId);

    res.json({ swot, porter, bcg: bcgList, pestel, segmentation, analisesDaIA, analisesDasEquipes });
  });

  app.get("/api/admin/results", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }
    const { teamIds } = await getProfessorScope(user.id);
    const results = (await storage.getAllResults()).filter(r => teamIds.has(r.teamId));
    res.json(results);
  });

  app.get("/api/strategy/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    // Dez/2026 (itens 10 e 16): ao abrir a janela entre rodadas, a rodada
    // seguinte recebe as análises herdadas da equipe e a BCG calculada.
    const jl = await import("./services/janelaAnalises");
    const janela = await jl.janelaAberta(storage, team.classId);
    const emJanela = !!janela && janela.round.id === req.params.roundId;
    if (emJanela) await jl.herdarParaAJanela(storage, janela!);

    const [swot, porter, bcgList, pestel, segmentationList] = await Promise.all([
      storage.getSwotAnalysis(team.id, req.params.roundId),
      storage.getPorterAnalysis(team.id, req.params.roundId),
      storage.getBcgAnalyses(team.id, req.params.roundId),
      storage.getPestelAnalysis(team.id, req.params.roundId),
      storage.getMarketSegmentationsByTeamAndRound(team.id, req.params.roundId),
    ]);

    const segmentation = {
      b2c: segmentationList.find(s => s.segmentType === "b2c" && !s.productId),
      b2b: segmentationList.find(s => s.segmentType === "b2b" && !s.productId),
      // E1 (nov/2026): segmentação por produto (tópicos).
      porProduto: segmentationList.filter(s => !!s.productId),
    };

    // Out/2026: indica à tela que SWOT, Porter, BCG e PESTEL são entregues
    // prontas (somente leitura). Campo novo; os demais seguem iguais.
    const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
    const analisesDaIA = await turmaComAnalisesDaIA(storage, team.classId);
    const analisesDasEquipes = await turmaComAnalisesDasEquipes(storage, team.classId);

    // Nov/2026 (pedido do professor, 18/11): as análises prontas são geradas
    // 180 minutos antes da abertura para o professor conferir; o aluno só as
    // vê quando a rodada abre. O professor em "Ver como equipe" vê antes.
    if (analisesDaIA && !req.session.verComoEquipe) {
      const rodada = await storage.getRound(req.params.roundId);
      if (rodada && rodada.status !== "active" && rodada.status !== "completed") {
        return analisesDasEquipes
          ? res.json({ swot, porter, bcg: emJanela ? bcgList : [], pestel, segmentation, analisesDaIA, analisesDasEquipes })
          : res.json({ swot: undefined, porter: undefined, bcg: [], pestel: undefined, segmentation, analisesDaIA });
      }
    }

    res.json({ swot, porter, bcg: bcgList, pestel, segmentation, analisesDaIA, analisesDasEquipes });
  });

  // Dez/2026 (item 16, professor em 09/12): posicionamento — como a equipe
  // quer que o consumidor veja cada produto e como o consumidor vê
  // (server/services/posicionamento.ts; Kotler e Armstrong, 2015, cap. 7).
  async function contextoPosicionamento(userId: string, roundId: string) {
    const team = await storage.getTeamByUser(userId);
    if (!team) return { erro: [404, "Equipe não encontrada"] as const };
    const round = await storage.getRound(roundId);
    if (!round || round.classId !== team.classId) return { erro: [404, "Rodada não encontrada"] as const };
    const classData = await storage.getClass(team.classId);
    const { turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
    if (!classData || !(await turmaComAnalisesDasEquipes(storage, team.classId))) return { erro: [403, "Disponível só nas turmas novas."] as const };
    return { team, round, classData };
  }

  app.get("/api/team/posicionamento/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoPosicionamento(req.session.userId, req.params.roundId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const { team, round, classData } = ctx as Exclude<typeof ctx, { erro: any }>;
      const ps = await import("./services/posicionamento");
      const { produtosDaRodada } = await import("./services/analisesDaIA");
      const { categoriaDoProduto } = await import("./services/marketBulletin");
      const produtos = (await produtosDaRodada(storage, classData, round, team.id)).map((p) => ({
        id: p.id, nome: p.name, categoriaId: categoriaDoProduto(classData.sector, p)?.id ?? null,
      }));
      const { declaracoes, herdadoDaRodada } = await ps.declaracoesComHeranca(storage, team, round);
      const mapas = await ps.mapasPercebidos(storage, classData, team, round);
      const { rodadaAceitaAnalises } = await import("./services/janelaAnalises");
      const aberta = await rodadaAceitaAnalises(storage, round);
      res.json({
        produtos, declaracoes, herdadoDaRodada, mapas, faixaIgual: ps.FAIXA_IGUAL,
        rodadaAberta: aberta,
        souLider: !!team.leaderId && team.leaderId === req.session.userId,
        temLider: !!team.leaderId,
      });
    } catch (error) {
      console.error("Erro ao montar o posicionamento:", error);
      res.status(500).json({ error: "Não foi possível carregar o posicionamento." });
    }
  });

  app.post("/api/team/posicionamento", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoPosicionamento(req.session.userId, String(req.body?.roundId ?? ""));
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const { team, round, classData } = ctx as Exclude<typeof ctx, { erro: any }>;
      // Pendências 13/18/25: nas turmas com funções, só o responsável grava a parte.
      { const { recusaParte } = await import("./services/funcoesEquipe"); const recusa = await recusaParte(storage, team, round.id, req.session.userId!, "posicionamento"); if (recusa) return res.status(recusa[0]).json({ error: recusa[1] }); }
      const { rodadaAceitaAnalises } = await import("./services/janelaAnalises");
      if (!(await rodadaAceitaAnalises(storage, round))) return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
      const ps = await import("./services/posicionamento");
      const v = ps.validarDeclaracao(req.body);
      if (!v.ok) return res.status(400).json({ error: v.erro });
      const { produtosDaRodada } = await import("./services/analisesDaIA");
      if (!(await produtosDaRodada(storage, classData, round, team.id)).some((p) => p.id === v.d.productId)) {
        return res.status(400).json({ error: "Produto inválido para esta rodada" });
      }
      await ps.gravarDeclaracao(team.id, round.id, req.session.userId, v.d);
      { const { marcarEntrega } = await import("./services/funcoesEquipe"); await marcarEntrega(team, round.id, req.session.userId!, "posicionamento"); }
      await storage.logRoundAccess(round.id, team.classId, req.session.userId, "equipe", "posicionamento_saved");
      res.json({ ok: true });
    } catch (error) {
      console.error("Erro ao gravar o posicionamento:", error);
      res.status(500).json({ error: "Não foi possível gravar o posicionamento." });
    }
  });

  // Linhas de produtos (professor, 14/12/2026): 2ª versão de um produto (services/versoesProduto.ts).
  app.get("/api/team/versoes/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const team = await storage.getTeamByUser(req.session.userId);
      const round = team ? await storage.getRound(req.params.roundId) : undefined;
      const classData = team ? await storage.getClass(team.classId) : undefined;
      if (!team || !classData || !round || round.classId !== team.classId) return res.status(404).json({ error: "Rodada não encontrada" });
      const { situacaoDasVersoes } = await import("./services/versoesProduto");
      res.json({ versoes: await situacaoDasVersoes(storage, classData, team, round) });
    } catch (error) {
      console.error("Erro ao listar as versões:", error);
      res.status(500).json({ error: "Não foi possível carregar as versões dos produtos." });
    }
  });

  app.post("/api/team/versoes/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const team = await storage.getTeamByUser(req.session.userId);
      const round = team ? await storage.getRound(req.params.roundId) : undefined;
      const classData = team ? await storage.getClass(team.classId) : undefined;
      if (!team || !classData || !round || round.classId !== team.classId) return res.status(404).json({ error: "Rodada não encontrada" });
      if (recusaSeNaoLider(team, req.session.userId, res)) return;
      if (round.status !== "active") return res.status(400).json({ error: "As versões dos produtos só mudam com a rodada aberta." });
      const { alterarVersao } = await import("./services/versoesProduto");
      const erro = await alterarVersao(storage, classData, team, round, req.session.userId, String(req.body?.produtoId ?? ""), String(req.body?.acao ?? ""));
      if (erro) return res.status(400).json({ error: erro });
      await storage.logRoundAccess(round.id, team.classId, req.session.userId, "equipe", `versao_${req.body.acao}:${req.body.produtoId}`);
      res.json({ ok: true });
    } catch (error) {
      console.error("Erro ao alterar a versão:", error);
      res.status(500).json({ error: "Não foi possível gravar a mudança." });
    }
  });

  // Pendências 13, 18 e 25 (professor, 09/12/2026): funções da rodada.
  app.get("/api/team/funcoes/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.status(404).json({ error: "Equipe não encontrada" });
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== team.classId) return res.status(404).json({ error: "Rodada não encontrada" });
    const { funcoesDaRodada } = await import("./services/funcoesEquipe");
    res.json(await funcoesDaRodada(storage, team, round.id, req.session.userId));
  });

  app.post("/api/team/funcoes/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.status(404).json({ error: "Equipe não encontrada" });
    if (recusaSeNaoLider(team, req.session.userId!, res)) return;
    const round = await storage.getRound(req.params.roundId);
    if (!round || round.classId !== team.classId) return res.status(404).json({ error: "Rodada não encontrada" });
    const { rodadaAceitaAnalises } = await import("./services/janelaAnalises");
    if (!(await rodadaAceitaAnalises(storage, round))) return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
    const fe = await import("./services/funcoesEquipe");
    if (!(await fe.funcoesAtivas(storage, team.classId))) return res.status(400).json({ error: "Esta turma não usa funções por membro." });
    const mapa = req.body?.funcoes;
    if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) return res.status(400).json({ error: "Informe o responsável por cada parte." });
    const erro = await fe.definirFuncoes(team, round.id, req.session.userId, mapa as Record<string, string>);
    if (erro) return res.status(400).json({ error: erro });
    await storage.logRoundAccess(round.id, team.classId, req.session.userId, "equipe", "funcoes_definidas");
    res.json(await fe.funcoesDaRodada(storage, team, round.id, req.session.userId));
  });

  // Dez/2026 (itens 10 e 16): janela entre rodadas aberta para a turma da equipe.
  app.get("/api/team/janela-analises", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) return res.json({ aberta: false });
    const { janelaAberta } = await import("./services/janelaAnalises");
    const j = await janelaAberta(storage, team.classId);
    res.json(j ? { aberta: true, roundId: j.round.id, roundNumber: j.round.roundNumber, rodadaFechada: j.rodadaFechada, ate: j.ate ? j.ate.toISOString() : null } : { aberta: false });
  });

  app.post("/api/strategy/swot", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    { const { recusaParte } = await import("./services/funcoesEquipe"); const recusa = await recusaParte(storage, team, String(req.body?.roundId ?? ""), req.session.userId!, "swot"); if (recusa) return res.status(recusa[0]).json({ error: recusa[1] }); }

    // Out/2026: com análises prontas da rodada, SWOT, Porter, BCG e PESTEL são somente leitura.
    {
      const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
      // Dez/2026 (item 10): nas turmas novas, SWOT, 5 Forças e PESTEL são da equipe.
      if (await turmaComAnalisesDaIA(storage, team.classId) && !(await turmaComAnalisesDasEquipes(storage, team.classId))) {
        return res.status(403).json({ error: "Esta análise é entregue pronta a cada rodada e não pode ser alterada pela equipe." });
      }
    }

    try {
      const data = insertSwotSchema.parse(req.body);

      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      // Dez/2026 (itens 10 e 16): turmas novas também gravam na janela entre rodadas.
      if (!(await (await import("./services/janelaAnalises")).rodadaAceitaAnalises(storage, round))) {
        return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
      }

      const existing = await storage.getSwotAnalysis(team.id, data.roundId);

      let swot;
      if (existing) {
        swot = await storage.updateSwotAnalysis(existing.id, data);
      } else {
        swot = await storage.createSwotAnalysis({ ...data, teamId: team.id });
      }

      { const { marcarEntrega } = await import("./services/funcoesEquipe"); await marcarEntrega(team, data.roundId, req.session.userId!, "swot"); }
      await storage.logRoundAccess(data.roundId, team.classId, req.session.userId, "equipe", "swot_saved");

      res.json(swot);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Dez/2026 (item 10, turmas novas): leitura qualitativa das 5 Forças da equipe.
  async function contextoLeituraPorter(userId: string, roundId: string) {
    const team = await storage.getTeamByUser(userId);
    if (!team) return { erro: [404, "Equipe não encontrada"] as const };
    const { turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
    if (!(await turmaComAnalisesDasEquipes(storage, team.classId))) return { erro: [403, "Esta leitura não está disponível nesta turma."] as const };
    const round = await storage.getRound(roundId);
    if (!round || round.classId !== team.classId) return { erro: [404, "Rodada não encontrada"] as const };
    return { team, round };
  }

  app.get("/api/strategy/porter/leitura/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoLeituraPorter(req.session.userId, req.params.roundId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const lp = await import("./services/leituraPorter");
      const ultima = await lp.ultimaLeitura(ctx.team!.id, ctx.round!.id);
      const porter = await storage.getPorterAnalysis(ctx.team!.id, ctx.round!.id);
      res.json({
        leitura: ultima?.leitura ?? null,
        feitas: ultima?.feitas ?? 0,
        limite: lp.LEITURAS_POR_RODADA,
        desatualizada: !!ultima && !!porter && ultima.leitura.hash !== lp.hashDaAnalise(porter as any),
      });
    } catch (error) {
      console.error("Erro ao consultar a leitura das 5 Forças:", error);
      res.status(500).json({ error: "Erro ao consultar a leitura" });
    }
  });

  app.post("/api/strategy/porter/leitura", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoLeituraPorter(req.session.userId, String(req.body?.roundId ?? ""));
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const team = ctx.team!, round = ctx.round!;
      const lp = await import("./services/leituraPorter");
      const porter = await storage.getPorterAnalysis(team.id, round.id);
      if (!porter) return res.status(409).json({ error: "Salve a análise das 5 Forças antes de pedir a leitura." });
      const ultima = await lp.ultimaLeitura(team.id, round.id);
      if (ultima && ultima.leitura.hash === lp.hashDaAnalise(porter as any)) return res.json({ leitura: ultima.leitura, feitas: ultima.feitas, limite: lp.LEITURAS_POR_RODADA, desatualizada: false });
      if ((ultima?.feitas ?? 0) >= lp.LEITURAS_POR_RODADA) return res.status(429).json({ error: `A equipe já usou as ${lp.LEITURAS_POR_RODADA} leituras desta rodada.` });
      const classData = await storage.getClass(team.classId);
      const { montarAnaliseConcorrentes } = await import("./services/analiseConcorrentes");
      const analise = classData ? await montarAnaliseConcorrentes(storage, classData, team) : null;
      const fatores = (analise?.produtos ?? []).map((p: any) => ({ produto: p.produto, fatores: (p.fatoresPorter ?? []) as { forca: string; fator: string; dado: string | null }[] }));
      const { pedirJson } = await import("./services/analisesDaIA");
      const leitura = await lp.lerAnalisePorter(porter as any, fatores, pedirJson);
      await lp.gravarLeitura(team.id, round.id, leitura);
      res.json({ leitura, feitas: (ultima?.feitas ?? 0) + 1, limite: lp.LEITURAS_POR_RODADA, desatualizada: false });
    } catch (error) {
      console.error("Erro na leitura das 5 Forças:", error);
      res.status(500).json({ error: "Não foi possível fazer a leitura agora. Tente de novo em alguns minutos." });
    }
  });

  // Dez/2026 (item 10, retorno de clareza; turmas novas): leitura de clareza
  // da SWOT escrita pela equipe (server/services/leituraSwot.ts).
  app.get("/api/strategy/swot/leitura/:roundId", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoLeituraPorter(req.session.userId, req.params.roundId);
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const ls = await import("./services/leituraSwot");
      const ultima = await ls.ultimaLeituraSwot(ctx.team!.id, ctx.round!.id);
      const swot = await storage.getSwotAnalysis(ctx.team!.id, ctx.round!.id);
      res.json({
        leitura: ultima?.leitura ?? null,
        feitas: ultima?.feitas ?? 0,
        limite: ls.LEITURAS_SWOT_POR_RODADA,
        desatualizada: !!ultima && !!swot && ultima.leitura.hash !== ls.hashDaSwot(swot as any),
      });
    } catch (error) {
      console.error("Erro ao consultar a leitura da SWOT:", error);
      res.status(500).json({ error: "Erro ao consultar a leitura" });
    }
  });

  app.post("/api/strategy/swot/leitura", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
    try {
      const ctx = await contextoLeituraPorter(req.session.userId, String(req.body?.roundId ?? ""));
      if ("erro" in ctx && ctx.erro) return res.status(ctx.erro[0]).json({ error: ctx.erro[1] });
      const team = ctx.team!, round = ctx.round!;
      const ls = await import("./services/leituraSwot");
      const swot = await storage.getSwotAnalysis(team.id, round.id);
      if (!swot) return res.status(409).json({ error: "Salve a análise SWOT antes de pedir a leitura." });
      const ultima = await ls.ultimaLeituraSwot(team.id, round.id);
      if (ultima && ultima.leitura.hash === ls.hashDaSwot(swot as any)) return res.json({ leitura: ultima.leitura, feitas: ultima.feitas, limite: ls.LEITURAS_SWOT_POR_RODADA, desatualizada: false });
      if ((ultima?.feitas ?? 0) >= ls.LEITURAS_SWOT_POR_RODADA) return res.status(429).json({ error: `A equipe já usou as ${ls.LEITURAS_SWOT_POR_RODADA} leituras desta rodada.` });
      const { pedirJson } = await import("./services/analisesDaIA");
      const leitura = await ls.lerSwot(swot as any, pedirJson);
      await ls.gravarLeituraSwot(team.id, round.id, leitura);
      res.json({ leitura, feitas: (ultima?.feitas ?? 0) + 1, limite: ls.LEITURAS_SWOT_POR_RODADA, desatualizada: false });
    } catch (error) {
      console.error("Erro na leitura da SWOT:", error);
      res.status(500).json({ error: "Não foi possível fazer a leitura agora. Tente de novo em alguns minutos." });
    }
  });

  app.post("/api/strategy/porter", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    { const { recusaParte } = await import("./services/funcoesEquipe"); const recusa = await recusaParte(storage, team, String(req.body?.roundId ?? ""), req.session.userId!, "porter"); if (recusa) return res.status(recusa[0]).json({ error: recusa[1] }); }

    // Out/2026: com análises prontas da rodada, SWOT, Porter, BCG e PESTEL são somente leitura.
    {
      const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
      // Dez/2026 (item 10): nas turmas novas, SWOT, 5 Forças e PESTEL são da equipe.
      if (await turmaComAnalisesDaIA(storage, team.classId) && !(await turmaComAnalisesDasEquipes(storage, team.classId))) {
        return res.status(403).json({ error: "Esta análise é entregue pronta a cada rodada e não pode ser alterada pela equipe." });
      }
    }

    try {
      const data = insertPorterSchema.parse(req.body);

      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      // Dez/2026 (itens 10 e 16): turmas novas também gravam na janela entre rodadas.
      if (!(await (await import("./services/janelaAnalises")).rodadaAceitaAnalises(storage, round))) {
        return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
      }

      const existing = await storage.getPorterAnalysis(team.id, data.roundId);

      let porter;
      if (existing) {
        porter = await storage.updatePorterAnalysis(existing.id, data);
      } else {
        porter = await storage.createPorterAnalysis({ ...data, teamId: team.id });
      }

      { const { marcarEntrega } = await import("./services/funcoesEquipe"); await marcarEntrega(team, data.roundId, req.session.userId!, "porter"); }
      await storage.logRoundAccess(data.roundId, team.classId, req.session.userId, "equipe", "porter_saved");

      res.json(porter);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Matriz BCG (modelo da Boston Consulting Group, out/2026): dados reais do
  // jogo para o aluno preencher — crescimento do mercado da turma e, a partir
  // do último mês com resultado, a participação da equipe, a do maior
  // concorrente e a receita de cada produto (tamanho da bolha).
  app.get("/api/strategy/:roundId/bcg-contexto", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    try {
      const round = await storage.getRound(req.params.roundId);
      if (!round || round.classId !== team.classId) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      const classData = await storage.getClass(team.classId);
      const sector = marketSectors.find((s) => s.id === classData?.sector);
      const crescimentoTurma = classData?.marketGrowthRate;
      const crescimentoMercado = typeof crescimentoTurma === "number" && crescimentoTurma !== 0 ? crescimentoTurma : sector?.growthRate ?? null;
      const fonteCrescimento = typeof crescimentoTurma === "number" && crescimentoTurma !== 0 ? "Configuração de mercado da turma" : sector ? `Setor ${sector.name}` : null;

      const rodadas = await storage.getRoundsByClass(team.classId);
      const anteriores = rodadas
        .filter((r) => r.roundNumber < round.roundNumber && r.status === "completed")
        .sort((a, b) => b.roundNumber - a.roundNumber);

      let referencia: { roundNumber: number; participacaoEquipe: number; participacaoMaiorConcorrente: number | null } | null = null;
      let receitas: { productId: string; productName: string; revenue: number }[] = [];
      for (const anterior of anteriores) {
        const resultados = await storage.getResultsByRound(anterior.id);
        const meu = resultados.find((r) => r.teamId === team.id);
        if (!meu) continue;
        const outros = resultados.filter((r) => r.teamId !== team.id).map((r) => Number(r.marketShare) || 0);
        referencia = {
          roundNumber: anterior.roundNumber,
          participacaoEquipe: Number(meu.marketShare) || 0,
          participacaoMaiorConcorrente: outros.length > 0 ? Math.max(...outros) : null,
        };
        const [porProduto, produtos, catalogo] = await Promise.all([
          storage.getProductResultsByTeamAndRound(team.id, anterior.id),
          storage.getTeamProductsByTeamAndRound(team.id, anterior.id),
          storage.getAllProducts(),
        ]);
        // Nome: o que a equipe deu ao produto ou, na falta, o do catálogo da turma.
        receitas = porProduto.map((p) => ({
          productId: p.productId,
          productName:
            produtos.find((tp) => tp.productId === p.productId)?.productName ||
            (catalogo.find((c: any) => c.id === p.productId) as any)?.name ||
            "",
          revenue: Number(p.revenue) || 0,
        }));
        break;
      }

      res.json({
        crescimentoMercado,
        fonteCrescimento,
        referencia,
        participacaoRelativa:
          referencia && referencia.participacaoMaiorConcorrente
            ? referencia.participacaoEquipe / referencia.participacaoMaiorConcorrente
            : null,
        receitas,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/strategy/bcg", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    if (recusaSeNaoLider(team, req.session.userId!, res)) return;

    // Out/2026: com análises prontas da rodada, SWOT, Porter, BCG e PESTEL são somente leitura.
    {
      const { turmaComAnalisesDaIA } = await import("./services/analisesDaIA");
      if (await turmaComAnalisesDaIA(storage, team.classId)) {
        return res.status(403).json({ error: "Esta análise é entregue pronta a cada rodada e não pode ser alterada pela equipe." });
      }
    }

    try {
      const data = insertBcgSchema.parse(req.body);

      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      if (round.status !== "active") {
        return res.status(400).json({ error: round.status === "completed" ? "Esta rodada já foi encerrada e não pode mais ser editada" : "Esta rodada ainda não foi aberta." });
      }

      const bcg = await storage.createBcgAnalysis({ ...data, teamId: team.id });
      await storage.logRoundAccess(data.roundId, team.classId, req.session.userId, "equipe", "bcg_saved");
      res.json(bcg);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.delete("/api/strategy/bcg/:id", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    if (recusaSeNaoLider(team, req.session.userId!, res)) return;

    // Out/2026: com análises prontas da rodada, SWOT, Porter, BCG e PESTEL são somente leitura.
    {
      const { turmaComAnalisesDaIA } = await import("./services/analisesDaIA");
      if (await turmaComAnalisesDaIA(storage, team.classId)) {
        return res.status(403).json({ error: "Esta análise é entregue pronta a cada rodada e não pode ser alterada pela equipe." });
      }
    }

    const bcg = await storage.getBcgAnalysisById(req.params.id);
    if (!bcg) {
      return res.status(404).json({ error: "Análise não encontrada" });
    }

    if (bcg.teamId !== team.id) {
      return res.status(403).json({ error: "Você não tem permissão para deletar esta análise" });
    }

    const bcgRound = await storage.getRound(bcg.roundId);
    if (bcgRound && bcgRound.status !== "active") {
      return res.status(400).json({ error: bcgRound.status === "completed" ? "Esta rodada já foi encerrada e não pode mais ser editada" : "Esta rodada ainda não foi aberta." });
    }

    const deleted = await storage.deleteBcgAnalysis(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Análise não encontrada" });
    }

    await storage.logRoundAccess(bcg.roundId, team.classId, req.session.userId, "equipe", "bcg_deleted");

    res.json({ success: true });
  });

  app.post("/api/strategy/pestel", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    { const { recusaParte } = await import("./services/funcoesEquipe"); const recusa = await recusaParte(storage, team, String(req.body?.roundId ?? ""), req.session.userId!, "pestel"); if (recusa) return res.status(recusa[0]).json({ error: recusa[1] }); }

    // Out/2026: com análises prontas da rodada, SWOT, Porter, BCG e PESTEL são somente leitura.
    {
      const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
      // Dez/2026 (item 10): nas turmas novas, SWOT, 5 Forças e PESTEL são da equipe.
      if (await turmaComAnalisesDaIA(storage, team.classId) && !(await turmaComAnalisesDasEquipes(storage, team.classId))) {
        return res.status(403).json({ error: "Esta análise é entregue pronta a cada rodada e não pode ser alterada pela equipe." });
      }
    }

    try {
      const data = insertPestelSchema.parse(req.body);

      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      // Dez/2026 (itens 10 e 16): turmas novas também gravam na janela entre rodadas.
      if (!(await (await import("./services/janelaAnalises")).rodadaAceitaAnalises(storage, round))) {
        return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
      }

      const existing = await storage.getPestelAnalysis(team.id, data.roundId);

      let pestel;
      if (existing) {
        pestel = await storage.updatePestelAnalysis(existing.id, data);
      } else {
        pestel = await storage.createPestelAnalysis({ ...data, teamId: team.id });
      }

      { const { marcarEntrega } = await import("./services/funcoesEquipe"); await marcarEntrega(team, data.roundId, req.session.userId!, "pestel"); }
      await storage.logRoundAccess(data.roundId, team.classId, req.session.userId, "equipe", "pestel_saved");

      res.json(pestel);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/strategy/segmentation", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }
    { const { recusaParte } = await import("./services/funcoesEquipe"); const recusa = await recusaParte(storage, team, String(req.body?.roundId ?? ""), req.session.userId!, "segmentacao"); if (recusa) return res.status(recusa[0]).json({ error: recusa[1] }); }

    try {
      const data = insertMarketSegmentationSchema.parse(req.body);

      if (data.segmentType !== "b2c" && data.segmentType !== "b2b") {
        return res.status(400).json({ error: "segmentType inválido. Use: b2c ou b2b" });
      }

      const round = await storage.getRound(data.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      // Dez/2026 (item 16, professor em 09/12): turmas novas também gravam a segmentação na janela entre rodadas.
      if (!(await (await import("./services/janelaAnalises")).rodadaAceitaAnalises(storage, round))) {
        return res.status(400).json({ error: "Esta rodada não está aberta para edição" });
      }

      // E1 (nov/2026): segmentação por produto (tópicos). Só aceita códigos
      // do catálogo, no máximo 2 opções por tópico, e produto do setor da turma.
      if (data.productId) {
        const produto = await storage.getProduct(data.productId);
        const turma = await storage.getClass(team.classId);
        if (!produto || !turma || produto.sector !== turma.sector) {
          return res.status(400).json({ error: "Produto inválido para esta turma" });
        }
        if (data.segmentType !== "b2c") {
          return res.status(400).json({ error: "A segmentação por produto vale para consumidor (B2C)" });
        }
        const { sanearCodigos } = await import("@shared/segmentacao");
        data.demographic = sanearCodigos("demographic", data.demographic);
        data.geographic = sanearCodigos("geographic", data.geographic);
        data.psychographic = sanearCodigos("psychographic", data.psychographic);
        data.behavioral = sanearCodigos("behavioral", data.behavioral);
        data.firmographic = [];
        data.buyingCenter = [];
      }

      const existing = await storage.getMarketSegmentation(team.id, data.roundId, data.segmentType, data.productId ?? undefined);

      let segmentation;
      if (existing) {
        segmentation = await storage.updateMarketSegmentation(existing.id, data);
      } else {
        segmentation = await storage.createMarketSegmentation({ ...data, teamId: team.id });
      }

      { const { marcarEntrega } = await import("./services/funcoesEquipe"); await marcarEntrega(team, data.roundId, req.session.userId!, "segmentacao"); }
      await storage.logRoundAccess(data.roundId, team.classId, req.session.userId, "equipe", `segmentation_${data.segmentType}_saved`);

      res.json(segmentation);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/economic/latest", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { economicService } = await import("./services/economic");
      let economicData = await storage.getLatestEconomicData();
      const now = Date.now();
      const oneHour = 3600000;

      if (!economicData || now - economicData.createdAt.getTime() > oneHour) {
        const freshData = await economicService.fetchLatestData();
        economicData = await storage.createEconomicData(freshData);
      }

      const analysis = economicService.analyzeEconomicCondition(economicData);
      // A tela espera trend (up/down/stable) e condition (favorable/
      // unfavorable/neutral); o serviço devolve outro vocabulário, e por isso
      // esses campos apareciam vazios. "cenario" mantém o valor original.
      const { lerMetaIndicadores } = await import("./services/economic");
      const trend = economicData.exchangeRateTrend === "alta" ? "up" : economicData.exchangeRateTrend === "baixa" ? "down" : "stable";
      const condition = ["crescimento", "expansao"].includes(analysis.condition) ? "favorable" : ["crise", "recessao"].includes(analysis.condition) ? "unfavorable" : "neutral";
      res.json({ ...economicData, meta: lerMetaIndicadores(economicData.source), analysis: { ...analysis, cenario: analysis.condition, trend, condition } });
    } catch (error: any) {
      console.error("Erro ao buscar dados econômicos:", error);
      res.status(500).json({ error: "Erro ao buscar dados econômicos" });
    }
  });

  app.get("/api/economic/history", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
    const history = await storage.getAllEconomicData(limit);
    res.json(history);
  });

  app.get("/api/auto-events/config/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    const classData = await storage.getClass(req.params.classId);
    if (!classData) {
      return res.status(404).json({ error: "Turma não encontrada" });
    }

    if (user.role === "professor" && classData.professorId !== user.id) {
      return res.status(403).json({ error: "Acesso negado" });
    }

    // Grupo F (auditoria de 2026-09): faltava checar que um aluno só veja a
    // configuração de eventos automáticos da PRÓPRIA turma — a checagem
    // acima só cobria o caso "professor de outra turma"; qualquer aluno
    // autenticado conseguia ler a config (enabled, frequência, distribuição
    // de severidade) de qualquer turma só sabendo o classId. Mesmo padrão
    // já corrigido no Grupo C para outras rotas de leitura por classId.
    if (user.role === "equipe") {
      const studentClass = await storage.getClassByStudent(req.session.userId);
      if (!studentClass || studentClass.id !== req.params.classId) {
        return res.status(403).json({ error: "Você não faz parte desta turma" });
      }
    }

    const config = await storage.getAutoEventConfig(req.params.classId);
    res.json(config || { enabled: false, classId: req.params.classId });
  });

  app.post("/api/auto-events/config", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado" });
    }

    try {
      const { insertAutoEventConfigSchema } = await import("@shared/schema");
      const data = insertAutoEventConfigSchema.parse(req.body);

      const classData = await storage.getClass(data.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado" });
      }

      const existing = await storage.getAutoEventConfig(data.classId);
      let config;
      if (existing) {
        config = await storage.updateAutoEventConfig(data.classId, data);
      } else {
        config = await storage.createAutoEventConfig(data);
      }

      res.json(config);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-events", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    try {
      const schema = z.object({
        classId: z.string(),
        quantity: z.number().min(1).max(10).optional().default(5),
      });

      const { classId, quantity } = schema.parse(req.body);

      const classData = await storage.getClass(classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }

      if (!classData.sector || classData.sector.trim() === "") {
        return res.status(400).json({ error: "Configure o setor da turma antes de gerar eventos" });
      }

      const rounds = await storage.getRoundsByClass(classId);
      const activeRound = rounds.find(r => r.status === "active");
      if (!activeRound) {
        return res.status(400).json({ error: "Crie pelo menos uma rodada ativa antes de gerar eventos" });
      }

      const teams = await storage.getTeamsByClass(classId);
      const sampleTeam = teams[0];
      
      const params: EventGenerationParams = {
        sectorId: classData.sector,
        productCategory: sampleTeam?.productCategory || undefined,
        businessType: classData.businessType || "B2C",
        marketSize: classData.marketSize || undefined,
        competitionLevel: classData.competitionLevel || undefined,
        numberOfEvents: quantity,
        classId,
      };

      const generatedEvents = await generateMarketEvents(params);
      
      const savedEvents = [];
      for (const event of generatedEvents) {
        const eventData = {
          classId,
          roundId: activeRound.id,
          // Grupo E (auditoria de 2026-09): a IA gera "type" em inglês, mas
          // calculateEventImpact() (calculator.ts) só reconhece os valores
          // em português usados pelo gerador determinístico — sem tradução,
          // o evento aparecia normalmente na tela mas nunca tinha efeito no
          // resultado calculado da equipe.
          type: translateEventTypeToPt(event.type),
          title: event.title,
          description: event.description,
          impact: event.impact,
          severity: event.severity,
          // Pedido do professor (2026-09): a polaridade agora vem da própria
          // IA (decidida pelo conteúdo do evento, não pelo "type" — ver
          // aiEventGenerator.ts), pronta para quando a geração automática
          // for liberada.
          sentiment: event.sentiment,
          active: true,
        };
        const savedEvent = await storage.createMarketEvent(eventData);
        savedEvents.push(savedEvent);
      }

      res.json({ 
        count: savedEvents.length, 
        events: savedEvents 
      });
    } catch (error: any) {
      console.error("Erro ao gerar eventos com IA:", error);
      res.status(500).json({ error: "Erro ao gerar eventos" });
    }
  });

  app.post("/api/ai/generate-strategic-analyses/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    try {
      const round = await storage.getRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }

      const classData = await storage.getClass(round.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }

      // Grupo D (auditoria de 2026-09): esta rota sobrescrevia SWOT/Porter/
      // BCG/PESTEL existentes sem checar o status da rodada. Numa rodada já
      // "completed", os resultados calculados dependem das análises que
      // existiam NAQUELE momento (calculator.ts as usa para bônus/penalidade
      // de alinhamento) — regenerá-las depois reescreve o histórico sem
      // recalcular o resultado já fechado, deixando análise e resultado
      // inconsistentes para quem revisar a rodada depois.
      // Nov/2026 (pedido do professor, 23/11): rodada agendada (ainda não
      // aberta) também pode ter as análises refeitas, para corrigir o
      // conteúdo preparado antes da abertura. Só a encerrada é protegida.
      if (round.status === "completed") {
        return res.status(400).json({ error: "Esta rodada já foi encerrada e não pode mais ser editada" });
      }

      if (!classData.sector || classData.sector.trim() === "") {
        return res.status(400).json({ error: "Configure o setor da turma antes de gerar análises estratégicas" });
      }

      const teams = await storage.getTeamsByClass(round.classId);
      if (teams.length === 0) {
        return res.status(400).json({ error: "Não há equipes nesta turma" });
      }

      // Out/2026: turmas com análises prontas da rodada — o botão refaz as
      // análises da rodada (PESTEL/Porter da turma, SWOT de cada equipe e
      // BCG calculada), em vez de gerar rascunhos editáveis.
      {
        const { turmaComAnalisesDaIA, prepararAnalisesDaRodada } = await import("./services/analisesDaIA");
        if (await turmaComAnalisesDaIA(storage, round.classId)) {
          // Nov/2026 (pedido do professor, 23/11): numa rodada agendada, o
          // boletim da semana também é refeito com os eventos ativos (ex.: um
          // evento desativado pelo professor sai do boletim), antes das
          // análises, que usam o boletim como contexto.
          if (round.status === "locked") {
            try {
              await pool.query(`DELETE FROM market_bulletins WHERE round_id = $1`, [round.id]);
              const eventosDaRodada = await storage.getMarketEventsByRound(round.id);
              const { ensureBulletinForRound } = await import("./services/marketBulletin");
              const { semanaSimulada } = await import("@shared/rodadaSemanal");
              const abertura = round.scheduledStartAt ?? round.startedAt;
              await ensureBulletinForRound({
                classId: round.classId,
                roundId: round.id,
                roundNumber: round.roundNumber,
                sectorId: classData.sector,
                businessType: classData.businessType,
                events: eventosDaRodada,
                inicioSemana: abertura ? semanaSimulada(abertura)?.inicio ?? null : null,
              });
            } catch (e) {
              console.error("[ANALISES-IA] Falha ao refazer o boletim da rodada agendada:", e);
            }
          }
          const r = await prepararAnalisesDaRodada(storage, round.id, { forcar: true });
          return res.json({
            success: r.pestelPorter !== "falhou",
            results: r.equipes.map((e) => ({ teamId: e.teamId, teamName: e.nome, success: e.swot !== "falhou" && r.pestelPorter !== "falhou" })),
          });
        }
      }

      const { generateStrategicAnalyses, translateBcgQuadrantToPt } = await import("./services/aiStrategy");

      const results = [];
      for (const team of teams) {
        try {
          const analyses = await generateStrategicAnalyses({
            classData,
            teamData: team,
            roundNumber: round.roundNumber
          });

          const existingSwot = await storage.getSwotAnalysis(team.id, round.id);
          if (existingSwot) {
            await storage.updateSwotAnalysis(existingSwot.id, {
              strengths: analyses.swot.strengths,
              weaknesses: analyses.swot.weaknesses,
              opportunities: analyses.swot.opportunities,
              threats: analyses.swot.threats,
            });
          } else {
            await storage.createSwotAnalysis({
              teamId: team.id,
              roundId: round.id,
              strengths: analyses.swot.strengths,
              weaknesses: analyses.swot.weaknesses,
              opportunities: analyses.swot.opportunities,
              threats: analyses.swot.threats,
            });
          }

          const existingPorter = await storage.getPorterAnalysis(team.id, round.id);
          if (existingPorter) {
            await storage.updatePorterAnalysis(existingPorter.id, {
              competitiveRivalry: analyses.porter.competitiveRivalry,
              supplierPower: analyses.porter.supplierPower,
              buyerPower: analyses.porter.buyerPower,
              threatOfSubstitutes: analyses.porter.threatOfSubstitutes,
              threatOfNewEntry: analyses.porter.threatOfNewEntry,
              rivalryNotes: analyses.porter.rivalryNotes,
              supplierNotes: analyses.porter.supplierNotes,
              buyerNotes: analyses.porter.buyerNotes,
              substitutesNotes: analyses.porter.substitutesNotes,
              newEntryNotes: analyses.porter.newEntryNotes,
            });
          } else {
            await storage.createPorterAnalysis({
              teamId: team.id,
              roundId: round.id,
              competitiveRivalry: analyses.porter.competitiveRivalry,
              supplierPower: analyses.porter.supplierPower,
              buyerPower: analyses.porter.buyerPower,
              threatOfSubstitutes: analyses.porter.threatOfSubstitutes,
              threatOfNewEntry: analyses.porter.threatOfNewEntry,
              rivalryNotes: analyses.porter.rivalryNotes,
              supplierNotes: analyses.porter.supplierNotes,
              buyerNotes: analyses.porter.buyerNotes,
              substitutesNotes: analyses.porter.substitutesNotes,
              newEntryNotes: analyses.porter.newEntryNotes,
            });
          }

          const existingBcg = await storage.getBcgAnalyses(team.id, round.id);
          if (existingBcg.length > 0) {
            for (const bcg of existingBcg) {
              await storage.deleteBcgAnalysis(bcg.id);
            }
          }
          for (const bcgItem of analyses.bcg) {
            await storage.createBcgAnalysis({
              teamId: team.id,
              roundId: round.id,
              productName: bcgItem.productName,
              marketGrowth: bcgItem.marketGrowth,
              relativeMarketShare: bcgItem.relativeMarketShare,
              quadrant: translateBcgQuadrantToPt(bcgItem.quadrant),
              notes: bcgItem.notes,
            });
          }

          const existingPestel = await storage.getPestelAnalysis(team.id, round.id);
          if (existingPestel) {
            await storage.updatePestelAnalysis(existingPestel.id, {
              political: analyses.pestel.political,
              economic: analyses.pestel.economic,
              social: analyses.pestel.social,
              technological: analyses.pestel.technological,
              environmental: analyses.pestel.environmental,
              legal: analyses.pestel.legal,
            });
          } else {
            await storage.createPestelAnalysis({
              teamId: team.id,
              roundId: round.id,
              political: analyses.pestel.political,
              economic: analyses.pestel.economic,
              social: analyses.pestel.social,
              technological: analyses.pestel.technological,
              environmental: analyses.pestel.environmental,
              legal: analyses.pestel.legal,
            });
          }

          // Segmentação de Mercado — regenera só o(s) segmentType exigido(s)
          // pelo businessType da turma (ver getRequiredSegmentTypes acima).
          for (const segmentType of getRequiredSegmentTypes(classData.businessType)) {
            const segData = segmentType === "b2b" ? analyses.segmentation.b2b : analyses.segmentation.b2c;
            const segFields = {
              demographic: segmentType === "b2c" ? (segData as typeof analyses.segmentation.b2c).demographic : [],
              geographic: segData.geographic,
              psychographic: segmentType === "b2c" ? (segData as typeof analyses.segmentation.b2c).psychographic : [],
              behavioral: segData.behavioral,
              firmographic: segmentType === "b2b" ? (segData as typeof analyses.segmentation.b2b).firmographic : [],
              buyingCenter: segmentType === "b2b" ? (segData as typeof analyses.segmentation.b2b).buyingCenter : [],
            };

            const existingSegmentation = await storage.getMarketSegmentation(team.id, round.id, segmentType);
            if (existingSegmentation) {
              await storage.updateMarketSegmentation(existingSegmentation.id, segFields);
            } else {
              await storage.createMarketSegmentation({
                teamId: team.id,
                roundId: round.id,
                segmentType,
                ...segFields,
              });
            }
          }

          const existingRecommendations = await storage.getStrategicRecommendations(team.id, round.id);
          if (existingRecommendations) {
            await storage.updateStrategicRecommendations(existingRecommendations.id, {
              product: analyses.recommendations.product,
              price: analyses.recommendations.price,
              place: analyses.recommendations.place,
              promotion: analyses.recommendations.promotion,
            });
          } else {
            await storage.createStrategicRecommendations({
              teamId: team.id,
              roundId: round.id,
              product: analyses.recommendations.product,
              price: analyses.recommendations.price,
              place: analyses.recommendations.place,
              promotion: analyses.recommendations.promotion,
            });
          }

          results.push({
            teamId: team.id,
            teamName: team.name,
            success: true,
            recommendations: analyses.recommendations
          });
        } catch (teamError: any) {
          console.error(`Erro ao gerar análises para equipe ${team.name}:`, teamError);
          results.push({
            teamId: team.id,
            teamName: team.name,
            success: false,
            error: teamError.message
          });
        }
      }

      res.json({
        roundId: round.id,
        roundNumber: round.roundNumber,
        totalTeams: teams.length,
        successCount: results.filter(r => r.success).length,
        results
      });
    } catch (error: any) {
      console.error("Erro ao gerar análises estratégicas:", error);
      res.status(500).json({ error: "Erro ao gerar análises estratégicas" });
    }
  });

  app.get("/api/ai/strategic-recommendations/current", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "equipe") {
      return res.status(403).json({ error: "Acesso negado - apenas alunos" });
    }

    try {
      const team = await storage.getTeamByUser(user.id);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const rounds = await storage.getRoundsByClass(team.classId);
      const activeRound = rounds.find(r => r.status === "active");
      
      if (!activeRound) {
        return res.json(null);
      }

      // Out/2026 (Grupo G): rota só de alunos que devolvia recomendações de
      // 4Ps. O sistema não orienta decisões do aluno; a rota responde vazio.
      const RECOMENDACOES_4P_AO_ALUNO = false;
      const recommendations = RECOMENDACOES_4P_AO_ALUNO
        ? await storage.getStrategicRecommendations(team.id, activeRound.id)
        : undefined;
      
      if (!recommendations) {
        return res.json(null);
      }

      res.json({
        product: recommendations.product,
        price: recommendations.price,
        place: recommendations.place,
        promotion: recommendations.promotion,
        updatedAt: recommendations.updatedAt
      });
    } catch (error: any) {
      console.error("Erro ao buscar recomendações estratégicas:", error);
      res.status(500).json({ error: "Erro ao buscar recomendações" });
    }
  });

  app.get("/api/users/pending", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    // Auditoria (2026-09, segunda rodada): usuários pendentes ainda não têm
    // turma (o cadastro não coleta classId), então não há como restringir
    // por "turma deste professor" como é feito em outras rotas. Como hoje
    // não existe papel "admin" separado, e o e-mail de aviso de novo
    // pendente (sendProfessorNewPendingUserEmail) já só é enviado à mesma
    // lista de operadores autorizados, usamos essa mesma lista aqui: só o
    // operador do sistema aprova/rejeita/lista cadastros pendentes.
    if (!authorizedProfessorEmails.has(user.email.trim().toLowerCase())) {
      return res.status(403).json({ error: "Apenas o administrador do sistema pode ver cadastros pendentes" });
    }

    const pendingUsers = await storage.getPendingUsers();
    res.json(pendingUsers.map(semSegredos));
  });

  app.post("/api/users/:userId/approve", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    // Auditoria (2026-09, segunda rodada): ver comentário em GET /api/users/pending.
    if (!authorizedProfessorEmails.has(user.email.trim().toLowerCase())) {
      return res.status(403).json({ error: "Apenas o administrador do sistema pode aprovar cadastros pendentes" });
    }

    const targetUser = await storage.getUser(req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    if (targetUser.status !== "pending") {
      return res.status(400).json({ error: "Usuário não está pendente" });
    }

    await storage.updateUserStatus(req.params.userId, "approved");
    await emailService.sendUserApprovedEmail(targetUser.email, targetUser.name);

    res.json({ success: true });
  });

  app.post("/api/users/:userId/reject", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    // Auditoria (2026-09, segunda rodada): ver comentário em GET /api/users/pending.
    if (!authorizedProfessorEmails.has(user.email.trim().toLowerCase())) {
      return res.status(403).json({ error: "Apenas o administrador do sistema pode rejeitar cadastros pendentes" });
    }

    const targetUser = await storage.getUser(req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    if (targetUser.status !== "pending") {
      return res.status(400).json({ error: "Usuário não está pendente" });
    }

    await storage.updateUserStatus(req.params.userId, "rejected");

    res.json({ success: true });
  });

  app.post("/api/users/:userId/generate-temporary-password", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }
    
    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores" });
    }

    const targetUser = await storage.getUser(req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    if (targetUser.role !== "equipe") {
      return res.status(400).json({ error: "Senha temporária só pode ser gerada para alunos" });
    }

    // Garante que o aluno pertence a uma turma deste professor — antes
    // qualquer professor autenticado podia gerar (e ver em texto puro) uma
    // senha temporária válida para QUALQUER aluno do sistema, mesmo de
    // turmas de outros professores.
    const studentClass = await storage.getClassByStudent(targetUser.id);
    if (!studentClass || studentClass.professorId !== user.id) {
      return res.status(403).json({ error: "Você não tem permissão para gerar senha para este aluno" });
    }

    // Gera senha temporária simples e legível (8 caracteres: letras e números)
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Sem caracteres confusos (0,O,1,I)
    let tempPassword = '';
    for (let i = 0; i < 8; i++) {
      tempPassword += chars.charAt(randomInt(chars.length));
    }

    const hashedTempPassword = await bcrypt.hash(tempPassword, 10);
    const expiryDate = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await storage.setTemporaryPassword(req.params.userId, hashedTempPassword, expiryDate);

    res.json({ 
      success: true,
      temporaryPassword: tempPassword,
      expiresAt: expiryDate,
      userName: targetUser.name,
      userEmail: targetUser.email,
      message: `Senha temporária gerada para ${targetUser.name}. Expira em 1 hora.`
    });
  });

  app.post("/api/feedback/generate/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user || user.role !== "professor") {
      return res.status(403).json({ error: "Acesso negado - apenas professores podem gerar feedback" });
    }

    try {
      const { teamId, roundId } = req.params;

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const round = await storage.getRound(roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }

      if (round.status !== "completed") {
        return res.status(400).json({ error: "A rodada ainda não foi encerrada" });
      }

      const classData = await storage.getClass(team.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      // Checado antes de qualquer efeito colateral (o apagamento do feedback
      // existente logo abaixo): sem isso, qualquer professor podia gerar (e
      // antes disso, apagar) o feedback de IA de uma equipe de outra turma.
      if (classData.professorId !== user.id) {
        return res.status(403).json({ error: "Você não tem permissão para gerar feedback para esta equipe" });
      }

      const marketingMix = await storage.getMarketingMix(teamId, roundId);
      if (!marketingMix) {
        return res.status(404).json({ error: "Nenhuma decisão de marketing mix encontrada para esta rodada" });
      }

      const result = await storage.getResult(teamId, roundId);
      if (!result) {
        return res.status(404).json({ error: "Resultados não encontrados para esta rodada" });
      }

      const marketEvents = await storage.getMarketEventsByRound(roundId);
      
      const allResults = await storage.getAllResults();
      const teamResults = allResults.filter(r => r.teamId === teamId);
      
      const previousResults = [];
      for (const r of teamResults) {
        const resultRound = await storage.getRound(r.roundId);
        if (resultRound && resultRound.roundNumber < round.roundNumber) {
          previousResults.push(r);
        }
      }
      
      previousResults.sort((a, b) => a.calculatedAt.getTime() - b.calculatedAt.getTime());

      const { generateFeedback } = await import("./services/aiFeedback");
      const analysis = await generateFeedback({
        marketingMix,
        result,
        classData,
        teamData: team,
        marketEvents: marketEvents.filter(e => e.active),
        previousResults,
      });

      // Grupo E (auditoria de 2026-09): antes, o feedback existente era
      // apagado ANTES de chamar a IA — se generateFeedback() falhasse (erro
      // de rede, resposta malformada, etc.), a equipe ficava sem NENHUM
      // feedback (nem o antigo, nem um novo), com o professor vendo um erro
      // 500 sem saber que o feedback anterior tinha acabado de ser perdido.
      // Agora só apaga o antigo depois que a nova análise já foi gerada com
      // sucesso, bem próximo do INSERT — não há hoje uma constraint única
      // em (team_id, round_id) para usar upsert diretamente (createAiFeedback
      // é um INSERT simples), então o padrão seguro possível aqui é
      // "gerar primeiro, substituir por último".
      const existingFeedback = await storage.getAiFeedback(teamId, roundId);
      if (existingFeedback) {
        await storage.deleteAiFeedback(teamId, roundId);
      }

      const savedFeedback = await storage.createAiFeedback({
        teamId,
        roundId,
        overallAnalysis: analysis.overallAnalysis,
        strengths: analysis.strengths,
        weaknesses: analysis.weaknesses,
        suggestions: analysis.suggestions,
        literatureRecommendations: analysis.literatureRecommendations,
      });

      res.json(savedFeedback);
    } catch (error: any) {
      console.error("Erro ao gerar feedback:", error);
      res.status(500).json({ error: "Erro ao gerar feedback com IA" });
    }
  });

  app.get("/api/feedback/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;
      
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
        return res.status(403).json({ error: "Você não faz parte desta equipe" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      }

      const feedback = await storage.getAiFeedback(teamId, roundId);
      if (!feedback) {
        return res.status(404).json({ error: "Feedback não encontrado" });
      }

      // Out/2026 (Grupo G): feedbacks antigos podem ter "sugestões"; o aluno
      // não as recebe (diagnóstico apenas).
      res.json(user.role === "equipe" ? { ...feedback, suggestions: [] } : feedback);
    } catch (error: any) {
      console.error("Erro ao buscar feedback:", error);
      res.status(500).json({ error: "Erro ao buscar feedback" });
    }
  });

  app.get("/api/feedback/:teamId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId } = req.params;
      
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
        return res.status(403).json({ error: "Você não faz parte desta equipe" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      }

      const feedbacks = await storage.getAiFeedbacksByTeam(teamId);
      res.json(user.role === "equipe" ? feedbacks.map((f: any) => ({ ...f, suggestions: [] })) : feedbacks);
    } catch (error: any) {
      console.error("Erro ao buscar feedbacks:", error);
      res.status(500).json({ error: "Erro ao buscar feedbacks" });
    }
  });

  // Deterministic Feedback - Gerado automaticamente sem LLM
  app.get("/api/deterministic-feedback/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;
      
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
        return res.status(403).json({ error: "Você não faz parte desta equipe" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      }

      let feedback = await storage.getDeterministicFeedback(teamId, roundId);
      
      // Se não existe, gera automaticamente
      if (!feedback) {
        const round = await storage.getRound(roundId);
        if (!round || round.status !== "completed") {
          // Retorna null em vez de 404 para o fetcher padrão do TanStack Query
          return res.json(null);
        }

        const result = await storage.getResult(teamId, roundId);
        if (!result) {
          // Retorna null em vez de 404 para o fetcher padrão do TanStack Query
          return res.json(null);
        }

        // Busca resultado anterior se existir
        const previousResult = await storage.getPreviousRoundResult(teamId, roundId);

        const { generateRoundFeedback, generateFallbackFeedback } = await import("./feedback/feedbackEngine");
        
        let generatedFeedback;
        
        // Motor competitivo (v3): o detalhamento tem outro formato; usa o feedback
        // baseado nos indicadores do resultado até o Relatório Gerencial.
        if (!String(result.engineVersion ?? "").startsWith("v3") && (result.simulationBreakdown || result.competitorResponse || result.eventImpacts)) {
          generatedFeedback = generateRoundFeedback({
            previousResult: previousResult || null,
            currentResult: result,
            simulationBreakdown: result.simulationBreakdown as any,
            competitorResponse: result.competitorResponse as any,
            eventImpacts: result.eventImpacts as any[],
            roundNumber: round.roundNumber,
            teamName: team.name,
          });
        } else {
          generatedFeedback = generateFallbackFeedback(result, round.roundNumber, team.name);
        }

        feedback = await storage.createDeterministicFeedback({
          teamId,
          roundId,
          summary: generatedFeedback.summary,
          whatHappened: generatedFeedback.whatHappened,
          whyItHappened: generatedFeedback.whyItHappened,
          recommendations: generatedFeedback.recommendations,
          engineVersion: generatedFeedback.engineVersion,
        });
      }

      res.json(feedback);
    } catch (error: any) {
      console.error("Erro ao buscar feedback determinístico:", error);
      res.status(500).json({ error: "Erro ao buscar feedback" });
    }
  });

  // Endpoint para professor visualizar todos os feedbacks de uma rodada
  app.get("/api/deterministic-feedback/round/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const user = await storage.getUser(req.session.userId);
      if (!user || user.role !== "professor") {
        return res.status(403).json({ error: "Acesso negado" });
      }

      const { roundId } = req.params;
      const round = await storage.getRound(roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      const classData = await storage.getClass(round.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - não é sua turma" });
      }

      const feedbacks = await storage.getDeterministicFeedbacksByRound(roundId);
      res.json(feedbacks);
    } catch (error: any) {
      console.error("Erro ao buscar feedbacks da rodada:", error);
      res.status(500).json({ error: "Erro ao buscar feedbacks" });
    }
  });

  // Endpoint para regenerar feedback determinístico
  app.post("/api/deterministic-feedback/regenerate/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      if (user.role === "equipe" && !team.memberIds.includes(req.session.userId)) {
        return res.status(403).json({ error: "Você não faz parte desta equipe" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      }

      const round = await storage.getRound(roundId);
      if (!round || round.status !== "completed") {
        return res.status(404).json({ error: "Resultados não disponíveis para esta rodada" });
      }

      const result = await storage.getResult(teamId, roundId);
      if (!result) {
        return res.status(404).json({ error: "Resultados não encontrados" });
      }

      const previousResult = await storage.getPreviousRoundResult(teamId, roundId);

      const { generateRoundFeedback, generateFallbackFeedback } = await import("./feedback/feedbackEngine");

      let generatedFeedback;

      // Motor competitivo (v3): o detalhamento tem outro formato; usa o feedback
        // baseado nos indicadores do resultado até o Relatório Gerencial.
        if (!String(result.engineVersion ?? "").startsWith("v3") && (result.simulationBreakdown || result.competitorResponse || result.eventImpacts)) {
        generatedFeedback = generateRoundFeedback({
          previousResult: previousResult || null,
          currentResult: result,
          simulationBreakdown: result.simulationBreakdown as any,
          competitorResponse: result.competitorResponse as any,
          eventImpacts: result.eventImpacts as any[],
          roundNumber: round.roundNumber,
          teamName: team.name,
        });
      } else {
        generatedFeedback = generateFallbackFeedback(result, round.roundNumber, team.name);
      }

      const feedback = await storage.createDeterministicFeedback({
        teamId,
        roundId,
        summary: generatedFeedback.summary,
        whatHappened: generatedFeedback.whatHappened,
        whyItHappened: generatedFeedback.whyItHappened,
        recommendations: generatedFeedback.recommendations,
        engineVersion: generatedFeedback.engineVersion,
      });

      res.json(feedback);
    } catch (error: any) {
      console.error("Erro ao regenerar feedback:", error);
      res.status(500).json({ error: "Erro ao regenerar feedback" });
    }
  });

  app.get("/api/products/class/:classId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      const classData = await storage.getClass(req.params.classId);
      if (!classData) {
        return res.status(404).json({ error: "Turma não encontrada" });
      }

      if (user.role === "professor") {
        if (classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      } else {
        const userTeam = await storage.getTeamByUser(req.session.userId);
        if (!userTeam || userTeam.classId !== req.params.classId) {
          return res.status(403).json({ error: "Acesso negado - você não está nesta turma" });
        }
      }

      if (!classData.sector) {
        return res.status(400).json({ error: "Turma não possui setor configurado" });
      }

      // Buscar produtos do banco de dados pelo setor da turma
      const sectorProducts = await storage.getProductsBySector(classData.sector);
      const orderedProducts = [...sectorProducts].sort((a, b) => a.orderIndex - b.orderIndex);

      // Se a requisição informar a rodada, limita aos N produtos liberados
      // nela (productCount definido pelo professor ao iniciar a rodada).
      const roundId = typeof req.query.roundId === "string" ? req.query.roundId : undefined;
      if (roundId) {
        const round = await storage.getRound(roundId);
        if (round && round.classId === req.params.classId) {
          const daRodada = orderedProducts.slice(0, round.productCount);
          // Linhas de produtos (dez/2026): a equipe vê também as segundas versões que tem em venda.
          const equipe = user.role === "professor" ? undefined : await storage.getTeamByUser(req.session.userId);
          res.json(equipe ? await (await import("./services/versoesProduto")).comVersoesDaEquipe(storage, daRodada, equipe.id, round) : daRodada);
          return;
        }
      }

      res.json(orderedProducts);
    } catch (error: any) {
      console.error("Erro ao buscar produtos:", error);
      res.status(500).json({ error: "Erro ao buscar produtos" });
    }
  });

  app.get("/api/midias", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const midias = await storage.getAllMidias();
      // Pendência 27: TV, rádio e jornal da Região Sul e nacionais só
      // aparecem para equipes de turmas com mercado por zonas.
      const { midiaForaDoRS } = await import("@shared/zonasMercado");
      const team = await storage.getTeamByUser(req.session.userId);
      const classData = team ? await storage.getClass(team.classId) : undefined;
      const { regrasDaTurma } = await import("./services/regrasMotor");
      const comZonas = !!classData && regrasDaTurma(classData).mercadoPorZonas;
      res.json(comZonas ? midias : midias.filter((m: any) => !midiaForaDoRS(m.formato)));
    } catch (error: any) {
      console.error("Erro ao buscar mídias:", error);
      res.status(500).json({ error: "Erro ao buscar mídias" });
    }
  });

  app.get("/api/team-products/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;
      
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado" });
        }
      } else {
        if (!team.memberIds.includes(req.session.userId)) {
          return res.status(403).json({ error: "Acesso negado" });
        }
      }

      const teamProducts = await storage.getTeamProductsByTeamAndRound(teamId, roundId);
      res.json(teamProducts);
    } catch (error: any) {
      console.error("Erro ao buscar produtos da equipe:", error);
      res.status(500).json({ error: "Erro ao buscar produtos" });
    }
  });

  app.post("/api/team-products", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const team = await storage.getTeamByUser(req.session.userId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }
      if (recusaSeNaoLider(team, req.session.userId!, res)) return;

      const { roundId, productId, productName, productDescription, targetAudienceClass, targetAudienceAge, targetAudienceProfile, isDraft } = req.body;

      // SEGURANÇA: Derivar teamId da sessão, não confiar no body
      const teamId = team.id;

      const round = await storage.getRound(roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }

      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }

      if (round.status !== "active") {
        return res.status(400).json({ error: "Rodada não está ativa" });
      }

      const existing = await storage.getTeamProduct(teamId, roundId, productId);

      if (existing && existing.submittedAt && isDraft === false) {
        return res.status(400).json({ error: "Este produto já foi submetido e não pode mais ser alterado nesta rodada" });
      }

      const data = {
        teamId,
        roundId,
        productId,
        productName,
        productDescription,
        targetAudienceClass,
        targetAudienceAge,
        targetAudienceProfile,
        submittedAt: isDraft === false ? new Date() : undefined,
      };

      let result;
      if (existing) {
        result = await storage.updateTeamProduct(existing.id, data);
      } else {
        result = await storage.createTeamProduct(data);
      }

      res.json(result);
    } catch (error: any) {
      console.error("Erro ao salvar produto da equipe:", error);
      res.status(400).json({ error: "Erro ao salvar produto" });
    }
  });

  // Reset all team decisions for a round (professor only)
  app.delete("/api/team-decisions/:teamId/:roundId", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const user = await storage.getUser(req.session.userId);
      if (!user || user.role !== "professor") {
        return res.status(403).json({ error: "Apenas professores podem resetar decisões" });
      }

      const { teamId, roundId } = req.params;

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      const classData = await storage.getClass(team.classId);
      if (!classData || classData.professorId !== user.id) {
        return res.status(403).json({ error: "Acesso negado - esta equipe não é de uma turma sua" });
      }

      const result = await storage.resetTeamDecisions(teamId, roundId);

      res.json({
        success: true,
        message: `Decisões resetadas: ${result.deletedAnalyses} análises, ${result.deletedMixes} mixes, ${result.deletedProducts} produtos, ${result.deletedResults} resultados`,
        ...result
      });
    } catch (error: any) {
      console.error("Erro ao resetar decisões:", error);
      res.status(500).json({ error: "Erro ao resetar decisões" });
    }
  });

  app.get("/api/marketing-mix/team/:teamId/round/:roundId/products", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;
      
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      } else {
        if (!team.memberIds.includes(req.session.userId)) {
          return res.status(403).json({ error: "Acesso negado - você não está nesta equipe" });
        }
      }

      const marketingMixes = await storage.getMarketingMixesByTeamAndRound(teamId, roundId);
      res.json(marketingMixes);
    } catch (error: any) {
      console.error("Erro ao buscar marketing mixes por produto:", error);
      res.status(500).json({ error: "Erro ao buscar decisões" });
    }
  });

  app.post("/api/marketing-mix/product", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    const team = await storage.getTeamByUser(req.session.userId);
    if (!team) {
      return res.status(404).json({ error: "Equipe não encontrada" });
    }

    if (!team.leaderId) {
      return res.status(403).json({ error: MSG_SEM_LIDER });
    }
    if (team.leaderId !== req.session.userId) {
      return res.status(403).json({ error: "Apenas o líder da equipe pode enviar decisões de marketing mix" });
    }

    try {
      const { productId, roundId, isDraft, ...mixData } = req.body;

      if (!productId) {
        return res.status(400).json({ error: "productId é obrigatório" });
      }

      if (!roundId) {
        return res.status(400).json({ error: "roundId é obrigatório" });
      }

      const round = await storage.getRound(roundId);
      if (!round) {
        return res.status(404).json({ error: "Rodada não encontrada" });
      }
      if (round.classId !== team.classId) {
        return res.status(403).json({ error: "Esta rodada não pertence à sua turma" });
      }
      if (round.status !== "active") {
        // Dez/2026 (teste DEMO, 09/12): rodada agendada, ainda não aberta,
        // recebia a mensagem de "encerrada", o que confundia na janela inicial.
        return res.status(400).json({ error: round.status === "completed" ? "Esta rodada já foi encerrada e não pode mais ser editada" : "Esta rodada ainda não foi aberta. As decisões de produto, preço, praça e promoção abrem com a rodada." });
      }

      // ⚠️ VALIDAÇÃO OBRIGATÓRIA: Verificar se todas as análises estratégicas foram completadas
      // Só se aplica ao envio final (isDraft === false) — um rascunho pode ser salvo a
      // qualquer momento, mesmo com as análises estratégicas ainda incompletas.
      if (isDraft === false) {
        const [swot, porter, bcgList, pestel, segmentationList, classDataForGate] = await Promise.all([
          storage.getSwotAnalysis(team.id, roundId),
          storage.getPorterAnalysis(team.id, roundId),
          storage.getBcgAnalyses(team.id, roundId),
          storage.getPestelAnalysis(team.id, roundId),
          storage.getMarketSegmentationsByTeamAndRound(team.id, roundId),
          storage.getClass(team.classId),
        ]);

        // Out/2026: com análises prontas da rodada, a equipe só responde pela Segmentação.
        const { turmaComAnalisesDaIA, turmaComAnalisesDasEquipes } = await import("./services/analisesDaIA");
        // Dez/2026 (item 10): nas turmas novas, SWOT, 5 Forças e PESTEL são da equipe (obrigatórias); a BCG é do sistema.
        const dasEquipes = await turmaComAnalisesDasEquipes(storage, team.classId);
        const analisesProntas = !dasEquipes && (await turmaComAnalisesDaIA(storage, team.classId));
        const missingAnalyses = [];
        if (!analisesProntas && !swot) missingAnalyses.push("Análise SWOT");
        if (!analisesProntas && !porter) missingAnalyses.push("5 Forças de Porter");
        if (!analisesProntas && !dasEquipes && (!bcgList || bcgList.length === 0)) missingAnalyses.push("Matriz BCG");
        if (!analisesProntas && !pestel) missingAnalyses.push("Análise PESTEL");
        const { produtosComSegmentacaoObrigatoria } = await import("./services/segmentacaoObrigatoria");
        const produtosSegEnvio = await produtosComSegmentacaoObrigatoria(storage, classDataForGate, round, team.id);
        if (!isSegmentationComplete(segmentationList, classDataForGate?.businessType, produtosSegEnvio)) {
          missingAnalyses.push(produtosSegEnvio ? "Segmentação de Mercado de todos os produtos" : "Segmentação de Mercado");
        }
        // Dez/2026 (professor em 09/12; teste DEMO): o posicionamento de cada
        // produto, gravado nesta rodada, também trava o envio no servidor
        // (antes só a jornada o marcava como pendente).
        if (dasEquipes && classDataForGate) {
          const { faltaPosicionamento } = await import("./services/posicionamento");
          if (await faltaPosicionamento(storage, classDataForGate, team, round)) {
            missingAnalyses.push("Posicionamento de todos os produtos (salvo nesta rodada)");
          }
        }

        // Dez/2026 (item 11.2; turmas novas): carta do conselho sem resposta impede o envio.
        {
          const { cartaSemResposta } = await import("./services/memorandoDiretoria");
          const carta = await cartaSemResposta(storage, team);
          if (carta) {
            return res.status(400).json({
              error: "Carta do conselho sem resposta",
              details: `A equipe precisa responder à carta do conselho da Rodada ${carta.roundNumber}, na tela inicial, antes de enviar a decisão.`,
            });
          }
        }

        // Pendências 13/18/25: cada parte da rodada entregue pelo membro responsável.
        {
          const { partesPendentes } = await import("./services/funcoesEquipe");
          const pend = await partesPendentes(storage, team, round);
          if (pend && pend.length > 0) {
            return res.status(400).json({
              error: "Partes da equipe não entregues",
              details: `Falta entregar nesta rodada: ${pend.join(", ")}. Cada parte é gravada pelo membro que a recebeu do líder, na tela Ferramentas Estratégicas.`,
            });
          }
        }

        if (missingAnalyses.length > 0) {
          return res.status(400).json({
            error: "⚠️ ETAPA OBRIGATÓRIA: Complete todas as Análises Estratégicas primeiro!",
            details: `Você deve completar as seguintes análises antes de configurar qualquer produto: ${missingAnalyses.join(", ")}.`,
            missingAnalyses,
            nextStep: "Acesse 'Análises Estratégicas' no menu e complete todas as 5 ferramentas: SWOT, Porter, BCG, PESTEL e Segmentação de Mercado."
          });
        }

        // Percurso obrigatório da rodada (services/teamJourney.ts): o envio
        // final também exige as etapas de leitura e a identidade da empresa.
        const { computeJourney } = await import("./services/teamJourney");
        const journey = await computeJourney(storage, team, round, isSegmentationComplete);
        const pendentes = journey.steps.filter((s) => s.key !== "mix" && s.key !== "ferramentas" && s.required && !s.done);
        if (pendentes.length > 0) {
          return res.status(400).json({
            error: "⚠️ ETAPA OBRIGATÓRIA: conclua as etapas anteriores da rodada antes de enviar a decisão.",
            details: `Falta concluir: ${pendentes.map((s) => s.label).join(", ")}.`,
          });
        }

        // Pendência 27: cobertura em três níveis, avanço de um nível por rodada.
        const { erroDeCoberturaNoEnvio } = await import("./services/coberturaZonas");
        const erroCobertura = await erroDeCoberturaNoEnvio(storage, classDataForGate, team, round, productId, mixData.distributionCoverage);
        if (erroCobertura) return res.status(400).json({ error: "Cobertura não permitida nesta rodada", details: erroCobertura });

        // Linhas de produtos (dez/2026): 2ª versão em venda e diferente da primeira.
        const { erroDeVersaoNoEnvio } = await import("./services/versoesProduto");
        const erroVersao = await erroDeVersaoNoEnvio(storage, team, round, productId, mixData);
        if (erroVersao) return res.status(400).json({ error: "Versões do produto", details: erroVersao });
      }

      const data = insertMarketingMixSchema.parse({
        ...mixData,
        teamId: team.id,
        roundId,
        productId,
      });

      // Pendência 1 (turmas novas): garantia, parcelamento, entrega e desconto
      // da semana. Nas turmas anteriores os campos são ignorados.
      {
        const { turmaComQuatroPsDetalhados } = await import("@shared/regrasTurma");
        const { erroQuatroPs, parteOnline } = await import("@shared/quatroPs");
        const turma4Ps = await storage.getClass(team.classId);
        if (!turmaComQuatroPsDetalhados(turma4Ps)) {
          delete data.garantia; delete data.parcelamento; delete data.prazoEntrega; delete data.descontoPromocional;
        } else {
          const erro4Ps = erroQuatroPs(data);
          if (erro4Ps) return res.status(400).json({ error: "Decisão inválida", details: erro4Ps });
          // Garantia estendida só em bens duráveis.
          const { aceitaGarantiaEstendida } = await import("@shared/quatroPs");
          const { categoriaDoProduto } = await import("./services/marketBulletin");
          const categoria4Ps = categoriaDoProduto(turma4Ps?.sector ?? null, (await storage.getProduct(productId)) ?? null);
          if (!aceitaGarantiaEstendida(categoria4Ps?.id)) data.garantia = null;
          // Sem canal on-line não há entrega expressa a contratar.
          if (data.distributionChannels && parteOnline(data.distributionChannels) === 0) data.prazoEntrega = "padrao";
        }
      }

      // Out/2026: só contam os valores das mídias que estão ativas na
      // decisão. Uma mídia desativada na tela podia deixar o valor para trás.
      if (data.promotionBudgets && typeof data.promotionBudgets === "object" && !Array.isArray(data.promotionBudgets) && Array.isArray(data.promotionMix)) {
        const ativas = new Set(data.promotionMix as string[]);
        data.promotionBudgets = Object.fromEntries(
          Object.entries(data.promotionBudgets as Record<string, unknown>).filter(([midiaId]) => ativas.has(midiaId)),
        );
      }

      // Out/2026: o preço começa em branco (0 = não definido) e é obrigatório
      // no envio final. Rascunho pode ser salvo sem preço.
      // Grupo B: o preço precisa vir no pedido (antes, se faltasse, o banco
      // gravava o padrão de R$ 50 e o envio passava).
      if (isDraft === false && (typeof mixData.priceValue !== "number" || !Number.isFinite(mixData.priceValue) || !(Number(data.priceValue) > 0))) {
        return res.status(400).json({
          error: "Preço não definido",
          details: "Defina o preço de venda do produto antes de enviar a decisão.",
        });
      }

      // Out/2026 (Grupo B): faixa aceita para o preço no envio final, de
      // 0,2× a 5× o preço médio de referência da categoria. Pega erros de
      // digitação (ex.: "2.557" no lugar de "25,57"), que no mercado
      // compartilhado distorciam o resultado da turma inteira. Cobre com
      // folga estratégias de penetração e de preço premium.
      if (isDraft === false) {
        const turmaDoPreco = await storage.getClass(team.classId);
        const produtoDoPreco = await storage.getProduct(productId);
        const { precoMedioDaCategoria } = await import("./services/marketBulletin");
        const ref = precoMedioDaCategoria(turmaDoPreco?.sector ?? null, produtoDoPreco ?? null);
        const preco = Number(data.priceValue);
        if (ref && ref > 0 && (preco < 0.2 * ref || preco > 5 * ref)) {
          const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
          return res.status(400).json({
            error: "Preço fora da faixa aceita",
            details: `O preço de ${fmt(preco)} está fora da faixa aceita pelo jogo para esta categoria: de ${fmt(0.2 * ref)} a ${fmt(5 * ref)} (de 0,2 a 5 vezes o preço médio de referência, ${fmt(ref)}). Confira a digitação: a vírgula separa os centavos.`,
            priceReference: ref,
            min: Math.round(0.2 * ref * 100) / 100,
            max: Math.round(5 * ref * 100) / 100,
          });
        }
      }

      // Out/2026 (Grupo B): valores das mídias precisam ser números finitos,
      // não negativos e de mídias existentes (antes, um valor negativo
      // reduzia o custo estimado e furava o limite da verba).
      if (data.promotionBudgets !== undefined && data.promotionBudgets !== null) {
        if (typeof data.promotionBudgets !== "object" || Array.isArray(data.promotionBudgets)) {
          return res.status(400).json({ error: "Valores de mídia inválidos" });
        }
        for (const [midiaId, valor] of Object.entries(data.promotionBudgets as Record<string, unknown>)) {
          if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) {
            return res.status(400).json({ error: "Valores de mídia inválidos", details: "Cada valor investido em mídia deve ser um número maior ou igual a zero." });
          }
          if (!(await storage.getMidia(midiaId))) {
            return res.status(400).json({ error: "Mídia desconhecida", details: "Uma das mídias escolhidas não existe no catálogo." });
          }
        }
      }

      // Validar valores mínimos das mídias selecionadas (se houver promotionBudgets)
      if (data.promotionBudgets && typeof data.promotionBudgets === 'object') {
        const midiaIds = Object.keys(data.promotionBudgets);
        if (midiaIds.length > 0) {
          const midiasValidation = await Promise.all(
            midiaIds.map(midiaId => storage.getMidia(midiaId))
          );
          
          const invalidMidias: string[] = [];
          midiasValidation.forEach((midia, index) => {
            if (midia) {
              const budgets = data.promotionBudgets as Record<string, number>;
              const budgetValue = budgets[midiaIds[index]];
              const minValue = midia.custoUnitarioMinimo || 0;
              if (budgetValue > 0 && budgetValue < minValue) {
                invalidMidias.push(
                  `${midia.formato || midia.nome}: valor de R$ ${budgetValue.toFixed(2)} é menor que o mínimo de R$ ${minValue.toFixed(2)}`
                );
              }
            }
          });
          
          if (invalidMidias.length > 0) {
            return res.status(400).json({
              error: "Valores abaixo do mínimo permitido",
              details: "As seguintes mídias têm valores abaixo do mínimo exigido:",
              invalidMidias,
            });
          }
        }
      }

      const classData = await storage.getClass(team.classId);
      const sector = classData?.sector ? marketSectors.find(s => s.id === classData.sector) : undefined;

      const estimatedCost = await custoEstimadoDaDecisao(storage, team, data as any, classData ?? undefined, () => calculateMarketingSpend(
        data as any,
        sector?.averageMargin
      ));

      // Validação de orçamento: soma o custo estimado deste produto ao custo já
      // planejado para os demais produtos da equipe nesta rodada (rascunhos e
      // submissões já finalizadas), e compara com o orçamento total disponível.
      // Só bloqueia no envio final (isDraft === false) — um rascunho pode
      // ultrapassar o orçamento enquanto a equipe ainda está ajustando os valores.
      if (isDraft === false) {
        const otherMixes = await storage.getMarketingMixesByTeamAndRound(team.id, roundId);
        const otherProductsCost = otherMixes
          .filter(mix => mix.productId !== productId)
          .reduce((sum, mix) => sum + (mix.estimatedCost || 0), 0);
        const totalEstimatedCost = otherProductsCost + estimatedCost;

        // Dez/2026 (carta do conselho, professor em 09/12): sob intervenção,
        // a equipe usa no máximo 80% da verba da rodada.
        {
          const md = await import("./services/memorandoDiretoria");
          const interv = await md.situacaoDaIntervencao(storage, team);
          const teto = team.budget * md.TETO_VERBA_INTERVENCAO;
          if (interv.ativa && totalEstimatedCost > teto) {
            const brl = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return res.status(400).json({
              error: "Intervenção do conselho nos gastos",
              details: `Desde a carta do conselho da Rodada ${interv.desdeRodada}, o departamento de marketing pode usar no máximo ${Math.round(md.TETO_VERBA_INTERVENCAO * 100)}% da verba: R$ ${brl(teto)}. O custo total estimado dos produtos nesta rodada seria de R$ ${brl(totalEstimatedCost)}.`,
              estimatedCost: Math.round(totalEstimatedCost * 100) / 100,
              availableBudget: Math.round(teto * 100) / 100,
            });
          }
        }

        if (totalEstimatedCost > team.budget) {
          return res.status(400).json({
            error: "Orçamento insuficiente",
            details: `O custo total estimado dos produtos configurados nesta rodada seria de R$ ${totalEstimatedCost.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, mas a equipe tem apenas R$ ${team.budget.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} disponível. Ajuste as decisões para reduzir os custos.`,
            estimatedCost: Math.round(totalEstimatedCost * 100) / 100,
            availableBudget: Math.round(team.budget * 100) / 100,
          });
        }
      }

      const existing = await storage.getMarketingMix(team.id, roundId, productId);

      // Out/2026 (Grupo B): decisão já enviada não pode ser alterada (nem por
      // rascunho, nem por um novo envio). Antes, salvar um rascunho por cima
      // mudava a decisão enviada, que continuava marcada como enviada.
      if (existing?.submittedAt) {
        return res.status(409).json({ error: "Decisão já enviada", details: "A decisão deste produto já foi enviada e não pode mais ser alterada nesta rodada." });
      }

      let result;
      if (existing) {
        if (isDraft === false) {
          // Auditoria (2026-09, segunda rodada): entre a checagem
          // "round.status !== active" no início desta rota e esta
          // gravação, o professor pode ter encerrado a rodada — ver
          // storage.finalizeMarketingMixSubmission (mesma corrida da rota
          // POST /api/marketing-mix/submit).
          result = await storage.finalizeMarketingMixSubmission(existing.id, roundId, {
            ...data,
            estimatedCost: Math.round(estimatedCost * 100) / 100,
            submittedAt: new Date(),
          } as any);
          if (!result) {
            return res.status(400).json({ error: "Esta rodada já foi encerrada e não pode mais ser editada" });
          }
        } else {
          result = await storage.updateMarketingMix(existing.id, {
            ...data,
            estimatedCost: Math.round(estimatedCost * 100) / 100,
            submittedAt: undefined,
          } as any);
        }
      } else {
        result = await storage.createMarketingMix({
          ...data,
          estimatedCost: Math.round(estimatedCost * 100) / 100,
          submittedAt: isDraft === false ? new Date() : undefined,
        } as any);
      }

      await storage.logRoundAccess(
        roundId,
        team.classId,
        req.session.userId,
        "equipe",
        isDraft === false ? `marketing_mix_product_submitted:${productId}` : `marketing_mix_product_draft_saved:${productId}`
      );

      res.json(result);
    } catch (error: any) {
      console.error("Erro ao salvar marketing mix do produto:", error);
      res.status(400).json({ error: "Dados inválidos" });
    }
  });

  app.get("/api/results/team/:teamId/round/:roundId/products", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      } else {
        const userTeam = await storage.getTeamByUser(req.session.userId);
        if (!userTeam || userTeam.id !== teamId) {
          return res.status(403).json({ error: "Acesso negado - você não está nesta equipe" });
        }
      }

      const productResults = await storage.getProductResultsByTeamAndRound(teamId, roundId);
      res.json(productResults);
    } catch (error: any) {
      console.error("Erro ao buscar resultados por produto:", error);
      res.status(500).json({ error: "Erro ao buscar resultados" });
    }
  });

  app.get("/api/results/team/:teamId/round/:roundId/consolidated", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const { teamId, roundId } = req.params;

      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Usuário não encontrado" });
      }

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Equipe não encontrada" });
      }

      if (user.role === "professor") {
        const classData = await storage.getClass(team.classId);
        if (!classData || classData.professorId !== user.id) {
          return res.status(403).json({ error: "Acesso negado - não é sua turma" });
        }
      } else {
        const userTeam = await storage.getTeamByUser(req.session.userId);
        if (!userTeam || userTeam.id !== teamId) {
          return res.status(403).json({ error: "Acesso negado - você não está nesta equipe" });
        }
      }

      const result = await storage.getResult(teamId, roundId);
      if (!result) {
        return res.status(404).json({ error: "Resultado consolidado não encontrado" });
      }

      res.json(result);
    } catch (error: any) {
      console.error("Erro ao buscar resultado consolidado:", error);
      res.status(500).json({ error: "Erro ao buscar resultado" });
    }
  });

  const httpServer = createServer(app);
  
  const { createRoundScheduler } = await import("./services/roundScheduler");
  const roundScheduler = createRoundScheduler(storage);
  roundScheduler.startScheduler(60000);
  
  return httpServer;
}
