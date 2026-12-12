import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// Pendência 12: avaliação da aprendizagem (0 a 10) sugerida pelo sistema,
// por equipe e por aluno, com o detalhamento de cada critério. O professor
// pode fixar outra nota para a equipe. Calculada sob demanda (botão), porque
// remonta os relatórios de todas as rodadas encerradas.

interface Criterio { chave: string; nome: string; peso: number; pontos: number; texto: string }
interface Aluno { userId: string; nome: string; engajamento: number; fator: number; nota: number }
interface Equipe { equipeId: string; equipe: string; notaCalculada: number; notaFixada: number | null; nota: number; criterios: Criterio[]; alunos: Aluno[] }
interface Avaliacao { rodadas: number[]; equipes: Equipe[]; aviso: string | null }

const n1 = (x: number) => x.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n2 = (x: number) => x.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function AvaliacaoAprendizagem({ classId }: { classId: string }) {
  const { toast } = useToast();
  const [ligado, setLigado] = useState(false);
  const [edicao, setEdicao] = useState<Record<string, string>>({});
  const chave = ["/api/professor/avaliacao", classId];
  const { data, isFetching, error } = useQuery<Avaliacao>({ queryKey: chave, enabled: ligado, staleTime: 5 * 60 * 1000 });

  const fixar = useMutation({
    mutationFn: async ({ teamId, nota }: { teamId: string; nota: string | null }) =>
      (await apiRequest("POST", `/api/professor/avaliacao/${classId}/${teamId}`, { nota })).json(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chave });
      toast({ title: "Nota da equipe atualizada" });
    },
    onError: (e: any) => toast({ title: "Não foi possível salvar", description: e.message, variant: "destructive" }),
  });

  const copiarTexto = (e: Equipe) => {
    const linhas = [
      `Avaliação da aprendizagem — ${e.equipe}`,
      `Integrantes: ${e.alunos.map((a) => a.nome).join(", ")}`,
      `Nota da equipe: ${n1(e.nota)} (de 0 a 10)`,
      "",
      ...e.criterios.map((c) => `${c.nome} (${n2(c.pontos)} de ${n1(c.peso)}): ${c.texto}`),
      "",
      "Nota individual (nota da equipe × fator de engajamento):",
      ...e.alunos.map((a) => `${a.nome}: ${n1(a.nota)} (engajamento ${n2(a.engajamento)}, fator ${Math.round(a.fator * 100)}%)`),
    ];
    navigator.clipboard.writeText(linhas.join("\n")).then(() => toast({ title: "Texto copiado", description: e.equipe }));
  };

  return (
    <Card data-testid="avaliacao-aprendizagem">
      <CardHeader>
        <CardTitle className="text-base">Avaliação da aprendizagem (0 a 10)</CardTitle>
        <CardDescription>
          Nota sugerida pelo sistema com a rubrica da curva de aprendizagem, calculada sobre as rodadas encerradas.
          Você pode fixar outra nota para a equipe. A nota individual aplica o fator de engajamento sobre a nota da equipe.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!ligado && (
          <Button onClick={() => setLigado(true)} data-testid="button-calcular-avaliacao">Calcular a avaliação</Button>
        )}
        {ligado && isFetching && <p className="text-sm text-muted-foreground">Calculando (os relatórios de todas as rodadas são remontados)…</p>}
        {error && <p className="text-sm text-destructive">Não foi possível calcular a avaliação.</p>}
        {data?.aviso && <p className="text-sm text-muted-foreground">{data.aviso}</p>}
        {data && !data.aviso && (
          <>
            <p className="text-xs text-muted-foreground">Rodadas consideradas: {data.rodadas.join(", ")}.</p>
            {data.equipes.map((e) => (
              <div key={e.equipeId} className="rounded-md border p-4 space-y-3" data-testid={`avaliacao-equipe-${e.equipeId}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{e.equipe}</p>
                    <p className="text-sm text-muted-foreground">
                      Calculada: <strong>{n1(e.notaCalculada)}</strong>
                      {e.notaFixada !== null && <> · Fixada pelo professor: <strong>{n1(e.notaFixada)}</strong></>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      className="w-24"
                      placeholder="Fixar"
                      value={edicao[e.equipeId] ?? ""}
                      onChange={(ev) => setEdicao({ ...edicao, [e.equipeId]: ev.target.value })}
                      data-testid={`input-nota-fixada-${e.equipeId}`}
                    />
                    <Button size="sm" variant="outline" disabled={fixar.isPending || !(edicao[e.equipeId] ?? "").trim()}
                      onClick={() => fixar.mutate({ teamId: e.equipeId, nota: edicao[e.equipeId] })}>Fixar nota</Button>
                    {e.notaFixada !== null && (
                      <Button size="sm" variant="ghost" disabled={fixar.isPending}
                        onClick={() => fixar.mutate({ teamId: e.equipeId, nota: null })}>Usar a calculada</Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => copiarTexto(e)}>Copiar texto para a equipe</Button>
                  </div>
                </div>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted-foreground"><th className="py-1">Critério</th><th>Pontos</th><th>O que foi medido</th></tr></thead>
                  <tbody>
                    {e.criterios.map((c) => (
                      <tr key={c.chave} className="border-t align-top">
                        <td className="py-1 pr-3 whitespace-nowrap">{c.nome}</td>
                        <td className="pr-3 whitespace-nowrap">{n2(c.pontos)} / {n1(c.peso)}</td>
                        <td>{c.texto}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex flex-wrap gap-2">
                  {e.alunos.map((a) => (
                    <Badge key={a.userId} variant="outline" className="font-normal">
                      {a.nome}: <strong className="ml-1">{n1(a.nota)}</strong>
                      <span className="ml-1 text-muted-foreground">(engaj. {n2(a.engajamento)}, {Math.round(a.fator * 100)}%)</span>
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
