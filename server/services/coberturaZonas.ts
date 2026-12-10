import type { IStorage } from "../storage";
import type { Class, Round, Team } from "@shared/schema";
import { COBERTURAS_ZONAS, NIVEL_COBERTURA, NOME_COBERTURA_ZONAS, coberturaMaximaPermitida } from "@shared/zonasMercado";

/**
 * Pendência 27 (turmas com mercado por zonas): três níveis de cobertura
 * (estadual, regional, nacional). A Rodada 1 começa no estadual e cada rodada
 * avança no máximo um nível em relação à anterior; recuar é livre.
 * Devolve a mensagem de erro do envio, ou null quando a cobertura é aceita.
 */
export async function erroDeCoberturaNoEnvio(
  storage: IStorage,
  classData: Class | undefined | null,
  team: Pick<Team, "id" | "classId">,
  round: Pick<Round, "roundNumber" | "isPractice">,
  productId: string | null | undefined,
  cobertura: string | null | undefined,
): Promise<string | null> {
  if (!classData || round.isPractice) return null;
  const { regrasDaTurma } = await import("./regrasMotor");
  if (!regrasDaTurma(classData).mercadoPorZonas) return null;
  const c = cobertura ?? "";
  if (!(COBERTURAS_ZONAS as readonly string[]).includes(c)) {
    return "Escolha a cobertura estadual, regional ou nacional.";
  }
  const rodadas = await storage.getRoundsByClass(team.classId);
  const anterior = rodadas.find((r) => !r.isPractice && r.roundNumber === round.roundNumber - 1);
  const mixAnterior = anterior
    ? (await storage.getMarketingMixesByTeamAndRound(team.id, anterior.id)).find((m) => m.submittedAt && m.productId === productId)
    : undefined;
  const maxima = coberturaMaximaPermitida(mixAnterior?.distributionCoverage);
  if ((NIVEL_COBERTURA[c] ?? 0) > (NIVEL_COBERTURA[maxima] ?? 1)) {
    return `Nesta rodada, a cobertura deste produto pode ir no máximo até ${NOME_COBERTURA_ZONAS[maxima]}. A expansão avança um nível por rodada, a partir do estadual.`;
  }
  return null;
}
