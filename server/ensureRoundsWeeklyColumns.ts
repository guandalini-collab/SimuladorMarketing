import { pool } from "./pg-storage";

/**
 * Rodadas semanais (pedido do professor, out/2026): cada rodada corresponde
 * a uma semana real do calendário, com abertura e fechamento nos dias e horários definidos pelo professor (Rodada 1 =
 * semana de adaptação), horário de Brasília, nas datas escolhidas pelo professor; uma delas é
 * marcada como a última do ano letivo.
 *
 * Como o "drizzle-kit push" está desligado no Railway, a coluna nova de
 * "rounds" é criada aqui no boot, de forma idempotente. Turmas existentes
 * ficam com is_last_round = false (nada muda para elas).
 */
export async function ensureRoundsWeeklyColumns(): Promise<void> {
  try {
    await pool.query(`
      ALTER TABLE rounds
      ADD COLUMN IF NOT EXISTS is_last_round boolean NOT NULL DEFAULT false
    `);
    await pool.query(`
      ALTER TABLE rounds
      ADD COLUMN IF NOT EXISTS is_practice boolean NOT NULL DEFAULT false
    `);
    console.log(`[BOOT] Colunas "is_last_round" e "is_practice" em "rounds" ok.`);
    // Dez/2026 (12/12): curso da turma, para o termo de ciência (nulo nas turmas antigas).
    await pool.query(`ALTER TABLE classes ADD COLUMN IF NOT EXISTS course text`);
    console.log(`[BOOT] Coluna "course" em "classes" ok.`);
    // Dez/2026 (pendências 18 e 26): tamanho autorizado pelo professor (nulo = padrão).
    await pool.query(`ALTER TABLE teams ADD COLUMN IF NOT EXISTS tamanho_autorizado integer`);
    console.log(`[BOOT] Coluna "tamanho_autorizado" em "teams" ok.`);
    // Dez/2026 (pendência 14b): marketplaces escolhidos (nulo nas decisões antigas).
    await pool.query(`ALTER TABLE marketing_mix ADD COLUMN IF NOT EXISTS marketplaces text[]`);
    console.log(`[BOOT] Coluna "marketplaces" em "marketing_mix" ok.`);
    // Pendência 1 (13/12/2026): 4 Ps detalhados (nulos nas decisões antigas).
    await pool.query(`ALTER TABLE marketing_mix
      ADD COLUMN IF NOT EXISTS garantia text,
      ADD COLUMN IF NOT EXISTS parcelamento text,
      ADD COLUMN IF NOT EXISTS prazo_entrega text,
      ADD COLUMN IF NOT EXISTS desconto_promocional integer`);
    console.log(`[BOOT] Colunas dos 4 Ps detalhados em "marketing_mix" ok.`);
    // Dez/2026 (item 11.1): pedidos de aporte de verba (tabela nova, vazia).
    const { garantirTabelaAportes } = await import("./services/aporteVerba");
    await garantirTabelaAportes();
    console.log(`[BOOT] Tabela "aportes_verba" ok.`);
    // Dez/2026 (item 10): leituras das 5 Forças escritas pelas equipes.
    const { garantirTabelaLeituras } = await import("./services/leituraPorter");
    await garantirTabelaLeituras();
    console.log(`[BOOT] Tabela "leituras_porter" ok.`);
    // Dez/2026 (item 10): leituras de clareza da SWOT escrita pelas equipes.
    const { garantirTabelaLeiturasSwot } = await import("./services/leituraSwot");
    await garantirTabelaLeiturasSwot();
    console.log(`[BOOT] Tabela "leituras_swot" ok.`);
    // Dez/2026 (item 11.2): abertura dos comunicados da diretoria e respostas ao conselho.
    const { garantirTabelaComunicados } = await import("./services/memorandoDiretoria");
    await garantirTabelaComunicados();
    console.log(`[BOOT] Tabela "comunicados_diretoria" ok.`);
    // Dez/2026 (item 11.4): verificação de leitura do relatório gerencial.
    const { garantirTabelaVerificacoesLeitura } = await import("./services/verificacaoLeitura");
    await garantirTabelaVerificacoesLeitura();
    console.log(`[BOOT] Tabela "verificacoes_leitura" ok.`);
    // Dez/2026 (pendência 24): termo de ciência, compromisso e avaliação acadêmica.
    const { garantirTabelaTermosCompromisso } = await import("./services/termoCompromisso");
    await garantirTabelaTermosCompromisso();
    console.log(`[BOOT] Tabela "termos_compromisso" ok.`);
    // Dez/2026 (item 16): declaração de posicionamento das equipes.
    const { garantirTabelaPosicionamentos } = await import("./services/posicionamento");
    await garantirTabelaPosicionamentos();
    console.log(`[BOOT] Tabela "posicionamentos_equipe" ok.`);
  } catch (e) {
    console.log(`[BOOT] Falha ao garantir a coluna "is_last_round" em "rounds": ${e}`);
  }
}
