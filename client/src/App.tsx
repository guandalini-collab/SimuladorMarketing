import { Switch, Route, Redirect, useLocation } from "wouter";
import { apiRequest, queryClient } from "./lib/queryClient";
import { QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfessorLayout } from "@/components/professor-layout";
import { LogOut } from "lucide-react";
import type { Team } from "@shared/schema";
import Dashboard from "@/pages/dashboard";
import Campanhas from "@/pages/campanhas";
import Decisoes from "@/pages/decisoes";
import Mercado from "@/pages/mercado";
import News from "@/pages/news";
import Analises from "@/pages/analises";
import InsightsMercado from "@/pages/insights-mercado";
import Orcamento from "@/pages/orcamento";
import Empresa from "@/pages/empresa";
import Estrategia from "@/pages/estrategia";
import FeedbackPage from "@/pages/feedback";
import Manual from "@/pages/manual";
import GuiaMidias from "@/pages/guia-midias";
import Perfil from "@/pages/perfil";
import { JourneyGate, JourneyAckBar } from "@/components/round-journey";
import { AvisoPeriodoDeConsulta } from "@/components/aviso-periodo-consulta";
import { ErrorBoundary } from "@/components/error-boundary";
import { useAtualizacaoDaRodada } from "@/hooks/use-atualizacao-da-rodada";
import Login from "@/pages/login";
import Professor from "@/pages/professor";
import ProfessorAnalytics from "@/pages/professor-analytics";
import Admin from "@/pages/admin";
import SuperAdmin from "@/pages/super-admin";
import Aprovacoes from "@/pages/aprovacoes";
import Onboarding from "@/pages/onboarding";
import ForgotPassword from "@/pages/forgot-password";
import ResetPassword from "@/pages/reset-password";
import NotFound from "@/pages/not-found";
import FechamentoAnual from "@/pages/fechamento-anual";
import RodadasAnteriores from "@/pages/rodadas-anteriores";
import { FaixaVerComoEquipe } from "@/components/ver-como-equipe";
import AnaliseConcorrentes from "@/pages/analise-concorrentes";
import ProfessorFechamento from "@/pages/professor-fechamento";
import ProfessorSimulacao from "@/pages/professor-simulacao";
import ProfessorRelatorio from "@/pages/professor-relatorio";
import { TelaRelatorioPendente, CHAVE_PENDENTE, type RelatorioPendente } from "@/components/relatorio-gerencial";
import { TelaTermoCompromisso, CHAVE_TERMO, type SituacaoTermo } from "@/components/termo-compromisso";

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  isAdmin?: boolean;
  onboardingCompletedAt?: string | null;
}

function AuthenticatedApp() {
  const [location, setLocation] = useLocation();

  const { data: user, isLoading } = useQuery<User>({
    queryKey: ["user"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) throw new Error("Not authenticated");
      return res.json();
    },
    retry: false,
  });

  const { data: team } = useQuery<Team>({
    queryKey: ["/api/team/current"],
    enabled: !!user && user.role === "equipe",
  });

  // Nov/2026 (decisão do professor, 17/11): relatório gerencial pendente.
  const { data: relatorio } = useQuery<{ pendente: RelatorioPendente | null }>({
    queryKey: CHAVE_PENDENTE,
    enabled: !!user && user.role === "equipe" && !!user.onboardingCompletedAt,
  });

  // Dez/2026 (pendência 24): termo de ciência, compromisso e avaliação acadêmica.
  const { data: termo, isLoading: carregandoTermo } = useQuery<SituacaoTermo>({
    queryKey: CHAVE_TERMO,
    enabled: !!user && user.role === "equipe",
  });

  // Out/2026 (Grupo G): mantém as telas do aluno em dia com a rodada.
  useAtualizacaoDaRodada(!!user && user.role === "equipe");

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      // Out/2026 (Grupo G): apaga todo o cache ao sair, para o próximo aluno
      // no mesmo computador não ver os dados do anterior.
      queryClient.clear();
      queryClient.setQueryData(["user"], null);
      setLocation("/");
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (user.role === "professor") {
    return (
      <ProfessorLayout>
        <Switch>
          <Route path="/admin" component={Admin} />
          {user.isAdmin && <Route path="/super-admin" component={SuperAdmin} />}
          <Route path="/professor" component={Professor} />
          <Route path="/professor/analytics/:classId">
            {(params) => <ProfessorAnalytics classId={params.classId} />}
          </Route>
          <Route path="/professor/fechamento/:classId">
            {(params) => <ProfessorFechamento classId={params.classId} />}
          </Route>
          <Route path="/professor/simulacao/:classId">
            {(params) => <ProfessorSimulacao classId={params.classId} />}
          </Route>
          <Route path="/professor/relatorio/:classId">
            {(params) => <ProfessorRelatorio classId={params.classId} />}
          </Route>
          <Route path="/aprovacoes" component={Aprovacoes} />
          <Route path="/" component={Professor} />
        </Switch>
      </ProfessorLayout>
    );
  }

  // Pedido do professor (2026-09): Rodada 0 — antes do aluno acessar
  // qualquer outra parte do jogo pela primeira vez, ele precisa concluir a
  // introdução obrigatória (ver client/src/pages/onboarding.tsx). Só depois
  // disso o restante do app (sidebar, dashboard, Manual do Aluno etc.)
  // fica acessível. onboardingCompletedAt vem de /api/auth/me.
  // Dez/2026 (pendência 24): antes de tudo, o aluno de turma nova aceita o
  // termo de ciência, compromisso e avaliação acadêmica.
  if (user.role === "equipe" && carregandoTermo) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }
  if (user.role === "equipe" && termo?.exigido && !termo.aceito) {
    return <TelaTermoCompromisso termo={termo} onLogout={() => logoutMutation.mutate()} />;
  }

  if (user.role === "equipe" && !user.onboardingCompletedAt) {
    return <Onboarding onLogout={() => logoutMutation.mutate()} />;
  }

  // Nov/2026 (decisão do professor, 17/11): encerrada uma rodada, cada aluno
  // baixa o relatório gerencial dela antes de entrar no simulador.
  if (user.role === "equipe" && relatorio?.pendente) {
    return <TelaRelatorioPendente pendente={relatorio.pendente} onLogout={() => logoutMutation.mutate()} />;
  }

  const style = {
    "--sidebar-width": "20rem",
    "--sidebar-width-icon": "4rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <FaixaVerComoEquipe />
          <header className="flex items-center justify-between gap-2 p-4 border-b">
            <SidebarTrigger className="shrink-0" data-testid="button-sidebar-toggle" />
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <div className="text-right min-w-0 hidden sm:block">
                <p className="text-sm font-semibold truncate" data-testid="text-team-name">{team?.name || user.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  Orçamento: R$ {(team?.budget ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <ThemeToggle />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                data-testid="button-logout"
                aria-label="Sair"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-8">
            <AvisoPeriodoDeConsulta />
            <ErrorBoundary resetKey={location}>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/empresa">{() => <JourneyGate path="/empresa"><Empresa /></JourneyGate>}</Route>
              <Route path="/campanhas" component={Campanhas} />
              <Route path="/decisoes">{() => <JourneyGate path="/decisoes"><Decisoes /></JourneyGate>}</Route>
              <Route path="/mercado">{() => <JourneyGate path="/mercado"><Mercado /><div className="mt-6"><JourneyAckBar step="mercado" /></div></JourneyGate>}</Route>
              <Route path="/news">{() => <JourneyGate path="/news"><News /><div className="mt-6"><JourneyAckBar step="mercado" /></div></JourneyGate>}</Route>
              <Route path="/estrategia">{() => <JourneyGate path="/estrategia"><Estrategia /></JourneyGate>}</Route>
              <Route path="/analises">{() => <JourneyGate path="/analises"><Analises /><div className="mt-6"><JourneyAckBar step="feedback" /></div></JourneyGate>}</Route>
              <Route path="/insights" component={InsightsMercado} />
              <Route path="/orcamento" component={Orcamento} />
              <Route path="/feedback">{() => <JourneyGate path="/feedback"><FeedbackPage /><div className="mt-6"><JourneyAckBar step="feedback" /></div></JourneyGate>}</Route>
              <Route path="/manual" component={Manual} />
              <Route path="/guia-midias" component={GuiaMidias} />
              <Route path="/perfil" component={Perfil} />
              <Route path="/fechamento-anual" component={FechamentoAnual} />
              <Route path="/rodadas-anteriores" component={RodadasAnteriores} />
              <Route path="/analise-concorrentes" component={AnaliseConcorrentes} />
              <Route component={NotFound} />
            </Switch>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Switch>
          <Route path="/forgot-password" component={ForgotPassword} />
          <Route path="/reset-password" component={ResetPassword} />
          <Route component={AuthenticatedApp} />
        </Switch>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
