/**
 * Dez/2026 (item 16; turmas criadas a partir de 09/12/2026): posicionamento.
 * A equipe declara, para cada produto, como quer que o consumidor o veja
 * (declaração de posicionamento e proposta de valor) e vê, no mapa, como o
 * consumidor viu o produto na última rodada encerrada. Base: Kotler e
 * Armstrong (2015), cap. 7. Sem dica: a tela mostra o declarado e o percebido,
 * não diz o que mudar.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Crosshair } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type Nivel = "maior" | "mesmo" | "menor";
interface Declaracao { productId: string; segmento: string; marca: string; conceito: string; diferenca: string; beneficio: Nivel; preco: Nivel; updatedAt?: string }
interface Ponto { empresa: string; daEquipe: boolean; outraEquipe: boolean; preco: number; precoRelativo: number; beneficioRelativo: number; participacao: number; lembranca: number }
interface Mapa { categoriaId: string; categoriaNome: string; productId: string | null; rodada: number; precoMedio: number; pontos: Ponto[]; percebido: { beneficio: Nivel; preco: Nivel; nome: string } | null }
interface Resposta {
  produtos: { id: string; nome: string; categoriaId: string | null }[];
  declaracoes: Declaracao[];
  herdadoDaRodada: number | null;
  mapas: Mapa[];
  faixaIgual: number;
  rodadaAberta: boolean;
  souLider: boolean;
  temLider: boolean;
}

const NIVEIS: { v: Nivel; beneficio: string; preco: string }[] = [
  { v: "maior", beneficio: "Mais benefícios", preco: "Preço maior" },
  { v: "mesmo", beneficio: "Os mesmos benefícios", preco: "O mesmo preço" },
  { v: "menor", beneficio: "Menos benefícios", preco: "Preço menor" },
];

function nomeDaProposta(b: Nivel, p: Nivel): string {
  if (b === "menor" && p === "menor") return "Menos por muito menos";
  const nb = { maior: "Mais", mesmo: "O mesmo", menor: "Menos" }[b];
  const np = { maior: "por mais", mesmo: "pelo mesmo", menor: "por menos" }[p];
  return `${nb} ${np}`;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

// podeGravar: nas turmas com funções por membro (pendências 13/18/25), quem
// decide é a função da rodada, não a liderança.
export function PosicionamentoEquipe({ roundId, roundNumber, podeGravar, avisoFuncao }: { roundId: string; roundNumber: number; podeGravar?: boolean; avisoFuncao?: string }) {
  const chave = [`/api/team/posicionamento/${roundId}`];
  const { data, isLoading } = useQuery<Resposta>({ queryKey: chave });

  if (isLoading || !data) return <p className="py-6 text-center text-sm text-muted-foreground">Carregando…</p>;
  const pode = podeGravar ?? data.souLider;
  const editavel = data.rodadaAberta && pode;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#7c3aed]"><Crosshair className="h-5 w-5 text-white" /></div>
            <div>
              <CardTitle>Posicionamento — Rodada {roundNumber}</CardTitle>
              <CardDescription>Como a equipe quer que o consumidor veja cada produto e como o consumidor o vê, em relação aos concorrentes.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">Obrigatório: o mix só pode ser enviado depois que a declaração de cada produto estiver salva nesta rodada.</p>
          {data.herdadoDaRodada && (
            <Alert><AlertDescription>Declarações trazidas da Rodada {data.herdadoDaRodada}. Ao salvar, passam a valer para a Rodada {roundNumber}.</AlertDescription></Alert>
          )}
          {!pode && data.rodadaAberta && (
            <p className="rounded-md border bg-muted/40 p-3 text-muted-foreground" data-testid="text-posicionamento-view-only">
              {avisoFuncao ? avisoFuncao : data.temLider ? "Apenas o líder grava o posicionamento. Discuta com a equipe e proponha as mudanças ao líder." : "A equipe ainda não escolheu o líder: só o líder grava o posicionamento."}
            </p>
          )}
        </CardContent>
      </Card>

      {data.produtos.map((p) => (
        <ProdutoPosicionamento
          key={p.id}
          roundId={roundId}
          produto={p}
          declaracao={data.declaracoes.find((d) => d.productId === p.id)}
          mapa={data.mapas.find((m) => m.productId === p.id) ?? data.mapas.find((m) => m.categoriaId === p.categoriaId)}
          faixa={data.faixaIgual}
          editavel={editavel}
          chave={chave}
        />
      ))}
    </div>
  );
}

function ProdutoPosicionamento({ roundId, produto, declaracao, mapa, faixa, editavel, chave }: {
  roundId: string; produto: { id: string; nome: string }; declaracao?: Declaracao; mapa?: Mapa; faixa: number; editavel: boolean; chave: string[];
}) {
  const { toast } = useToast();
  const vazio = { segmento: "", marca: "", conceito: "", diferenca: "", beneficio: "" as Nivel | "", preco: "" as Nivel | "" };
  const [f, setF] = useState(vazio);
  useEffect(() => {
    setF(declaracao
      ? { segmento: declaracao.segmento, marca: declaracao.marca, conceito: declaracao.conceito, diferenca: declaracao.diferenca, beneficio: declaracao.beneficio, preco: declaracao.preco }
      : vazio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [declaracao, roundId]);

  const salvar = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/team/posicionamento", { roundId, productId: produto.id, ...f })).json(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chave });
      toast({ title: "Posicionamento salvo", description: `Declaração de ${produto.nome} gravada.` });
    },
    onError: (e: any) => toast({ title: "Não foi possível salvar", description: e?.message || "Verifique a conexão e tente de novo.", variant: "destructive" }),
  });

  const completo = !!(f.segmento.trim() && f.marca.trim() && f.conceito.trim() && f.diferenca.trim() && f.beneficio && f.preco);
  const declarada = declaracao ? nomeDaProposta(declaracao.beneficio, declaracao.preco) : null;

  return (
    <Card data-testid={`card-posicionamento-${produto.id}`}>
      <CardHeader>
        <CardTitle className="text-lg">{produto.nome}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h3 className="font-semibold">Como queremos que o consumidor veja o produto</h3>
          <div className="space-y-2">
            <Label>Declaração de posicionamento</Label>
            <div className="grid gap-2 text-sm">
              <CampoDeclaracao rotulo="Para (segmento e necessidade)" valor={f.segmento} onChange={(v) => setF({ ...f, segmento: v })} disabled={!editavel} testId="input-pos-segmento" />
              <CampoDeclaracao rotulo="nossa (marca)" valor={f.marca} onChange={(v) => setF({ ...f, marca: v })} disabled={!editavel} testId="input-pos-marca" />
              <CampoDeclaracao rotulo="é (conceito)" valor={f.conceito} onChange={(v) => setF({ ...f, conceito: v })} disabled={!editavel} testId="input-pos-conceito" />
              <CampoDeclaracao rotulo="que (pontos de diferença)" valor={f.diferenca} onChange={(v) => setF({ ...f, diferenca: v })} disabled={!editavel} testId="input-pos-diferenca" />
            </div>
            {f.segmento && f.marca && f.conceito && f.diferenca && (
              <p className="rounded-md bg-muted/50 p-3 text-sm italic">Para {f.segmento}, nossa {f.marca} é {f.conceito} que {f.diferenca}.</p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Proposta de valor, em relação aos concorrentes</Label>
            <Escolha titulo="Benefícios" valor={f.beneficio} opcoes={NIVEIS.map((n) => ({ v: n.v, rotulo: n.beneficio }))} onChange={(v) => setF({ ...f, beneficio: v })} disabled={!editavel} prefixo="beneficio" />
            <Escolha titulo="Preço" valor={f.preco} opcoes={NIVEIS.map((n) => ({ v: n.v, rotulo: n.preco }))} onChange={(v) => setF({ ...f, preco: v })} disabled={!editavel} prefixo="preco" />
            {f.beneficio && f.preco && <p className="text-sm">Proposta escolhida: <strong>{nomeDaProposta(f.beneficio, f.preco)}</strong></p>}
          </div>
          {editavel && (
            <Button onClick={() => salvar.mutate()} disabled={!completo || salvar.isPending} data-testid={`button-salvar-posicionamento-${produto.id}`}>
              {salvar.isPending ? "Salvando…" : "Salvar posicionamento"}
            </Button>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="font-semibold">Como o consumidor vê o produto</h3>
          {!mapa ? (
            <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">O mapa aparece depois que a equipe tiver vendido este produto em uma rodada encerrada.</p>
          ) : (
            <>
              <MapaPerceptual mapa={mapa} faixa={faixa} declarada={declaracao ? { beneficio: declaracao.beneficio, preco: declaracao.preco } : null} />
              <div className="space-y-1 text-sm">
                <p>Declarado pela equipe: <strong>{declarada ?? "não declarado"}</strong></p>
                <p>Percebido na Rodada {mapa.rodada}: <strong>{mapa.percebido?.nome ?? "sem dados"}</strong></p>
              </div>
              <TabelaDoMapa mapa={mapa} />
              <p className="text-xs text-muted-foreground">
                Preço: preço praticado na Rodada {mapa.rodada} dividido pela média das ofertas da categoria ({brl(mapa.precoMedio)}). Benefícios: índice de qualidade e recursos do produto que o consumidor considera na escolha, dividido pela média das ofertas. "O mesmo" = até {Math.round(faixa * 100)}% acima ou abaixo da média. Tamanho do círculo: participação na receita da categoria.
              </p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function CampoDeclaracao({ rotulo, valor, onChange, disabled, testId }: { rotulo: string; valor: string; onChange: (v: string) => void; disabled: boolean; testId: string }) {
  return (
    <label className="grid gap-1 sm:grid-cols-[200px_1fr] sm:items-center">
      <span className="text-muted-foreground">{rotulo}</span>
      <Input value={valor} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={400} data-testid={testId} />
    </label>
  );
}

function Escolha({ titulo, valor, opcoes, onChange, disabled, prefixo }: { titulo: string; valor: string; opcoes: { v: Nivel; rotulo: string }[]; onChange: (v: Nivel) => void; disabled: boolean; prefixo: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-24 text-muted-foreground">{titulo}</span>
      {opcoes.map((o) => (
        <Button key={o.v} type="button" size="sm" variant={valor === o.v ? "default" : "outline"} disabled={disabled} onClick={() => onChange(o.v)} aria-pressed={valor === o.v} data-testid={`button-pos-${prefixo}-${o.v}`}>
          {o.rotulo}
        </Button>
      ))}
    </div>
  );
}

function MapaPerceptual({ mapa, faixa, declarada }: { mapa: Mapa; faixa: number; declarada: { beneficio: Nivel; preco: Nivel } | null }) {
  const W = 480, H = 340, M = { e: 52, d: 16, t: 16, b: 44 };
  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    const xs = mapa.pontos.map((p) => p.precoRelativo), ys = mapa.pontos.map((p) => p.beneficioRelativo);
    return {
      xMin: Math.min(0.6, ...xs.map((x) => x - 0.08)), xMax: Math.max(1.4, ...xs.map((x) => x + 0.08)),
      yMin: Math.min(0.6, ...ys.map((y) => y - 0.08)), yMax: Math.max(1.4, ...ys.map((y) => y + 0.08)),
    };
  }, [mapa]);
  const X = (v: number) => M.e + ((v - xMin) / (xMax - xMin)) * (W - M.e - M.d);
  const Y = (v: number) => H - M.b - ((v - yMin) / (yMax - yMin)) * (H - M.t - M.b);
  const limites = (n: Nivel, min: number, max: number): [number, number] =>
    n === "maior" ? [1 + faixa, max] : n === "menor" ? [min, 1 - faixa] : [1 - faixa, 1 + faixa];
  const maxPart = Math.max(1, ...mapa.pontos.map((p) => p.participacao));
  const raio = (p: number) => 6 + 20 * Math.sqrt(Math.max(0, p) / maxPart);

  let celula: JSX.Element | null = null;
  if (declarada) {
    const [x0, x1] = limites(declarada.preco, xMin, xMax);
    const [y0, y1] = limites(declarada.beneficio, yMin, yMax);
    celula = <rect x={X(x0)} y={Y(y1)} width={X(x1) - X(x0)} height={Y(y0) - Y(y1)} fill="#7c3aed" opacity={0.12} />;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md border bg-background" role="img" aria-label={`Mapa de posicionamento percebido de ${mapa.categoriaNome}`} data-testid="svg-mapa-posicionamento">
      {celula}
      {[1 - faixa, 1 + faixa].map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={M.t} y2={H - M.b} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="4 4" />
          <line x1={M.e} x2={W - M.d} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="4 4" />
        </g>
      ))}
      <line x1={M.e} x2={W - M.d} y1={H - M.b} y2={H - M.b} stroke="currentColor" strokeOpacity={0.5} />
      <line x1={M.e} x2={M.e} y1={M.t} y2={H - M.b} stroke="currentColor" strokeOpacity={0.5} />
      <text x={(M.e + W - M.d) / 2} y={H - 10} textAnchor="middle" fontSize={12} fill="currentColor">Preço (média das ofertas = 1)</text>
      <text x={14} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize={12} fill="currentColor" transform={`rotate(-90 14 ${(M.t + H - M.b) / 2})`}>Benefícios (média = 1)</text>
      {[xMin, 1, xMax].map((v) => <text key={`x${v}`} x={X(v)} y={H - M.b + 14} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.7}>{v.toFixed(2).replace(".", ",")}</text>)}
      {[yMin, 1, yMax].map((v) => <text key={`y${v}`} x={M.e - 6} y={Y(v) + 3} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.7}>{v.toFixed(2).replace(".", ",")}</text>)}
      {[...mapa.pontos].sort((a, b) => Number(a.daEquipe) - Number(b.daEquipe)).map((p) => (
        <g key={p.empresa}>
          <circle cx={X(p.precoRelativo)} cy={Y(p.beneficioRelativo)} r={raio(p.participacao)}
            fill={p.daEquipe ? "#7c3aed" : p.outraEquipe ? "#1447e6" : "#94a3b8"} fillOpacity={p.daEquipe ? 0.85 : 0.35}
            stroke={p.daEquipe ? "#5b21b6" : p.outraEquipe ? "#1447e6" : "#64748b"} />
          <text x={X(p.precoRelativo)} y={Y(p.beneficioRelativo) - raio(p.participacao) - 3} textAnchor="middle" fontSize={10} fontWeight={p.daEquipe ? 700 : 400} fill="currentColor">{p.empresa}</text>
        </g>
      ))}
    </svg>
  );
}

function TabelaDoMapa({ mapa }: { mapa: Mapa }) {
  const linhas = [...mapa.pontos].sort((a, b) => b.participacao - a.participacao);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-1 pr-2">Empresa</th><th className="py-1 pr-2 text-right">Preço</th><th className="py-1 pr-2 text-right">Preço rel.</th>
            <th className="py-1 pr-2 text-right">Benefícios rel.</th><th className="py-1 pr-2 text-right">Participação</th><th className="py-1 text-right">Lembrança da marca</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((p) => (
            <tr key={p.empresa} className={p.daEquipe ? "border-b font-semibold" : "border-b"}>
              <td className="py-1 pr-2">{p.empresa}{p.daEquipe ? " (sua equipe)" : p.outraEquipe ? " (equipe)" : ""}</td>
              <td className="py-1 pr-2 text-right">{brl(p.preco)}</td>
              <td className="py-1 pr-2 text-right">{p.precoRelativo.toFixed(2).replace(".", ",")}</td>
              <td className="py-1 pr-2 text-right">{p.beneficioRelativo.toFixed(2).replace(".", ",")}</td>
              <td className="py-1 pr-2 text-right">{pct(p.participacao)}</td>
              <td className="py-1 text-right">{pct(p.lembranca * 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
