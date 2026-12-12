import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { materiaDoEvento, PESO_SEVERIDADE } from "@shared/jornal";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Newspaper,
  TrendingUp,
  AlertTriangle,
  Info,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import type { MarketEvent } from "@shared/schema";

// Página somente leitura para a equipe: a edição do Simula+ News da rodada
// ativa, montada com os eventos de mercado ATIVOS. O texto gravado (em
// qualquer formato já usado) é convertido em matéria de jornal por
// shared/jornal.ts.

interface ActiveRoundResponse {
  round: { id: string; roundNumber: number; classId: string } | null;
  decisionsAllowed: boolean;
  reason: string;
  message: string;
}

// Mesmo mapeamento usado em market-event-card.tsx (duplicado aqui de
// propósito, em vez de importado, para não criar nenhuma dependência nova
// sobre esse componente e manter esta página 100% aditiva).
const pestelLabels: Record<string, string> = {
  economia: "Economia",
  economico: "Economia",
  economic: "Economia",
  tecnologia: "Tecnologia",
  tecnologico: "Tecnologia",
  technological: "Tecnologia",
  social: "Social",
  competicao: "Competição",
  competitivo: "Competição",
  competitive: "Competição",
  regulatorio: "Regulatório",
  regulatory: "Regulatório",
  ambiental: "Ambiental",
  environmental: "Ambiental",
  tendencia: "Tendência",
};

const severityConfig: Record<string, { icon: typeof Info; label: string; badgeClass: string }> = {
  baixo: {
    icon: Info,
    label: "Nota breve",
    badgeClass: "bg-[#e6f7ee] text-[#0f7a44] border-transparent",
  },
  medio: {
    icon: TrendingUp,
    label: "Destaque",
    badgeClass: "bg-[#fff3d6] text-[#7a5300] border-transparent",
  },
  alto: {
    icon: AlertTriangle,
    label: "Manchete",
    badgeClass: "bg-[#ffe8d1] text-[#8a4b00] border-transparent",
  },
  critico: {
    icon: Zap,
    label: "Urgente",
    badgeClass: "bg-[#fde8e6] text-[#a3241c] border-transparent",
  },
};

const sentimentConfig: Record<string, { icon: typeof Minus; label: string; badgeClass: string }> = {
  positivo: {
    icon: ArrowUpRight,
    label: "Favorável",
    badgeClass: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300 border-transparent",
  },
  negativo: {
    icon: ArrowDownRight,
    label: "Desfavorável",
    badgeClass: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-transparent",
  },
  neutro: {
    icon: Minus,
    label: "Neutro",
    badgeClass: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-transparent",
  },
};

function EditionSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

// Pendência 15 (professor, 07/12/2026): formato de jornal de verdade.
// Capa com a manchete principal aberta; as demais matérias com manchete e
// linha fina, abertas num clique ("Ler a matéria"). Texto sem rótulos
// (shared/jornal.ts). Leitura obrigatória: a etapa "Simula+ News e Análise
// de Mercado" só pode ser confirmada depois que todas as matérias da edição
// foram abertas por algum membro da equipe (POST /api/team/news-lido).
export default function News() {
  const { data: activeRound, isLoading: loadingRound } = useQuery<ActiveRoundResponse>({
    queryKey: ["/api/rounds/active/current"],
  });

  const roundId = activeRound?.round?.id;

  const { data: eventosBrutos = [], isLoading: loadingEvents } = useQuery<MarketEvent[]>({
    queryKey: ["/api/market-events", roundId],
    enabled: !!roundId,
    select: (data) => data.filter((event) => event.active),
  });
  const events = useMemo(
    () => [...eventosBrutos].sort((a, b) => (PESO_SEVERIDADE[b.severity] ?? 0) - (PESO_SEVERIDADE[a.severity] ?? 0)),
    [eventosBrutos],
  );

  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const chave = (e: MarketEvent, i: number) => e.id || String(i);
  useEffect(() => {
    // A manchete principal já vem aberta.
    if (events.length > 0) setAbertas((s) => (s.has(chave(events[0], 0)) ? s : new Set(s).add(chave(events[0], 0))));
  }, [events]);
  const todasLidas = events.length > 0 && events.every((e, i) => abertas.has(chave(e, i)));
  const registrado = useRef<string | null>(null);
  useEffect(() => {
    if (!todasLidas || !roundId || registrado.current === roundId) return;
    registrado.current = roundId;
    apiRequest("POST", "/api/team/news-lido", { roundId })
      .then(() => queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] }))
      .catch(() => { registrado.current = null; });
  }, [todasLidas, roundId]);

  const isLoading = loadingRound || (!!roundId && loadingEvents);
  const today = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const selos = (event: MarketEvent) => {
    const sev = severityConfig[event.severity] || severityConfig.medio;
    const SevIcon = sev.icon;
    const sent = event.sentiment ? sentimentConfig[event.sentiment] : undefined;
    const SentIcon = sent?.icon;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#a3241c]">{pestelLabels[event.type] || event.type}</span>
        <Badge className={`${sev.badgeClass} flex items-center gap-1`}>
          <SevIcon className="h-3 w-3" />
          {sev.label}
        </Badge>
        {sent && SentIcon && (
          <Badge className={`${sent.badgeClass} flex items-center gap-1`}>
            <SentIcon className="h-3 w-3" />
            {sent.label}
          </Badge>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-accent font-bold flex items-center gap-2">
          <Newspaper className="h-7 w-7" />
          Simula+ News
        </h1>
        <p className="text-muted-foreground">
          O jornal de economia e negócios do simulador. Abra todas as matérias da edição para concluir a etapa.
        </p>
      </div>

      {isLoading && <EditionSkeleton />}

      {!isLoading && !activeRound?.round && (
        <Alert>
          <AlertDescription>
            {activeRound?.message || "Nenhuma rodada ativa no momento."}
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && activeRound?.round && events.length === 0 && (
        <Alert>
          <AlertDescription>
            Ainda não há edição publicada para a Rodada {activeRound.round.roundNumber}. Volte quando o
            professor liberar os eventos de mercado desta rodada.
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && activeRound?.round && events.length > 0 && (
        <Card className="overflow-hidden border-2 bg-[#fffdf8] dark:bg-background" data-testid="jornal-edicao">
          {/* Cabeçalho do jornal */}
          <div className="border-b-4 border-double border-foreground/70 px-6 pt-6 pb-3 text-center">
            <h2 className="font-serif text-5xl md:text-6xl font-black tracking-tight">Simula+ News</h2>
            <div className="mt-3 flex flex-col items-center justify-between gap-1 border-t border-foreground/40 pt-2 text-xs uppercase tracking-[0.15em] text-muted-foreground sm:flex-row">
              <span>Edição da Rodada {activeRound.round.roundNumber}</span>
              <span>{today}</span>
              <span>{events.length} {events.length === 1 ? "matéria" : "matérias"}</span>
            </div>
          </div>

          <CardContent className="p-6 space-y-8">
            {/* Manchete principal */}
            {(() => {
              const e = events[0];
              const m = materiaDoEvento(e.description, e.impact);
              return (
                <article className="border-b-2 border-foreground/20 pb-8" data-testid="jornal-manchete">
                  {selos(e)}
                  <h3 className="mt-3 font-serif text-3xl md:text-4xl font-black leading-tight">{e.title}</h3>
                  <div className="mt-4 font-serif text-base leading-relaxed space-y-3 md:columns-2 md:gap-8">
                    {m.paragrafos.map((p, i) => (
                      <p key={i} className={i === 0 ? "first-letter:float-left first-letter:mr-1 first-letter:text-5xl first-letter:font-black" : ""}>{p}</p>
                    ))}
                  </div>
                </article>
              );
            })()}

            {/* Demais matérias */}
            {events.length > 1 && (
              <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
                {events.slice(1).map((e, idx) => {
                  const i = idx + 1;
                  const k = chave(e, i);
                  const aberta = abertas.has(k);
                  const m = materiaDoEvento(e.description, e.impact);
                  return (
                    <article key={k} className="border-b border-foreground/15 pb-6" data-testid={`jornal-materia-${i}`}>
                      {selos(e)}
                      <h3 className="mt-2 font-serif text-2xl font-bold leading-tight">{e.title}</h3>
                      {!aberta ? (
                        <>
                          <p className="mt-2 font-serif text-base italic text-muted-foreground">{m.linhaFina}</p>
                          <Button variant="outline" size="sm" className="mt-1" onClick={() => setAbertas((s) => new Set(s).add(k))} data-testid={`button-ler-materia-${i}`}>
                            Ler a matéria
                          </Button>
                        </>
                      ) : (
                        <div className="mt-3 font-serif text-base leading-relaxed space-y-3">
                          {m.paragrafos.map((p, j) => <p key={j}>{p}</p>)}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <p className="text-sm text-muted-foreground" data-testid="jornal-progresso">
              {todasLidas
                ? "Você abriu todas as matérias desta edição."
                : `Matérias abertas: ${events.filter((e, i) => abertas.has(chave(e, i))).length} de ${events.length}. Abra todas para concluir a etapa.`}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
