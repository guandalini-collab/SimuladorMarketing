/**
 * Dez/2026 (item 11.1, turmas novas): pedido de aporte de verba à diretoria
 * da empresa. A diretoria (o sistema) responde na hora com a decisão e as
 * condições; a verba só aumenta quando a equipe aceita. Regras em
 * server/services/aporteVerba.ts.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { HandCoins } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ROTULO_STATUS: Record<string, string> = {
  proposto: "Proposta da diretoria aguardando resposta",
  aceito: "Aceito",
  "recusado-pela-equipe": "Recusado pela equipe",
  negado: "Negado pela diretoria",
};

export function AporteVerbaCard() {
  const { toast } = useToast();
  const { data } = useQuery<any>({ queryKey: ["/api/team/aporte"] });
  const [valor, setValor] = useState("");
  const [destinos, setDestinos] = useState<string[]>([]);
  const [justificativa, setJustificativa] = useState("");

  const atualizar = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/team/aporte"] });
    queryClient.invalidateQueries({ queryKey: ["/api/team/current"] });
  };
  const pedir = useMutation({
    mutationFn: async () => {
      const v = Number(valor.replace(/\./g, "").replace(",", "."));
      const res = await apiRequest("POST", "/api/team/aporte", { valor: v, destinos, justificativa });
      return res.json();
    },
    onSuccess: () => { setValor(""); setDestinos([]); setJustificativa(""); atualizar(); },
    onError: (e: any) => toast({ title: "Pedido não enviado", description: e.message, variant: "destructive" }),
  });
  const responder = useMutation({
    mutationFn: async ({ id, aceitar }: { id: string; aceitar: boolean }) => (await apiRequest("POST", `/api/team/aporte/${id}/responder`, { aceitar })).json(),
    onSuccess: (_d, v) => { atualizar(); toast({ title: v.aceitar ? "Aporte aceito" : "Proposta recusada", description: v.aceitar ? "O valor já foi somado à verba desta rodada." : "A verba continua a mesma." }); },
    onError: (e: any) => toast({ title: "Não foi possível responder", description: e.message, variant: "destructive" }),
  });

  if (!data?.ativo) return null;
  const aportes: any[] = data.aportes ?? [];
  const proposta = aportes.find((a) => a.status === "proposto" && a.roundId === data.roundId);
  const pedidoNestaRodada = aportes.some((a) => a.roundId === data.roundId && a.status !== "recusado-pela-equipe");
  const podePedir = data.rodadaValendo && data.souLider && !data.emAberto && !pedidoNestaRodada && !data.intervencao?.ativa;
  const condicoes = (financiado: boolean) =>
    `Devolução em ${data.parcelas} parcelas iguais, descontadas das ${data.parcelas} próximas verbas (a primeira no fechamento desta rodada). O valor vale só para esta rodada: a parte não usada não passa para a seguinte e a devolução continua integral.` +
    (financiado
      ? ` Como o caixa da empresa está negativo, ela toma o valor emprestado: juros de ${data.jurosSemanalPct.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}% por rodada (Selic de ${data.selicAA.toLocaleString("pt-BR")}% ao ano) sobre o saldo, lançados como despesa financeira da empresa até a última parcela.`
      : " Sem juros: a empresa tem caixa para adiantar o valor.");

  return (
    <Card data-testid="card-aporte">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HandCoins className="h-5 w-5" /> Pedido de aporte à diretoria</CardTitle>
        <CardDescription>
          Se a verba da rodada não basta para o que a equipe planejou, o líder pode pedir um aporte à empresa, explicando para que precisa do dinheiro. A diretoria responde com a decisão e as condições; a verba só aumenta se a equipe aceitar. Limite: {moeda(data.teto)} por pedido.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {proposta && (
          <div className="rounded-lg border-2 border-primary/40 bg-primary/5 p-4 space-y-2" data-testid="aporte-proposta">
            <p className="font-semibold">Resposta da diretoria: {moeda(proposta.valorOferecido)}</p>
            <p className="text-sm">{proposta.motivo}</p>
            <p className="text-sm"><strong>Condições:</strong> {condicoes(proposta.financiado)}</p>
            {data.souLider ? (
              <div className="flex gap-2 pt-1">
                <Button onClick={() => responder.mutate({ id: proposta.id, aceitar: true })} disabled={responder.isPending} data-testid="button-aceitar-aporte">Aceitar as condições</Button>
                <Button variant="outline" onClick={() => responder.mutate({ id: proposta.id, aceitar: false })} disabled={responder.isPending} data-testid="button-recusar-aporte">Recusar</Button>
              </div>
            ) : <p className="text-xs text-muted-foreground">Só o líder pode aceitar ou recusar.</p>}
          </div>
        )}

        {podePedir && (
          <div className="space-y-3" data-testid="aporte-formulario">
            <div className="space-y-1">
              <Label htmlFor="aporte-valor">Valor pedido (R$)</Label>
              <Input id="aporte-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0" data-testid="input-aporte-valor" />
            </div>
            <div className="space-y-1">
              <Label>Em que o dinheiro será usado</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(data.destinos as Record<string, string>).map(([id, rotulo]) => (
                  <label key={id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={destinos.includes(id)} onCheckedChange={(c) => setDestinos(c ? [...destinos, id] : destinos.filter((d) => d !== id))} data-testid={`checkbox-aporte-${id}`} />
                    {rotulo}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="aporte-justificativa">Por que a verba atual não basta</Label>
              <Textarea id="aporte-justificativa" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={4} data-testid="input-aporte-justificativa" />
              <p className="text-xs text-muted-foreground">{justificativa.trim().length} de no mínimo {data.justificativaMin} caracteres.</p>
            </div>
            <Button onClick={() => pedir.mutate()} disabled={pedir.isPending} data-testid="button-pedir-aporte">Enviar pedido à diretoria</Button>
          </div>
        )}
        {!podePedir && !proposta && (
          <p className="text-sm text-muted-foreground" data-testid="aporte-indisponivel">
            {!data.rodadaValendo ? "O pedido só pode ser feito com uma rodada aberta."
              : data.intervencao?.ativa ? `Intervenção do conselho nos gastos desde a carta da Rodada ${data.intervencao.desdeRodada}: não há pedido de aporte até a empresa fechar uma rodada com lucro líquido igual ou maior que zero.`
              : data.emAberto ? "A equipe ainda está devolvendo um aporte anterior; um novo pedido só depois da última parcela."
              : pedidoNestaRodada ? "A equipe já fez um pedido nesta rodada."
              : "Só o líder da equipe pode fazer o pedido."}
          </p>
        )}

        {aportes.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-sm font-medium">Pedidos da equipe</p>
            {aportes.map((a) => (
              <div key={a.id} className="rounded-md border p-3 text-sm space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Rodada {a.roundNumber}: pedido de {moeda(a.valorPedido)}{a.valorOferecido > 0 ? ` · oferecido ${moeda(a.valorOferecido)}` : ""}</span>
                  <Badge variant={a.status === "aceito" ? "default" : "secondary"}>{ROTULO_STATUS[a.status] ?? a.status}</Badge>
                </div>
                {a.status === "negado" && <p className="text-muted-foreground">{a.motivo}</p>}
                {a.situacao && (
                  <p className="text-muted-foreground">
                    {a.situacao.map((s: any) => `R${s.rodada}: parcela ${moeda(s.parcela)}${s.juros > 0 ? ` + juros ${moeda(s.juros)}` : ""}`).join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
