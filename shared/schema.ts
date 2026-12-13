import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, boolean, timestamp, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("approved"),
  temporaryPassword: text("temporary_password"),
  temporaryPasswordExpiry: timestamp("temporary_password_expiry"),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  recoveryCodeHash: text("recovery_code_hash"),
  // Pedido do professor (2026-09): flag independente de "role" — em vez de
  // trocar o role de uma conta existente (o que quebraria o acesso normal
  // dela, ex.: um professor perderia as rotas gated por role==="professor"),
  // "isAdmin" pode ser ligado em cima de qualquer role, inclusive a mesma
  // conta que já é professor. Ver server/ensureSuperAdminAccount.ts.
  isAdmin: boolean("is_admin").notNull().default(false),
  // Pedido do professor (2026-09): Rodada 0 — onboarding obrigatório exibido
  // no primeiro acesso do aluno, antes de liberar o resto do jogo. Ver
  // shared/onboarding.ts (lista de seções) e server/routes.ts (rotas
  // /api/onboarding/*). "onboardingProgress" guarda, por seção, quando o
  // aluno começou a ler e quando concluiu (usado para impor os 50 segundos
  // mínimos do lado do servidor, não só na tela); "onboardingCompletedAt"
  // fica nulo até todas as seções obrigatórias serem concluídas.
  onboardingProgress: jsonb("onboarding_progress").notNull().default(sql`'{}'::jsonb`),
  onboardingCompletedAt: timestamp("onboarding_completed_at"),
});

export const classes = pgTable("classes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  professorId: varchar("professor_id").notNull(),
  currentRound: integer("current_round").notNull().default(0),
  maxRounds: integer("max_rounds").notNull().default(10),
  defaultBudget: real("default_budget").notNull().default(100000),
  sector: text("sector"),
  businessType: text("business_type"),
  marketSize: real("market_size"),
  marketGrowthRate: real("market_growth_rate"),
  competitionLevel: text("competition_level"),
  numberOfCompetitors: integer("number_of_competitors"),
  marketConcentration: text("market_concentration"),
  competitorStrength: text("competitor_strength"),
  targetConsumers: integer("target_consumers"),
  /** Curso da turma (shared/cursos.ts); usado no termo de ciência. Nulo nas turmas antigas. */
  course: text("course"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const classStudents = pgTable("class_students", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  classId: varchar("class_id").notNull().references(() => classes.id, { onDelete: 'cascade' }),
  studentId: varchar("student_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  enrolledAt: timestamp("enrolled_at").notNull().default(sql`now()`),
}, (table) => ({
  uniqueStudentIdx: uniqueIndex("unique_student_idx").on(table.studentId),
  classIdIdx: index("class_id_idx").on(table.classId),
}));

export const teams = pgTable("teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  classId: varchar("class_id").notNull(),
  memberIds: text("member_ids").array().notNull().default(sql`ARRAY[]::text[]`),
  leaderId: varchar("leader_id"),
  initialBudget: real("initial_budget").notNull().default(100000),
  budget: real("budget").notNull().default(100000),
  companyName: text("company_name"),
  slogan: text("slogan"),
  logoUrl: text("logo_url"),
  productCategory: text("product_category"),
  targetAudienceClass: text("target_audience_class"),
  targetAudienceAge: text("target_audience_age"),
  targetAudienceProfile: text("target_audience_profile"),
  /** Tamanho fora do padrão autorizado pelo professor: 1 ou 4 alunos (shared/tamanhoEquipe.ts). */
  tamanhoAutorizado: integer("tamanho_autorizado"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const rounds =pgTable("rounds", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  classId: varchar("class_id").notNull(),
  roundNumber: integer("round_number").notNull(),
  status: text("status").notNull().default("locked"),
  startedAt: timestamp("started_at"),
  endedAt: timestamp("ended_at"),
  scheduledStartAt: timestamp("scheduled_start_at"),
  scheduledEndAt: timestamp("scheduled_end_at"),
  aiAssistanceLevel: integer("ai_assistance_level").notNull().default(1),
  // Quantidade de produtos que as equipes gerenciam nesta rodada (1 a N).
  // Definida pelo professor ao iniciar a rodada. Aumentar em relação à rodada
  // anterior reduz o orçamento das equipes em 10% por produto adicional
  // (e restaura proporcionalmente se for reduzida) — ver rota de início de rodada.
  productCount: integer("product_count").notNull().default(1),
  // Rodadas semanais (pedido do professor, out/2026): marca a rodada que
  // encerra o ano letivo. Quando ela é concluída, nenhuma rodada nova é
  // aberta na turma. Coluna criada no boot por ensureRoundsWeeklyColumns.ts.
  isLastRound: boolean("is_last_round").notNull().default(false),
  // Rodada de teste (out/2026): serve para os alunos conhecerem o simulador;
  // não entra na nota. O botão "Iniciar o jogo" apaga tudo o que ela gerou.
  isPractice: boolean("is_practice").notNull().default(false),
}, (table) => ({
  // Grupo D (auditoria de 2026-09): POST /api/rounds/:classId/start (e sua
  // rota irmã não usada pelo front-end, POST /api/classes/:classId/rounds)
  // faziam "checar se já há rodada ativa, depois criar" sem atomicidade —
  // duas chamadas concorrentes (duplo clique em "Iniciar Rodada") liam o
  // mesmo classData.currentRound e ambas criavam uma rodada com o MESMO
  // roundNumber para a turma, deixando duas rodadas "active" simultâneas.
  // Este índice único torna a segunda gravação um erro de conflito (23505)
  // em vez de uma duplicata silenciosa — tratado como upsert-safe em
  // storage.createRound (pg-storage.ts).
  uniqueTeamRound: uniqueIndex("rounds_unique_class_round_number").on(table.classId, table.roundNumber),
  // Auditoria (2026-09, segunda rodada): a checagem "getCurrentRound
  // antes de ativar" em roundScheduler.processScheduledStarts (e a mesma
  // checagem nas rotas manuais de início de rodada, acima) não é atômica —
  // o scheduler automático podia ativar uma rodada agendada no mesmo
  // instante em que o professor iniciava outra rodada manualmente para a
  // mesma turma, e como são round_number diferentes o índice único acima
  // não pega esse caso. Este índice parcial garante, a nível de banco, no
  // máximo uma rodada com status "active" por turma; a segunda gravação
  // vira um conflito (23505), tratado tanto nas rotas manuais (catch já
  // existente) quanto no scheduler (ver ensureRoundsActiveUniqueIndex.ts
  // e roundScheduler.ts).
  uniqueActiveRoundPerClass: uniqueIndex("rounds_unique_active_per_class")
    .on(table.classId)
    .where(sql`status = 'active'`),
}));

export const campaigns = pgTable("campaigns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("planejando"),
  budget: real("budget").notNull(),
  channel: text("channel").notNull(),
  duration: integer("duration").notNull(),
  targetAudience: text("target_audience").notNull(),
  reach: integer("reach").default(0),
  engagement: real("engagement").default(0),
  roi: real("roi").default(0),
});

export const marketingMix = pgTable("marketing_mix", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  productQuality: text("product_quality").notNull().default("medio"),
  productFeatures: text("product_features").notNull().default("basico"),
  brandPositioning: text("brand_positioning").notNull().default("qualidade"),
  priceStrategy: text("price_strategy").notNull().default("competitivo"),
  priceValue: real("price_value").notNull().default(50),
  distributionChannels: text("distribution_channels").array().notNull().default(sql`ARRAY['varejo']::text[]`),
  distributionCoverage: text("distribution_coverage").notNull().default("regional"),
  // Dez/2026 (turmas novas): marketplaces escolhidos no canal "Marketplaces" (shared/marketplaces.ts).
  marketplaces: text("marketplaces").array(),
  // Pendência 1 (turmas novas): 4 Ps detalhados (shared/quatroPs.ts). Nulo = opção padrão.
  garantia: text("garantia"),
  parcelamento: text("parcelamento"),
  prazoEntrega: text("prazo_entrega"),
  descontoPromocional: integer("desconto_promocional"),
  promotionMix: text("promotion_mix").array().notNull().default(sql`ARRAY['digital']::text[]`),
  promotionIntensity: text("promotion_intensity").notNull().default("medio"),
  promotionBudgets: jsonb("promotion_budgets"),
  estimatedCost: real("estimated_cost").notNull().default(0),
  submittedAt: timestamp("submitted_at"),
}, (table) => ({
  teamRoundProductIdx: index("marketing_mix_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
  // Grupo B (auditoria de 2026-09): sem esta constraint, dois envios do
  // mesmo produto quase ao mesmo tempo (duplo clique em "Enviar Decisão",
  // ou uma nova tentativa após timeout) podiam criar duas linhas de
  // marketing_mix para o mesmo (team, round, product) — e o fechamento de
  // rodada usa getMarketingMixesByTeamAndRound (busca TODAS as linhas
  // submetidas), então processaria o mesmo produto duas vezes, dobrando
  // a receita/custo desse produto no resultado consolidado da equipe.
  // Usa coalesce(product_id, '') porque product_id é opcional (equipes
  // com um produto só) e o Postgres trata NULL como distinto de NULL em
  // índices únicos — sem o coalesce, o caso mais comum (um produto só)
  // ficaria sem proteção nenhuma.
  uniqueTeamRoundProduct: uniqueIndex("marketing_mix_unique_team_round_product").on(table.teamId, table.roundId, sql`coalesce(${table.productId}, '')`),
}));

export const marketEvents = pgTable("market_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  classId: varchar("class_id").notNull(),
  roundId: varchar("round_id").notNull(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  impact: text("impact").notNull(),
  severity: text("severity").notNull(),
  // Pedido do professor (2026-09): antes o sinal do impacto (positivo/negativo)
  // era inferido rigidamente a partir de "type" dentro de calculateEventImpact
  // (server/calculator.ts), o que deixava eventos "regulatorio" sem nenhum
  // efeito numérico (bug). Agora cada evento carrega sua própria polaridade,
  // podendo ser escolhida manualmente pelo professor ou gerada pela IA
  // (ver server/services/aiEventGenerator.ts) — a geração automática pela IA
  // fica pausada até o professor liberar o uso de créditos da API.
  sentiment: text("sentiment").notNull().default("neutro"), // "positivo" | "negativo" | "neutro"
  active: boolean("active").notNull().default(true),
  autoGenerated: boolean("auto_generated").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const results = pgTable("results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  revenue: real("revenue").notNull().default(0),
  costs: real("costs").notNull().default(0),
  profit: real("profit").notNull().default(0),
  margin: real("margin").notNull().default(0),
  marketShare: real("market_share").notNull().default(0),
  roi: real("roi").notNull().default(0),
  brandPerception: real("brand_perception").notNull().default(50),
  customerSatisfaction: real("customer_satisfaction").notNull().default(50),
  customerLoyalty: real("customer_loyalty").notNull().default(50),
  cac: real("cac").notNull().default(0),
  ltv: real("ltv").notNull().default(0),
  taxaConversao: real("taxa_conversao").notNull().default(0),
  ticketMedio: real("ticket_medio").notNull().default(0),
  razaoLtvCac: real("razao_ltv_cac").notNull().default(0),
  nps: real("nps").notNull().default(0),
  tempoMedioConversao: real("tempo_medio_conversao").notNull().default(0),
  margemContribuicao: real("margem_contribuicao").notNull().default(0),
  receitaBruta: real("receita_bruta").notNull().default(0),
  receitaLiquida: real("receita_liquida").notNull().default(0),
  budgetBefore: real("budget_before").notNull().default(0),
  profitImpact: real("profit_impact").notNull().default(0),
  budgetAfter: real("budget_after").notNull().default(0),
  alignmentScore: real("alignment_score"),
  alignmentIssues: text("alignment_issues").array(),
  financialBreakdown: jsonb("financial_breakdown"),
  
  simulationBreakdown: jsonb("simulation_breakdown"),
  competitorResponse: jsonb("competitor_response"),
  eventImpacts: jsonb("event_impacts"),
  engineVersion: text("engine_version"),
  
  // DRE Completa - Demonstrativo do Resultado do Exercício
  impostos: real("impostos").notNull().default(0),
  devolucoes: real("devolucoes").notNull().default(0),
  descontos: real("descontos").notNull().default(0),
  cpv: real("cpv").notNull().default(0),
  lucroBruto: real("lucro_bruto").notNull().default(0),
  despesasVendas: real("despesas_vendas").notNull().default(0),
  despesasAdmin: real("despesas_admin").notNull().default(0),
  despesasFinanc: real("despesas_financ").notNull().default(0),
  outrasDespesas: real("outras_despesas").notNull().default(0),
  ebitda: real("ebitda").notNull().default(0),
  depreciacao: real("depreciacao").notNull().default(0),
  lair: real("lair").notNull().default(0),
  irCsll: real("ir_csll").notNull().default(0),
  lucroLiquido: real("lucro_liquido").notNull().default(0),
  
  // Balanço Patrimonial - Ativo
  caixa: real("caixa").notNull().default(0),
  contasReceber: real("contas_receber").notNull().default(0),
  estoques: real("estoques").notNull().default(0),
  ativoCirculante: real("ativo_circulante").notNull().default(0),
  imobilizado: real("imobilizado").notNull().default(0),
  intangivel: real("intangivel").notNull().default(0),
  ativoNaoCirculante: real("ativo_nao_circulante").notNull().default(0),
  ativoTotal: real("ativo_total").notNull().default(0),
  
  // Balanço Patrimonial - Passivo + PL
  fornecedores: real("fornecedores").notNull().default(0),
  obrigFiscais: real("obrig_fiscais").notNull().default(0),
  outrasObrig: real("outras_obrig").notNull().default(0),
  passivoCirculante: real("passivo_circulante").notNull().default(0),
  financiamentosLP: real("financiamentos_lp").notNull().default(0),
  passivoNaoCirculante: real("passivo_nao_circulante").notNull().default(0),
  capitalSocial: real("capital_social").notNull().default(0),
  lucrosAcumulados: real("lucros_acumulados").notNull().default(0),
  patrimonioLiquido: real("patrimonio_liquido").notNull().default(0),
  passivoPlTotal: real("passivo_pl_total").notNull().default(0),
  
  calculatedAt: timestamp("calculated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundIdx: uniqueIndex("results_unique_team_round").on(table.teamId, table.roundId),
}));

export const productResults = pgTable("product_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id").notNull(),
  revenue: real("revenue").notNull().default(0),
  costs: real("costs").notNull().default(0),
  profit: real("profit").notNull().default(0),
  margin: real("margin").notNull().default(0),
  marketShare: real("market_share").notNull().default(0),
  roi: real("roi").notNull().default(0),
  brandPerception: real("brand_perception").notNull().default(50),
  customerSatisfaction: real("customer_satisfaction").notNull().default(50),
  customerLoyalty: real("customer_loyalty").notNull().default(50),
  cac: real("cac").notNull().default(0),
  ltv: real("ltv").notNull().default(0),
  taxaConversao: real("taxa_conversao").notNull().default(0),
  ticketMedio: real("ticket_medio").notNull().default(0),
  razaoLtvCac: real("razao_ltv_cac").notNull().default(0),
  nps: real("nps").notNull().default(0),
  tempoMedioConversao: real("tempo_medio_conversao").notNull().default(0),
  margemContribuicao: real("margem_contribuicao").notNull().default(0),
  receitaBruta: real("receita_bruta").notNull().default(0),
  receitaLiquida: real("receita_liquida").notNull().default(0),
  budgetBefore: real("budget_before").notNull().default(0),
  profitImpact: real("profit_impact").notNull().default(0),
  budgetAfter: real("budget_after").notNull().default(0),
  alignmentScore: real("alignment_score"),
  alignmentIssues: text("alignment_issues").array(),
  financialBreakdown: jsonb("financial_breakdown"),
  calculatedAt: timestamp("calculated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("product_results_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
  uniqueTeamRoundProduct: uniqueIndex("product_results_unique_team_round_product").on(table.teamId, table.roundId, table.productId),
}));

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
});

export const insertClassSchema = createInsertSchema(classes).omit({
  id: true,
  createdAt: true,
  currentRound: true,
});

export const insertClassFormSchema = z.object({
  name: z.string().min(1),
  course: z.enum(["administracao", "tecnico-administracao"], { errorMap: () => ({ message: "Escolha o curso da turma." }) }),
  professorId: z.string(),
  maxRounds: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? 10 : typeof val === "string" ? parseInt(val, 10) : val),
    z.number().int().positive().default(10)
  ),
  defaultBudget: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? 100000 : typeof val === "string" ? parseFloat(val) : val),
    z.number().positive().default(100000)
  ),
  sector: z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().nullable().optional()
  ),
  businessType: z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().nullable().optional()
  ),
  marketSize: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : typeof val === "string" ? parseFloat(val) : val),
    z.number().positive().nullable().optional()
  ),
  marketGrowthRate: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : typeof val === "string" ? parseFloat(val) : val),
    z.number().nullable().optional()
  ),
  competitionLevel: z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().nullable().optional()
  ),
  numberOfCompetitors: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : typeof val === "string" ? parseInt(val, 10) : val),
    z.number().int().positive().nullable().optional()
  ),
  marketConcentration: z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().nullable().optional()
  ),
  competitorStrength: z.preprocess(
    (val) => (val === "" ? null : val),
    z.string().nullable().optional()
  ),
  targetConsumers: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : typeof val === "string" ? parseInt(val, 10) : val),
    z.number().int().positive().nullable().optional()
  ),
});

export const insertClassStudentSchema = createInsertSchema(classStudents).omit({
  id: true,
  enrolledAt: true,
});

export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true,
  budget: true,
  memberIds: true,
  leaderId: true,
  tamanhoAutorizado: true,
});

export const insertRoundSchema = createInsertSchema(rounds).omit({
  id: true,
  startedAt: true,
  endedAt: true,
});

export const insertCampaignSchema = createInsertSchema(campaigns).omit({
  id: true,
  reach: true,
  engagement: true,
  roi: true,
});

export const insertMarketingMixSchema = createInsertSchema(marketingMix).omit({
  id: true,
  submittedAt: true,
});

export const insertMarketEventSchema = createInsertSchema(marketEvents).omit({
  id: true,
  createdAt: true,
}).extend({
  severity: z.enum(["baixo", "medio", "alto", "critico"]),
  sentiment: z.enum(["positivo", "negativo", "neutro"]).default("neutro"),
});

export const updateTeamIdentitySchema = z.object({
  companyName: z.string().max(100).optional(),
  slogan: z.string().max(200).optional(),
});

export const updateTeamLogoSchema = z.object({
  logoUrl: z.string().url().max(500),
});

export const updateTeamLeaderSchema = z.object({
  leaderId: z.string().uuid(),
});

export const updateClassMarketSchema = z.object({
  course: z.enum(["administracao", "tecnico-administracao"]).optional(),
  sector: z.string().optional(),
  businessType: z.string().optional(),
  marketSize: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val),
    z.number().positive().optional()
  ),
  marketGrowthRate: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val),
    z.number().optional()
  ),
  defaultBudget: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val),
    z.number().positive().optional()
  ),
  competitionLevel: z.string().optional(),
  numberOfCompetitors: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseInt(val, 10) : val),
    z.number().int().positive().optional()
  ),
  marketConcentration: z.string().optional(),
  competitorStrength: z.string().optional(),
  targetConsumers: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseInt(val, 10) : val),
    z.number().int().positive().optional()
  ),
});

export const updateTeamBudgetSchema = z.object({
  budget: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val),
    z.number().positive()
  ),
});

export const insertResultSchema = createInsertSchema(results).omit({
  id: true,
  calculatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertClass = z.infer<typeof insertClassSchema>;
export type Class = typeof classes.$inferSelect;
export type InsertClassStudent = z.infer<typeof insertClassStudentSchema>;
export type ClassStudent = typeof classStudents.$inferSelect;
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;
export type InsertRound = z.infer<typeof insertRoundSchema>;
export type Round = typeof rounds.$inferSelect;
export type InsertCampaign = z.infer<typeof insertCampaignSchema>;
export type Campaign = typeof campaigns.$inferSelect;
export type InsertMarketingMix = z.infer<typeof insertMarketingMixSchema>;
export type MarketingMix = typeof marketingMix.$inferSelect;
export type InsertMarketEvent = z.infer<typeof insertMarketEventSchema>;
export type MarketEvent = typeof marketEvents.$inferSelect;
export const swotAnalysis = pgTable("swot_analysis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  strengths: text("strengths").array().notNull().default(sql`ARRAY[]::text[]`),
  weaknesses: text("weaknesses").array().notNull().default(sql`ARRAY[]::text[]`),
  opportunities: text("opportunities").array().notNull().default(sql`ARRAY[]::text[]`),
  threats: text("threats").array().notNull().default(sql`ARRAY[]::text[]`),
  aiGeneratedPercentage: real("ai_generated_percentage").notNull().default(0),
  originalAIContent: jsonb("original_ai_content"),
  editedByUser: boolean("edited_by_user").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("swot_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
  // Grupo B (auditoria de 2026-09): mesmo problema de marketing_mix —
  // sem constraint única, duas gravações concorrentes (get-then-create
  // em routes.ts) podiam criar duas análises SWOT para o mesmo produto,
  // e getSwotAnalysis (SELECT ... LIMIT 1 sem ORDER BY) escolheria uma
  // das duas arbitrariamente.
  uniqueTeamRoundProduct: uniqueIndex("swot_unique_team_round_product").on(table.teamId, table.roundId, sql`coalesce(${table.productId}, '')`),
}));

export const porterAnalysis = pgTable("porter_analysis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  competitiveRivalry: integer("competitive_rivalry").notNull().default(5),
  supplierPower: integer("supplier_power").notNull().default(5),
  buyerPower: integer("buyer_power").notNull().default(5),
  threatOfSubstitutes: integer("threat_of_substitutes").notNull().default(5),
  threatOfNewEntry: integer("threat_of_new_entry").notNull().default(5),
  rivalryNotes: text("rivalry_notes"),
  supplierNotes: text("supplier_notes"),
  buyerNotes: text("buyer_notes"),
  substitutesNotes: text("substitutes_notes"),
  newEntryNotes: text("new_entry_notes"),
  aiGeneratedPercentage: real("ai_generated_percentage").notNull().default(0),
  originalAIContent: jsonb("original_ai_content"),
  editedByUser: boolean("edited_by_user").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("porter_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
  // Grupo B (auditoria de 2026-09): mesmo problema de marketing_mix/SWOT.
  uniqueTeamRoundProduct: uniqueIndex("porter_unique_team_round_product").on(table.teamId, table.roundId, sql`coalesce(${table.productId}, '')`),
}));

export const bcgAnalysis = pgTable("bcg_analysis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  productName: text("product_name").notNull(),
  marketGrowth: real("market_growth").notNull(),
  relativeMarketShare: real("relative_market_share").notNull(),
  quadrant: text("quadrant").notNull(),
  notes: text("notes"),
  aiGeneratedPercentage: real("ai_generated_percentage").notNull().default(0),
  originalAIContent: jsonb("original_ai_content"),
  editedByUser: boolean("edited_by_user").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("bcg_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
}));

export const pestelAnalysis = pgTable("pestel_analysis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  political: text("political").array().notNull().default(sql`ARRAY[]::text[]`),
  economic: text("economic").array().notNull().default(sql`ARRAY[]::text[]`),
  social: text("social").array().notNull().default(sql`ARRAY[]::text[]`),
  technological: text("technological").array().notNull().default(sql`ARRAY[]::text[]`),
  environmental: text("environmental").array().notNull().default(sql`ARRAY[]::text[]`),
  legal: text("legal").array().notNull().default(sql`ARRAY[]::text[]`),
  aiGeneratedPercentage: real("ai_generated_percentage").notNull().default(0),
  originalAIContent: jsonb("original_ai_content"),
  editedByUser: boolean("edited_by_user").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("pestel_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
  // Grupo B (auditoria de 2026-09): mesmo problema de marketing_mix/SWOT.
  uniqueTeamRoundProduct: uniqueIndex("pestel_unique_team_round_product").on(table.teamId, table.roundId, sql`coalesce(${table.productId}, '')`),
}));

// Pedido do professor (2026-09): 5ª ferramenta estratégica, no mesmo estilo
// de SWOT/Porter/BCG/PESTEL (preenche uma vez, herda automaticamente nas
// rodadas seguintes via strategyCarryForward.ts, pode editar/excluir a
// qualquer momento). O conteúdo muda conforme o tipo de negócio da turma
// (classes.businessType): turma B2C usa critérios de segmentação de
// consumidor (demographic/geographic/psychographic/behavioral), turma B2B
// usa critérios de segmentação empresarial (firmographic/geographic/
// behavioral/buyingCenter). Uma turma "híbrida" preenche as duas — por isso
// "segmentType" existe: cada linha é OU "b2c" OU "b2b", e uma equipe de
// turma híbrida tem até 2 linhas por rodada/produto (uma de cada tipo),
// igual a como o BCG tem várias linhas (uma por produto). Os dois conjuntos
// de critérios convivem na mesma tabela (em vez de duas tabelas separadas)
// porque a maior parte do código que consome SWOT/Porter/BCG/PESTEL trata
// "uma ferramenta = uma tabela" — manter esse padrão evita duplicar toda a
// integração (storage, rotas, carry-forward, geração por IA, alinhamento
// estratégico) para um conceito que já é, na prática, uma única ferramenta
// com duas variações de formulário.
export const marketSegmentation = pgTable("market_segmentation", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  segmentType: text("segment_type").notNull(), // "b2c" | "b2b"
  demographic: text("demographic").array().notNull().default(sql`ARRAY[]::text[]`),
  geographic: text("geographic").array().notNull().default(sql`ARRAY[]::text[]`),
  psychographic: text("psychographic").array().notNull().default(sql`ARRAY[]::text[]`),
  behavioral: text("behavioral").array().notNull().default(sql`ARRAY[]::text[]`),
  firmographic: text("firmographic").array().notNull().default(sql`ARRAY[]::text[]`),
  buyingCenter: text("buying_center").array().notNull().default(sql`ARRAY[]::text[]`),
  aiGeneratedPercentage: real("ai_generated_percentage").notNull().default(0),
  originalAIContent: jsonb("original_ai_content"),
  editedByUser: boolean("edited_by_user").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductTypeIdx: index("segmentation_team_round_product_type_idx").on(table.teamId, table.roundId, table.productId, table.segmentType),
  // Mesmo padrão de swot_analysis/porter_analysis/pestel_analysis (Grupo B,
  // auditoria de 2026-09): impede duas linhas concorrentes para o mesmo
  // (team, round, product, segmentType).
  uniqueTeamRoundProductType: uniqueIndex("segmentation_unique_team_round_product_type").on(table.teamId, table.roundId, sql`coalesce(${table.productId}, '')`, table.segmentType),
}));

export const insertMarketSegmentationSchema = createInsertSchema(marketSegmentation).omit({
  id: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertMarketSegmentation = z.infer<typeof insertMarketSegmentationSchema>;
export type MarketSegmentation = typeof marketSegmentation.$inferSelect;

export const insertSwotSchema = createInsertSchema(swotAnalysis).omit({
  id: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPorterSchema = createInsertSchema(porterAnalysis).omit({
  id: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBcgSchema = createInsertSchema(bcgAnalysis).omit({
  id: true,
  teamId: true,
  createdAt: true,
});

export const insertPestelSchema = createInsertSchema(pestelAnalysis).omit({
  id: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
});

export type UpdateTeamIdentity = z.infer<typeof updateTeamIdentitySchema>;
export type UpdateTeamLogo = z.infer<typeof updateTeamLogoSchema>;
export type InsertResult = z.infer<typeof insertResultSchema>;
export type Result = typeof results.$inferSelect;
export type InsertSwot = z.infer<typeof insertSwotSchema>;
export type SwotAnalysis = typeof swotAnalysis.$inferSelect;
export type InsertPorter = z.infer<typeof insertPorterSchema>;
export type PorterAnalysis = typeof porterAnalysis.$inferSelect;
export type InsertBcg = z.infer<typeof insertBcgSchema>;
export type BcgAnalysis = typeof bcgAnalysis.$inferSelect;
export type InsertPestel = z.infer<typeof insertPestelSchema>;
export type PestelAnalysis = typeof pestelAnalysis.$inferSelect;

export const economicData = pgTable("economic_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  date: timestamp("date").notNull().default(sql`now()`),
  exchangeRateUSD: real("exchange_rate_usd").notNull(),
  exchangeRateTrend: text("exchange_rate_trend"),
  inflationRate: real("inflation_rate"),
  interestRate: real("interest_rate"),
  gdpGrowth: real("gdp_growth"),
  consumerConfidence: real("consumer_confidence"),
  source: text("source").notNull().default("api"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const autoEventConfig = pgTable("auto_event_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  classId: varchar("class_id").notNull().unique(),
  enabled: boolean("enabled").notNull().default(false),
  // Grupo E (auditoria de 2026-09): campo vestigial — nunca lido por
  // eventGenerator.ts (a quantidade de eventos por rodada já é controlada
  // por minEventsPerRound/maxEventsPerRound) nem exposto em nenhuma tela do
  // professor para ser configurado. Mantido apenas por compatibilidade com
  // linhas já existentes; implementar de verdade exigiria decisão de
  // produto (quais frequências oferecer, tela para configurá-las) fora do
  // escopo desta auditoria de bugs.
  eventFrequency: text("event_frequency").notNull().default("every_round"),
  minEventsPerRound: integer("min_events_per_round").notNull().default(1),
  maxEventsPerRound: integer("max_events_per_round").notNull().default(3),
  economicWeight: real("economic_weight").notNull().default(0.4),
  technologicalWeight: real("technological_weight").notNull().default(0.2),
  socialWeight: real("social_weight").notNull().default(0.2),
  competitiveWeight: real("competitive_weight").notNull().default(0.2),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
});

export const insertEconomicDataSchema = createInsertSchema(economicData).omit({
  id: true,
  createdAt: true,
});

export const insertAutoEventConfigSchema = createInsertSchema(autoEventConfig).omit({
  id: true,
  updatedAt: true,
});

export const aiFeedback = pgTable("ai_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  overallAnalysis: text("overall_analysis").notNull(),
  strengths: jsonb("strengths").notNull(),
  weaknesses: jsonb("weaknesses").notNull(),
  suggestions: jsonb("suggestions").notNull(),
  literatureRecommendations: jsonb("literature_recommendations").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const insertAiFeedbackSchema = createInsertSchema(aiFeedback).omit({
  id: true,
  createdAt: true,
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokens).omit({
  id: true,
  createdAt: true,
});

export const products = pgTable("products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  sector: text("sector").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  orderIndex: integer("order_index").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
}, (table) => ({
  sectorIdx: index("product_sector_idx").on(table.sector),
  slugIdx: index("product_slug_idx").on(table.slug),
}));

export const strategicRecommendations = pgTable("strategic_recommendations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull(),
  roundId: varchar("round_id").notNull(),
  productId: varchar("product_id"),
  product: text("product").array().notNull().default(sql`ARRAY[]::text[]`),
  price: text("price").array().notNull().default(sql`ARRAY[]::text[]`),
  place: text("place").array().notNull().default(sql`ARRAY[]::text[]`),
  promotion: text("promotion").array().notNull().default(sql`ARRAY[]::text[]`),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: index("strategic_recommendations_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
}));

export const insertStrategicRecommendationsSchema = createInsertSchema(strategicRecommendations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertStrategicRecommendations = z.infer<typeof insertStrategicRecommendationsSchema>;
export type StrategicRecommendations = typeof strategicRecommendations.$inferSelect;

export type InsertEconomicData = z.infer<typeof insertEconomicDataSchema>;
export type EconomicData = typeof economicData.$inferSelect;
export type InsertAutoEventConfig = z.infer<typeof insertAutoEventConfigSchema>;
export type AutoEventConfig = typeof autoEventConfig.$inferSelect;
export type InsertAiFeedback = z.infer<typeof insertAiFeedbackSchema>;
export type AiFeedback = typeof aiFeedback.$inferSelect;
export type InsertPasswordResetToken = z.infer<typeof insertPasswordResetTokenSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;

export const insertProductSchema = createInsertSchema(products).omit({
  id: true,
  createdAt: true,
});

export const insertProductResultSchema = createInsertSchema(productResults).omit({
  id: true,
  calculatedAt: true,
});

export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof products.$inferSelect;
export type InsertProductResult = z.infer<typeof insertProductResultSchema>;
export type ProductResult = typeof productResults.$inferSelect;

export const midias = pgTable("midias", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  categoria: text("categoria").notNull(),
  nome: text("nome").notNull(),
  formato: text("formato"),
  custoUnitarioMinimo: real("custo_unitario_minimo").notNull(),
  unidade: text("unidade").notNull().default("unidade"),
  quantidadeSugerida: text("quantidade_sugerida"),
  descricao: text("descricao"),
  orderIndex: integer("order_index").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
}, (table) => ({
  categoriaIdx: index("midias_categoria_idx").on(table.categoria),
}));

export const teamProducts = pgTable("team_products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull().references(() => teams.id, { onDelete: 'cascade' }),
  roundId: varchar("round_id").notNull().references(() => rounds.id, { onDelete: 'cascade' }),
  productId: varchar("product_id").notNull().references(() => products.id, { onDelete: 'cascade' }),
  productName: text("product_name"),
  productDescription: text("product_description"),
  targetAudienceClass: text("target_audience_class"),
  targetAudienceAge: text("target_audience_age"),
  targetAudienceProfile: text("target_audience_profile"),
  submittedAt: timestamp("submitted_at"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundProductIdx: uniqueIndex("team_products_team_round_product_idx").on(table.teamId, table.roundId, table.productId),
}));

export const insertMidiaSchema = createInsertSchema(midias).omit({
  id: true,
  createdAt: true,
});

export const insertTeamProductSchema = createInsertSchema(teamProducts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const roundAccessLogs = pgTable("round_access_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  roundId: varchar("round_id").notNull().references(() => rounds.id, { onDelete: 'cascade' }),
  classId: varchar("class_id").notNull().references(() => classes.id, { onDelete: 'cascade' }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  userRole: text("user_role").notNull(),
  action: text("action").notNull(),
  timestamp: timestamp("timestamp").notNull().default(sql`now()`),
}, (table) => ({
  roundClassIdx: index("round_access_logs_round_class_idx").on(table.roundId, table.classId),
  classIdx: index("round_access_logs_class_idx").on(table.classId),
}));

export type InsertMidia = z.infer<typeof insertMidiaSchema>;
export type Midia = typeof midias.$inferSelect;
export type InsertTeamProduct = z.infer<typeof insertTeamProductSchema>;
export type TeamProduct = typeof teamProducts.$inferSelect;
export type RoundAccessLog = typeof roundAccessLogs.$inferSelect;
export type InsertRoundAccessLog = typeof roundAccessLogs.$inferInsert;

export const deterministicFeedback = pgTable("deterministic_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull().references(() => teams.id, { onDelete: 'cascade' }),
  roundId: varchar("round_id").notNull().references(() => rounds.id, { onDelete: 'cascade' }),
  summary: text("summary").notNull(),
  whatHappened: jsonb("what_happened").notNull(),
  whyItHappened: jsonb("why_it_happened").notNull(),
  recommendations: jsonb("recommendations").notNull(),
  engineVersion: text("engine_version").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
}, (table) => ({
  teamRoundIdx: uniqueIndex("deterministic_feedback_team_round_idx").on(table.teamId, table.roundId),
}));

export const insertDeterministicFeedbackSchema = createInsertSchema(deterministicFeedback).omit({
  id: true,
  createdAt: true,
});

export type InsertDeterministicFeedback = z.infer<typeof insertDeterministicFeedbackSchema>;
export type DeterministicFeedback = typeof deterministicFeedback.$inferSelect;
