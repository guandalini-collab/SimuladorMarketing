/**
 * Dez/2026 (itens 11.2 e 11.3; turmas novas): memorando da diretoria e carta
 * do conselho na tela inicial da equipe. Só fatos e números; não diz o que
 * corrigir (decisão do professor de 08/12/2026). A carta exige resposta do
 * líder, num campo aberto. Regras em server/services/memorandoDiretoria.ts.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileText, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

function Comunicado({ c, souLider, respostaMin, jogoEncerrado }: { c: any; souLider: boolean; respostaMin: number; jogoEncerrado?: boolean }) {
  const { toast } = useToast();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const atualizar = () => queryClient.invalidateQueries({ queryKey: ["/api/team/comunicados"] });
  const abrir = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/team/comunicados/${c.id}/aberto`, {})).json(),
    onSuccess: atualizar,
  });
  const responder = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/team/comunicados/${c.id}/resposta`, { texto })).json(),
    onSuccess: () => { setTexto(""); atualizar(); toast({ title: "Resposta enviada ao conselho" }); },
    onError: (e: any) => toast({ title: "Resposta não enviada", description: e?.message, variant: "destructive" }),
  });
  const carta = c.tipo === "carta";
  const pendente = carta && !c.resposta;
  const Icone = carta ? Landmark : FileText;

  return (
    <div className={`rounded-xl border-2 p-5 ${pendente ? "border-[#b42318] bg-[#fde8e6] text-[#7a1a12] dark:bg-red-950/40 dark:text-red-200" : "border-[#8a5a00]/40 bg-[#fff6e0] text-[#5c3d00] dark:bg-amber-950/30 dark:text-amber-100"}`} data-testid={`comunicado-${c.tipo}`}>
      <div className="flex items-start gap-3">
        <Icone className="mt-0.5 h-6 w-6 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-bold">{c.titulo}</p>
            {!aberto && (
              <Button size="sm" variant="outline" onClick={() => { setAberto(true); if (!c.aberto) abrir.mutate(); }} data-testid={`button-abrir-${c.tipo}`}>
                {pendente ? "Ler e responder" : "Ler"}
              </Button>
            )}
          </div>
          {pendente && !aberto && <p className="text-sm">{jogoEncerrado ? "O conselho aguarda a resposta da equipe a esta carta." : "A equipe precisa responder a esta carta antes de enviar a decisão da rodada."}</p>}
          {aberto && (
            <div className="space-y-3 text-sm">
              <ul className="list-disc space-y-1 pl-5">
                {c.fatos.map((f: string, i: number) => <li key={i}>{f}</li>)}
              </ul>
              {c.incoerencias?.length > 0 && (
                <div>
                  <p className="font-semibold">Incoerências entre as decisões e o público escolhido, apontadas no fechamento da rodada:</p>
                  <ul className="list-disc space-y-1 pl-5">
                    {c.incoerencias.map((f: string, i: number) => <li key={i}>{f}</li>)}
                  </ul>
                </div>
              )}
              {c.meta && <p className="font-semibold">{c.meta}</p>}
              {carta && c.resposta && (
                <div className="rounded-md border bg-background/60 p-3 text-foreground">
                  <p className="text-xs font-medium text-muted-foreground">Resposta da equipe ao conselho</p>
                  <p className="whitespace-pre-wrap">{c.resposta.texto}</p>
                </div>
              )}
              {pendente && (souLider ? (
                <div className="space-y-2">
                  <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} placeholder="Resposta do departamento de marketing ao conselho" className="bg-background text-foreground" data-testid="input-resposta-conselho" />
                  <p className="text-xs">{texto.trim().length} de no mínimo {respostaMin} caracteres.</p>
                  <Button onClick={() => responder.mutate()} disabled={responder.isPending} data-testid="button-responder-conselho">Enviar resposta ao conselho</Button>
                </div>
              ) : <p className="text-xs">Só o líder envia a resposta da equipe.</p>)}
              <Button size="sm" variant="ghost" onClick={() => setAberto(false)}>Fechar</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ComunicadosDiretoria({ jogoEncerrado = false }: { jogoEncerrado?: boolean } = {}) {
  const { data } = useQuery<any>({ queryKey: ["/api/team/comunicados"] });
  if (!data?.ativo) return null;
  return (
    <div className="space-y-3" data-testid="comunicados-diretoria">
      {data.comunicados.map((c: any) => <Comunicado key={c.id} c={c} souLider={!!data.souLider} respostaMin={data.respostaMin} jogoEncerrado={jogoEncerrado} />)}
    </div>
  );
}
