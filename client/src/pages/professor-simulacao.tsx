// Dez/2026 (item 6.3, etapa 3): tela da simulação do mercado. Reprocessa uma
// rodada encerrada com o cálculo de hoje e compara com o que ficou gravado
// (GET /api/professor/simulacao). Só leitura: não grava nada. Só o professor vê.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, FlaskConical, CheckCircle2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

type Valores = Record<"revenue" | "profit" | "margin" | "marketShare" | "roi" | "nps" | "alignmentScore" | "budgetAfter", number | null>;
interface Linha {
  teamId: string;
  equipe: string;
  gravado: Valores;
  simulado: Valores;
  produtos: { productId: string; nome: string; gravado: { revenue: number | null; profit: number | null }; simulado: { revenue: number | null; profit: number | null } }[];
  igual: boolean;
}
interface Simulacao {
  rodada: number;
  regra: string;
  equipes: Linha[];
  equipesSoGravadas: string[];
  equipesSoSimuladas: string[];
  todasIguais: boolean;
}

const brl = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const num = (v: number | null, suf = "") => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + suf);

const CAMPOS: { k: keyof Valores; rotulo: string; fmt: (v: number | null) => string }[] = [
  { k: "revenue", rotulo: "Receita", fmt: brl },
  { k: "profit", rotulo: "Lucro", fmt: brl },
  { k: "margin", rotulo: "Margem", fmt: (v) => num(v, "%") },
  { k: "marketShare", rotulo: "Participação", fmt: (v) => num(v, "%") },
  { k: "roi", rotulo: "ROI", fmt: (v) => num(v, "%") },
  { k: "nps", rotulo: "NPS", fmt: (v) => num(v) },
  { k: "alignmentScore", rotulo: "Alinhamento", fmt: (v) => num(v) },
  { k: "budgetAfter", rotulo: "Verba seguinte", fmt: brl },
];

// Mesma tolerância do servidor: R$ 1 por R$ 1 milhão, mínimo 1 centavo.
const difere = (a: number | null, b: number | null) =>
  !((a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= Math.max(0.011, Math.abs(a) * 1e-6)));

export default function ProfessorSimulacao({ classId }: { classId: string }) {
  const { data: rodadas = [] } = useQuery<any[]>({ queryKey: ["/api/rounds", classId] });
  const encerradas = rodadas.filter((r) => r.status === "completed" && !r.isPractice).sort((a, b) => a.roundNumber - b.roundNumber);
  const [roundId, setRoundId] = useState<string | null>(null);
  useEffect(() => {
    if (encerradas.length > 0 && (!roundId || !encerradas.some((r) => r.id === roundId))) setRoundId(encerradas[encerradas.length - 1].id);
  }, [encerradas, roundId]);
  const { data: sim, isLoading, error } = useQuery<Simulacao>({
    queryKey: ["/api/professor/simulacao", classId, roundId],
    enabled: !!roundId,
    retry: false,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <Link href="/professor">
        <Button variant="ghost" size="sm" className="gap-1.5"><ArrowLeft className="h-4 w-4" />Voltar</Button>
      </Link>
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-accent font-bold"><FlaskConical className="h-7 w-7" />Simulação do mercado</h1>
        <p className="text-muted-foreground">
          Recalcula uma rodada encerrada com as regras de hoje e compara com o resultado gravado. Nada é alterado: notas, verbas e resultados continuam como estão.
        </p>
      </div>

      {encerradas.length === 0 ? (
        <Alert><AlertDescription>Nenhuma rodada foi encerrada ainda. A simulação aparece depois do fechamento.</AlertDescription></Alert>
      ) : (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Rodada">
          {encerradas.map((r) => (
            <Button key={r.id} size="sm" variant={r.id === roundId ? "default" : "outline"} onClick={() => setRoundId(r.id)} data-testid={`simulacao-rodada-${r.roundNumber}`}>
              Rodada {r.roundNumber}
            </Button>
          ))}
        </div>
      )}

      {isLoading && <p className="text-muted-foreground">Recalculando a rodada…</p>}
      {error && <Alert variant="destructive"><AlertDescription>{(error as Error).message}</AlertDescription></Alert>}

      {sim && (
        <>
          {sim.todasIguais ? (
            <Alert className="border-emerald-500/50">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertDescription>Rodada {sim.rodada}: o cálculo de hoje reproduz exatamente o resultado gravado de todas as equipes.</AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-[#ff8c1a]/60">
              <AlertTriangle className="h-4 w-4 text-[#c2410c]" />
              <AlertDescription>
                Rodada {sim.rodada}: o cálculo de hoje dá resultado diferente do gravado. Isso é esperado quando a rodada foi encerrada antes de uma mudança de regra; os valores gravados continuam valendo.
              </AlertDescription>
            </Alert>
          )}
          {(sim.equipesSoGravadas.length > 0 || sim.equipesSoSimuladas.length > 0) && (
            <Alert>
              <AlertDescription>
                {sim.equipesSoGravadas.length > 0 && <>Com resultado gravado, mas sem decisão para recalcular: {sim.equipesSoGravadas.join(", ")}. </>}
                {sim.equipesSoSimuladas.length > 0 && <>Recalculadas, mas sem resultado gravado: {sim.equipesSoSimuladas.join(", ")}.</>}
              </AlertDescription>
            </Alert>
          )}

          {sim.equipes.map((e) => (
            <Card key={e.teamId}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  {e.equipe}
                  {e.igual
                    ? <Badge className="border-transparent bg-[#e6f7ee] text-[#0f7a44]">Igual ao gravado</Badge>
                    : <Badge className="border-transparent bg-[#fff6e0] text-[#8a5a00]">Diferente do gravado</Badge>}
                </CardTitle>
                <CardDescription>Regra usada: {sim.regra}.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3">Indicador</th>
                      <th className="py-2 pr-3 text-right">Gravado</th>
                      <th className="py-2 text-right">Recalculado hoje</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CAMPOS.map((c) => {
                      const d = difere(e.gravado[c.k], e.simulado[c.k]);
                      return (
                        <tr key={c.k} className={`border-b last:border-0 ${d ? "bg-[#fff6e0]/60" : ""}`}>
                          <td className="py-1.5 pr-3">{c.rotulo}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{c.fmt(e.gravado[c.k])}</td>
                          <td className={`py-1.5 text-right tabular-nums ${d ? "font-semibold" : ""}`}>{c.fmt(e.simulado[c.k])}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {e.produtos.length > 0 && (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3">Produto</th>
                        <th className="py-2 pr-3 text-right">Receita gravada</th>
                        <th className="py-2 pr-3 text-right">Receita recalculada</th>
                        <th className="py-2 pr-3 text-right">Lucro gravado</th>
                        <th className="py-2 text-right">Lucro recalculado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.produtos.map((p) => {
                        const dr = difere(p.gravado.revenue, p.simulado.revenue);
                        const dl = difere(p.gravado.profit, p.simulado.profit);
                        return (
                          <tr key={p.productId} className="border-b last:border-0">
                            <td className="py-1.5 pr-3">{p.nome}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{brl(p.gravado.revenue)}</td>
                            <td className={`py-1.5 pr-3 text-right tabular-nums ${dr ? "font-semibold text-[#8a5a00]" : ""}`}>{brl(p.simulado.revenue)}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{brl(p.gravado.profit)}</td>
                            <td className={`py-1.5 text-right tabular-nums ${dl ? "font-semibold text-[#8a5a00]" : ""}`}>{brl(p.simulado.profit)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
