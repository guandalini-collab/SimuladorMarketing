import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// Dez/2026 (item 11.4): perguntas sobre o relatório gerencial, no lugar do
// "Li e entendi", nas turmas novas. A regra e o gabarito ficam no servidor
// (server/services/verificacaoLeitura.ts).

const CHAVE = ["/api/team/verificacao-leitura"];

interface Pergunta { id: string; texto: string; opcoes: string[]; secao: string }
interface Estado {
  ativo: boolean;
  rodadaRelatorio?: number;
  tentativas?: number;
  aprovado?: boolean;
  tentativa?: number;
  perguntas?: Pergunta[];
}
interface Resultado { aprovado: boolean; acertos: number; total: number; erradas: { id: string; texto: string; secao: string }[] }

export function VerificacaoLeitura() {
  const { toast } = useToast();
  const { data } = useQuery<Estado>({ queryKey: CHAVE });
  const [respostas, setRespostas] = useState<Record<string, number>>({});
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const enviar = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/team/verificacao-leitura", { tentativa: data?.tentativa, respostas });
      return (await res.json()) as Resultado;
    },
    onSuccess: (r) => {
      setResultado(r);
      setRespostas({});
      queryClient.invalidateQueries({ queryKey: CHAVE });
      if (r.aprovado) queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
    },
    onError: (error: any) => {
      toast({ title: "Não foi possível enviar", description: error.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey: CHAVE });
    },
  });

  if (!data?.ativo) return null;

  if (data.aprovado) {
    return (
      <Card data-testid="verificacao-leitura-aprovado">
        <CardContent className="flex items-start gap-3 p-5 text-sm">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#067647]" />
          <p>Você acertou as perguntas sobre o relatório gerencial da Rodada {data.rodadaRelatorio}.</p>
        </CardContent>
      </Card>
    );
  }

  const perguntas = data.perguntas ?? [];
  const completas = perguntas.length > 0 && perguntas.every((p) => respostas[p.id] !== undefined);

  return (
    <Card className="border-2 border-[#1447e6]/30" data-testid="verificacao-leitura">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardCheck className="h-5 w-5 text-[#1447e6]" />
          Perguntas sobre o relatório gerencial da Rodada {data.rodadaRelatorio}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Cada aluno responde por si. As respostas estão no relatório em PDF. A etapa da equipe é concluída quando um membro acerta todas as perguntas.
        </p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {resultado && !resultado.aprovado && (
          <div className="rounded-md border border-[#b42318]/40 bg-[#fef3f2] p-3 space-y-1" data-testid="verificacao-leitura-erros">
            <p className="font-medium">Você acertou {resultado.acertos} de {resultado.total}. Perguntas com resposta errada:</p>
            <ul className="list-disc pl-5">
              {resultado.erradas.map((e) => (
                <li key={e.id}>{e.texto} <span className="text-muted-foreground">(relatório, seção "{e.secao}")</span></li>
              ))}
            </ul>
            <p>Abaixo estão novas perguntas.</p>
          </div>
        )}
        {perguntas.map((p, i) => (
          <fieldset key={`${data.tentativa}-${p.id}`} className="space-y-2">
            <legend className="font-medium">{i + 1}. {p.texto}</legend>
            {p.opcoes.map((o, k) => (
              <label key={k} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={`${data.tentativa}-${p.id}`}
                  checked={respostas[p.id] === k}
                  onChange={() => setRespostas((r) => ({ ...r, [p.id]: k }))}
                  data-testid={`verificacao-${p.id}-${k}`}
                />
                <span>{o}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <Button onClick={() => enviar.mutate()} disabled={!completas || enviar.isPending} data-testid="button-verificacao-enviar">
          Enviar respostas
        </Button>
      </CardContent>
    </Card>
  );
}
