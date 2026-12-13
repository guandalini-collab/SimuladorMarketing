import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { equipeNoTamanho, textoDoTamanho, turmaComEquipesDeTres } from "@shared/tamanhoEquipe";

/** Pendências 18 e 26: o professor autoriza, por equipe, 4 alunos ou 1 aluno. */
export function AutorizacaoDeTamanho({ turma, teams }: { turma: any; teams: any[] }) {
  const { toast } = useToast();
  const autorizar = useMutation({
    mutationFn: async (v: { teamId: string; tamanho: number | null }) => {
      const r = await apiRequest("POST", `/api/professor/teams/${v.teamId}/tamanho`, { tamanho: v.tamanho });
      return r.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0] ?? "").includes("/teams") || q.queryKey.includes("teams") });
      toast({ title: "Autorização gravada" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });
  if (!turmaComEquipesDeTres(turma) || teams.length === 0) return null;
  return (
    <Card data-testid="card-autorizacao-tamanho">
      <CardHeader>
        <CardTitle className="text-base">Tamanho das equipes</CardTitle>
        <CardDescription>Cada equipe tem 3 alunos. Equipe de 4 alunos ou de 1 aluno só abre rodada com a sua autorização.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {teams.map((t) => {
          const n = t.memberIds?.length ?? 0;
          const ok = equipeNoTamanho(t, turma);
          return (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 first:border-t-0">
              <span>
                <span className="font-medium">{t.name}</span> · {n} {n === 1 ? "aluno" : "alunos"}
                {t.tamanhoAutorizado ? ` · autorizada a ter ${t.tamanhoAutorizado} ${t.tamanhoAutorizado === 1 ? "aluno" : "alunos"}` : ""}
                {!ok && <span className="text-[#b42318]"> · precisa de {textoDoTamanho(t, turma)}</span>}
              </span>
              <span className="flex flex-wrap gap-2">
                {t.tamanhoAutorizado ? (
                  <Button size="sm" variant="outline" disabled={autorizar.isPending} onClick={() => autorizar.mutate({ teamId: t.id, tamanho: null })} data-testid={`button-retirar-autorizacao-${t.id}`}>
                    Retirar autorização
                  </Button>
                ) : (
                  <>
                    <Button size="sm" variant="outline" disabled={autorizar.isPending} onClick={() => autorizar.mutate({ teamId: t.id, tamanho: 4 })} data-testid={`button-autorizar-4-${t.id}`}>
                      Autorizar 4 alunos
                    </Button>
                    <Button size="sm" variant="outline" disabled={autorizar.isPending} onClick={() => autorizar.mutate({ teamId: t.id, tamanho: 1 })} data-testid={`button-autorizar-1-${t.id}`}>
                      Autorizar 1 aluno
                    </Button>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
