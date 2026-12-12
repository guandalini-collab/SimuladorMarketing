/**
 * Pendências 13, 18 e 25 (professor, 09/12/2026): funções da rodada.
 * O líder distribui as partes da análise entre os membros (cada membro recebe
 * pelo menos uma); só o responsável grava a sua parte; a decisão só é enviada
 * depois que todas as partes foram entregues na rodada. Só a regra aparece na
 * tela, sem orientação de decisão.
 */
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PARTES_DA_RODADA, type FuncoesDaRodada } from "@shared/funcoesEquipe";

export function FuncoesDaEquipe({ roundId, roundNumber, data, rodadaEditavel }: { roundId: string; roundNumber: number; data: FuncoesDaRodada; rodadaEditavel: boolean }) {
  const { toast } = useToast();
  const [mapa, setMapa] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    const m: Record<string, string> = {};
    for (const f of data.funcoes) if (data.membros.some((x) => x.userId === f.userId)) m[f.parte] = f.userId;
    setMapa(m);
  }, [data]);

  const salvar = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/team/funcoes/${roundId}`, { funcoes: mapa })).json(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/team/funcoes/${roundId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
      toast({ title: "Funções salvas", description: `As funções da Rodada ${roundNumber} estão definidas.` });
    },
    onError: (e: any) => toast({ title: "Não foi possível salvar", description: e?.message ?? "Erro", variant: "destructive" }),
  });

  if (!data.ativo) return null;

  const completo = PARTES_DA_RODADA.every((p) => !!mapa[p.id]);
  const todosComParte = data.membros.every((m) => PARTES_DA_RODADA.some((p) => mapa[p.id] === m.userId));
  const fixa = (parte: string) => {
    const f = data.funcoes.find((x) => x.parte === parte);
    return !!f && data.membros.some((m) => m.userId === f.userId);
  };
  const editando = !data.definidas && data.souLider && rodadaEditavel;

  return (
    <Card data-testid="card-funcoes-equipe">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1447e6]"><UsersRound className="h-5 w-5 text-white" /></div>
          <div>
            <CardTitle>Funções da Rodada {roundNumber}</CardTitle>
            <CardDescription>
              O líder distribui as partes entre os membros, e cada membro recebe pelo menos uma. Cada parte só pode ser gravada pelo membro responsável. A decisão da rodada só pode ser enviada depois que todas as partes forem entregues nesta rodada. Depois de salvas, as funções ficam fixas até o fim da rodada; na rodada seguinte, o líder distribui de novo.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!data.definidas && !editando && (
          <p className="rounded-md border bg-muted/40 p-3 text-muted-foreground" data-testid="text-funcoes-aguardando">
            {data.souLider ? "A rodada não está aberta para edição." : "O líder ainda não definiu as funções desta rodada. Enquanto isso, as partes não podem ser gravadas."}
          </p>
        )}

        <div className="divide-y rounded-md border">
          {PARTES_DA_RODADA.map((p) => {
            const f = data.funcoes.find((x) => x.parte === p.id);
            const minha = !!f && f.userId === data.meuUserId;
            return (
              <div key={p.id} className={`flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between ${minha ? "bg-[#eef2ff] dark:bg-blue-950/20" : ""}`} data-testid={`linha-funcao-${p.id}`}>
                <span className="font-medium">{p.nome}</span>
                {editando && !fixa(p.id) ? (
                  <Select value={mapa[p.id] ?? ""} onValueChange={(v) => setMapa((m) => ({ ...m, [p.id]: v }))}>
                    <SelectTrigger className="sm:w-64" data-testid={`select-funcao-${p.id}`}><SelectValue placeholder="Escolha o responsável" /></SelectTrigger>
                    <SelectContent>
                      {data.membros.map((m) => <SelectItem key={m.userId} value={m.userId}>{m.nome}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-2">
                    <span>{f ? f.nome : "—"}{minha ? " (você)" : ""}</span>
                    {f && (f.entregueEm
                      ? <Badge variant="secondary">Entregue em {new Date(f.entregueEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</Badge>
                      : <Badge variant="outline">Pendente</Badge>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {editando && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground">
              {!completo ? "Escolha o responsável por cada parte." : !todosComParte ? "Cada membro da equipe precisa receber pelo menos uma parte." : "Distribuição completa."}
            </p>
            <Button onClick={() => setConfirmar(true)} disabled={!completo || !todosComParte || salvar.isPending} data-testid="button-salvar-funcoes">Salvar funções</Button>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Salvar as funções da Rodada {roundNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              Depois de salvas, as funções não mudam nesta rodada. Se um membro não entregar a parte dele, a equipe não envia a decisão.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => salvar.mutate()} data-testid="button-confirmar-funcoes">Salvar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
