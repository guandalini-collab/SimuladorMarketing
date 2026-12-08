/**
 * Dez/2026 (item 10; turmas criadas a partir de 09/12/2026): SWOT e PESTEL
 * escritas pela equipe no mesmo formato da aba das 5 Forças — em cada
 * categoria, um item por campo, botão "+" para outro campo, itens editáveis e
 * aviso quando a categoria tem 0 ou 1 item. Sem dica do que escrever nem do
 * que decidir. As rotas de gravação (POST /api/strategy/swot e /pestel) são as
 * mesmas das turmas antigas.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Trash2, Target, Globe, ScanSearch } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface Categoria { chave: string; rotulo: string }
interface Config {
  tipo: "swot" | "pestel";
  titulo: string;
  descricao: string;
  cor: string;
  categorias: Categoria[];
}

const CONFIG: Record<"swot" | "pestel", Config> = {
  swot: {
    tipo: "swot",
    titulo: "Análise SWOT",
    descricao: "Em cada quadrante, registre os itens da análise da equipe, um por campo.",
    cor: "bg-[#1447e6]",
    categorias: [
      { chave: "strengths", rotulo: "Forças" },
      { chave: "weaknesses", rotulo: "Fraquezas" },
      { chave: "opportunities", rotulo: "Oportunidades" },
      { chave: "threats", rotulo: "Ameaças" },
    ],
  },
  pestel: {
    tipo: "pestel",
    titulo: "Análise PESTEL",
    descricao: "Em cada fator do macroambiente, registre os itens da análise da equipe, um por campo.",
    cor: "bg-[#ff8c1a]",
    categorias: [
      { chave: "political", rotulo: "Político" },
      { chave: "economic", rotulo: "Econômico" },
      { chave: "social", rotulo: "Social" },
      { chave: "technological", rotulo: "Tecnológico" },
      { chave: "environmental", rotulo: "Ambiental" },
      { chave: "legal", rotulo: "Legal" },
    ],
  },
};

type Itens = Record<string, string[]>;

// Leitura de clareza da SWOT (server/services/leituraSwot.ts).
const MARCA: Record<string, string> = {
  "termo-geral": "Termo geral, sem dizer a que se refere",
  categoria: "Fator externo registrado como interno, ou o contrário",
  "sem-dado": "Sem número que torne o item explícito",
  repetido: "Mesmo ponto em outra categoria",
};

function itensDe(cfg: Config, data: any): Itens {
  const out: Itens = {};
  for (const c of cfg.categorias) {
    const lista = (Array.isArray(data?.[c.chave]) ? data[c.chave] : []).map((s: any) => String(s ?? "").trim()).filter(Boolean);
    out[c.chave] = lista.length > 0 ? lista : [""];
  }
  return out;
}

export function AnaliseItensEquipe({ tipo, roundId, roundNumber, data, podeGravar, rodadaAtiva }: {
  tipo: "swot" | "pestel"; roundId: string; roundNumber: number; data?: any; podeGravar: boolean; rodadaAtiva: boolean;
}) {
  const cfg = CONFIG[tipo];
  const { toast } = useToast();
  const [itens, setItens] = useState<Itens>(() => itensDe(cfg, data));
  useEffect(() => { setItens(itensDe(cfg, data)); }, [data, roundId, tipo]);

  const editavel = podeGravar && rodadaAtiva;
  const comLeitura = tipo === "swot";
  const chaveLeitura = `/api/strategy/swot/leitura/${roundId}`;
  const { data: leituraResp } = useQuery<any>({ queryKey: [chaveLeitura], enabled: comLeitura });
  const ler = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/strategy/swot/leitura", { roundId })).json(),
    onSuccess: (r) => queryClient.setQueryData([chaveLeitura], r),
    onError: (e: any) => toast({ title: "Leitura não feita", description: e?.message, variant: "destructive" }),
  });
  const leitura = comLeitura ? leituraResp?.leitura : null;
  const apontados = (leitura?.itens ?? []).filter((x: any) => x.marcas?.length > 0);
  const salvar = useMutation({
    mutationFn: async () => {
      const corpo: Record<string, any> = { roundId };
      for (const c of cfg.categorias) corpo[c.chave] = itens[c.chave].map((s) => s.trim()).filter(Boolean);
      return (await apiRequest("POST", `/api/strategy/${cfg.tipo}`, corpo)).json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy", roundId] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
      if (comLeitura) queryClient.invalidateQueries({ queryKey: [chaveLeitura] });
      toast({ title: `${cfg.titulo} salva`, description: "A análise da equipe foi gravada." });
    },
    onError: (e: any) => toast({ title: "Não foi possível salvar", description: e?.message || "Verifique a conexão e tente de novo.", variant: "destructive" }),
  });

  const mudar = (chave: string, i: number, v: string) =>
    setItens((s) => ({ ...s, [chave]: s[chave].map((x, k) => (k === i ? v : x)) }));
  const tirar = (chave: string, i: number) =>
    setItens((s) => ({ ...s, [chave]: s[chave].filter((_, k) => k !== i) }));
  const mais = (chave: string) => setItens((s) => ({ ...s, [chave]: [...s[chave], ""] }));

  const temDados = Boolean(data);
  const Icone = tipo === "swot" ? Target : Globe;

  return (
    <div className="space-y-4">
      {rodadaAtiva && (
        <Alert data-testid={`aviso-${tipo}-equipe`}>
          <AlertDescription>
            {temDados && roundNumber > 1
              ? "Análise da rodada anterior, mantida nesta rodada. A equipe pode editar, excluir ou incluir itens."
              : "A análise é escrita pela equipe e continua valendo nas rodadas seguintes até ser alterada."}{" "}
            Ela é obrigatória para enviar a decisão da rodada.
          </AlertDescription>
        </Alert>
      )}
      <Card className="border-2 border-slate-200 dark:border-slate-800">
        <CardHeader className="bg-muted/30">
          <div className="flex items-center gap-3">
            <div className={`h-10 w-10 rounded-lg ${cfg.cor} flex items-center justify-center`}><Icone className="h-5 w-5 text-white" /></div>
            <div>
              <CardTitle>{cfg.titulo}</CardTitle>
              <CardDescription>{cfg.descricao}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            {cfg.categorias.map((c) => {
              const preenchidos = itens[c.chave].filter((s) => s.trim().length > 0).length;
              return (
                <div key={c.chave} className="space-y-2" data-testid={`${tipo}-categoria-${c.chave}`}>
                  <Label className="text-base">{c.rotulo}</Label>
                  {itens[c.chave].map((texto, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={texto} disabled={!editavel} onChange={(e) => mudar(c.chave, i, e.target.value)}
                        placeholder={`Item ${i + 1}`} data-testid={`input-${tipo}-${c.chave}-${i}`} />
                      {editavel && itens[c.chave].length > 1 && (
                        <Button variant="ghost" size="icon" aria-label="Remover item" onClick={() => tirar(c.chave, i)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {editavel && (
                    <Button variant="outline" size="sm" onClick={() => mais(c.chave)} data-testid={`button-${tipo}-mais-${c.chave}`}>
                      <Plus className="mr-1 h-4 w-4" /> Item
                    </Button>
                  )}
                  {apontados.some((x: any) => x.categoria === c.chave) && (
                    <div className="space-y-1 rounded-md border p-3" data-testid={`leitura-swot-${c.chave}`}>
                      <p className="text-xs font-medium text-muted-foreground">Leitura do sistema</p>
                      {apontados.filter((x: any) => x.categoria === c.chave).map((x: any) => (
                        <div key={x.indice} className="text-sm">
                          <span className="text-muted-foreground">Item {x.indice}: </span>
                          {x.marcas.map((m: string) => (
                            <span key={m} className="mr-1 inline-block rounded border border-[#8a5a00]/30 bg-[#fff6e0] px-1.5 py-0.5 text-xs text-[#8a5a00]">
                              {MARCA[m] ?? m}{m === "repetido" && x.repetidoEm ? ` (${x.repetidoEm})` : ""}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                  {preenchidos <= 1 && (
                    <p className="text-xs text-[#8a5a00]" data-testid={`aviso-poucos-${tipo}-${c.chave}`}>
                      {preenchidos === 0 ? "Nenhum item registrado." : "Só um item registrado."} Uma análise com poucos itens pode não ser suficiente para entender o mercado.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => salvar.mutate()} disabled={!editavel || salvar.isPending} data-testid={`button-salvar-${tipo}-equipe`}>
              Salvar {cfg.titulo}
            </Button>
            {comLeitura && (
              <Button variant="outline" onClick={() => ler.mutate()} disabled={ler.isPending || !data || ((leituraResp?.feitas ?? 0) >= (leituraResp?.limite ?? 5) && !!leituraResp?.desatualizada)} data-testid="button-leitura-swot">
                <ScanSearch className="mr-1 h-4 w-4" /> {ler.isPending ? "Lendo…" : "Pedir leitura do sistema"}
              </Button>
            )}
          </div>
          {comLeitura && (
            <p className="text-xs text-muted-foreground">
              A leitura aponta, em cada item salvo, termos gerais, fatores externos registrados como internos (ou o contrário), falta de número e o mesmo ponto em duas categorias. Ela não diz se o conteúdo está certo e não entra na nota. {leituraResp ? `Leituras nesta rodada: ${leituraResp.feitas} de ${leituraResp.limite}.` : ""}
            </p>
          )}
          {leitura && (
            <Alert data-testid="leitura-swot-resumo">
              <AlertDescription>
                {apontados.length === 0
                  ? "A leitura não apontou nenhuma das características acima nos itens salvos."
                  : `A leitura apontou ${apontados.length} ${apontados.length === 1 ? "item" : "itens"}. A equipe acredita que quem lê ${apontados.length === 1 ? "esse item entende" : "esses itens entende"} o que a equipe quis dizer?`}
                {leituraResp?.desatualizada ? " A análise mudou depois da última leitura: a leitura mostrada se refere à versão anterior." : ""}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
