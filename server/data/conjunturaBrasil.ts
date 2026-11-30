/**
 * Conjuntura Brasil — texto padrão usado pela IA (PESTEL, eventos do
 * Simula+ News e boletim do mês) e mostrado aos alunos na Análise de Mercado.
 *
 * Pedido do professor (out/2026): a IA deve considerar o momento econômico e
 * político real do país, em vez de supor. O modelo de linguagem não conhece
 * fatos recentes, então eles entram aqui, com data e fonte. O professor pode
 * substituir este texto em cada turma (aba Configurar). Atualização prevista
 * pelo lembrete anual de dados de mercado e sempre que houver fato relevante.
 *
 * Os indicadores numéricos (Selic, IPCA, dólar, PIB, desemprego, confiança)
 * NÃO ficam aqui: vêm atualizados do Banco Central (services/economic.ts).
 */
export const CONJUNTURA_ATUALIZADA_EM = "2026-11-29";

export const CONJUNTURA_PADRAO = `ECONOMIA
- Juros: em 4/11/2026, o Copom manteve a Selic em 13,75% ao ano e interrompeu a sequência de cortes iniciada em janeiro, citando a inflação resistente e os riscos domésticos e externos. A próxima decisão será em 9/12. O Boletim Focus de 23/11 projeta a Selic em 13,75% no fim de 2026. O crédito segue caro.
- Inflação: o IPCA subiu 0,14% em outubro e acumula 4,63% em 12 meses, acima do teto da meta (4,5%). A prévia de novembro (IPCA-15) foi de 0,22%, abaixo do esperado, com 4,64% em 12 meses; alimentação e bebidas subiram 1,51%, e transportes caíram 0,71%. O Focus de 23/11 projeta IPCA de 5,15% em 2026.
- Atividade: o PIB cresceu 0,5% no 2º trimestre de 2026 (1,9% em quatro trimestres); o consumo das famílias recuou 0,4% no trimestre. O Focus de 23/11 projeta crescimento de 1,70% em 2026.
- Emprego e renda: a desocupação foi de 5,1% no trimestre de agosto a outubro de 2026, igual à menor da série histórica, com 103,7 milhões de pessoas ocupadas, recorde. Desde 2026, a isenção do Imposto de Renda para quem ganha até R$ 5 mil por mês ampliou a renda disponível.
- Câmbio e mercado: depois do 2º turno (25/10), o dólar subiu até a cotação oficial (PTAX) de R$ 5,97 em 23/11. Na semana seguinte, após a confirmação do novo ministro da Fazenda, caiu cerca de 7%, a maior queda semanal desde 2008, e a PTAX de 27/11 foi de R$ 5,54. O Ibovespa subiu cerca de 6% na semana e fechou perto de 177 mil pontos em 27/11. Dólar mais baixo reduz o custo de insumos e produtos importados.

POLÍTICA E REGULAÇÃO
- Eleições gerais: no 2º turno presidencial (25/10/2026), Luiz Inácio Lula da Silva (PT) foi reeleito com 51,79% dos votos válidos, contra 48,21% de Flávio Bolsonaro (PL), segundo o TSE.
- Equipe econômica: em 26/11, o governo confirmou Luiz Carlos Trabuco, presidente do Conselho de Administração do Bradesco, como ministro da Fazenda a partir de janeiro de 2027.
- Ajuste fiscal: a lei de ajuste fiscal para 2027, apresentada em 11/11, foi aprovada pelo Congresso e sancionada sem vetos em 24/11. Ela permite limitar a execução de despesas para cumprir a meta de superávit primário de 0,5% do PIB em 2027 e prevê medidas de corte de gastos e de aumento de arrecadação. O Orçamento de 2027 segue em análise no Congresso.
- Reforma tributária: 2026 é o ano de testes da CBS (0,9%) e do IBS (0,1%). Em 1º/1/2027, PIS e Cofins são extintos e começa a cobrança da CBS e do Imposto Seletivo; o IBS fica em 0,1% em 2027 e 2028. O TCU calculou em 11,3% a alíquota de referência da CBS para 2027, e entidades empresariais pedem o adiamento da cobrança.

Fontes: IBGE (IPCA de outubro, IPCA-15 de novembro, PIB do 2º trimestre, PNAD Contínua até outubro), Banco Central (Selic, PTAX e Boletim Focus de 23/11), TSE, Congresso Nacional e imprensa (Agência Gov, CNN Brasil, Conjur, InfoMoney).`;
