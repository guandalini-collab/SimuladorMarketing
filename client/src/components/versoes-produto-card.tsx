import { useMutation, useQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface Versao {
  produtoId: string;
  produto: string;
  versaoId: string;
  situacao: "em-venda" | "disponivel" | "indisponivel";
  decisaoEnviada: boolean;
}

const SITUACAO: Record<Versao["situacao"], string> = {
  "em-venda": "2ª versão em venda",
  disponivel: "Só uma versão em venda",
  indisponivel: "2ª versão liberada depois da primeira rodada com vendas deste produto",
};

/** Linhas de produtos: lançar ou retirar a 2ª versão de um produto (só turmas novas). */
export function VersoesProdutoCard({ roundId, podeEditar }: { roundId?: string; podeEditar: boolean }) {
  const { toast } = useToast();
  const { data } = useQuery<{ versoes: Versao[] | null }>({ queryKey: ["/api/team/versoes", roundId], enabled: !!roundId });
  const alterar = useMutation({
    mutationFn: async (v: { produtoId: string; acao: "lancar" | "retirar" }) => (await apiRequest("POST", `/api/team/versoes/${roundId}`, v)).json(),
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries();
      toast({ title: v.acao === "lancar" ? "2ª versão lançada" : "2ª versão retirada" });
    },
    onError: (e: any) => toast({ title: "Mudança não gravada", description: e.message, variant: "destructive" }),
  });
  const versoes = data?.versoes ?? [];
  if (versoes.length === 0) return null;

  return (
    <Card data-testid="card-versoes-produto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Layers className="h-5 w-5 text-primary" />Versões dos produtos</CardTitle>
        <CardDescription>
          Cada produto pode ter até duas versões em venda. A 2ª versão tem segmentação, posicionamento, preço, praça e promoção próprios, precisa ser
          diferente da primeira na qualidade ou nas características e usa a mesma verba da equipe. Ela continua em venda nas rodadas seguintes até ser retirada.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {versoes.map((v) => (
          <div key={v.produtoId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-medium">{v.produto}</p>
              <p className="text-sm text-muted-foreground">{SITUACAO[v.situacao]}{v.decisaoEnviada ? ". Decisão enviada nesta rodada" : ""}</p>
            </div>
            {v.situacao !== "indisponivel" && (
              <Button
                variant="outline" size="sm"
                disabled={!podeEditar || v.decisaoEnviada || alterar.isPending}
                onClick={() => alterar.mutate({ produtoId: v.produtoId, acao: v.situacao === "em-venda" ? "retirar" : "lancar" })}
                data-testid={`button-versao-${v.produtoId}`}
              >
                {v.situacao === "em-venda" ? "Retirar a 2ª versão" : "Lançar a 2ª versão"}
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
