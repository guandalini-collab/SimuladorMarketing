/**
 * Dez/2026 (item 10; turmas criadas a partir de 09/12/2026): as 5 Forças são
 * escritas pela equipe — em cada força, os itens que atuam no mercado (um por
 * campo) e a intensidade (1 a 10). O sistema faz uma leitura de cada item
 * (fator de Porter e se confere com os dados do jogo), sem dizer o que
 * escrever nem o que decidir (server/services/leituraPorter.ts).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Shield, Trash2, ScanSearch } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { FatoresDaForca, type ProdutoFatores } from "@/components/analises-prontas";

const FORCAS = [
  { forca: "rivalidade", nota: "competitiveRivalry", campo: "rivalryNotes", nome: "Rivalidade entre os concorrentes" },
  { forca: "fornecedores", nota: "supplierPower", campo: "supplierNotes", nome: "Poder de barganha dos fornecedores" },
  { forca: "compradores", nota: "buyerPower", campo: "buyerNotes", nome: "Poder de barganha dos compradores" },
  { forca: "substitutos", nota: "threatOfSubstitutes", campo: "substitutesNotes", nome: "Ameaça de produtos substitutos" },
  { forca: "entrantes", nota: "threatOfNewEntry", campo: "newEntryNotes", nome: "Ameaça de novos entrantes" },
] as const;

const SITUACAO: Record<string, { rotulo: string; classe: string }> = {
  confere: { rotulo: "Confere com os dados do jogo", classe: "bg-[#e6f4ea] text-[#1e6b34] border-[#1e6b34]/30" },
  contradiz: { rotulo: "Contradiz os dados do jogo", classe: "bg-[#fde8e6] text-[#7a1a12] border-[#7a1a12]/30" },
  "nao-verificavel": { rotulo: "Não verificável com os dados do jogo", classe: "bg-muted text-muted-foreground" },
  "sem-fator": { rotulo: "Não corresponde a um fator desta força", classe: "bg-[#fff6e0] text-[#8a5a00] border-[#8a5a00]/30" },
};

type Estado = { notas: Record<string, number>; itens: Record<string, string[]> };

function estadoDe(data: any): Estado {
  const notas: Record<string, number> = {};
  const itens: Record<string, string[]> = {};
  for (const f of FORCAS) {
    notas[f.nota] = Number(data?.[f.nota]) || 5;
    const lista = String(data?.[f.campo] ?? "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
    itens[f.campo] = lista.length > 0 ? lista : [""];
  }
  return { notas, itens };
}

export function PorterEquipeTab({ roundId, roundStatus, data, podeGravar }: { roundId: string; roundStatus: string; data?: any; podeGravar: boolean }) {
  const { toast } = useToast();
  const [estado, setEstado] = useState<Estado>(() => estadoDe(data));
  useEffect(() => { setEstado(estadoDe(data)); }, [data, roundId]);

  const { data: analise } = useQuery<{ disponivel: boolean; rodadaBase?: number; produtos: ProdutoFatores[] }>({ queryKey: ["/api/team/analise-concorrentes"] });
  const produtos = analise?.disponivel ? analise.produtos : [];
  const { data: leituraResp } = useQuery<any>({ queryKey: [`/api/strategy/porter/leitura/${roundId}`] });

  const salvar = useMutation({
    mutationFn: async () => {
      const corpo: Record<string, any> = { roundId, ...estado.notas };
      for (const f of FORCAS) corpo[f.campo] = estado.itens[f.campo].map((s) => s.trim()).filter(Boolean).join("\n");
      return (await apiRequest("POST", "/api/strategy/porter", corpo)).json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy", roundId] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
      queryClient.invalidateQueries({ queryKey: [`/api/strategy/porter/leitura/${roundId}`] });
      toast({ title: "5 Forças salvas", description: "A análise da equipe foi gravada." });
    },
    onError: (e: any) => toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" }),
  });
  const ler = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/strategy/porter/leitura", { roundId })).json(),
    onSuccess: (r) => queryClient.setQueryData([`/api/strategy/porter/leitura/${roundId}`], r),
    onError: (e: any) => toast({ title: "Leitura não feita", description: e?.message, variant: "destructive" }),
  });

  const editavel = podeGravar && roundStatus === "active";
  const mudarItem = (campo: string, i: number, v: string) =>
    setEstado((s) => ({ ...s, itens: { ...s.itens, [campo]: s.itens[campo].map((x, k) => (k === i ? v : x)) } }));
  const leitura = leituraResp?.leitura;

  return (
    <div className="space-y-4">
      <Card className="border-2 border-slate-200 dark:border-slate-800">
        <CardHeader className="bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#7c3aed] flex items-center justify-center"><Shield className="h-5 w-5 text-white" /></div>
            <div>
              <CardTitle>5 Forças de Porter</CardTitle>
              <CardDescription>Em cada força, registre os fatores que atuam no mercado, um por campo, e a intensidade da força (1 = muito fraca, 10 = muito forte).</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-8">
          {FORCAS.map((f) => {
            const preenchidos = estado.itens[f.campo].filter((s) => s.trim().length > 0).length;
            const lidos = (leitura?.itens ?? []).filter((x: any) => x.forca === f.forca);
            return (
              <div key={f.forca} className="space-y-3" data-testid={`porter-forca-${f.forca}`}>
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-base">{f.nome}</Label>
                  <Badge variant="outline">{estado.notas[f.nota]}/10</Badge>
                </div>
                <Slider value={[estado.notas[f.nota]]} min={1} max={10} step={1} disabled={!editavel}
                  onValueChange={([v]) => setEstado((s) => ({ ...s, notas: { ...s.notas, [f.nota]: v } }))} />
                <div className="space-y-2">
                  {estado.itens[f.campo].map((texto, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={texto} disabled={!editavel} onChange={(e) => mudarItem(f.campo, i, e.target.value)}
                        placeholder={`Fator ${i + 1}`} data-testid={`input-porter-${f.forca}-${i}`} />
                      {editavel && estado.itens[f.campo].length > 1 && (
                        <Button variant="ghost" size="icon" aria-label="Remover item"
                          onClick={() => setEstado((s) => ({ ...s, itens: { ...s.itens, [f.campo]: s.itens[f.campo].filter((_, k) => k !== i) } }))}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {editavel && (
                    <Button variant="outline" size="sm" onClick={() => setEstado((s) => ({ ...s, itens: { ...s.itens, [f.campo]: [...s.itens[f.campo], ""] } }))} data-testid={`button-porter-mais-${f.forca}`}>
                      <Plus className="mr-1 h-4 w-4" /> Item
                    </Button>
                  )}
                </div>
                {preenchidos <= 1 && (
                  <p className="text-xs text-[#8a5a00]" data-testid={`aviso-poucos-${f.forca}`}>
                    {preenchidos === 0 ? "Nenhum item registrado nesta força." : "Só um item registrado nesta força."} Uma análise com poucos itens pode não ser suficiente para entender o mercado.
                  </p>
                )}
                {lidos.length > 0 && (
                  <div className="space-y-1 rounded-md border p-3" data-testid={`leitura-${f.forca}`}>
                    <p className="text-xs font-medium text-muted-foreground">Leitura do sistema</p>
                    {lidos.map((x: any) => (
                      <div key={x.indice} className="text-sm">
                        <span className="text-muted-foreground">Item {x.indice}: </span>
                        <span className={`inline-block rounded border px-1.5 py-0.5 text-xs ${SITUACAO[x.situacao]?.classe ?? ""}`}>{SITUACAO[x.situacao]?.rotulo ?? x.situacao}</span>
                        {x.fator && <span className="ml-2">Fator: {x.fator}.</span>}
                        {x.dado && <span className="block text-xs text-muted-foreground">Dado do jogo: {x.dado}</span>}
                      </div>
                    ))}
                  </div>
                )}
                <FatoresDaForca forca={f.forca} produtos={produtos} rodadaBase={analise?.rodadaBase} />
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => salvar.mutate()} disabled={!editavel || salvar.isPending} data-testid="button-salvar-porter">Salvar 5 Forças</Button>
            <Button variant="outline" onClick={() => ler.mutate()} disabled={ler.isPending || !data || (leituraResp?.feitas ?? 0) >= (leituraResp?.limite ?? 5) && !!leituraResp?.desatualizada} data-testid="button-leitura-porter">
              <ScanSearch className="mr-1 h-4 w-4" /> {ler.isPending ? "Lendo…" : "Pedir leitura do sistema"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            A leitura confere cada item salvo com os dados do jogo (a tabela de fatores de cada força) e diz se ele confere, contradiz ou não pode ser conferido. Ela não entra na nota. {leituraResp ? `Leituras nesta rodada: ${leituraResp.feitas} de ${leituraResp.limite}.` : ""}
          </p>
          {leituraResp?.desatualizada && (
            <Alert><AlertDescription>A análise mudou depois da última leitura. A leitura mostrada se refere à versão anterior.</AlertDescription></Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
