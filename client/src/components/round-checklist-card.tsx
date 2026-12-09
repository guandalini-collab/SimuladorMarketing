import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle, ArrowRight, AlertCircle, Users, ListChecks } from "lucide-react";
import { Link } from "wouter";
import { RoundCountdown } from "@/components/round-countdown";
import { AvisoRodadaTeste } from "@/components/aviso-rodada-teste";
import type { Journey } from "@/components/round-journey";

interface NextAction {
  key: "feedback" | "mercado" | "swot" | "porter" | "bcg" | "pestel" | "segmentation" | "identidade" | "mix" | "submit" | "results";
  title: string;
  description: string;
  href: string;
}

interface RoundStatus {
  teamId: string | null;
  roundNumber: number | null;
  hasSwot: boolean;
  hasPorter: boolean;
  hasBcg: boolean;
  hasPestel: boolean;
  hasSegmentation?: boolean;
  hasMarketingMixDraft: boolean;
  isSubmitted: boolean;
  hasResults: boolean;
  progress: number;
  nextAction: NextAction | null;
  noTeam?: boolean;
  scheduledEndAt?: string | null;
  journey?: Journey | null;
  isPractice?: boolean;
}

interface ChecklistItem {
  key: string;
  label: string;
  completed: boolean;
}

export function RoundChecklistCard() {
  const { data, isLoading, isError, error, refetch } = useQuery<RoundStatus>({
    queryKey: ["/api/team/current-round-status"],
    retry: false,
  });

  if (isLoading) {
    return (
      <Card data-testid="card-round-checklist-loading">
        <CardHeader>
          <CardTitle className="text-lg">Roteiro da Rodada</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            Carregando roteiro...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (data?.noTeam || (!isLoading && !isError && !data?.teamId)) {
    return (
      <Card data-testid="card-round-checklist-no-team">
        <CardHeader>
          <CardTitle className="text-lg">Roteiro da Rodada</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 py-4 text-muted-foreground">
            <Users className="h-5 w-5" />
            <span>Você precisa estar em uma equipe para jogar.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Sem rodada ativa (entre uma rodada e outra) a rota responde 404: não é
  // erro, é só espera pela próxima rodada (out/2026).
  if (isError && /rodada ativa/i.test(String((error as any)?.message ?? ""))) {
    return (
      <Card data-testid="card-round-checklist-no-round">
        <CardHeader>
          <CardTitle className="text-lg">Roteiro da Rodada</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 py-4 text-muted-foreground">
            <AlertCircle className="h-5 w-5" />
            <span>Nenhuma rodada ativa no momento. Quando o professor abrir a próxima rodada, o roteiro aparece aqui.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="card-round-checklist-error">
        <CardHeader>
          <CardTitle className="text-lg">Roteiro da Rodada</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <AlertCircle className="h-5 w-5" />
              <span>Não foi possível carregar o roteiro.</span>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => refetch()}
              data-testid="button-retry-checklist"
            >
              Tentar novamente
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return null;
  }

  // Mesma ordem do percurso da rodada (menu numerado).
  const step = (key: string) => data.journey?.steps.find((s) => s.key === key);
  const checklistItems: ChecklistItem[] = [
    ...(step("feedback")?.required ? [{ key: "feedback", label: "Feedback e resultados da rodada anterior", completed: !!step("feedback")?.done }] : []),
    { key: "mercado", label: "Simula+ News e Análise de Mercado", completed: !!step("mercado")?.done },
    { key: "swot", label: "Diagnóstico SWOT", completed: data.hasSwot },
    { key: "porter", label: "Forças competitivas (Porter)", completed: data.hasPorter },
    { key: "bcg", label: "Portfólio (BCG)", completed: data.hasBcg },
    { key: "pestel", label: "Ambiente externo (PESTEL)", completed: data.hasPestel },
    { key: "segmentation", label: "Segmentação de mercado", completed: !!data.hasSegmentation },
    { key: "identidade", label: "Identidade da Empresa", completed: !!step("identidade")?.done },
    { key: "mix", label: "Decisões (4Ps)", completed: data.hasMarketingMixDraft },
    { key: "submit", label: "Submeter rodada", completed: data.isSubmitted },
    { key: "results", label: "Ver resultados", completed: data.hasResults },
  ];

  return (
    <Card data-testid="card-round-checklist">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-10 w-10 rounded-lg bg-[#1447e6] flex items-center justify-center shrink-0">
            <ListChecks className="h-5 w-5 text-white" />
          </div>
          <CardTitle className="text-lg flex-1 flex items-center justify-between">
            <span>{data.isPractice ? "Roteiro da Demonstração do jogo" : `Roteiro da Rodada ${data.roundNumber}`}</span>
            <span className="text-sm font-normal text-muted-foreground">
              {data.progress}% concluído
            </span>
          </CardTitle>
        </div>
        <p className="text-sm text-muted-foreground">
          Siga estas etapas para concluir a rodada com segurança.
        </p>
        {data.scheduledEndAt && (
          <RoundCountdown endDate={data.scheduledEndAt} className="mt-1" />
        )}
        {data.isPractice && <AvisoRodadaTeste />}
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={data.progress} className="h-2 [&>div]:bg-[#1447e6]" data-testid="progress-round" />
        
        <ul className="space-y-2">
          {checklistItems.map((item) => (
            <li 
              key={item.key} 
              className="flex items-center gap-2 text-sm"
              data-testid={`checklist-item-${item.key}`}
            >
              {item.completed ? (
                <CheckCircle2 className="h-4 w-4 text-[#1aa15c] shrink-0" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <span className={item.completed ? "text-muted-foreground line-through" : ""}>
                {item.label}
              </span>
            </li>
          ))}
        </ul>

        {data.nextAction && (
          <div className="pt-2 border-t space-y-2">
            <div className="text-sm">
              <p className="font-medium">{data.nextAction.title}</p>
              <p className="text-muted-foreground">{data.nextAction.description}</p>
            </div>
            <Link href={data.nextAction.href}>
              <Button 
                className="w-full" 
                size="sm"
                data-testid="button-next-action"
              >
                Ir agora
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
