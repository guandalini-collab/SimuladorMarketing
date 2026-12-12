import { HealthCard, TrendKPI, computeHealth, type RoundPoint } from "@/components/dashboard-widgets";
import { Link } from "wouter";
import { RoundChecklistCard } from "@/components/round-checklist-card";
import { DollarSign, TrendingUp, Users, Target, Plus, UserPlus, PieChart, Percent, FileText, AlertTriangle, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from "recharts";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { MIN_ALUNOS_POR_EQUIPE, MAX_ALUNOS_POR_EQUIPE } from "@shared/tamanhoEquipe";
import { turmaComRegrasDez2026 } from "@shared/regrasTurma";
import { ComunicadosDiretoria } from "@/components/comunicados-diretoria";
import heroBanner from "@assets/generated_images/Marketing_dashboard_hero_banner_7c645c89.png";

interface Team {
  id: string;
  name: string;
  classId: string;
  budget: number;
}

export default function Dashboard() {
  const { toast } = useToast();
  const [newTeamName, setNewTeamName] = useState("");
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  
  const { data: currentUser } = useQuery<any>({
    queryKey: ["/api/auth/me"],
  });

  const { data: rounds = [] } = useQuery<any[]>({
    queryKey: ["/api/rounds"],
  });

  const { data: currentClass } = useQuery<any>({
    queryKey: ["/api/student/class"],
  });

  // Log access on component mount
  useEffect(() => {
    const activeRound = rounds.find((r) => r.status === "active");
    if (activeRound && currentUser && currentClass) {
      apiRequest("POST", "/api/classes/" + currentClass.id + "/log-access", {
        roundId: activeRound.id,
        action: "dashboard_access"
      }).catch(() => {}); // Silent catch for non-critical logging
    }
  }, [rounds, currentUser, currentClass]);
  
  const { data: team, isLoading: teamLoading } = useQuery<any>({
    queryKey: ["/api/team/current"],
  });

  // Dados reais para os KPIs do painel — antes "ROI Médio", "Alcance Total" e
  // "Campanhas Ativas" eram valores fixos no código, iguais para qualquer
  // equipe/rodada. Agora vêm dos resultados reais de rodadas concluídas.
  const { data: teamResults = [] } = useQuery<any[]>({
    queryKey: ["/api/results/team", team?.id],
    enabled: !!team,
  });

  const completedRounds = rounds.filter((r) => r.status === "completed");
  const lastCompletedRound = completedRounds[completedRounds.length - 1];
  const latestResult = teamResults.find((r) => r.roundId === lastCompletedRound?.id);
  const avgRoi = teamResults.length > 0
    ? teamResults.reduce((sum: number, r: any) => sum + (r.roi || 0), 0) / teamResults.length
    : null;

  // Evolução real por rodada concluída (substitui o antigo performanceData
  // fixo de "Jan" a "Jun", que era igual para qualquer equipe).
  const evolutionData = teamResults
    .map((r: any) => {
      const round = rounds.find((rd: any) => rd.id === r.roundId);
      return {
        name: `R${round?.roundNumber ?? "?"}`,
        roundNumber: round?.roundNumber ?? 0,
        receita: r.revenue,
        lucro: r.profit,
        roi: r.roi,
        marketShare: r.marketShare,
      };
    })
    .sort((a: any, b: any) => a.roundNumber - b.roundNumber);

  // Painel de leitura rápida (etapa 4 do redesign): mesmos resultados, em
  // ordem de rodada, para indicadores com variação e minigráficos.
  const points: (RoundPoint & { budgetAfter: number; budgetBefore: number })[] = teamResults
    .map((r: any) => ({
      roundNumber: rounds.find((rd: any) => rd.id === r.roundId)?.roundNumber ?? 0,
      revenue: r.revenue || 0,
      profit: r.profit || 0,
      margin: r.margin || 0,
      marketShare: r.marketShare || 0,
      roi: r.roi || 0,
      budgetAfter: r.budgetAfter || 0,
      budgetBefore: r.budgetBefore || 0,
    }))
    .sort((a, b) => a.roundNumber - b.roundNumber);
  const lastPoint = points[points.length - 1];
  const prevPoint = points.length > 1 ? points[points.length - 2] : undefined;
  const moedaCurta = (v: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v || 0);
  const pp = (v: number) => `${v >= 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`;

  const { data: users = [] } = useQuery<any[]>({
    queryKey: ["/api/team/members"],
    enabled: !!team,
  });

  const { data: studentClass, isLoading: classLoading } = useQuery<any>({
    queryKey: ["/api/student/class"],
    enabled: !team && !teamLoading,
  });

  const { data: teams = [], isLoading: teamsLoading } = useQuery<any[]>({
    queryKey: ["/api/teams/class", studentClass?.id],
    enabled: !!studentClass?.id && !team,
  });

  // Grupo I (out/2026): o aluno escolhe a própria turma (o professor só diz
  // qual é); sem matrícula nem aprovação do professor.
  const [turmaEscolhida, setTurmaEscolhida] = useState("");
  const [trocandoTurma, setTrocandoTurma] = useState(false);
  const { data: turmasDisponiveis = [], isLoading: turmasLoading } = useQuery<{ id: string; name: string; professorName: string }[]>({
    queryKey: ["/api/student/available-classes"],
    enabled: !team && !teamLoading && !classLoading && (!studentClass || trocandoTurma),
  });

  const joinClassMutation = useMutation({
    mutationFn: async (classId: string) => {
      const res = await apiRequest("POST", "/api/student/join-class", { classId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/student/class"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams/class"] });
      queryClient.invalidateQueries({ queryKey: ["/api/rounds"] });
      setTurmaEscolhida("");
      setTrocandoTurma(false);
      toast({ title: "Você entrou na turma", description: "Agora entre em uma equipe ou crie a sua." });
    },
    onError: (error: any) => {
      toast({ title: "Não foi possível entrar na turma", description: error.message, variant: "destructive" });
    },
  });

  const createTeamMutation = useMutation({
    mutationFn: async (data: { classId: string; name: string }) => {
      const res = await apiRequest("POST", "/api/teams/create", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team/current"] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
      toast({
        title: "Equipe criada!",
        description: "Sua equipe foi criada com sucesso.",
      });
      setNewTeamName("");
      setShowCreateTeam(false);
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível criar a equipe",
        variant: "destructive",
      });
    },
  });

  const joinTeamMutation = useMutation({
    mutationFn: async (teamId: string) => {
      const res = await apiRequest("POST", "/api/teams/join", { teamId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team/current"] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/team/current-round-status"] });
      toast({
        title: "Equipe selecionada!",
        description: "Você entrou na equipe com sucesso.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível entrar na equipe",
        variant: "destructive",
      });
    },
  });

  const updateLeaderMutation = useMutation({
    mutationFn: async (leaderId: string) => {
      const res = await apiRequest("PATCH", "/api/team/leader", { leaderId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team/current"] });
      toast({
        title: "Líder atualizado!",
        description: "O líder da equipe foi alterado com sucesso.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível atualizar o líder",
        variant: "destructive",
      });
    },
  });

  if (!team) {
    if (currentUser?.role === "equipe" && currentUser?.status === "pending") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Cadastro Pendente de Aprovação</CardTitle>
              <CardDescription>
                Sua conta está aguardando aprovação do professor
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-yellow-600 dark:text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                      Aguardando Aprovação
                    </h3>
                    <div className="mt-2 text-sm text-yellow-700 dark:text-yellow-300">
                      <p>
                        Seu cadastro foi realizado com sucesso e está aguardando aprovação do professor.
                        Você receberá um email quando sua conta for aprovada.
                      </p>
                      <p className="mt-2">
                        Enquanto isso, você não pode criar ou entrar em equipes. Por favor, aguarde a aprovação.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }
    
    if (classLoading) {
      return (
        <div className="space-y-6">
          <Card>
            <CardContent className="py-8">
              <p className="text-muted-foreground text-center">
                Carregando informações da turma...
              </p>
            </CardContent>
          </Card>
        </div>
      );
    }

    if (!studentClass || trocandoTurma) {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{trocandoTurma ? "Trocar de turma" : "Escolha a sua turma"}</CardTitle>
              <CardDescription>
                Selecione a turma que o professor indicou. Depois você entra em uma equipe ou cria a sua.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {turmasLoading ? (
                <p className="text-muted-foreground text-sm">Carregando turmas...</p>
              ) : turmasDisponiveis.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nenhuma turma foi criada ainda. Aguarde o professor criar a turma e volte a esta tela.</p>
              ) : (
                <div className="space-y-2" role="radiogroup" aria-label="Turmas">
                  {turmasDisponiveis.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={turmaEscolhida === t.id}
                      onClick={() => setTurmaEscolhida(t.id)}
                      className={`w-full rounded-lg border p-3 text-left transition-colors hover-elevate ${turmaEscolhida === t.id ? "border-[#1447e6] bg-[#eef2ff] dark:bg-blue-950/30" : ""}`}
                      data-testid={`option-class-${t.id}`}
                    >
                      <p className="font-medium break-words">{t.name}</p>
                      <p className="text-xs text-muted-foreground">Professor: {t.professorName}</p>
                    </button>
                  ))}
                </div>
              )}
              <Button
                onClick={() => turmaEscolhida && joinClassMutation.mutate(turmaEscolhida)}
                disabled={!turmaEscolhida || joinClassMutation.isPending}
                data-testid="button-join-class"
              >
                {joinClassMutation.isPending ? "Entrando..." : "Entrar na turma"}
              </Button>
              {trocandoTurma && (
                <Button variant="ghost" className="ml-2" onClick={() => { setTrocandoTurma(false); setTurmaEscolhida(""); }} data-testid="button-cancel-change-class">
                  Cancelar
                </Button>
              )}
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0">
                    <Users className="h-5 w-5 text-blue-600 dark:text-blue-500" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-medium text-blue-800 dark:text-blue-200">
                      Como funciona?
                    </h3>
                    <div className="mt-2 text-sm text-blue-700 dark:text-blue-300 space-y-2">
                      <p>1. Escolha a turma que o professor indicou.</p>
                      <p>2. Entre em uma equipe da turma ou crie a sua; os colegas entram nela.</p>
                      <p>3. Cada equipe tem de {MIN_ALUNOS_POR_EQUIPE} a {MAX_ALUNOS_POR_EQUIPE} alunos da mesma turma. Depois de entrar numa equipe, você não pode sair.</p>
                      <p>4. A equipe escolhe o líder em consenso. Só o líder envia as decisões.</p>
                      <p>Escolheu a turma errada? Enquanto não estiver em uma equipe, você pode trocar.</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <Card className="border-2 border-slate-200 dark:border-slate-800">
          <CardHeader className="bg-muted/30">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-xl bg-[#1447e6] flex items-center justify-center shadow-lg">
                <Users className="h-7 w-7 text-white" />
              </div>
              <div>
                <CardTitle className="text-2xl">Selecione ou Crie uma Equipe</CardTitle>
                <CardDescription className="text-base mt-1">
                  {studentClass.name} - Escolha uma equipe existente ou crie uma nova
                </CardDescription>
                <button type="button" className="mt-1 text-sm text-[#1447e6] underline-offset-2 hover:underline" onClick={() => setTrocandoTurma(true)} data-testid="button-change-class">
                  Não é esta a turma? Trocar de turma
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="rounded-xl border-2 border-[#b42318]/40 bg-[#fde8e6] p-4 text-[#7a1a12] dark:bg-red-950/30 dark:text-red-200" role="note" data-testid="alert-team-permanent">
              <p className="font-bold">Escolha com cuidado</p>
              <p className="text-sm mt-1">
                Procure a equipe em que você quer entrar. <strong>Depois de entrar, você não pode sair nem trocar de equipe até o fim do jogo.</strong> Cada equipe tem de {MIN_ALUNOS_POR_EQUIPE} a {MAX_ALUNOS_POR_EQUIPE} alunos, e as rodadas só abrem quando todas as equipes da turma tiverem esse tamanho.
              </p>
            </div>
            {teamsLoading ? (
              <p className="text-muted-foreground text-center py-8">
                Carregando equipes...
              </p>
            ) : (
              <>
                {teams.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-4">
                      <div className="h-8 w-8 rounded-lg bg-[#1447e6] flex items-center justify-center">
                        <Users className="h-4 w-4 text-white" />
                      </div>
                      <h3 className="font-bold text-xl">Equipes Disponíveis</h3>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {teams.map((t: any) => (
                        <Card key={t.id} className="hover-elevate border-2 border-slate-200 dark:border-slate-800 transition-all">
                          <CardHeader className="bg-muted/30">
                            <div className="flex items-center gap-2 mb-2">
                              <div className="h-10 w-10 rounded-full bg-[#1447e6] flex items-center justify-center shadow-md">
                                <Users className="h-5 w-5 text-white" />
                              </div>
                              <CardTitle className="text-lg">{t.name}</CardTitle>
                            </div>
                            <CardDescription className="text-base">
                              {(t.memberIds ?? []).length} de {MAX_ALUNOS_POR_EQUIPE} alunos
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="pt-4">
                            <Button 
                              className="w-full" 
                              size="lg"
                              onClick={() => joinTeamMutation.mutate(t.id)}
                              disabled={joinTeamMutation.isPending || (t.memberIds ?? []).length >= MAX_ALUNOS_POR_EQUIPE}
                              data-testid={`button-join-team-${t.id}`}
                            >
                              <UserPlus className="h-4 w-4 mr-2" />
                              {(t.memberIds ?? []).length >= MAX_ALUNOS_POR_EQUIPE ? "Equipe completa" : joinTeamMutation.isPending ? "Entrando..." : "Entrar na Equipe"}
                            </Button>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {!showCreateTeam ? (
                    <Button 
                      onClick={() => setShowCreateTeam(true)}
                      variant="outline"
                      size="lg"
                      className="w-full border-2 border-dashed"
                      data-testid="button-show-create-team"
                    >
                      <Plus className="h-5 w-5 mr-2" />
                      Criar Nova Equipe
                    </Button>
                  ) : (
                    <Card className="border-2 border-blue-200 dark:border-blue-800">
                      <CardHeader className="bg-muted/30">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-lg bg-[#1447e6] flex items-center justify-center">
                            <Plus className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <CardTitle>Criar Nova Equipe</CardTitle>
                            <CardDescription className="text-base mt-1">
                              Defina um nome para sua equipe
                            </CardDescription>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4 pt-6">
                        <div className="space-y-2">
                          <Label htmlFor="team-name" className="text-base">Nome da Equipe</Label>
                          <Input
                            id="team-name"
                            placeholder="Ex: Equipe Inovadora"
                            value={newTeamName}
                            onChange={(e) => setNewTeamName(e.target.value)}
                            className="text-base h-11"
                            data-testid="input-team-name"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            onClick={() => {
                              if (newTeamName.trim()) {
                                createTeamMutation.mutate({
                                  classId: studentClass.id,
                                  name: newTeamName.trim(),
                                });
                              }
                            }}
                            disabled={!newTeamName.trim() || createTeamMutation.isPending}
                            className="flex-1"
                            size="lg"
                            data-testid="button-create-team"
                          >
                            {createTeamMutation.isPending ? "Criando..." : "Criar Equipe"}
                          </Button>
                          <Button 
                            variant="outline"
                            size="lg"
                            onClick={() => {
                              setShowCreateTeam(false);
                              setNewTeamName("");
                            }}
                            data-testid="button-cancel-create-team"
                          >
                            Cancelar
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="relative h-64 rounded-xl overflow-hidden bg-gradient-to-br from-[#0a1830] via-[#0d2348] to-[#0a1830]">
        {/* Decorative Background Elements */}
        <div className="absolute inset-0">
          <div className="absolute top-10 right-20 w-32 h-32 border-4 border-white/10 rounded-full"></div>
          <div className="absolute bottom-20 left-20 w-40 h-40 border-4 border-[#ffcc00]/15 rounded-2xl rotate-45"></div>
        </div>

        <div className="relative z-10 h-full flex flex-col justify-center px-8 md:px-12">
          <div className="flex items-center gap-4 mb-4">
            <div className="h-16 w-16 rounded-full bg-[#1447e6] flex items-center justify-center shadow-lg overflow-hidden">
              {team.logoUrl ? (
                <img 
                  src={team.logoUrl} 
                  alt={`Logo ${team.companyName || team.name}`}
                  className="h-full w-full object-cover"
                  data-testid="img-team-logo-dashboard"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    e.currentTarget.parentElement!.innerHTML = '<svg class="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>';
                  }}
                />
              ) : (
                <Users className="h-8 w-8 text-white" />
              )}
            </div>
            <div>
              <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold text-white drop-shadow-lg break-words">
                {team.companyName || team.name}
              </h1>
              <p className="text-white/80 text-lg mt-1">
                {team.companyName ? team.name : "Sua equipe de marketing estratégico"}
              </p>
            </div>
          </div>
          <p className="text-white/90 text-lg max-w-2xl">
            Acompanhe o desempenho da equipe a cada rodada.
          </p>
        </div>
      </div>

      {(() => {
        // Base de comparação do caixa: a verba com que a equipe começou a
        // 1ª rodada jogada (no motor competitivo ela é calculada pelo setor;
        // o Orçamento Padrão da turma, ex. R$ 100.000, não é a verba real).
        // Só a exibição muda; o cálculo do motor continua igual.
        const verbaDeInicio = points.find((p) => p.budgetBefore > 0)?.budgetBefore ?? (team.initialBudget ?? 0);
        const health = computeHealth(points, team.budget ?? 0, verbaDeInicio);
        const budgetDelta = verbaDeInicio > 0 && points.length > 0 ? ((team.budget ?? 0) / verbaDeInicio - 1) * 100 : null;
        // Grupo J (out/2026): antes da 1ª rodada valendo, a verba ainda é
        // provisória (o motor recalcula na abertura, conforme o setor e o
        // número de equipes da turma).
        const jogoComecou = rounds.some((r: any) => !r.isPractice && (r.status === "active" || r.status === "completed"));
        // Dez/2026 (item 11, turmas novas): encerrada a última rodada, empresa
        // com patrimônio líquido negativo (passivo a descoberto) = falida, e a
        // diretoria demite o departamento de marketing.
        const demitida = turmaComRegrasDez2026(currentClass ?? {}) && !!lastCompletedRound?.isLastRound
          && latestResult != null && Number(latestResult.patrimonioLiquido) < 0;
        return (
          <>
            {demitida && (
              <div className="flex items-start gap-3 rounded-xl border-2 border-[#b42318] bg-[#fde8e6] p-5 text-[#7a1a12] dark:bg-red-950/40 dark:text-red-200" role="alert" data-testid="alert-demitida">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" />
                <div>
                  <p className="text-lg font-bold">Comunicado da diretoria: o departamento de marketing está demitido</p>
                  <p className="text-sm">
                    Ao fim da última rodada, a empresa {team.companyName || team.name} terminou com patrimônio líquido negativo de {moedaCurta(Math.abs(Number(latestResult.patrimonioLiquido)))}: as dívidas superam tudo o que a empresa tem. A empresa está falida e a diretoria encerrou o contrato da equipe {team.name}.
                  </p>
                </div>
              </div>
            )}
            <ComunicadosDiretoria jogoEncerrado={!!lastCompletedRound?.isLastRound} />
            {(team.memberIds?.length ?? 0) < MIN_ALUNOS_POR_EQUIPE && (
              <div className="flex items-start gap-3 rounded-xl border-2 border-[#b42318]/40 bg-[#fde8e6] p-4 text-[#7a1a12] dark:bg-red-950/30 dark:text-red-200" role="alert" data-testid="alert-team-too-small">
                <Users className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Equipe incompleta: {team.memberIds?.length ?? 0} de no mínimo {MIN_ALUNOS_POR_EQUIPE} alunos</p>
                  <p className="text-sm">Enquanto alguma equipe da turma tiver menos de {MIN_ALUNOS_POR_EQUIPE} alunos, nenhuma rodada abre, para nenhuma equipe. Chamem colegas que ainda estão sem equipe.</p>
                </div>
              </div>
            )}
            {!jogoComecou && (
              <div className="flex items-start gap-3 rounded-xl border border-[#8a5a00]/30 bg-[#fff6e0] p-4 text-[#8a5a00] dark:bg-yellow-900/20 dark:text-yellow-200" data-testid="alert-provisional-budget">
                <DollarSign className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Verba provisória</p>
                  <p className="text-sm">O valor definitivo da verba é calculado na abertura da primeira rodada, conforme o setor e o número de equipes da turma.</p>
                </div>
              </div>
            )}
            {health.alert && (
              <div className="flex items-start gap-3 rounded-xl border-2 border-[#e5484d]/40 bg-[#fde8e6] p-4 text-[#7a1a12] dark:bg-red-950/30 dark:text-red-200" role="alert" data-testid="alert-financial-risk">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Risco financeiro</p>
                  <p className="text-sm">{health.alert}</p>
                </div>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <RoundChecklistCard />
              <Card className="border-2 border-slate-200 dark:border-slate-800">
                <CardContent className="h-full pt-6">
                  <HealthCard health={health} />
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <TrendKPI
                title="Verba do marketing"
                value={moedaCurta(team.budget ?? 0)}
                icon={DollarSign}
                note="Parte da receita que a empresa repassa ao departamento de marketing; não é o faturamento da empresa." 
                delta={budgetDelta !== null ? { value: budgetDelta, text: `${pp(budgetDelta)}% desde o início` } : null}
                series={points.filter((p) => p.budgetAfter > 0).map((p) => p.budgetAfter)}
                testId="text-budget"
              />
              <TrendKPI
                title="Lucro da última rodada"
                value={lastPoint ? moedaCurta(lastPoint.profit) : "—"}
                icon={TrendingUp}
                delta={lastPoint && prevPoint ? { value: lastPoint.profit - prevPoint.profit, text: `${lastPoint.profit - prevPoint.profit >= 0 ? "+" : "−"}${moedaCurta(Math.abs(lastPoint.profit - prevPoint.profit))} vs. anterior` } : null}
                note={lastPoint ? `Rodada ${lastPoint.roundNumber}` : "Sem rodadas concluídas ainda"}
                series={points.map((p) => p.profit)}
                testId="text-last-profit"
              />
              <TrendKPI
                title="Participação de mercado"
                value={lastPoint ? `${lastPoint.marketShare.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}
                icon={PieChart}
                delta={lastPoint && prevPoint ? { value: lastPoint.marketShare - prevPoint.marketShare, text: `${pp(lastPoint.marketShare - prevPoint.marketShare)} p.p. vs. anterior` } : null}
                note={lastPoint ? undefined : "Sem rodadas concluídas ainda"}
                series={points.map((p) => p.marketShare)}
                testId="text-reach"
              />
              <TrendKPI
                title="ROI da última rodada"
                value={lastPoint ? `${lastPoint.roi.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}
                icon={Percent}
                delta={lastPoint && prevPoint ? { value: lastPoint.roi - prevPoint.roi, text: `${pp(lastPoint.roi - prevPoint.roi)} p.p. vs. anterior` } : null}
                note={avgRoi !== null ? `Média geral: ${avgRoi.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% · ${teamResults.length} ${teamResults.length === 1 ? "rodada" : "rodadas"} com resultado da equipe` : "Sem rodadas concluídas ainda"}
                series={points.map((p) => p.roi)}
                testId="text-roi"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-5 py-4">
              <p className="text-sm text-muted-foreground">
                DRE, balanço e todos os indicadores por rodada e por produto ficam no relatório completo.
              </p>
              <Link href="/analises">
                <Button variant="outline" data-testid="button-full-report">
                  <FileText className="mr-2 h-4 w-4" /> Ver relatório completo <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </>
        );
      })()}

      {/* Performance Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 border-slate-200 dark:border-slate-800">
          <CardHeader className="bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-[#1447e6] flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-white" />
              </div>
              <CardTitle className="text-lg">Receita e Lucro por Rodada</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {evolutionData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={evolutionData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={(v) => moedaCurta(v)} width={90} />
                  <Tooltip formatter={(v: number) => moedaCurta(v)} />
                  <Legend />
                  <Bar dataKey="receita" name="Receita" fill="#1447e6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="lucro" name="Lucro" fill="#d99a00" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-sm text-muted-foreground text-center px-6">
                Os gráficos aparecem aqui assim que a primeira rodada da sua equipe for concluída.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-2 border-slate-200 dark:border-slate-800">
          <CardHeader className="bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-[#1aa15c] flex items-center justify-center">
                <Target className="h-5 w-5 text-white" />
              </div>
              <CardTitle className="text-lg">Tendência de ROI e Participação de Mercado</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {evolutionData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={evolutionData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={(v) => `${v}%`} />
                  <Tooltip formatter={(v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="roi"
                    name="ROI (%)"
                    stroke="#1447e6"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="marketShare"
                    name="Participação de Mercado (%)"
                    stroke="#1aa15c"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-sm text-muted-foreground text-center px-6">
                Os gráficos aparecem aqui assim que a primeira rodada da sua equipe for concluída.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Team Management Section */}
      <Card className="border-2 border-slate-200 dark:border-slate-800">
        <CardHeader className="bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-[#1447e6] flex items-center justify-center shadow-md">
              <Users className="h-6 w-6 text-white" />
            </div>
            <div>
              <CardTitle className="text-xl">Gerenciamento de Equipe</CardTitle>
              <CardDescription className="text-base">
                {team.memberIds?.length || 0} {team.memberIds?.length === 1 ? 'membro cadastrado' : 'membros cadastrados'}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {!team.leaderId && (
            <div className="mb-4 rounded-lg border border-[#8a5a00]/30 bg-[#fff6e0] p-4 text-sm text-[#8a5a00] dark:bg-yellow-900/20 dark:text-yellow-200" data-testid="alert-no-leader">
              <p className="font-semibold">A equipe ainda não tem líder</p>
              <p className="mt-1">Combinem entre vocês quem será o líder e cliquem em "Definir como Líder" ao lado do nome escolhido. Só o líder envia as decisões; os demais acompanham e opinam.</p>
            </div>
          )}
          <div className="space-y-3">
            {team.memberIds?.map((memberId: string) => {
              const member = users.find((u: any) => u.id === memberId);
              const isLeader = team.leaderId === memberId;
              
              if (!member) return null;
              
              return (
                <div 
                  key={memberId}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 border-2 rounded-lg hover-elevate transition-all"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="h-12 w-12 shrink-0 rounded-full bg-[#1447e6] flex items-center justify-center shadow-md">
                      <span className="text-lg font-bold text-white">
                        {(member.name || '?').charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-base break-words">{member.name}</p>
                      <p className="text-sm text-muted-foreground break-all">{member.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isLeader ? (
                      <Badge variant="default" className="px-4 py-1.5" data-testid={`badge-leader-${memberId}`}>
                        Líder da Equipe
                      </Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => updateLeaderMutation.mutate(memberId)}
                        disabled={updateLeaderMutation.isPending}
                        data-testid={`button-set-leader-${memberId}`}
                      >
                        Definir como Líder
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
