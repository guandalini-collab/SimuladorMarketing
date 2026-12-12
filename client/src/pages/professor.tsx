import { CURSOS } from "@shared/cursos";
import { useState, useEffect, useMemo } from "react";
import { MIN_ALUNOS_POR_EQUIPE, MAX_ALUNOS_POR_EQUIPE, equipesForaDoTamanho, mensagemEquipesForaDoTamanho } from "@shared/tamanhoEquipe";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Plus, Play, Pause, Users, CheckCircle2, Database, Trophy, TrendingUp, TrendingDown, Minus, Activity, 
  Building2, Settings, Trash2, LogOut, Sparkles, UserPlus, ChevronDown, ChevronUp, UserMinus, 
  DollarSign, BarChart3, Clock, RefreshCw, BookOpen, Search, Filter, Calendar, Target, 
  PieChart, Layers, GraduationCap, CircleDot, CircleCheck, CirclePause, LayoutDashboard,
  Award, Download, Info, Medal, Star, AlertCircle, Mail, Send, MessageSquare
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link, useLocation } from "wouter";
import type { Class, Round } from "@shared/schema";
import { getProductCountBudgetPreview } from "@shared/budgetUtils";
import { turmaComRegrasDez2026, modoNotaDaTurma, turmaComNotaEmEtapas } from "@shared/regrasTurma";
import { etapaDaRodada, rodadasDaEtapa, totalDeRodadasDaNota } from "@shared/notaEtapas";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { pontosDoIndicador, modoDoIndicador } from "@shared/notaRodada";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Eye, Zap, AlertTriangle, Key, CalendarCheck, FlaskConical, CalendarDays, Flag, FileText, Paperclip, X } from "lucide-react";
import { BotaoVerComoEquipe } from "@/components/ver-como-equipe";
import { Textarea } from "@/components/ui/textarea";
import { insertMarketEventSchema } from "@shared/schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AlignmentTeamReport } from "@/components/alignment-team-report";
import { RelatorioSemelhanca } from "@/components/relatorio-semelhanca";
import { DeterministicFeedbackCard } from "@/components/deterministic-feedback-card";
import { TeamIdentityEditor } from "@/components/team-identity-editor";
import { ConjunturaEditor } from "@/components/conjuntura";
import { AvaliacaoAprendizagem } from "@/components/avaliacao-aprendizagem";
import { materiaDoEvento } from "@shared/jornal";
import { EmailsDeAtencao, ContadorEmailsDeAtencao } from "@/components/emails-de-atencao";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import { FormattedMoneyInput, FormattedNumberInput } from "@/components/formatted-input";
import { RoundCountdown } from "@/components/round-countdown";
import { AvisoProximaRodada, DialogoDatasRodada, DialogoIniciarRodada, SemanaDaRodada, SeloRodadaTeste, SeloUltimaRodada } from "@/components/rodada-datas";
import { anoLetivoEncerrado } from "@shared/rodadaSemanal";

const eventFormSchema = insertMarketEventSchema.extend({
  type: z.string().min(1, "Tipo é obrigatório"),
  title: z.string().min(1, "Título é obrigatório").max(200, "Título muito longo"),
  description: z.string().min(1, "Descrição é obrigatória"),
  impact: z.string().min(1, "Impacto é obrigatório"),
  severity: z.string().min(1, "Severidade é obrigatória"),
  // Pedido do professor (2026-09): antes o efeito (positivo/negativo) de um
  // evento era inferido rigidamente pelo "type" dentro de
  // calculateEventImpact (server/calculator.ts), o que fazia eventos
  // "regulatorio" nunca terem efeito nenhum. Agora o professor escolhe
  // explicitamente ao criar o evento manualmente.
  sentiment: z.enum(["positivo", "negativo", "neutro"], { required_error: "Selecione o efeito do evento" }),
  roundId: z.string().min(1, "Rodada é obrigatória"),
  classId: z.string().min(1),
  active: z.boolean(),
});

type EventFormValues = z.infer<typeof eventFormSchema>;

interface AccessLog {
  id: string;
  roundId: string;
  classId: string;
  userId: string;
  userRole: string;
  action: string;
  roundNumber: number;
  teamId?: string;
  teamName: string;
  isLeader?: boolean;
  userName?: string;
  timestamp: string;
}

/* ============================================
   COMPONENTE: Relatório de Acessos às Rodadas
   ============================================ */
function AccessLogsReport({ classId, rounds, teams }: { classId: string; rounds: Round[]; teams: any[] }) {
  const [selectedRound, setSelectedRound] = useState<string>("all");
  const { data: allLogs = [], isLoading, dataUpdatedAt } = useQuery<AccessLog[]>({
    queryKey: ["/api/classes", classId, "round-access-logs"],
    queryFn: async () => {
      const res = await fetch(`/api/classes/${classId}/round-access-logs`, { credentials: "include" });
      // Out/2026 (Grupo E): erro (401/500) não derruba mais a página do professor.
      if (!res.ok) return [];
      const dados = await res.json();
      return Array.isArray(dados) ? dados : [];
    },
    refetchInterval: 10000, // Atualiza a cada 10 segundos
  });

  // Formatar última atualização
  const lastUpdate = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('pt-BR') : null;

  // Função para traduzir ação em descrição detalhada
  const getActionDescription = (action: string): { label: string; description: string } => {
    switch (action) {
      case "dashboard_access":
        return { label: "Dashboard", description: "Acessou o Painel Principal com visão geral da simulação" };
      case "strategy_access":
        return { label: "Estratégia", description: "Acessou a página de Análises Estratégicas (SWOT, Porter, BCG, PESTEL)" };
      case "marketing_mix_access":
        return { label: "Mix de Marketing", description: "Acessou a página de configuração dos 4Ps de Marketing" };
      case "results_access":
        return { label: "Resultados", description: "Acessou a página de Resultados e KPIs da rodada" };
      case "products_access":
        return { label: "Produtos", description: "Acessou a página de configuração de Produtos" };
      case "swot_saved":
        return { label: "SWOT salva", description: "Salvou/atualizou a Análise SWOT da equipe" };
      case "porter_saved":
        return { label: "Porter salvo", description: "Salvou/atualizou as 5 Forças de Porter da equipe" };
      case "bcg_saved":
        return { label: "BCG salva", description: "Salvou/atualizou um item da Matriz BCG da equipe" };
      case "bcg_deleted":
        return { label: "BCG excluída", description: "Excluiu um item da Matriz BCG da equipe" };
      case "pestel_saved":
        return { label: "PESTEL salva", description: "Salvou/atualizou a Análise PESTEL da equipe" };
      case "marketing_mix_draft_saved":
        return { label: "Rascunho salvo", description: "Salvou um rascunho das decisões de Mix de Marketing (ainda não enviado)" };
      case "round_submitted":
        return { label: "Rodada enviada", description: "Enviou (finalizou) as decisões da rodada" };
      case "relatorio_baixado":
        return { label: "Relatório baixado", description: "Baixou o relatório gerencial (PDF) da rodada" };
      default:
        if (action.startsWith("marketing_mix_product_submitted:")) {
          const productId = action.split(":")[1] || "";
          return { label: "Produto enviado", description: `Enviou as decisões do produto ${productId}` };
        }
        if (action.startsWith("marketing_mix_product_draft_saved:")) {
          const productId = action.split(":")[1] || "";
          return { label: "Rascunho de produto", description: `Salvou rascunho das decisões do produto ${productId}` };
        }
        return { label: action, description: action };
    }
  };

  const handleDownloadCsv = () => {
    const params = new URLSearchParams();
    if (selectedRound && selectedRound !== "all") {
      params.set("roundNumber", selectedRound);
    }
    const url = `/api/classes/${classId}/round-access-logs/export${params.toString() ? `?${params.toString()}` : ""}`;
    window.open(url, "_blank");
  };

  // Ordenar logs por nome da equipe (alfabético) e depois por timestamp
  const sortedLogs = useMemo(() => {
    return [...allLogs].sort((a, b) => {
      const teamA = (a.teamName || "ZZZ").toLowerCase();
      const teamB = (b.teamName || "ZZZ").toLowerCase();
      if (teamA !== teamB) return teamA.localeCompare(teamB);
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [allLogs]);

  // Agrupar logs por rodada
  const logsByRound = useMemo(() => {
    const grouped = new Map<number, AccessLog[]>();
    sortedLogs.forEach((log) => {
      const roundNum = log.roundNumber;
      if (!grouped.has(roundNum)) {
        grouped.set(roundNum, []);
      }
      grouped.get(roundNum)!.push(log);
    });
    return new Map(Array.from(grouped.entries()).sort((a, b) => b[0] - a[0])); // Descendente por rodada
  }, [sortedLogs]);

  // Filtrar logs baseado na rodada selecionada
  const filteredLogs = selectedRound && selectedRound !== "all"
    ? logsByRound.get(parseInt(selectedRound)) || []
    : Array.from(logsByRound.values()).flat();

  // Contar acessos por rodada
  const roundAccessCount = useMemo(() => {
    const counts = new Map<number, number>();
    logsByRound.forEach((logs, roundNum) => {
      counts.set(roundNum, logs.length);
    });
    return counts;
  }, [logsByRound]);

  return (
    <Card data-testid="card-access-logs">
      <CardHeader>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Relatório de Acessos às Rodadas
            </CardTitle>
            <CardDescription>
              Histórico completo de acessos para fins de auditoria
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {lastUpdate && (
              <Badge variant="outline" className="text-xs gap-1">
                <RefreshCw className="h-3 w-3" />
                Atualizado: {lastUpdate}
              </Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-1"
              onClick={handleDownloadCsv}
              data-testid="button-download-access-logs-csv"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar CSV
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Filtros */}
        <div className="flex gap-4 flex-wrap">
          <div className="space-y-2 min-w-[200px]">
            <Label htmlFor="filter-round">Filtrar por Rodada</Label>
            <Select value={selectedRound} onValueChange={setSelectedRound}>
              <SelectTrigger id="filter-round" data-testid="select-filter-round">
                <SelectValue placeholder="Todas as rodadas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as rodadas</SelectItem>
                {rounds.map((round) => (
                  <SelectItem key={round.id} value={String(round.roundNumber)} data-testid={`option-round-${round.roundNumber}`}>
                    Rodada {round.roundNumber} ({roundAccessCount.get(round.roundNumber) || 0} acessos)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tabela de acessos */}
        {isLoading ? (
          <div className="flex justify-center py-8">
            <div className="text-muted-foreground">Carregando...</div>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
            <p className="text-muted-foreground">
              {selectedRound ? "Nenhum acesso nesta rodada" : "Nenhum acesso registrado"}
            </p>
          </div>
        ) : (
          <>
            {/* Se nenhuma rodada selecionada, agrupar por rodada */}
            {selectedRound === "all" ? (
              <div className="space-y-6">
                {Array.from(logsByRound.entries()).map(([roundNum, roundLogs]) => (
                  <Collapsible key={roundNum} defaultOpen={roundNum === Math.max(...Array.from(logsByRound.keys()))} data-testid={`collapsible-round-${roundNum}`}>
                    <CollapsibleTrigger asChild>
                      <Button variant="outline" className="w-full justify-between" data-testid={`button-expand-round-${roundNum}`}>
                        <span className="font-semibold">Rodada {roundNum} - {roundLogs.length} acessos</span>
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-4">
                      <div className="overflow-x-auto border rounded-md">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Equipe</TableHead>
                              <TableHead>Usuário</TableHead>
                              <TableHead>Papel</TableHead>
                              <TableHead>Local Acessado</TableHead>
                              <TableHead>Descrição</TableHead>
                              <TableHead>Data/Hora</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {roundLogs.map((log, idx) => {
                              const actionInfo = getActionDescription(log.action);
                              return (
                                <TableRow key={log.id || idx} data-testid={`row-access-log-round-${roundNum}-${idx}`}>
                                  <TableCell className="font-semibold">{log.teamName || "Sem equipe"}</TableCell>
                                  <TableCell>{log.userName}</TableCell>
                                  <TableCell>
                                    {log.teamId && (
                                      <Badge
                                        variant="outline"
                                        className={log.isLeader ? "bg-[#e6f7ee] text-[#0f7a44] border-transparent" : "bg-muted text-muted-foreground border-transparent"}
                                      >
                                        {log.isLeader ? "Líder" : "Membro"}
                                      </Badge>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant="secondary">
                                      {actionInfo.label}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-sm text-muted-foreground max-w-[250px]">
                                    {actionInfo.description}
                                  </TableCell>
                                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                                    {log.timestamp ? new Date(log.timestamp).toLocaleString("pt-BR") : "-"}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                ))}
              </div>
            ) : (
              /* Se rodada selecionada, mostrar apenas aquela rodada */
              <div className="overflow-x-auto border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Equipe</TableHead>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Papel</TableHead>
                      <TableHead>Local Acessado</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Data/Hora</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.map((log, idx) => {
                      const actionInfo = getActionDescription(log.action);
                      return (
                        <TableRow key={log.id || idx} data-testid={`row-access-log-${idx}`}>
                          <TableCell className="font-semibold">{log.teamName || "Sem equipe"}</TableCell>
                          <TableCell>{log.userName}</TableCell>
                          <TableCell>
                            {log.teamId && (
                              <Badge
                                variant="outline"
                                className={log.isLeader ? "bg-[#e6f7ee] text-[#0f7a44] border-transparent" : "bg-muted text-muted-foreground border-transparent"}
                              >
                                {log.isLeader ? "Líder" : "Membro"}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              {actionInfo.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground max-w-[250px]">
                            {actionInfo.description}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {log.timestamp ? new Date(log.timestamp).toLocaleString("pt-BR") : "-"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
}

/* ============================================
   COMPONENTE: Envio de Email para Equipes
   ============================================ */
function SendEmailToTeams({ classId, teams, className }: { classId: string; teams: any[]; className: string }) {
  const { toast } = useToast();
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [selectAll, setSelectAll] = useState(false);
  // Dez/2026: anexos opcionais — só PDF, até 10 MB no total.
  const LIMITE_ANEXOS_BYTES = 10 * 1024 * 1024;
  const [anexos, setAnexos] = useState<{ filename: string; size: number; content: string }[]>([]);
  const totalAnexos = anexos.reduce((s, a) => s + a.size, 0);
  const formatarMB = (bytes: number) => (bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " MB";

  const lerComoBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const resultado = String(reader.result || "");
        resolve(resultado.slice(resultado.indexOf(",") + 1));
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  const handleAnexar = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const novos: { filename: string; size: number; content: string }[] = [];
    let total = totalAnexos;
    for (const file of Array.from(files)) {
      const ehPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (!ehPdf) {
        toast({ title: "Arquivo não aceito", description: `"${file.name}" não é PDF. Só é possível anexar arquivos PDF.`, variant: "destructive" });
        continue;
      }
      if (total + file.size > LIMITE_ANEXOS_BYTES) {
        toast({ title: "Limite de 10 MB", description: `"${file.name}" não foi anexado: os anexos passariam de 10 MB no total.`, variant: "destructive" });
        continue;
      }
      if (anexos.length + novos.length >= 5) {
        toast({ title: "Limite de anexos", description: "É possível anexar no máximo 5 arquivos por envio.", variant: "destructive" });
        break;
      }
      try {
        novos.push({ filename: file.name, size: file.size, content: await lerComoBase64(file) });
        total += file.size;
      } catch {
        toast({ title: "Erro ao ler arquivo", description: `Não foi possível ler "${file.name}".`, variant: "destructive" });
      }
    }
    if (novos.length > 0) setAnexos(prev => [...prev, ...novos]);
  };

  const sendEmailMutation = useMutation({
    mutationFn: async (data: { teamIds: string[]; subject: string; message: string; attachments?: { filename: string; content: string }[] }) => {
      const res = await apiRequest("POST", `/api/classes/${classId}/send-email`, data);
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: data.success ? "Emails enviados!" : "Atenção",
        description: data.message,
        variant: data.success ? "default" : "destructive",
      });
      if (data.success) {
        setSubject("");
        setMessage("");
        setSelectedTeams([]);
        setSelectAll(false);
        setAnexos([]);
      }
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao enviar emails",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSelectAll = (checked: boolean) => {
    setSelectAll(checked);
    if (checked) {
      setSelectedTeams(teams.map(t => t.id));
    } else {
      setSelectedTeams([]);
    }
  };

  const handleTeamToggle = (teamId: string, checked: boolean) => {
    if (checked) {
      setSelectedTeams(prev => [...prev, teamId]);
    } else {
      setSelectedTeams(prev => prev.filter(id => id !== teamId));
      setSelectAll(false);
    }
  };

  const handleSend = () => {
    if (selectedTeams.length === 0) {
      toast({
        title: "Selecione equipes",
        description: "Escolha pelo menos uma equipe para enviar o email",
        variant: "destructive",
      });
      return;
    }
    if (!subject.trim()) {
      toast({
        title: "Assunto obrigatório",
        description: "Digite um assunto para o email",
        variant: "destructive",
      });
      return;
    }
    if (!message.trim()) {
      toast({
        title: "Mensagem obrigatória",
        description: "Digite uma mensagem para o email",
        variant: "destructive",
      });
      return;
    }

    sendEmailMutation.mutate({
      teamIds: selectedTeams,
      subject,
      message,
      ...(anexos.length > 0 ? { attachments: anexos.map(a => ({ filename: a.filename, content: a.content })) } : {}),
    });
  };

  return (
    <Card data-testid="card-send-email">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          Enviar Email para Equipes
        </CardTitle>
        <CardDescription>
          Envie mensagens para as equipes da turma, com anexo em PDF se quiser. Uma cópia será enviada para seu email.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {teams.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <Mail className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
            <p className="text-muted-foreground">Nenhuma equipe na turma</p>
          </div>
        ) : (
          <>
            {/* Seleção de equipes */}
            <div className="space-y-3">
              <Label>Selecionar Equipes</Label>
              <div className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center space-x-2 pb-3 border-b">
                  <input
                    type="checkbox"
                    id="select-all"
                    checked={selectAll}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-select-all"
                  />
                  <Label htmlFor="select-all" className="font-semibold cursor-pointer">
                    Selecionar Todas ({teams.length} equipes)
                  </Label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {teams.map((team) => (
                    <div key={team.id} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id={`team-${team.id}`}
                        checked={selectedTeams.includes(team.id)}
                        onChange={(e) => handleTeamToggle(team.id, e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300"
                        data-testid={`checkbox-team-${team.id}`}
                      />
                      <Label htmlFor={`team-${team.id}`} className="cursor-pointer text-sm">
                        {team.name}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
              {selectedTeams.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {selectedTeams.length} equipe(s) selecionada(s)
                </p>
              )}
            </div>

            {/* Assunto */}
            <div className="space-y-2">
              <Label htmlFor="email-subject">Assunto</Label>
              <Input
                id="email-subject"
                placeholder="Ex: Lembrete sobre prazo da Rodada 2"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                data-testid="input-email-subject"
              />
            </div>

            {/* Mensagem */}
            <div className="space-y-2">
              <Label htmlFor="email-message">Mensagem</Label>
              <Textarea
                id="email-message"
                placeholder="Digite sua mensagem aqui..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={6}
                className="resize-none"
                data-testid="textarea-email-message"
              />
            </div>

            {/* Anexos (opcional): só PDF, até 10 MB no total */}
            <div className="space-y-2">
              <Label htmlFor="email-anexo">Anexo (opcional)</Label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" size="sm" asChild>
                  <label htmlFor="email-anexo" className="cursor-pointer">
                    <Paperclip className="h-4 w-4 mr-2" />
                    Anexar PDF
                  </label>
                </Button>
                <input
                  id="email-anexo"
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => { handleAnexar(e.target.files); e.target.value = ""; }}
                  data-testid="input-email-anexo"
                />
                <span className="text-xs text-muted-foreground">Somente PDF, até 10 MB no total.</span>
              </div>
              {anexos.length > 0 && (
                <ul className="space-y-1">
                  {anexos.map((a, i) => (
                    <li key={`${a.filename}-${i}`} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5 text-sm">
                      <span className="flex items-center gap-2 truncate">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{a.filename}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">({formatarMB(a.size)})</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setAnexos(prev => prev.filter((_, j) => j !== i))}
                        aria-label={`Remover ${a.filename}`}
                        data-testid={`button-remover-anexo-${i}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                  <li className="text-xs text-muted-foreground">Total: {formatarMB(totalAnexos)} de 10 MB</li>
                </ul>
              )}
            </div>

            {/* Botão enviar */}
            <div className="flex justify-end">
              <Button
                onClick={handleSend}
                disabled={sendEmailMutation.isPending || selectedTeams.length === 0}
                data-testid="button-send-email"
              >
                {sendEmailMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Enviar Email
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ============================================
   COMPONENTE: Card de Estatística do Dashboard
   ============================================ */
function StatCard({ 
  title, 
  value, 
  subtitle, 
  icon: Icon, 
  trend,
  color = "primary",
  tooltip
}: { 
  title: string; 
  value: string | number; 
  subtitle?: string;
  icon: any; 
  trend?: "up" | "down" | "neutral";
  color?: "primary" | "success" | "warning" | "destructive";
  tooltip?: string;
}) {
  const colorClasses = {
    primary: "from-blue-500 to-blue-600",
    success: "from-green-500 to-green-600", 
    warning: "from-amber-500 to-amber-600",
    destructive: "from-red-500 to-red-600"
  };
  
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Card className="overflow-hidden hover-elevate cursor-help">
          <CardContent className="p-0">
            <div className="flex items-stretch">
              <div className={`w-2 bg-gradient-to-b ${colorClasses[color]}`} />
              <div className="flex-1 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{title}</p>
                    <p className="text-2xl font-bold mt-1">{value}</p>
                    {subtitle && (
                      <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
                    )}
                  </div>
                  <div className="h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center">
                    <Icon className="h-6 w-6 text-muted-foreground" />
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </TooltipTrigger>
      {tooltip && <TooltipContent>{tooltip}</TooltipContent>}
    </Tooltip>
  );
}

/* ============================================
   COMPONENTE: Card de Equipe Expandível
   ============================================ */
function TeamCard({ 
  team, 
  users,
  isExpanded,
  onToggle,
  onAddMember,
  onRemoveMember,
  onViewDecisions
}: { 
  team: any; 
  users: any[];
  isExpanded: boolean;
  onToggle: (open: boolean) => void;
  onAddMember: () => void;
  onRemoveMember: (teamId: string, userId: string, userName: string) => void;
  onViewDecisions: () => void;
}) {
  const leader = users.find((u: any) => u.id === team.leaderId);
  const memberCount = team.memberIds?.length || 0;
  
  const { data: teamMembers = [], isLoading: membersLoading } = useQuery<TeamMember[]>({
    queryKey: ["/api/teams", team.id, "members"],
    queryFn: async () => {
      const res = await fetch(`/api/teams/${team.id}/members`);
      if (!res.ok) throw new Error("Erro ao buscar membros");
      return res.json();
    },
    enabled: isExpanded,
  });
  
  return (
    <Collapsible open={isExpanded} onOpenChange={onToggle}>
      <div className="p-4 border-2 border-slate-200 dark:border-slate-800 rounded-lg hover-elevate transition-all">
        <div className="flex items-center justify-between">
          <CollapsibleTrigger className="flex items-center gap-3 flex-1 text-left">
            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#6d28d9] to-[#1447e6] flex items-center justify-center shadow-md flex-shrink-0">
              <Users className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-base truncate">{team.name}</p>
              <p className="text-xs text-muted-foreground">
                {isExpanded ? "Clique para ocultar" : "Clique para expandir"}
              </p>
            </div>
            {isExpanded ? <ChevronUp className="h-5 w-5 flex-shrink-0" /> : <ChevronDown className="h-5 w-5 flex-shrink-0" />}
          </CollapsibleTrigger>
          <div className="flex items-center gap-1">
            <TeamIdentityEditor team={team} />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={onViewDecisions}
                  data-testid={`button-view-decisions-${team.id}`}
                  aria-label="Ver decisões"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Ver decisões da equipe</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={onAddMember}
                  data-testid={`button-add-member-${team.id}`}
                  aria-label="Adicionar membro"
                >
                  <UserPlus className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Adicionar membro à equipe</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 mt-3">
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-[#1aa15c]" />
            <p className="text-sm font-medium">R$ {team.budget.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1447e6]" />
            <p className="text-sm font-medium">{memberCount} {memberCount === 1 ? 'membro' : 'membros'}</p>
          </div>
          {leader && (
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#ffcc00]" />
              <Badge variant="default" className="text-xs">{leader.name}</Badge>
            </div>
          )}
          {!team.leaderId && memberCount > 0 && (
            <Badge variant="outline" className="text-xs" data-testid={`badge-no-leader-${team.id}`}>Sem líder escolhido</Badge>
          )}
        </div>
        <CollapsibleContent className="mt-4">
          {membersLoading ? (
            <p className="text-sm text-muted-foreground text-center py-4">Carregando membros...</p>
          ) : teamMembers.length === 0 ? (
            <div className="text-center py-6 bg-slate-50 dark:bg-slate-900/50 rounded-lg border-2 border-dashed">
              <Users className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">Nenhum membro ainda</p>
            </div>
          ) : (
            <div className="space-y-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg p-3 border-2">
              {teamMembers.map((member) => (
                <div key={member.id} className="flex items-center justify-between p-3 bg-white dark:bg-slate-950 rounded-lg border hover-elevate transition-all">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#7c3aed] to-[#1447e6] flex items-center justify-center shadow flex-shrink-0">
                      <span className="text-sm font-bold text-white">{member.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{member.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Badge 
                      variant={member.status === "approved" ? "secondary" : member.status === "pending" ? "outline" : "destructive"}
                      className="text-xs"
                    >
                      {member.status === "approved" ? "Aprovado" : member.status === "pending" ? "Pendente" : "Rejeitado"}
                    </Badge>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onRemoveMember(team.id, member.id, member.name)}
                          data-testid={`button-remove-member-${member.id}`}
                          aria-label="Remover membro"
                        >
                          <UserMinus className="h-4 w-4 text-destructive" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Remover membro da equipe</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

/* ============================================
   COMPONENTE: Visualizador de Decisões da Equipe
   ============================================ */
function TeamDecisionsViewer({ 
  teamId, 
  teamName, 
  classId,
  rounds,
  onClose 
}: { 
  teamId: string; 
  teamName: string; 
  classId: string;
  rounds: Round[];
  onClose: () => void;
}) {
  const [selectedRoundId, setSelectedRoundId] = useState<string>("");
  
  const availableRounds = rounds.filter(r => r.status === "active" || r.status === "completed");
  
  useEffect(() => {
    if (availableRounds.length > 0 && !selectedRoundId) {
      const activeRound = availableRounds.find(r => r.status === "active");
      setSelectedRoundId(activeRound?.id || availableRounds[0]?.id || "");
    }
  }, [availableRounds, selectedRoundId]);
  
  const selectedRound = rounds.find(r => r.id === selectedRoundId);

  const { data: teamProducts = [], isLoading: loadingProducts } = useQuery<any[]>({
    queryKey: ["/api/team-products", teamId, selectedRoundId],
    queryFn: async () => {
      const res = await fetch(`/api/team-products/${teamId}/${selectedRoundId}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedRoundId,
  });

  const { data: marketingMixes = [], isLoading: loadingMixes } = useQuery<any[]>({
    queryKey: ["/api/marketing-mix/team", teamId, "round", selectedRoundId, "products"],
    queryFn: async () => {
      const res = await fetch(`/api/marketing-mix/team/${teamId}/round/${selectedRoundId}/products`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedRoundId,
  });

  const { data: strategies, isLoading: loadingStrategies } = useQuery<any>({
    queryKey: ["/api/professor/strategy/team", teamId, "round", selectedRoundId],
    queryFn: async () => {
      const res = await fetch(`/api/professor/strategy/team/${teamId}/round/${selectedRoundId}`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!selectedRoundId,
  });

  const isLoading = loadingProducts || loadingMixes || loadingStrategies;

  const formatCurrency = (value: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto" data-testid="dialog-team-decisions">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5" />
            Decisões de {teamName}
          </DialogTitle>
          <DialogDescription>
            Visualize as decisões de marketing tomadas pela equipe
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Label>Rodada:</Label>
            <Select value={selectedRoundId} onValueChange={setSelectedRoundId}>
              <SelectTrigger className="w-48" data-testid="select-round-decisions">
                <SelectValue placeholder="Selecione a rodada" />
              </SelectTrigger>
              <SelectContent>
                {availableRounds.map((round) => (
                  <SelectItem key={round.id} value={round.id}>
                    Rodada {round.roundNumber} {round.status === "active" ? "(Ativa)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedRound && (
              <Badge variant={selectedRound.status === "active" ? "default" : "secondary"}>
                {selectedRound.status === "active" ? "Em andamento" : "Concluída"}
              </Badge>
            )}
          </div>

          {isLoading ? (
            <div className="text-center py-8">
              <Activity className="h-8 w-8 mx-auto animate-spin text-muted-foreground" />
              <p className="text-muted-foreground mt-2">Carregando decisões...</p>
            </div>
          ) : !selectedRoundId ? (
            <div className="text-center py-8 border-2 border-dashed rounded-lg">
              <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
              <p className="text-muted-foreground">Selecione uma rodada para visualizar</p>
            </div>
          ) : (
            <Tabs defaultValue="products" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="products" data-testid="tab-products-decisions">
                  <Layers className="h-4 w-4 mr-2" />
                  Produtos ({teamProducts.length})
                </TabsTrigger>
                <TabsTrigger value="mix" data-testid="tab-mix-decisions">
                  <PieChart className="h-4 w-4 mr-2" />
                  Marketing Mix ({marketingMixes.length})
                </TabsTrigger>
                <TabsTrigger value="strategy" data-testid="tab-strategy-decisions">
                  <Target className="h-4 w-4 mr-2" />
                  Estratégias
                </TabsTrigger>
              </TabsList>

              <TabsContent value="products" className="mt-4 space-y-4">
                {teamProducts.length === 0 ? (
                  <div className="text-center py-8 border-2 border-dashed rounded-lg">
                    <Layers className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">Nenhum produto configurado nesta rodada</p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {teamProducts.map((product: any) => (
                      <Card key={product.id} data-testid={`card-product-${product.productNumber}`}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Badge variant="outline">P{product.productNumber}</Badge>
                            {product.productName || `Produto ${product.productNumber}`}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                          {product.productDescription && (
                            <p className="text-muted-foreground">{product.productDescription}</p>
                          )}
                          {product.targetAudience && (
                            <div>
                              <span className="font-medium">Público-alvo:</span>{" "}
                              <span className="text-muted-foreground">{product.targetAudience}</span>
                            </div>
                          )}
                          {product.ageRange && (
                            <div>
                              <span className="font-medium">Faixa etária:</span>{" "}
                              <span className="text-muted-foreground">{product.ageRange}</span>
                            </div>
                          )}
                          {product.incomeLevel && (
                            <div>
                              <span className="font-medium">Renda:</span>{" "}
                              <span className="text-muted-foreground">{product.incomeLevel}</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="mix" className="mt-4 space-y-4">
                {marketingMixes.length === 0 ? (
                  <div className="text-center py-8 border-2 border-dashed rounded-lg">
                    <PieChart className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">Nenhum marketing mix enviado nesta rodada</p>
                  </div>
                ) : (
                  <Accordion type="single" collapsible className="w-full">
                    {marketingMixes.map((mix: any, index: number) => (
                      <AccordionItem key={mix.id || index} value={`mix-${index}`} data-testid={`accordion-mix-${index}`}>
                        <AccordionTrigger>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">P{mix.productNumber || index + 1}</Badge>
                            <span>{mix.productName || `Produto ${mix.productNumber || index + 1}`}</span>
                            {mix.isSubmitted && (
                              <Badge variant="secondary" className="ml-2">Enviado</Badge>
                            )}
                          </div>
                        </AccordionTrigger>
                        <AccordionContent>
                          <div className="grid gap-4 sm:grid-cols-2 p-4 bg-muted/50 rounded-lg">
                            <div>
                              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                                <Target className="h-4 w-4" /> Produto
                              </h4>
                              <div className="space-y-1 text-sm text-muted-foreground">
                                <p><span className="font-medium">Qualidade:</span> <span className="capitalize">{mix.productQuality || "-"}</span></p>
                                <p><span className="font-medium">Características:</span> <span className="capitalize">{mix.productFeatures || "-"}</span></p>
                                <p><span className="font-medium">Posicionamento:</span> <span className="capitalize">{mix.brandPositioning || "-"}</span></p>
                              </div>
                            </div>
                            <div>
                              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                                <DollarSign className="h-4 w-4" /> Preço
                              </h4>
                              <div className="space-y-1 text-sm text-muted-foreground">
                                <p><span className="font-medium">Estratégia:</span> <span className="capitalize">{mix.priceStrategy || "-"}</span></p>
                                <p><span className="font-medium">Valor:</span> {mix.priceValue ? formatCurrency(mix.priceValue) : "-"}</p>
                              </div>
                            </div>
                            <div>
                              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                                <Building2 className="h-4 w-4" /> Praça
                              </h4>
                              <div className="space-y-1 text-sm text-muted-foreground">
                                <p><span className="font-medium">Canais:</span> {Array.isArray(mix.distributionChannels) ? mix.distributionChannels.join(", ") : mix.distributionChannels || "-"}</p>
                                <p><span className="font-medium">Cobertura:</span> <span className="capitalize">{mix.distributionCoverage || "-"}</span></p>
                              </div>
                            </div>
                            <div>
                              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                                <Sparkles className="h-4 w-4" /> Promoção
                              </h4>
                              <div className="space-y-1 text-sm text-muted-foreground">
                                <p><span className="font-medium">Mix:</span> {Array.isArray(mix.promotionMix) ? mix.promotionMix.join(", ") : mix.promotionMix || "-"}</p>
                                <p><span className="font-medium">Intensidade:</span> <span className="capitalize">{mix.promotionIntensity || "-"}</span></p>
                                <p><span className="font-medium">Custo estimado:</span> {mix.estimatedCost ? formatCurrency(mix.estimatedCost) : "-"}</p>
                              </div>
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                )}
              </TabsContent>

              <TabsContent value="strategy" className="mt-4 space-y-4">
                {!strategies?.swot && !strategies?.porter && !strategies?.bcg?.length && !strategies?.pestel ? (
                  <div className="text-center py-8 border-2 border-dashed rounded-lg">
                    <Target className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">Nenhuma análise estratégica realizada nesta rodada</p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {strategies?.swot && (
                      <Card data-testid="card-swot">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#1aa15c]" />
                            SWOT
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs space-y-2">
                          <div><span className="font-medium">Forças:</span> {Array.isArray(strategies.swot.strengths) ? strategies.swot.strengths.slice(0, 2).join("; ") : strategies.swot.strengths?.substring?.(0, 100) || "-"}</div>
                          <div><span className="font-medium">Fraquezas:</span> {Array.isArray(strategies.swot.weaknesses) ? strategies.swot.weaknesses.slice(0, 2).join("; ") : strategies.swot.weaknesses?.substring?.(0, 100) || "-"}</div>
                          <div><span className="font-medium">Oportunidades:</span> {Array.isArray(strategies.swot.opportunities) ? strategies.swot.opportunities.slice(0, 2).join("; ") : strategies.swot.opportunities?.substring?.(0, 100) || "-"}</div>
                          <div><span className="font-medium">Ameaças:</span> {Array.isArray(strategies.swot.threats) ? strategies.swot.threats.slice(0, 2).join("; ") : strategies.swot.threats?.substring?.(0, 100) || "-"}</div>
                        </CardContent>
                      </Card>
                    )}
                    {strategies?.porter && (
                      <Card data-testid="card-porter">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#1447e6]" />
                            Porter's 5 Forças
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs space-y-2">
                          <div><span className="font-medium">Rivalidade:</span> {strategies.porter.competitiveRivalry}/10</div>
                          <div><span className="font-medium">Novos entrantes:</span> {strategies.porter.threatOfNewEntry}/10</div>
                          <div><span className="font-medium">Substitutos:</span> {strategies.porter.threatOfSubstitutes}/10</div>
                          <div><span className="font-medium">Fornecedores:</span> {strategies.porter.supplierPower}/10</div>
                          <div><span className="font-medium">Compradores:</span> {strategies.porter.buyerPower}/10</div>
                        </CardContent>
                      </Card>
                    )}
                    {strategies?.bcg && strategies.bcg.length > 0 && (
                      <Card data-testid="card-bcg">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#6d28d9]" />
                            BCG Matrix ({strategies.bcg.length} produtos)
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs space-y-2">
                          {strategies.bcg.slice(0, 2).map((bcg: any, i: number) => (
                            <div key={i}>
                              <span className="font-medium">P{bcg.productNumber}:</span> {bcg.quadrant} - {bcg.justification?.substring(0, 60)}...
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    )}
                    {strategies?.pestel && (
                      <Card data-testid="card-pestel">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#ff8c1a]" />
                            PESTEL
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs space-y-2">
                          <div><span className="font-medium">Político:</span> {Array.isArray(strategies.pestel.political) ? strategies.pestel.political.slice(0, 2).join("; ") : strategies.pestel.political || "-"}</div>
                          <div><span className="font-medium">Econômico:</span> {Array.isArray(strategies.pestel.economic) ? strategies.pestel.economic.slice(0, 2).join("; ") : strategies.pestel.economic || "-"}</div>
                          <div><span className="font-medium">Social:</span> {Array.isArray(strategies.pestel.social) ? strategies.pestel.social.slice(0, 2).join("; ") : strategies.pestel.social || "-"}</div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} data-testid="button-close-decisions">
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ============================================
   COMPONENTE: Botão de Feedback com IA
   ============================================ */
function FeedbackButton({ 
  teamId, 
  teamName,
  roundId,
  hasFeedback,
  isLoadingFeedbacks,
  isFetchingFeedbacks
}: { 
  teamId: string; 
  teamName: string;
  roundId: string;
  hasFeedback: boolean;
  isLoadingFeedbacks: boolean;
  isFetchingFeedbacks: boolean;
}) {
  const { toast } = useToast();

  const generateFeedbackMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/feedback/generate/${teamId}/${roundId}`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/feedback", teamId] });
      queryClient.invalidateQueries({ queryKey: ["/api/feedbacks/teams"] });
      toast({
        title: "Feedback gerado com sucesso!",
        description: `O sistema analisou as decisões de ${teamName} e gerou o feedback educacional.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao gerar feedback",
        description: error.message || "Não foi possível gerar o feedback inteligente",
        variant: "destructive",
      });
    },
  });

  if (isLoadingFeedbacks || isFetchingFeedbacks) {
    return (
      <Button variant="ghost" size="sm" disabled data-testid={`button-feedback-loading-${teamId}`}>
        <Activity className="h-4 w-4 mr-1 animate-spin" />
        ...
      </Button>
    );
  }

  if (hasFeedback) {
    return (
      <div className="flex items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="sm" disabled data-testid={`button-feedback-generated-${teamId}`}>
              <CheckCircle2 className="h-4 w-4 text-[#1aa15c] mr-1" />
              Gerado
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Feedback já foi gerado para esta rodada</p>
          </TooltipContent>
        </Tooltip>
        
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              onClick={() => generateFeedbackMutation.mutate()}
              disabled={generateFeedbackMutation.isPending}
              data-testid={`button-regenerate-feedback-${teamId}`}
            >
              {generateFeedbackMutation.isPending ? (
                <Activity className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Regenerar feedback</p>
          </TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => generateFeedbackMutation.mutate()}
      disabled={generateFeedbackMutation.isPending}
      data-testid={`button-generate-feedback-${teamId}`}
    >
      {generateFeedbackMutation.isPending ? (
        <>
          <Activity className="h-4 w-4 mr-1 animate-spin" />
          Gerando...
        </>
      ) : (
        <>
          <Sparkles className="h-4 w-4 mr-1" />
          Gerar IA
        </>
      )}
    </Button>
  );
}

/* ============================================
   COMPONENTE: Botão de Feedback em Lote (Todas as Equipes)
   Reaproveita a mesma rota de geração usada pelo botão
   individual (FeedbackButton) acima — nenhuma lógica de
   cálculo ou rota nova no servidor. Gera sempre de novo
   (substitui feedback já existente), uma equipe por vez.
   ============================================ */
function BulkFeedbackButton({
  teams,
  roundId,
}: {
  teams: { teamId: string; teamName: string }[];
  roundId: string;
}) {
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const handleGenerateAll = async () => {
    if (teams.length === 0 || isGenerating) return;
    setIsGenerating(true);
    setProgress({ done: 0, total: teams.length });

    const failures: string[] = [];

    for (const team of teams) {
      try {
        const res = await apiRequest("POST", `/api/feedback/generate/${team.teamId}/${roundId}`, {});
        await res.json();
      } catch (error: any) {
        failures.push(team.teamName);
      } finally {
        setProgress((prev) => ({ ...prev, done: prev.done + 1 }));
      }
    }

    queryClient.invalidateQueries({ queryKey: ["/api/feedback"] });
    queryClient.invalidateQueries({ queryKey: ["/api/feedbacks/teams"] });

    setIsGenerating(false);

    if (failures.length === 0) {
      toast({
        title: "Feedback gerado para todas as equipes!",
        description: `${teams.length} equipe(s) processada(s) com sucesso.`,
      });
    } else {
      toast({
        title: "Concluído com algumas falhas",
        description: `Não foi possível gerar para: ${failures.join(", ")}. As demais equipes foram geradas normalmente.`,
        variant: "destructive",
      });
    }
  };

  return (
    <Button
      variant="default"
      size="sm"
      onClick={handleGenerateAll}
      disabled={isGenerating || teams.length === 0}
      data-testid="button-generate-feedback-all"
    >
      {isGenerating ? (
        <>
          <Activity className="h-4 w-4 mr-1 animate-spin" />
          Gerando {progress.done}/{progress.total}...
        </>
      ) : (
        <>
          <Sparkles className="h-4 w-4 mr-1" />
          Gerar Feedback para Todas
        </>
      )}
    </Button>
  );
}

/* ============================================
   COMPONENTE: Gerenciador de Eventos de Mercado
   ============================================ */
function MarketEventsManager({ classId, rounds }: { classId: string; rounds: Round[] }) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isAIDialogOpen, setIsAIDialogOpen] = useState(false);
  const [aiEventQuantity, setAiEventQuantity] = useState(3);
  const { toast } = useToast();

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      type: "",
      title: "",
      description: "",
      impact: "",
      severity: "medio",
      sentiment: "neutro",
      roundId: "",
      classId,
      active: true,
    },
  });

  const { data: events = [] } = useQuery<any[]>({
    queryKey: ["/api/events/class", classId],
    queryFn: async () => {
      const res = await fetch(`/api/events/class/${classId}`);
      if (!res.ok) throw new Error("Erro ao buscar eventos");
      return res.json();
    },
  });

  const createEventMutation = useMutation({
    mutationFn: async (data: EventFormValues) => {
      const res = await apiRequest("POST", "/api/market-events", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events/class", classId] });
      toast({ title: "Evento criado!", description: "O evento de mercado foi criado com sucesso." });
      form.reset();
      setIsDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao criar evento", description: error.message || "Não foi possível criar o evento", variant: "destructive" });
    },
  });

  const toggleEventMutation = useMutation({
    mutationFn: async ({ eventId, active }: { eventId: string; active: boolean }) => {
      const res = await apiRequest("PATCH", `/api/market-events/${eventId}`, { active });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events/class", classId] });
      toast({ title: "Evento atualizado!", description: "O status do evento foi alterado." });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao atualizar evento", description: error.message, variant: "destructive" });
    },
  });

  const generateAIEventsMutation = useMutation({
    mutationFn: async (quantity: number) => {
      const res = await apiRequest("POST", "/api/ai/generate-events", { classId, quantity });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/events/class", classId] });
      toast({ title: "Eventos gerados com sucesso!", description: `${data.count || aiEventQuantity} eventos foram gerados pela IA.` });
      setIsAIDialogOpen(false);
      setAiEventQuantity(3);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao gerar eventos", description: error.message, variant: "destructive" });
    },
  });

  // Item 6 (auditoria de 2026-09): a geração automática de eventos de
  // mercado (auto_event_config) já existia inteira no backend — rota de
  // leitura, rota de gravação, e o próprio gerador (eventGenerator.ts) que
  // roda a cada fechamento de rodada quando "enabled" está true — mas não
  // havia NENHUMA tela para o professor ligar/desligar. Só era possível
  // ativar chamando a API diretamente. Adicionado aqui um controle mínimo de
  // ativar/desativar; os demais campos (frequência, pesos por tipo de
  // evento) continuam com os valores padrão do banco — a critério de uma
  // tela de configuração mais completa no futuro, se o professor sentir
  // falta.
  const { data: autoEventConfig, isLoading: isAutoEventConfigLoading } = useQuery<{ enabled: boolean }>({
    queryKey: ["/api/auto-events/config", classId],
    queryFn: async () => {
      const res = await fetch(`/api/auto-events/config/${classId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Erro ao buscar configuração de eventos automáticos");
      return res.json();
    },
  });

  const toggleAutoEventsMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const res = await apiRequest("POST", "/api/auto-events/config", { classId, enabled });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["/api/auto-events/config", classId], data);
      toast({
        title: data.enabled ? "Geração automática ativada" : "Geração automática desativada",
        description: data.enabled
          ? "A IA vai gerar eventos de mercado automaticamente na abertura de cada rodada."
          : "Nenhum evento será gerado automaticamente — só os criados manualmente ou via IA aqui.",
      });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao atualizar configuração", description: error.message, variant: "destructive" });
    },
  });

  const activeRounds = rounds.filter(r => r.status !== "locked");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Eventos de Mercado
          </h3>
          <p className="text-sm text-muted-foreground">Crie eventos para simular mudanças no ambiente de negócios</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setIsAIDialogOpen(true)} disabled={activeRounds.length === 0} data-testid="button-generate-ai-events">
            <Sparkles className="h-4 w-4 mr-2" />
            Gerar com IA
          </Button>
          <Button onClick={() => setIsDialogOpen(true)} disabled={activeRounds.length === 0} variant="outline" data-testid="button-create-event">
            <Plus className="h-4 w-4 mr-2" />
            Criar Manual
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border">
        <div>
          <p className="text-sm font-medium">Geração automática de eventos</p>
          <p className="text-xs text-muted-foreground">Quando ativada, a IA gera de 2 a 4 eventos de mercado (quantidade sorteada) sempre que uma rodada é aberta, se ela ainda não tiver eventos. Você continua podendo criar, gerar ou desativar eventos aqui.</p>
        </div>
        <Switch
          checked={autoEventConfig?.enabled ?? false}
          onCheckedChange={(enabled) => toggleAutoEventsMutation.mutate(enabled)}
          disabled={isAutoEventConfigLoading || toggleAutoEventsMutation.isPending}
          data-testid="switch-auto-events-enabled"
        />
      </div>

      {events.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed rounded-lg">
          <Zap className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
          <p className="text-muted-foreground">Nenhum evento criado ainda</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {events.map((event: any) => {
            const round = rounds.find(r => r.id === event.roundId);
            return (
              <div key={event.id} className="border rounded-lg p-4" data-testid={`event-card-${event.id}`}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <h4 className="font-semibold text-sm">{event.title}</h4>
                      <Badge variant={event.severity === "critico" ? "destructive" : event.severity === "alto" ? "default" : "secondary"} className="text-xs">
                        {event.severity}
                      </Badge>
                      <Badge
                        className={`text-xs ${
                          event.sentiment === "positivo"
                            ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300 hover:bg-green-100"
                            : event.sentiment === "negativo"
                              ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 hover:bg-red-100"
                              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 hover:bg-gray-100"
                        }`}
                      >
                        {event.sentiment === "positivo" ? "Positivo" : event.sentiment === "negativo" ? "Negativo" : "Neutro"}
                      </Badge>
                      <Badge variant="outline" className="text-xs">R{round?.roundNumber}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">{materiaDoEvento(event.description, "").paragrafos.join(" ")}</p>
                  </div>
                  <Switch
                    checked={event.active}
                    onCheckedChange={(active) => toggleEventMutation.mutate({ eventId: event.id, active })}
                    disabled={toggleEventMutation.isPending}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialog para gerar eventos com IA */}
      <Dialog open={isAIDialogOpen} onOpenChange={setIsAIDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Gerar Eventos com IA
            </DialogTitle>
            <DialogDescription>A IA irá gerar eventos contextualizados para sua turma</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Quantidade de Eventos</Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={aiEventQuantity}
                onChange={(e) => setAiEventQuantity(parseInt(e.target.value) || 1)}
                data-testid="input-ai-event-quantity"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAIDialogOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => generateAIEventsMutation.mutate(Math.max(1, Math.min(10, aiEventQuantity)))}
              disabled={generateAIEventsMutation.isPending}
              data-testid="button-submit-ai-generation"
            >
              {generateAIEventsMutation.isPending ? "Gerando..." : `Gerar ${aiEventQuantity} Evento${aiEventQuantity !== 1 ? "s" : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para criar evento manual */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Criar Evento Manualmente</DialogTitle>
            <DialogDescription>Crie um evento personalizado que afetará o mercado</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((data) => createEventMutation.mutate(data))} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="roundId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rodada</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {activeRounds.map((r) => (
                            <SelectItem key={r.id} value={r.id}>Rodada {r.roundNumber}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {/* Mesmos valores salvos pelo gerador de eventos por IA
                              (server/services/eventGenerator.ts), para que o card
                              exibido ao aluno (market-event-card.tsx) reconheça o
                              tipo e mostre o rótulo traduzido corretamente. */}
                          <SelectItem value="economico">Econômico</SelectItem>
                          <SelectItem value="tecnologico">Tecnológico</SelectItem>
                          <SelectItem value="social">Social</SelectItem>
                          <SelectItem value="competitivo">Competitivo</SelectItem>
                          <SelectItem value="regulatorio">Regulatório</SelectItem>
                          <SelectItem value="ambiental">Ambiental</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Título</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: Aumento da Taxa de Juros" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Descreva o evento..." rows={3} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="impact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Impacto</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Ex: Redução do consumo" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="severity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Severidade</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="baixo">Baixa</SelectItem>
                          <SelectItem value="medio">Média</SelectItem>
                          <SelectItem value="alto">Alta</SelectItem>
                          <SelectItem value="critico">Crítica</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="sentiment"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Efeito no mercado</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="Selecione o efeito" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="positivo">Positivo (favorece as equipes)</SelectItem>
                        <SelectItem value="negativo">Negativo (prejudica as equipes)</SelectItem>
                        <SelectItem value="neutro">Neutro (sem efeito no cálculo)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Define se este evento aumenta, reduz ou não altera o resultado calculado das equipes.</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { form.reset(); setIsDialogOpen(false); }}>Cancelar</Button>
                <Button type="submit" disabled={createEventMutation.isPending}>
                  {createEventMutation.isPending ? "Criando..." : "Criar Evento"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================================
   COMPONENTE: Visão Geral do Marketing Mix
   ============================================ */
function MarketingMixOverview({ classId }: { classId: string }) {
  const { data: mixesData = [] } = useQuery<any[]>({
    queryKey: ["/api/classes", classId, "marketing-mixes"],
    queryFn: async () => {
      const res = await fetch(`/api/classes/${classId}/marketing-mixes`);
      if (!res.ok) throw new Error("Erro ao buscar decisões");
      return res.json();
    },
  });

  const groupedByRound = mixesData.reduce((acc: Record<number, any[]>, mix) => {
    const roundNum = mix.roundNumber || 0;
    if (!acc[roundNum]) acc[roundNum] = [];
    acc[roundNum].push(mix);
    return acc;
  }, {});

  const roundNumbers = Object.keys(groupedByRound).map(Number).sort((a, b) => b - a);

  if (mixesData.length === 0) {
    return (
      <div className="text-center py-8 border-2 border-dashed rounded-lg">
        <Eye className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
        <p className="text-muted-foreground">Nenhuma decisão de marketing mix enviada ainda</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="font-semibold flex items-center gap-2">
        <Eye className="h-5 w-5" />
        Decisões de Marketing Mix
      </h3>
      <Tabs defaultValue={`round-${roundNumbers[0]}`}>
        <TabsList className="flex-wrap h-auto gap-1">
          {roundNumbers.map((num) => (
            <TabsTrigger key={num} value={`round-${num}`} className="text-xs">Rodada {num}</TabsTrigger>
          ))}
        </TabsList>
        {roundNumbers.map((roundNum) => (
          <TabsContent key={roundNum} value={`round-${roundNum}`} className="mt-4">
            <div className="border rounded-lg overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipe</TableHead>
                    <TableHead>Qualidade</TableHead>
                    <TableHead>Características</TableHead>
                    <TableHead>Posicionamento</TableHead>
                    <TableHead>Estratégia Preço</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Canais</TableHead>
                    <TableHead>Promoção</TableHead>
                    <TableHead>Enviado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupedByRound[roundNum]?.map((mix: any) => (
                    <TableRow key={mix.id}>
                      <TableCell className="font-medium">{mix.teamName}</TableCell>
                      <TableCell className="capitalize">{mix.productQuality}</TableCell>
                      <TableCell className="capitalize">{mix.productFeatures}</TableCell>
                      <TableCell className="capitalize">{mix.brandPositioning}</TableCell>
                      <TableCell className="capitalize">{mix.priceStrategy}</TableCell>
                      <TableCell>R$ {Number(mix.priceValue).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell>
                        <div className="text-xs">{mix.distributionChannels?.join(", ")}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs">{mix.promotionMix?.join(", ")}</div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {mix.submittedAt ? new Date(mix.submittedAt).toLocaleString("pt-BR") : "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

/* ============================================
   COMPONENTE: Timeline de Rodadas
   ============================================ */
function RoundsTimeline({ 
  rounds, 
  activeRound, 
  currentClass,
  onStartRound, 
  onEndRound,
  onScheduleRound,
  onAddRound,
  onRemoveRound,
  onUpdateMaxRounds,
  onToggleLastRound,
  lastRoundPending,
  startRoundPending,
  endRoundPending,
  addRoundPending,
  removeRoundPending,
  updateMaxRoundsPending
}: { 
  rounds: Round[];
  activeRound: Round | undefined;
  currentClass: Class;
  onStartRound: () => void;
  onEndRound: (roundId: string) => void;
  onScheduleRound: (round: Round) => void;
  onAddRound: () => void;
  onRemoveRound: (roundNumber: number) => void;
  onUpdateMaxRounds: (maxRounds: number) => void;
  onToggleLastRound: (round: Round) => void;
  lastRoundPending: boolean;
  startRoundPending: boolean;
  endRoundPending: boolean;
  addRoundPending: boolean;
  removeRoundPending: boolean;
  updateMaxRoundsPending: boolean;
}) {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active": return <CircleDot className="h-5 w-5 text-[#1aa15c]" />;
      case "completed": return <CircleCheck className="h-5 w-5 text-[#1447e6]" />;
      default: return <CirclePause className="h-5 w-5 text-muted-foreground" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-[#e6f7ee] dark:bg-green-900/30 border-[#1aa15c]/40 dark:border-green-700";
      case "completed": return "bg-[#eef2ff] dark:bg-blue-900/20 border-[#1447e6]/30 dark:border-blue-800";
      default: return "bg-muted/30 border-muted";
    }
  };

  // Find the last round (highest roundNumber)
  const sortedRounds = [...rounds].sort((a, b) => a.roundNumber - b.roundNumber);
  const lastRound = sortedRounds[sortedRounds.length - 1];
  const isLastRoundEligible = !!lastRound && lastRound.status === "locked" && lastRound.roundNumber > currentClass.currentRound;

  // Inconsistência de auditoria (2026-09), item 7: o botão "Remover Última" só
  // checava status "locked" e o número da rodada — a mesma checagem que o
  // servidor faz em DELETE /api/classes/:classId/rounds/:roundNumber antes de
  // criar a rodada. Mas o servidor também recusa a remoção quando a rodada tem
  // dados associados (getRoundDependencies — ex.: análises estratégicas
  // pré-geradas pela IA para uma rodada de assistência automática que nunca
  // chegou a ser ativada). Sem essa checagem no frontend, o botão aparecia
  // habilitado e o professor só descobria o problema depois de clicar, com um
  // erro genérico. Agora o frontend consulta o mesmo endpoint de dependências
  // que o servidor usa, e mostra o motivo real antes do clique.
  const dependenciesQuery = useQuery<{ hasDependencies: boolean; details?: string[] }>({
    queryKey: ["/api/rounds", lastRound?.id, "dependencies"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/rounds/${lastRound!.id}/dependencies`);
      return res.json();
    },
    enabled: isLastRoundEligible,
  });

  const hasBlockingDependencies = isLastRoundEligible && dependenciesQuery.data?.hasDependencies === true;
  const canRemoveRound = isLastRoundEligible && dependenciesQuery.data?.hasDependencies === false;

  const [editMaxRounds, setEditMaxRounds] = useState(currentClass.maxRounds);
  const anoEncerrado = anoLetivoEncerrado(rounds);

  // Rodada de teste (out/2026): "Iniciar o jogo" aparece enquanto houver
  // rodada de teste e nenhuma rodada de verdade tiver sido aberta.
  const { toast } = useToast();
  const [confirmarInicioJogo, setConfirmarInicioJogo] = useState(false);
  const temRodadaTeste = rounds.some((r) => r.isPractice);
  const jogoJaComecou = rounds.some((r) => !r.isPractice && r.status !== "locked");
  const podeIniciarJogo = temRodadaTeste && !jogoJaComecou;
  const iniciarJogoMutation = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/classes/${currentClass.id}/iniciar-jogo`)).json(),
    onSuccess: (r: { rodadasApagadas: number; equipesRestauradas: number }) => {
      // Out/2026 (Grupo E): atualiza toda a tela (resultados, notas, eventos e
      // relatórios da rodada de teste deixam de existir).
      queryClient.invalidateQueries();
      setConfirmarInicioJogo(false);
      toast({ title: "Jogo iniciado!", description: `${r.rodadasApagadas} rodada(s) de teste apagada(s) e verba inicial devolvida a ${r.equipesRestauradas} equipe(s). A próxima rodada é a Rodada 1.` });
    },
    onError: (error: any) => toast({ title: "Não foi possível iniciar o jogo", description: error.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Rodadas da Turma</h3>
          <p className="text-sm text-muted-foreground">
            {currentClass.currentRound} de {rounds.length} rodadas criadas
          </p>
        </div>
        {anoEncerrado && !activeRound ? (
          <Badge variant="outline" data-testid="badge-ano-letivo-encerrado">Ano letivo encerrado</Badge>
        ) : !activeRound && currentClass.currentRound < currentClass.maxRounds ? (
          <Button onClick={onStartRound} disabled={startRoundPending} data-testid="button-start-round">
            <Play className="h-4 w-4 mr-2" />
            Iniciar Próxima Rodada
          </Button>
        ) : activeRound ? (
          <Button variant="destructive" onClick={() => onEndRound(activeRound.id)} disabled={endRoundPending} data-testid="button-end-round">
            <Pause className="h-4 w-4 mr-2" />
            Encerrar Rodada
          </Button>
        ) : (
          <Badge variant="outline">Rodadas concluídas</Badge>
        )}
      </div>

      {podeIniciarJogo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1447e6]/40 bg-[#eef2ff] p-4 dark:bg-blue-900/20" data-testid="painel-iniciar-jogo">
          <div className="text-sm">
            <p className="font-semibold">Demonstração do jogo em uso</p>
            <p className="text-muted-foreground">Quando a turma estiver pronta, clique em "Iniciar o jogo": tudo o que a demonstração do jogo gerou é apagado, as equipes recebem de volta a verba inicial e a próxima rodada passa a ser a Rodada 1.</p>
          </div>
          <Button onClick={() => setConfirmarInicioJogo(true)} disabled={!!activeRound || iniciarJogoMutation.isPending} data-testid="button-iniciar-jogo">
            <Play className="h-4 w-4 mr-2" />
            Iniciar o jogo
          </Button>
          {activeRound && <p className="w-full text-xs text-muted-foreground">Encerre a rodada aberta antes de iniciar o jogo.</p>}
        </div>
      )}

      <AlertDialog open={confirmarInicioJogo} onOpenChange={setConfirmarInicioJogo}>
        <AlertDialogContent data-testid="dialog-iniciar-jogo">
          <AlertDialogHeader>
            <AlertDialogTitle>Iniciar o jogo?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Isto <strong>apaga definitivamente</strong> tudo o que as rodadas de teste geraram: decisões, resultados, eventos, boletins, análises e feedbacks, além das próprias rodadas de teste.</p>
                <p>Ficam como estão: alunos, equipes, produtos, configuração de mercado e as rodadas futuras já criadas (renumeradas a partir da Rodada 1). Cada equipe recebe de volta a verba inicial.</p>
                <p>Não é possível desfazer.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-iniciar-jogo">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); iniciarJogoMutation.mutate(); }} disabled={iniciarJogoMutation.isPending} data-testid="button-confirm-iniciar-jogo">
              {iniciarJogoMutation.isPending ? "Iniciando..." : "Apagar teste e iniciar o jogo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Configurar número total de rodadas */}
      <div className="flex flex-wrap items-center gap-3 p-4 bg-[#eef2ff] dark:bg-blue-900/20 rounded-lg border border-[#1447e6]/30 dark:border-blue-800">
        <div className="flex items-center gap-2">
          <Label htmlFor="maxRounds" className="text-sm font-medium">Total de Rodadas:</Label>
          <Input
            id="maxRounds"
            type="number"
            min={currentClass.currentRound}
            max={52}
            value={editMaxRounds}
            onChange={(e) => setEditMaxRounds(parseInt(e.target.value) || currentClass.maxRounds)}
            onBlur={() => {
              if (editMaxRounds !== currentClass.maxRounds && editMaxRounds >= currentClass.currentRound) {
                onUpdateMaxRounds(editMaxRounds);
              }
              setEditMaxRounds(currentClass.maxRounds);
            }}
            disabled={updateMaxRoundsPending}
            className="w-16"
            data-testid="input-max-rounds-edit"
          />
          <span className="text-xs text-muted-foreground">(mín: {currentClass.currentRound})</span>
        </div>
      </div>

      {/* Controles de gerenciamento de rodadas */}
      <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg border">
        <span className="text-sm font-medium mr-2">Adicionar/Remover Rodadas:</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              onClick={onAddRound}
              disabled={addRoundPending}
              data-testid="button-add-round"
            >
              <Plus className="h-4 w-4 mr-1" />
              {addRoundPending ? "Adicionando..." : "Adicionar"}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Adiciona uma nova rodada bloqueada ao final</p>
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              onClick={() => lastRound && onRemoveRound(lastRound.roundNumber)}
              disabled={removeRoundPending || !canRemoveRound}
              data-testid="button-remove-round"
            >
              <Minus className="h-4 w-4 mr-1" />
              {removeRoundPending ? "Removendo..." : "Remover Última"}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {canRemoveRound
              ? <p>Remove a Rodada {lastRound?.roundNumber} (bloqueada e sem dados)</p>
              : hasBlockingDependencies
              ? <p>Rodada {lastRound?.roundNumber} possui dados associados (ex.: análises geradas) e não pode ser removida</p>
              : isLastRoundEligible && dependenciesQuery.isLoading
              ? <p>Verificando se a rodada tem dados associados...</p>
              : <p>Só é possível remover rodadas bloqueadas sem dados</p>
            }
          </TooltipContent>
        </Tooltip>
        <span className="text-xs text-muted-foreground ml-auto">
          Total: {rounds.length} rodadas
        </span>
      </div>

      {rounds.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed rounded-lg">
          <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
          <p className="text-muted-foreground">Nenhuma rodada configurada ainda</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={onAddRound}
            disabled={addRoundPending}
            data-testid="button-add-first-round"
          >
            <Plus className="h-4 w-4 mr-1" />
            Adicionar Primeira Rodada
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sortedRounds.map((round) => (
            <div
              key={round.id}
              className={`p-4 border-2 rounded-lg ${getStatusColor(round.status)} ${
                round.id === lastRound?.id && canRemoveRound ? "ring-2 ring-[#ff8c1a]/50 dark:ring-orange-700" : ""
              }`}
              data-testid={`round-card-${round.id}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {getStatusIcon(round.status)}
                  <span className="font-semibold">Rodada {round.roundNumber}</span>
                  {round.isPractice && <SeloRodadaTeste />}
                  {round.isLastRound && <SeloUltimaRodada />}
                </div>
                <div className="flex items-center gap-1">
                  <Badge variant={round.status === "active" ? "default" : round.status === "completed" ? "secondary" : "outline"}>
                    {round.status === "active" ? "Ativa" : round.status === "completed" ? "Completa" : "Bloqueada"}
                  </Badge>
                  {round.id === lastRound?.id && canRemoveRound && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-[#ff8c1a] hover:text-[#e07800] hover:bg-[#ff8c1a]/10"
                          onClick={() => onRemoveRound(round.roundNumber)}
                          disabled={removeRoundPending}
                          data-testid={`button-remove-round-${round.roundNumber}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Remover esta rodada</TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
              
              <SemanaDaRodada round={round} />

              {round.status === "active" && round.scheduledEndAt && (
                <RoundCountdown endDate={round.scheduledEndAt} className="mb-2" />
              )}

              {(round.status === "locked" || round.status === "active") && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-2"
                  onClick={() => onScheduleRound(round)}
                  data-testid={`button-schedule-round-${round.id}`}
                >
                  <CalendarDays className="h-3 w-3 mr-1" />
                  {round.status === "active"
                    ? "Alterar fechamento"
                    : round.scheduledStartAt || round.scheduledEndAt ? "Alterar datas" : "Definir datas"}
                </Button>
              )}

              {!round.isPractice && (round.status !== "completed" || round.isLastRound) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className={`w-full mt-1 ${round.isLastRound ? "text-[#8a5a00]" : "text-muted-foreground"}`}
                  onClick={() => onToggleLastRound(round)}
                  disabled={lastRoundPending}
                  data-testid={`button-last-round-${round.roundNumber}`}
                >
                  <Flag className="h-3 w-3 mr-1" />
                  {round.isLastRound ? "Desmarcar última rodada" : "Marcar como última rodada"}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================
   COMPONENTE: Ranking de Notas Acadêmicas
   ============================================ */
function GradesRanking({ 
  classId, 
  teams,
  rounds,
  users
}: { 
  classId: string;
  teams: any[];
  rounds: Round[];
  users: any[];
}) {
  const { toast } = useToast();
  
  const userMap = useMemo(() => {
    const map = new Map<string, { name: string; email: string }>();
    users.forEach(u => map.set(u.id, { name: u.name, email: u.email }));
    return map;
  }, [users]);
  
  const getTeamMemberNames = (team: any): string[] => {
    if (!team.memberIds || !Array.isArray(team.memberIds)) return [];
    return team.memberIds.map((id: string) => {
      const user = userMap.get(id);
      return user ? user.name : "Aluno";
    }).filter(Boolean);
  };
  
  // Rodadas de teste (out/2026) nunca entram na nota.
  const completedRounds = rounds.filter(r => r.status === "completed" && !r.isPractice);
  // Pedido do professor (out/2026): a Rodada 1 (semana de adaptação) também
  // entra na nota — antes era excluída como "rodada de aprendizado".
  const gradableRounds = completedRounds;
  
  const { data: allResults = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/results"],
    enabled: !!classId,
  });

  const teamIdSet = useMemo(() => new Set(teams.map(t => t.id)), [teams]);
  const gradableRoundIdSet = useMemo(() => new Set(gradableRounds.map(r => r.id)), [gradableRounds]);
  
  const classGradableResults = useMemo(() => {
    return allResults.filter(r => {
      if (!teamIdSet.has(r.teamId)) return false;
      if (!gradableRoundIdSet.has(r.roundId)) return false;
      const round = rounds.find(rd => rd.id === r.roundId);
      if (!round || round.status !== "completed") return false;
      return true;
    });
  }, [allResults, teamIdSet, gradableRoundIdSet, rounds]);
  
  // Out/2026 (decisão do professor): cada rodada é normalizada só com os
  // resultados das equipes NAQUELA rodada. Antes, mínimos e máximos vinham
  // de todas as rodadas juntas: a nota da Rodada 1 era medida contra valores
  // da Rodada 10, e cada rodada encerrada mudava as notas já publicadas.
  type Benchmarks = Record<"profit" | "roi" | "marketShare" | "nps" | "margin", { min: number; max: number }>;
  const numeroValido = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
  const benchmarksPorRodada = useMemo(() => {
    const mapa = new Map<string, Benchmarks>();
    const porRodada = new Map<string, any[]>();
    for (const r of classGradableResults) {
      const lista = porRodada.get(r.roundId) ?? [];
      lista.push(r);
      porRodada.set(r.roundId, lista);
    }
    porRodada.forEach((lista, roundId) => {
      const faixa = (campo: string) => {
        const valores = lista.map((r) => numeroValido(r[campo]));
        return { min: Math.min(...valores), max: Math.max(...valores) };
      };
      mapa.set(roundId, { profit: faixa("profit"), roi: faixa("roi"), marketShare: faixa("marketShare"), nps: faixa("nps"), margin: faixa("margin") });
    });
    return mapa;
  }, [classGradableResults]);
  
  // Dez/2026 (pendência 14.4): turmas criadas a partir de 09/12/2026 usam a
  // fração do melhor com o prejuízo contando (shared/notaRodada.ts); as anteriores, o mínimo–máximo.
  const { data: turmaDoRanking } = useQuery<Class>({ queryKey: [`/api/classes/${classId}`], enabled: !!classId });
  const modoNota = modoNotaDaTurma(turmaDoRanking);
  const notaEmEtapas = turmaComNotaEmEtapas(turmaDoRanking);
  const totalRodadasTurma = totalDeRodadasDaNota(turmaDoRanking?.maxRounds, rounds);
  const faixaE1 = rodadasDaEtapa(1, totalRodadasTurma);
  const faixaE2 = rodadasDaEtapa(2, totalRodadasTurma);
  const baixarArquivo = async (endereco: string, padrao: string) => {
    try {
      const res = await fetch(endereco, { credentials: "include" });
      if (!res.ok) {
        let msg = "Não foi possível gerar o arquivo.";
        try { msg = (await res.json()).error || msg; } catch { /* sem JSON */ }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const nome = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || padrao;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      toast({ title: "Erro", description: err?.message ?? "Não foi possível gerar o arquivo.", variant: "destructive" });
    }
  };
  const normalizeScore = (value: number, min: number, max: number, campo: string): number => pontosDoIndicador(value, min, max, modoDoIndicador(modoNota, campo));
  // Dez/2026 (carta do conselho, professor em 09/12): −5 pontos na nota da
  // rodada em que a equipe recebeu a carta (só turmas novas têm comunicados).
  const { data: comunicadosDaTurma = [] } = useQuery<any[]>({ queryKey: [`/api/professor/comunicados/${classId}`], enabled: !!classId });
  const cartasPorEquipeRodada = useMemo(() => {
    const s = new Set<string>();
    for (const e of comunicadosDaTurma) for (const c of e.comunicados ?? []) if (c.tipo === "carta" && e.teamId && c.roundId) s.add(`${e.teamId}|${c.roundId}`);
    return s;
  }, [comunicadosDaTurma]);
  const DESCONTO_NOTA_CARTA = 5;

  const calculateGrade = (results: any[], benchmarks: Benchmarks | null | undefined): number => {
    if (results.length === 0 || !benchmarks) return 0;
    
    const weights = {
      profit: 0.25,
      roi: 0.20,
      marketShare: 0.15,
      nps: 0.15,
      margin: 0.15,
      alignmentScore: 0.10
    };
    
    let totalScore = 0;
    let validRounds = 0;
    
    results.forEach(result => {
      let roundScore = 0;
      
      const profitScore = normalizeScore(numeroValido(result.profit), benchmarks.profit.min, benchmarks.profit.max, "profit");
      roundScore += profitScore * weights.profit;
      
      const roiScore = normalizeScore(numeroValido(result.roi), benchmarks.roi.min, benchmarks.roi.max, "roi");
      roundScore += roiScore * weights.roi;
      
      const marketShareScore = normalizeScore(numeroValido(result.marketShare), benchmarks.marketShare.min, benchmarks.marketShare.max, "marketShare");
      roundScore += marketShareScore * weights.marketShare;
      
      const npsScore = normalizeScore(numeroValido(result.nps), benchmarks.nps.min, benchmarks.nps.max, "nps");
      roundScore += npsScore * weights.nps;
      
      const marginScore = normalizeScore(numeroValido(result.margin), benchmarks.margin.min, benchmarks.margin.max, "margin");
      roundScore += marginScore * weights.margin;
      
      if (result.alignmentScore !== null && result.alignmentScore !== undefined) {
        roundScore += result.alignmentScore * weights.alignmentScore;
      } else {
        const redistributedWeight = weights.alignmentScore / 5;
        roundScore += profitScore * redistributedWeight;
        roundScore += roiScore * redistributedWeight;
        roundScore += marketShareScore * redistributedWeight;
        roundScore += npsScore * redistributedWeight;
        roundScore += marginScore * redistributedWeight;
      }
      
      totalScore += roundScore;
      validRounds++;
    });
    
    // Pedido do professor (out/2026): nota de 0 a 100 com uma casa decimal.
    // (O arredondamento é feito só na exibição e na média final.)
    return validRounds > 0 ? totalScore / validRounds : 0;
  };

  const formatarNota = (nota: number) => nota.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  
  const getGradeColor = (grade: number): string => {
    if (grade >= 90) return "text-[#1aa15c]";
    if (grade >= 70) return "text-[#1447e6]";
    if (grade >= 50) return "text-[#c9871a]";
    return "text-[#e5352b]";
  };

  const getGradeBadge = (grade: number): { label: string; color: string } => {
    if (grade >= 90) return { label: "Excelente", color: "bg-[#e6f7ee] text-[#0f7a44] dark:bg-green-900/30 dark:text-green-400" };
    if (grade >= 70) return { label: "Bom", color: "bg-[#eef2ff] text-[#1447e6] dark:bg-blue-900/30 dark:text-blue-400" };
    if (grade >= 50) return { label: "Regular", color: "bg-[#fff3d6] text-[#7a5300] dark:bg-yellow-900/30 dark:text-yellow-400" };
    return { label: "Insuficiente", color: "bg-[#fde8e6] text-[#a3241c] dark:bg-red-900/30 dark:text-red-400" };
  };
  
  const teamGrades = useMemo(() => {
    // Out/2026: sem nenhum resultado (ex.: rodada encerrada sem envios), as
    // equipes continuam listadas, com 0 nas rodadas sem envio.
    return teams.map(team => {
      const teamResults = classGradableResults.filter(r => r.teamId === team.id);
      // Pedido do professor (out/2026): rodada sem decisão enviada vale 0 —
      // é como faltar à atividade daquele dia — e entra na média. Antes, a
      // rodada era simplesmente ignorada. Só não contam as rodadas encerradas
      // antes de a equipe existir.
      const equipeCriadaEm = team.createdAt ? new Date(team.createdAt).getTime() : 0;
      const roundGrades = gradableRounds.map(round => {
        const roundResult = classGradableResults.find(r => r.teamId === team.id && r.roundId === round.id);
        const encerradaEm = round.endedAt ? new Date(round.endedAt).getTime() : Infinity;
        const existia = equipeCriadaEm <= encerradaEm;
        return {
          roundNumber: round.roundNumber,
          roundId: round.id,
          semEnvio: existia && !roundResult,
          grade: roundResult
            ? Math.max(0, calculateGrade([roundResult], benchmarksPorRodada.get(round.id)) - (cartasPorEquipeRodada.has(`${team.id}|${round.id}`) ? DESCONTO_NOTA_CARTA : 0))
            : existia ? 0 : null
        };
      });
      const notasValidas = roundGrades.filter(rg => rg.grade !== null).map(rg => rg.grade as number);
      // Pendência 28 (turmas a partir de 13/12/2026): nota em duas etapas de 50%.
      const mediaExata = (l: number[]) => (l.length > 0 ? l.reduce((a, b) => a + b, 0) / l.length : null);
      const notasDaEtapa = (e: 1 | 2) => roundGrades.filter(rg => rg.grade !== null && etapaDaRodada(rg.roundNumber, totalRodadasTurma) === e).map(rg => rg.grade as number);
      const etapa1Exata = notaEmEtapas ? mediaExata(notasDaEtapa(1)) : null;
      const etapa2Exata = notaEmEtapas ? mediaExata(notasDaEtapa(2)) : null;
      const arred1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10);
      // Média das notas exatas de cada rodada, arredondada uma única vez.
      const grade = notaEmEtapas
        ? (arred1(etapa1Exata != null && etapa2Exata != null ? (etapa1Exata + etapa2Exata) / 2 : (etapa1Exata ?? etapa2Exata)) ?? 0)
        : notasValidas.length > 0
        ? Math.round((notasValidas.reduce((a, b) => a + b, 0) / notasValidas.length) * 10) / 10
        : 0;
      const memberNames = getTeamMemberNames(team);
      
      return {
        teamId: team.id,
        teamName: team.name,
        companyName: team.companyName,
        memberCount: team.memberIds?.length || 0,
        memberNames,
        finalGrade: grade,
        etapa1: arred1(etapa1Exata),
        etapa2: arred1(etapa2Exata),
        roundGrades,
        roundsParticipated: teamResults.length
      };
    }).sort((a, b) => b.finalGrade - a.finalGrade || String(a.companyName || a.teamName).localeCompare(String(b.companyName || b.teamName), "pt-BR"));
  }, [teams, classGradableResults, gradableRounds, benchmarksPorRodada, userMap, cartasPorEquipeRodada, modoNota, notaEmEtapas, totalRodadasTurma]);
  
  const exportToExcel = () => {
    const headers = ["Posição", "Equipe", "Empresa", "Alunos", ...gradableRounds.map(r => `Rodada ${r.roundNumber}`), ...(notaEmEtapas ? [`Etapa 1 (R${faixaE1.de}-R${faixaE1.ate})`, `Etapa 2 (R${faixaE2.de}-R${faixaE2.ate})`] : []), "Nota Final"];
    const rows = teamGrades.map((team, index) => {
      const roundColumns = team.roundGrades.map(rg => rg.grade !== null ? formatarNota(rg.grade) : "-");
      const memberNamesStr = team.memberNames.join("; ");
      return [
        (index + 1).toString(),
        team.teamName,
        team.companyName || "-",
        memberNamesStr,
        ...roundColumns,
        ...(notaEmEtapas ? [team.etapa1 != null ? formatarNota(team.etapa1) : "-", team.etapa2 != null ? formatarNota(team.etapa2) : "-"] : []),
        formatarNota(team.finalGrade)
      ];
    });
    
    // Out/2026 (Grupo E): todo campo vai entre aspas (aspas internas
    // duplicadas), para ";" ou quebra de linha no nome da equipe não quebrar
    // as colunas; e texto que começa com =, +, - ou @ recebe um apóstrofo,
    // para o Excel não executá-lo como fórmula. Notas não são afetadas.
    const campoCsv = (v: string) => {
      const texto = /^[=+\-@\t\r][\s\S]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v;
      return `"${texto.replace(/"/g, '""')}"`;
    };
    // ";" como separador: as notas usam vírgula decimal (padrão do Excel em português).
    const csvContent = [headers, ...rows].map(row => row.map(campoCsv).join(";")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // Data de Brasília no nome do arquivo (antes, depois das 21h saía a data de amanhã).
    const hojeBrasilia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    link.download = `notas_simulador_${hojeBrasilia}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    
    toast({ title: "Notas exportadas!", description: "Arquivo CSV gerado com sucesso." });
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }
  
  if (gradableRounds.length === 0) {
    return (
      <div className="text-center py-12 border-2 border-dashed rounded-lg">
        <Award className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
        <p className="text-muted-foreground font-medium">Nenhuma rodada avaliável ainda</p>
        <p className="text-sm text-muted-foreground mt-1">
          As notas aparecem quando a primeira rodada for encerrada.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#ffcc00] to-[#ff8c1a] flex items-center justify-center shadow-md">
                <Award className="h-5 w-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-lg">Ranking de Notas</CardTitle>
                <CardDescription>
                  Avaliação de 0 a 100 baseada no desempenho das equipes
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon">
                    <Info className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p className="font-medium mb-1">Critérios de Avaliação:</p>
                  <ul className="text-xs space-y-1">
                    <li>• Lucro Líquido: 25%</li>
                    <li>• ROI: 20%</li>
                    <li>• Market Share: 15%</li>
                    <li>• NPS: 15%</li>
                    <li>• Margem: 15%</li>
                    <li>• Alinhamento Estratégico: 10%</li>
                  </ul>
                  <p className="text-xs mt-2 text-muted-foreground">
                    * Todas as rodadas encerradas contam, inclusive a Rodada 1. Rodada sem decisão enviada vale 0.
                  </p>
                </TooltipContent>
              </Tooltip>
              <Button variant="outline" size="sm" onClick={exportToExcel} data-testid="button-export-grades">
                <Download className="h-4 w-4 mr-2" />
                Exportar CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Equipe</TableHead>
                  <TableHead>Alunos</TableHead>
                  {gradableRounds.map(round => (
                    <TableHead key={round.id} className="text-center w-20">
                      R{round.roundNumber}
                    </TableHead>
                  ))}
                  {notaEmEtapas && <TableHead className="text-center w-24" title={`Rodadas ${faixaE1.de} a ${faixaE1.ate}`}>Etapa 1</TableHead>}
                  {notaEmEtapas && <TableHead className="text-center w-24" title={`Rodadas ${faixaE2.de} a ${faixaE2.ate}`}>Etapa 2</TableHead>}
                  <TableHead className="text-center w-28">Nota Final</TableHead>
                  <TableHead className="text-center w-28">Status</TableHead>
                  <TableHead className="text-center w-28">Recuperação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teamGrades.map((team, index) => {
                  const badge = getGradeBadge(team.finalGrade);
                  return (
                    <TableRow key={team.teamId} data-testid={`row-grade-${team.teamId}`}>
                      <TableCell className="font-medium">
                        {index === 0 && <Medal className="h-4 w-4 text-yellow-500 inline mr-1" />}
                        {index === 1 && <Medal className="h-4 w-4 text-gray-400 inline mr-1" />}
                        {index === 2 && <Medal className="h-4 w-4 text-amber-600 inline mr-1" />}
                        {index + 1}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{team.companyName || team.teamName}</p>
                          {team.companyName && (
                            <p className="text-xs text-muted-foreground">{team.teamName}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          {team.memberNames.length > 0 ? (
                            team.memberNames.map((name: string, idx: number) => (
                              <p key={idx} className="text-sm">{name}</p>
                            ))
                          ) : (
                            <p className="text-xs text-muted-foreground">Sem membros</p>
                          )}
                        </div>
                      </TableCell>
                      {team.roundGrades.map(rg => (
                        <TableCell key={rg.roundId} className="text-center">
                          {rg.grade !== null ? (
                            <span className={`font-medium ${getGradeColor(rg.grade)}`} title={rg.semEnvio ? "Sem decisão enviada nesta rodada: vale 0" : undefined}>
                              {formatarNota(rg.grade)}
                              {rg.semEnvio && <span className="block text-[10px] font-normal text-muted-foreground">sem envio</span>}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                      ))}
                      {notaEmEtapas && [team.etapa1, team.etapa2].map((v, i) => (
                        <TableCell key={`etapa${i + 1}`} className="text-center" data-testid={`nota-etapa${i + 1}-${team.teamId}`}>
                          {v != null ? <span className={`font-semibold ${getGradeColor(v)}`}>{formatarNota(v)}</span> : <span className="text-muted-foreground">-</span>}
                        </TableCell>
                      ))}
                      <TableCell className="text-center">
                        <span className={`text-xl font-bold ${getGradeColor(team.finalGrade)}`}>
                          {formatarNota(team.finalGrade)}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className={`${badge.color} font-medium`}>
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" data-testid={`button-prova-${team.teamId}`}>Prova</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {([1, 2] as const).map((e) => {
                              const f = e === 1 ? faixaE1 : faixaE2;
                              const base = `/api/professor/prova-recuperacao/${classId}/${team.teamId}/${e}`;
                              return (
                                <div key={e}>
                                  {e === 2 && <DropdownMenuSeparator />}
                                  <DropdownMenuLabel>Etapa {e} (Rodadas {f.de} a {f.ate})</DropdownMenuLabel>
                                  <DropdownMenuItem onClick={() => baixarArquivo(`${base}?arquivo=prova`, "Prova_recuperacao.docx")}>Prova (Word)</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => baixarArquivo(`${base}?arquivo=gabarito`, "Gabarito_recuperacao.pdf")}>Gabarito (PDF)</DropdownMenuItem>
                                </div>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          
          {teamGrades.length === 0 && (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Nenhuma equipe encontrada</p>
            </div>
          )}
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Star className="h-4 w-4 text-[#ffcc00]" />
            Legenda de Notas
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#e6f7ee] dark:bg-green-900/20">
              <div className="h-3 w-3 rounded-full bg-[#1aa15c]" />
              <span className="text-sm">90-100: Excelente</span>
            </div>
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#eef2ff] dark:bg-blue-900/20">
              <div className="h-3 w-3 rounded-full bg-[#1447e6]" />
              <span className="text-sm">70-89: Bom</span>
            </div>
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#fff3d6] dark:bg-yellow-900/20">
              <div className="h-3 w-3 rounded-full bg-[#ffcc00]" />
              <span className="text-sm">50-69: Regular</span>
            </div>
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#fde8e6] dark:bg-red-900/20">
              <div className="h-3 w-3 rounded-full bg-[#e5352b]" />
              <span className="text-sm">0-49: Insuficiente</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================================
   COMPONENTE: Accordion de Feedback com Lazy Loading
   ============================================ */
function FeedbackAccordionSection({ teams, roundId }: { teams: any[]; roundId: string }) {
  const [expandedTeamId, setExpandedTeamId] = useState<string | undefined>(undefined);
  
  return (
    <Card data-testid="card-feedback-accordion">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          Feedback Automático por Equipe
        </CardTitle>
        <CardDescription>
          Análise automática baseada nos resultados de cada equipe na rodada
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Accordion 
          type="single" 
          collapsible 
          className="w-full"
          value={expandedTeamId}
          onValueChange={setExpandedTeamId}
        >
          {teams.map((team) => (
            <AccordionItem key={team.id} value={team.id} data-testid={`accordion-item-feedback-${team.id}`}>
              <AccordionTrigger className="hover:no-underline" data-testid={`accordion-trigger-feedback-${team.id}`}>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4" />
                  <span>{team.companyName || team.name}</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                {expandedTeamId === team.id && (
                  <DeterministicFeedbackCard
                    teamId={team.id}
                    roundId={roundId}
                    mostrarRecomendacoes
                  />
                )}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
}

/* ============================================
   COMPONENTE PRINCIPAL: Página do Professor
   ============================================ */
export default function Professor() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  
  // Estados de UI
  const [activeTab, setActiveTab] = useState("aula");
  const [showTeamsTable, setShowTeamsTable] = useState(false);
  const [showRankingTable, setShowRankingTable] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isMarketDialogOpen, setIsMarketDialogOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [teamBudgetEdits, setTeamBudgetEdits] = useState<Record<string, number>>({});
  const [classToDelete, setClassToDelete] = useState<string | null>(null);
  // Out/2026 (Grupo E): confirmação antes de encerrar a rodada e de refazer as análises.
  const [confirmarEncerramento, setConfirmarEncerramento] = useState<string | null>(null);
  const [confirmarGerarAnalises, setConfirmarGerarAnalises] = useState<string | null>(null);
  const pedirEncerramento = (roundId: string) => {
    queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
    setConfirmarEncerramento(roundId);
  };
  const [teamToDelete, setTeamToDelete] = useState<string | null>(null);
  const [marketConfigEdits, setMarketConfigEdits] = useState<any>(null);
  const [addMemberDialog, setAddMemberDialog] = useState<{open: boolean; teamId: string | null; teamName: string}>({
    open: false, teamId: null, teamName: ""
  });
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});
  const [memberToRemove, setMemberToRemove] = useState<{teamId: string; userId: string; userName: string} | null>(null);
  const [studentToRemove, setStudentToRemove] = useState<{studentId: string; studentName: string; classId?: string} | null>(null);
  const [passwordResetStudent, setPasswordResetStudent] = useState<{studentId: string; studentName: string; studentEmail: string} | null>(null);
  const [generatedPassword, setGeneratedPassword] = useState<{password: string; userName: string; userEmail: string} | null>(null);
  const [selectedStudentToAdd, setSelectedStudentToAdd] = useState<string>("");
  const [isScheduleDialogOpen, setIsScheduleDialogOpen] = useState(false);
  const [isCreateStudentDialogOpen, setIsCreateStudentDialogOpen] = useState(false);
  const [newStudentData, setNewStudentData] = useState({ name: "", email: "", password: "", classId: "" as string | null });
  const [teamToReset, setTeamToReset] = useState<{teamId: string; teamName: string; roundId: string; roundNumber: number; roundStatus: string} | null>(null);
  const [roundBeingScheduled, setRoundBeingScheduled] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewDecisionsTeam, setViewDecisionsTeam] = useState<{teamId: string; teamName: string; classId: string} | null>(null);
  const [newClass, setNewClass] = useState({ 
    name: "", course: "", maxRounds: 10, defaultBudget: 100000, sector: "", businessType: "",
    marketSize: null as number | null, marketGrowthRate: 0, competitionLevel: "", numberOfCompetitors: null as number | null,
    marketConcentration: "", competitorStrength: "", targetConsumers: null as number | null,
  });

  // Queries
  const { data: classes = [] } = useQuery<Class[]>({ queryKey: ["/api/classes"] });
  const { data: marketSectors = [] } = useQuery<any[]>({ queryKey: ["/api/market/sectors"] });
  const { data: businessTypes = [] } = useQuery<any[]>({ queryKey: ["/api/market/business-types"] });
  const { data: competitionLevels = [] } = useQuery<any[]>({ queryKey: ["/api/market/competition-levels"] });
  const { data: rounds = [] } = useQuery<Round[]>({ queryKey: ["/api/rounds", selectedClass], enabled: !!selectedClass });
  const { data: sectorProducts = [] } = useQuery<any[]>({ queryKey: ["/api/products/class", selectedClass], enabled: !!selectedClass });
  // Out/2026: os alunos escolhem a turma e formam as equipes sozinhos; sem
  // atualização periódica o painel mostrava "0 alunos" até recarregar.
  const { data: teams = [] } = useQuery<any[]>({ queryKey: ["/api/classes", selectedClass, "teams"], enabled: !!selectedClass, refetchInterval: 30_000, refetchOnWindowFocus: true });
  const { data: economicData } = useQuery<any>({ queryKey: ["/api/economic/latest"] });
  const { data: users = [] } = useQuery<any[]>({ queryKey: ["/api/admin/users"] });
  const { data: enrolledStudents = [] } = useQuery<any[]>({ queryKey: ["/api/classes", selectedClass, "students"], enabled: !!selectedClass, refetchInterval: 30_000, refetchOnWindowFocus: true });
  const { data: allProfessorStudents = [] } = useQuery<any[]>({ queryKey: ["/api/professor/students/all"] });

  const lastCompletedRound = rounds.filter(r => r.status === "completed").sort((a, b) => b.roundNumber - a.roundNumber)[0];
  
  const { data: rankingResults = [] } = useQuery<any[]>({
    queryKey: ["/api/results/round", lastCompletedRound?.id],
    enabled: !!lastCompletedRound,
  });

  const teamIds = teams.map((t: any) => t.id);
  const { data: allFeedbacks = [], isLoading: feedbacksLoading, isFetching: feedbacksFetching } = useQuery<any[]>({
    queryKey: ["/api/feedbacks/teams", teamIds, lastCompletedRound?.id],
    queryFn: async () => {
      if (!lastCompletedRound || teamIds.length === 0) return [];
      const feedbackPromises = teamIds.map(async (teamId: string) => {
        try {
          const res = await fetch(`/api/feedback/${teamId}`);
          if (!res.ok) return { teamId, feedbacks: [] };
          const feedbacks = await res.json();
          return { teamId, feedbacks };
        } catch (error) {
          return { teamId, feedbacks: [] };
        }
      });
      return Promise.all(feedbackPromises);
    },
    enabled: !!lastCompletedRound && teamIds.length > 0,
  });

  const feedbackMap = new Map<string, boolean>();
  allFeedbacks.forEach(({ teamId, feedbacks }: any) => {
    const hasFeedback = feedbacks.some((f: any) => f.roundId === lastCompletedRound?.id);
    feedbackMap.set(teamId, hasFeedback);
  });

  // Computed values
  const currentClass = classes.find((c) => c.id === selectedClass);
  const activeRound = rounds.find((r) => r.status === "active");
  const allStudents = users.filter((u: any) => u.role === "equipe");
  const unenrolledStudents = allStudents.filter((student: any) => 
    !enrolledStudents.some((enrolled: any) => enrolled.id === student.id)
  ).sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
  const sortedEnrolledStudents = [...enrolledStudents].sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
  const getStudentTeam = (studentId: string) => teams.find((t: any) => t.memberIds?.includes(studentId));
  const sortedAllProfessorStudents = [...allProfessorStudents].sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));

  // Estatísticas do dashboard
  const stats = useMemo(() => {
    const totalTeams = classes.reduce((acc, cls) => {
      const classTeams = teams.filter((t: any) => t.classId === cls.id);
      return acc + classTeams.length;
    }, 0);
    
    const activeRoundsCount = rounds.filter(r => r.status === "active").length;
    const completedRoundsCount = rounds.filter(r => r.status === "completed").length;
    
    return {
      totalClasses: classes.length,
      totalTeams: selectedClass ? teams.length : totalTeams,
      activeRounds: activeRoundsCount,
      completedRounds: completedRoundsCount,
      totalStudents: sortedAllProfessorStudents.length
    };
  }, [classes, teams, rounds, sortedAllProfessorStudents, selectedClass]);

  // Submissões da rodada ativa
  const submissionStats = useMemo(() => {
    if (!activeRound || teams.length === 0) return { submitted: 0, total: 0, pending: [] as string[] };
    
    const submittedTeams = teams.filter((team: any) => team.hasSubmittedCurrentRound);
    const pendingTeams = teams.filter((team: any) => !team.hasSubmittedCurrentRound);
    
    return {
      submitted: submittedTeams.length,
      total: teams.length,
      pending: pendingTeams.map((t: any) => t.name)
    };
  }, [activeRound, teams]);

  // Determinar estado da aula e próxima ação
  const classState = useMemo(() => {
    if (!currentClass) return { status: "no_class", label: "Nenhuma turma", action: null };
    
    if (teams.length === 0) {
      return { 
        status: "no_teams", 
        label: "Turma sem equipes", 
        // Out/2026: as equipes são formadas pelos alunos; o atalho leva à
        // aba de equipes para acompanhar.
        action: { label: "Ver Equipes", tab: "equipes" }
      };
    }
    
    if (!activeRound && currentClass.currentRound === 0) {
      return { 
        status: "ready_to_start", 
        label: "Pronta para iniciar", 
        action: { label: "Iniciar Primeira Rodada", type: "start_round" }
      };
    }
    
    // Rodadas semanais (out/2026): a rodada marcada como última foi concluída.
    if (!activeRound && anoLetivoEncerrado(rounds)) {
      return {
        status: "finished",
        label: "Ano letivo encerrado",
        action: { label: "Ver Resultados Finais", tab: "analisar" }
      };
    }

    // Usa currentRound (rodadas já abertas), não rounds.length: com rodadas
    // semanais o professor cria e agenda as rodadas futuras com antecedência.
    if (!activeRound && currentClass.currentRound > 0 && currentClass.currentRound < currentClass.maxRounds) {
      const hasCompletedRounds = rounds.some(r => r.status === "completed");
      if (hasCompletedRounds && lastCompletedRound) {
        return { 
          status: "between_rounds", 
          label: `Rodada ${lastCompletedRound.roundNumber} concluída`, 
          action: { label: "Iniciar Próxima Rodada", type: "start_round" }
        };
      }
      return { 
        status: "ready_to_continue", 
        label: `Pronta para continuar`, 
        action: { label: "Iniciar Próxima Rodada", type: "start_round" }
      };
    }
    
    if (activeRound) {
      const allSubmitted = submissionStats.submitted === submissionStats.total;
      if (allSubmitted && submissionStats.total > 0) {
        return { 
          status: "all_submitted", 
          label: `Rodada ${activeRound.roundNumber} - Todas as equipes enviaram`, 
          action: { label: "Encerrar Rodada", type: "end_round" }
        };
      }
      return { 
        status: "round_active", 
        label: `Rodada ${activeRound.roundNumber} em andamento`, 
        // Item 2 (2026-09): o acompanhamento de submissões foi para a aba
        // "Aula" (operação do dia a dia da rodada), junto com o resto do
        // controle de rodada — antes ficava em "Acompanhar" (agora "Equipes").
        action: { label: "Acompanhar Submissões", tab: "aula" }
      };
    }
    
    if (currentClass.currentRound >= currentClass.maxRounds) {
      return { 
        status: "finished", 
        label: "Simulação concluída", 
        action: { label: "Ver Resultados Finais", tab: "analisar" }
      };
    }
    
    return { status: "unknown", label: "Estado desconhecido", action: null };
  }, [currentClass, teams, activeRound, rounds, submissionStats, lastCompletedRound]);

  // Item 5 (problema relatado pelo professor, 2026-09): "aviso antes de abrir
  // a rodada se o professor esquecer de algo" — hoje POST /api/rounds/:classId/start
  // não checa nada além de "já existe rodada ativa?" e "número máximo de
  // rodadas atingido?"; dá para iniciar uma rodada com equipes vazias ou com a
  // configuração de mercado nunca preenchida, e só descobrir depois. Este
  // useMemo lista os pontos de atenção; o aviso é dispensável (o professor
  // pode iniciar mesmo assim), nunca bloqueia — pode ser intencional, como
  // numa turma de teste.
  const preRoundWarnings = useMemo(() => {
    if (!currentClass) return [];
    const warnings: string[] = [];

    // Tamanho das equipes (out/2026): este item BLOQUEIA a abertura (o
    // servidor recusa); os demais são só avisos.
    const foraDoTamanho = equipesForaDoTamanho(teams);
    if (foraDoTamanho.length > 0) {
      warnings.push(mensagemEquipesForaDoTamanho(foraDoTamanho) + " Este item impede a abertura.");
    }

    const emptyTeams = teams.filter((t: any) => !t.memberIds || t.memberIds.length === 0);
    if (emptyTeams.length > 0) {
      const names = emptyTeams.map((t: any) => t.name).join(", ");
      warnings.push(
        emptyTeams.length === 1
          ? `A equipe "${names}" não tem nenhum aluno — ela não vai conseguir enviar decisões nesta rodada.`
          : `${emptyTeams.length} equipes sem nenhum aluno (${names}) — elas não vão conseguir enviar decisões nesta rodada.`
      );
    }

    if (!currentClass.sector || !currentClass.competitionLevel || !currentClass.marketConcentration) {
      warnings.push("A configuração de mercado da turma (setor, nível de concorrência ou estrutura de mercado) ainda não foi preenchida.");
    }

    if (!currentClass.defaultBudget || currentClass.defaultBudget <= 0) {
      warnings.push("O orçamento padrão das equipes está em R$ 0 ou nunca foi definido.");
    }

    // Pedido do professor (out/2026): lembrar de todos os quesitos de mercado
    // que aparecem para os alunos na Análise de Mercado.
    const faltando: string[] = [];
    if (!currentClass.businessType) faltando.push("tipo de negócio (B2C/B2B)");
    if (!currentClass.marketSize || currentClass.marketSize <= 0) faltando.push("tamanho do mercado");
    if (!currentClass.targetConsumers || currentClass.targetConsumers <= 0) faltando.push("consumidores potenciais");
    if (currentClass.marketGrowthRate === null || currentClass.marketGrowthRate === undefined) faltando.push("taxa de crescimento do mercado");
    if (!currentClass.numberOfCompetitors || currentClass.numberOfCompetitors <= 0) faltando.push("número de concorrentes");
    if (faltando.length > 0) {
      warnings.push(`Configuração de mercado incompleta: ${faltando.join(", ")}. Esses dados aparecem zerados para os alunos na Análise de Mercado (aba "Configurar").`);
    }

    return warnings;
  }, [currentClass, teams]);

  const [showPreRoundWarnings, setShowPreRoundWarnings] = useState(false);
  // Rodadas semanais (out/2026): iniciar "na hora" sempre pede o dia de
  // fechamento, para a rodada ter a sua semana definida.
  const [showStartRoundDialog, setShowStartRoundDialog] = useState(false);

  const handleStartRoundClick = () => {
    if (!selectedClass) return;
    if (preRoundWarnings.length > 0) {
      setShowPreRoundWarnings(true);
    } else {
      setShowStartRoundDialog(true);
    }
  };

  // Filtrar equipes por busca
  const filteredTeams = useMemo(() => {
    if (!searchTerm) return teams;
    return teams.filter((team: any) => 
      team.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [teams, searchTerm]);

  // Mutations
  const createClassMutation = useMutation({
    mutationFn: async (data: typeof newClass) => {
      const res = await apiRequest("POST", "/api/classes", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      toast({ title: "Turma criada!", description: "A turma foi criada com sucesso." });
      setIsDialogOpen(false);
      setNewClass({ name: "", course: "", maxRounds: 10, defaultBudget: 100000, sector: "", businessType: "",
        marketSize: null, marketGrowthRate: 0, competitionLevel: "", numberOfCompetitors: null,
        marketConcentration: "", competitorStrength: "", targetConsumers: null });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao criar turma", description: error.message, variant: "destructive" });
    },
  });

  const updateMarketConfigMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("PATCH", `/api/classes/${data.classId}/market`, {
        ...(data.course ? { course: data.course } : {}),
        sector: data.sector, businessType: data.businessType, marketSize: data.marketSize,
        marketGrowthRate: data.marketGrowthRate, defaultBudget: data.defaultBudget,
        competitionLevel: data.competitionLevel, numberOfCompetitors: data.numberOfCompetitors,
        marketConcentration: data.marketConcentration, competitorStrength: data.competitorStrength,
        targetConsumers: data.targetConsumers,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      toast({ title: "Configurações atualizadas!" });
      setIsMarketDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const updateTeamBudgetMutation = useMutation({
    mutationFn: async (data: { teamId: string; budget: number }) => {
      const res = await apiRequest("PATCH", `/api/teams/${data.teamId}/budget`, { budget: data.budget });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "teams"] });
      toast({ title: "Orçamento atualizado!" });
      const newEdits = { ...teamBudgetEdits };
      delete newEdits[variables.teamId];
      setTeamBudgetEdits(newEdits);
    },
    onError: (error: any, variables) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      const newEdits = { ...teamBudgetEdits };
      delete newEdits[variables.teamId];
      setTeamBudgetEdits(newEdits);
    },
  });

  const deleteClassMutation = useMutation({
    mutationFn: async (classId: string) => {
      const res = await apiRequest("DELETE", `/api/classes/${classId}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      toast({ title: "Turma excluída!" });
      setClassToDelete(null);
      if (selectedClass === classToDelete) setSelectedClass(null);
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      setClassToDelete(null);
    },
  });

  const deleteTeamMutation = useMutation({
    mutationFn: async (teamId: string) => {
      const res = await apiRequest("DELETE", `/api/teams/${teamId}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "teams"] });
      toast({ title: "Equipe excluída!" });
      setTeamToDelete(null);
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      setTeamToDelete(null);
    },
  });

  const addTeamMemberMutation = useMutation({
    mutationFn: async (data: { teamId: string; email: string }) => {
      const res = await apiRequest("POST", `/api/teams/${data.teamId}/members`, { email: data.email });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", variables.teamId, "members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "teams"] });
      toast({ title: "Membro adicionado!" });
      setAddMemberDialog({ open: false, teamId: null, teamName: "" });
      setNewMemberEmail("");
    },
    onError: (error: any) => {
      toast({ title: "Erro ao adicionar membro", description: error.message, variant: "destructive" });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (data: { teamId: string; userId: string }) => {
      const res = await apiRequest("DELETE", `/api/teams/${data.teamId}/members/${data.userId}`);
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", variables.teamId, "members"] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "teams"] });
      toast({ title: "Membro removido!" });
      setMemberToRemove(null);
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      setMemberToRemove(null);
    },
  });

  const startRoundMutation = useMutation({
    mutationFn: async ({ classId, fim, isPractice }: { classId: string; fim: string; isPractice?: boolean }) => {
      const res = await apiRequest("POST", `/api/rounds/${classId}/start`, {
        productCount: nextRoundProductCount,
        // Rodadas semanais (out/2026): dia e horário de fechamento escolhidos no diálogo.
        scheduledEndAt: fim,
        isPractice: isPractice === true,
      });
      return res.json();
    },
    onSuccess: () => {
      setShowStartRoundDialog(false);
      queryClient.invalidateQueries();
      toast({ title: "Rodada iniciada!", description: "Os alunos já podem tomar decisões." });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  // Quantidade de produtos escolhida pelo professor para a próxima rodada.
  const [nextRoundProductCount, setNextRoundProductCount] = useState<number>(1);
  // Out/2026 (Grupo E): a referência é a rodada ativa ou, sem ela, a última
  // já aberta. Antes era a de maior número, que com rodadas semanais criadas
  // com antecedência é uma rodada futura ainda bloqueada.
  const previousRoundProductCount = useMemo(() => {
    if (rounds.length === 0) return 1;
    const ativa = rounds.find((r: any) => r.status === "active");
    if (ativa) return ativa.productCount ?? 1;
    const abertas = rounds.filter((r: any) => r.status !== "locked").sort((a: any, b: any) => b.roundNumber - a.roundNumber);
    return abertas[0]?.productCount ?? 1;
  }, [rounds]);
  const maxRoundProducts = sectorProducts.length > 0 ? sectorProducts.length : 1;

  // Sempre que trocar de turma ou a rodada anterior mudar, a sugestão volta a
  // ser "manter a mesma quantidade de produtos da rodada anterior".
  // Nov/2026 (pedido do professor, 23/11): se a próxima rodada já está
  // agendada, o seletor começa com a quantidade gravada nela (é a que vale na
  // abertura automática), e não com a da rodada anterior.
  const scheduledNextProductCount = useMemo(() => {
    const agendadas = rounds
      .filter((r: any) => r.status === "locked" && r.scheduledStartAt)
      .sort((a: any, b: any) => a.roundNumber - b.roundNumber);
    return agendadas[0]?.productCount ?? null;
  }, [rounds]);
  useEffect(() => {
    setNextRoundProductCount(scheduledNextProductCount ?? previousRoundProductCount);
  }, [selectedClass, previousRoundProductCount, scheduledNextProductCount]);

  const scheduleRoundMutation = useMutation({
    mutationFn: async (data: { roundId: string; inicio?: string; fim?: string; clear?: boolean; isPractice?: boolean; productCount?: number }) => {
      // Rodadas semanais (out/2026): o diálogo envia o dia e o horário de
      // abertura e de fechamento escolhidos pelo professor, como instantes
      // ISO com fuso de Brasília (shared/rodadaSemanal.ts).
      const res = await apiRequest("POST", `/api/rounds/${data.roundId}/schedule`, {
        scheduledStartAt: data.inicio ?? null,
        scheduledEndAt: data.fim ?? null,
        clear: data.clear ?? false,
        ...(typeof data.isPractice === "boolean" ? { isPractice: data.isPractice } : {}),
        ...(typeof data.productCount === "number" ? { productCount: data.productCount } : {}),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/rounds", selectedClass] });
      toast({ title: "Datas da rodada salvas!" });
      setIsScheduleDialogOpen(false);
      setRoundBeingScheduled(null);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao agendar", description: error.message, variant: "destructive" });
    },
  });

  const lastRoundMutation = useMutation({
    mutationFn: async ({ roundId, isLastRound }: { roundId: string; isLastRound: boolean }) => {
      const res = await apiRequest("POST", `/api/rounds/${roundId}/last-round`, { isLastRound });
      return res.json();
    },
    onSuccess: (round: Round) => {
      queryClient.invalidateQueries({ queryKey: ["/api/rounds", selectedClass] });
      toast({
        title: round.isLastRound ? `Rodada ${round.roundNumber} marcada como a última` : "Marca de última rodada removida",
        description: round.isLastRound ? "Quando ela for encerrada, o ano letivo da turma termina e nenhuma rodada nova é aberta." : undefined,
      });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const endRoundMutation = useMutation({
    mutationFn: async (roundId: string) => {
      const res = await apiRequest("POST", `/api/rounds/${roundId}/end`);
      return res.json();
    },
    onSuccess: () => {
      // Out/2026 (Grupo E): atualiza toda a tela (notas, resultados,
      // alinhamento, contadores). Antes só a lista de rodadas era atualizada,
      // e a rodada recém-encerrada aparecia com todas as equipes "sem envio".
      queryClient.invalidateQueries();
      setConfirmarEncerramento(null);
      toast({ title: "Rodada encerrada!", description: "Os resultados foram calculados." });
    },
    onError: (error: any) => {
      setConfirmarEncerramento(null);
      queryClient.invalidateQueries();
      toast({ title: "Não foi possível encerrar a rodada", description: error.message, variant: "destructive" });
    },
  });

  const addRoundMutation = useMutation({
    mutationFn: async (classId: string) => {
      const res = await apiRequest("POST", `/api/classes/${classId}/rounds/add`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/rounds", selectedClass] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      toast({ title: "Rodada adicionada!", description: data.message });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const removeRoundMutation = useMutation({
    mutationFn: async ({ classId, roundNumber }: { classId: string; roundNumber: number }) => {
      const res = await apiRequest("DELETE", `/api/classes/${classId}/rounds/${roundNumber}`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/rounds", selectedClass] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      toast({ title: "Rodada removida!", description: data.message });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao remover rodada", description: error.message, variant: "destructive" });
    },
  });

  const updateMaxRoundsMutation = useMutation({
    mutationFn: async ({ classId, maxRounds }: { classId: string; maxRounds: number }) => {
      const res = await apiRequest("PATCH", `/api/classes/${classId}`, { maxRounds });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/rounds", selectedClass] });
      toast({ title: "Número de rodadas atualizado!" });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao atualizar rodadas", description: error.message, variant: "destructive" });
    },
  });

  const generateAnalysesMutation = useMutation({
    mutationFn: async (roundId: string) => {
      const res = await apiRequest("POST", `/api/ai/generate-strategic-analyses/${roundId}`);
      return res.json();
    },
    onSuccess: (data) => {
      const successCount = data.results?.filter((r: any) => r.success).length || 0;
      const totalCount = data.results?.length || 0;
      toast({
        title: "Análises Geradas!",
        description: `${successCount} de ${totalCount} equipes receberam análises automáticas.`,
      });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao gerar análises", description: error.message, variant: "destructive" });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => { await apiRequest("POST", "/api/auth/logout"); },
    onSuccess: () => {
      queryClient.setQueryData(["user"], null);
      queryClient.invalidateQueries();
      setLocation("/");
    },
  });

  const resetTeamDecisionsMutation = useMutation({
    mutationFn: async ({ teamId, roundId }: { teamId: string; roundId: string }) => {
      // Auditoria (2026-09, segunda rodada): apiRequest já lança (com a
      // mensagem de erro amigável do servidor) quando a resposta não é
      // "ok" — o bloco `if (!response.ok)` abaixo nunca era alcançado.
      const response = await apiRequest("DELETE", `/api/team-decisions/${teamId}/${roundId}`);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries();
      toast({ title: "Decisões resetadas!", description: data.message });
      setTeamToReset(null);
    },
    onError: (error: Error) => {
      toast({ title: "Erro ao resetar decisões", description: error.message, variant: "destructive" });
    },
  });

  const addStudentToClassMutation = useMutation({
    mutationFn: async (data: { classId: string; studentId: string }) => {
      const res = await apiRequest("POST", `/api/classes/${data.classId}/students`, { studentId: data.studentId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "students"] });
      toast({ title: "Aluno matriculado!" });
      setSelectedStudentToAdd("");
    },
    onError: (error: any) => {
      toast({ title: "Erro ao matricular aluno", description: error.message, variant: "destructive" });
    },
  });

  const createStudentMutation = useMutation({
    mutationFn: async (data: { name: string; email: string; password: string; classId?: string | null }) => {
      const res = await apiRequest("POST", "/api/professor/students", {
        name: data.name, email: data.email, password: data.password, classId: data.classId || undefined
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "students"] });
      queryClient.invalidateQueries({ queryKey: ["/api/professor/students/all"] });
      toast({ title: "Aluno cadastrado!", description: data.message });
      setIsCreateStudentDialogOpen(false);
      setNewStudentData({ name: "", email: "", password: "", classId: "" });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao cadastrar aluno", description: error.message, variant: "destructive" });
    },
  });

  const removeStudentFromClassMutation = useMutation({
    mutationFn: async (data: { classId: string; studentId: string }) => {
      const res = await apiRequest("DELETE", `/api/classes/${data.classId}/students/${data.studentId}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "students"] });
      queryClient.invalidateQueries({ queryKey: ["/api/classes", selectedClass, "teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/professor/students/all"] });
      toast({ title: "Aluno removido!" });
      setStudentToRemove(null);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao remover aluno", description: error.message, variant: "destructive" });
      setStudentToRemove(null);
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (studentId: string) => {
      const res = await apiRequest("POST", `/api/users/${studentId}/generate-temporary-password`);
      return res.json();
    },
    onSuccess: (data) => {
      setPasswordResetStudent(null);
      setGeneratedPassword({
        password: data.temporaryPassword,
        userName: data.userName,
        userEmail: data.userEmail
      });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao redefinir senha", description: error.message, variant: "destructive" });
      setPasswordResetStudent(null);
    },
  });

  // Effects
  useEffect(() => {
    if (isMarketDialogOpen && currentClass) {
      // Item 2 (problemas relatados pelo professor, 2026-09): "marketSize: 0" e
      // "targetConsumers: 0" (em vez de null) faziam o Salvar falhar com 400 sempre
      // que a turma nunca teve esses dois campos preenchidos (não há input para eles
      // neste diálogo) — o schema do servidor exige > 0 quando o valor é enviado, mas
      // aceita ausência do campo (não altera o que já está salvo). Usar null em vez de
      // 0 faz esses dois campos serem omitidos do PATCH quando não têm valor prévio,
      // em vez de enviar um "0" inválido que derruba o salvamento dos demais campos.
      setMarketConfigEdits({
        course: (currentClass as any).course || "",
        sector: currentClass.sector || "", businessType: currentClass.businessType || "",
        marketSize: currentClass.marketSize || null, marketGrowthRate: currentClass.marketGrowthRate || 0,
        defaultBudget: currentClass.defaultBudget || 100000, competitionLevel: currentClass.competitionLevel || "",
        numberOfCompetitors: currentClass.numberOfCompetitors || null, marketConcentration: currentClass.marketConcentration || "",
        competitorStrength: currentClass.competitorStrength || "", targetConsumers: currentClass.targetConsumers || null,
      });
    } else if (!isMarketDialogOpen) {
      setMarketConfigEdits(null);
    }
  }, [isMarketDialogOpen, currentClass]);

  const handleScheduleRound = (round: Round) => {
    setRoundBeingScheduled(round.id);
    setIsScheduleDialogOpen(true);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* ======== HEADER COMPACTO ======== */}
      <div className="bg-gradient-to-r from-[#2c2a9e] to-[#6d28d9] text-white">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-bold tracking-tight">Simula+</h1>
                <div className="h-1 w-11 rounded-full bg-[#ffcc00]" />
              </div>
              <div className="hidden sm:block h-8 w-px bg-white/20 mx-1" />
              <p className="hidden sm:block text-sm text-white/80">Painel do Professor</p>
            </div>
            <div className="flex items-center gap-2">
              {/* Item 2 (problemas relatados pelo professor, 2026-09): estes 3
                  botões eram ícones puros, só identificáveis passando o mouse
                  — uma das causas do "não consigo achar o que preciso". Agora
                  têm texto visível a partir de telas pequenas/médias (sm:),
                  com o ícone sozinho só no mobile mais estreito, e o tooltip
                  continua como reforço. */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/aprovacoes">
                    <Button variant="ghost" size="sm" className="gap-1.5 text-white/90 hover:text-white hover:bg-white/10" data-testid="button-aprovacoes">
                      <CheckCircle2 className="h-4 w-4" />
                      <span className="hidden sm:inline">Aprovações</span>
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Aprovações Pendentes</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/admin">
                    <Button variant="ghost" size="sm" className="gap-1.5 text-white/90 hover:text-white hover:bg-white/10" data-testid="button-admin">
                      <Database className="h-4 w-4" />
                      <span className="hidden sm:inline">Admin</span>
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Painel de Dados</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5 text-white/90 hover:text-white hover:bg-white/10" onClick={() => window.open('/api/manual/professor/pdf', '_blank')} data-testid="button-manual-professor">
                    <BookOpen className="h-4 w-4" />
                    <span className="hidden sm:inline">Manual</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Manual do Professor</TooltipContent>
              </Tooltip>
              <Button size="sm" className="bg-white text-[#2c2a9e] border-transparent hover:bg-white/90" onClick={() => setIsDialogOpen(true)} data-testid="button-create-class">
                <Plus className="h-4 w-4 mr-1" />
                Nova Turma
              </Button>
              <Button variant="ghost" size="icon" onClick={() => logoutMutation.mutate()} disabled={logoutMutation.isPending} data-testid="button-logout-professor">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ======== CONTEXT BAR STICKY ======== */}
      <div className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            {/* Seletor de Turma */}
            <div className="flex items-center gap-3">
              <Select value={selectedClass ?? undefined} onValueChange={setSelectedClass}>
                <SelectTrigger className="w-[220px]" data-testid="select-class-context">
                  <SelectValue placeholder="Selecione uma turma" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        {cls.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {currentClass && (
                <div className="flex items-center gap-2">
                  <Badge variant={activeRound ? "default" : "secondary"} className="gap-1">
                    {activeRound ? (
                      <>
                        <CircleDot className="h-3 w-3 animate-pulse" />
                        Rodada {activeRound.roundNumber} Ativa
                      </>
                    ) : (
                      <>
                        <CirclePause className="h-3 w-3" />
                        Sem rodada ativa
                      </>
                    )}
                  </Badge>
                  <span className="text-sm text-muted-foreground hidden sm:inline">
                    {currentClass.currentRound}/{currentClass.maxRounds} rodadas
                  </span>
                </div>
              )}
            </div>

            {/* Ações Rápidas */}
            {currentClass && (
              <div className="flex items-center gap-2">
                {!activeRound && currentClass.currentRound < currentClass.maxRounds && !anoLetivoEncerrado(rounds) && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="sm"
                        onClick={handleStartRoundClick}
                        disabled={startRoundMutation.isPending}
                        data-testid="button-quick-start-round"
                      >
                        <Play className="h-4 w-4 mr-1" />
                        Iniciar Rodada
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      Inicia com {nextRoundProductCount} produto{nextRoundProductCount !== 1 ? "s" : ""} por equipe (mesma quantidade da rodada anterior).
                      Para mudar, abra a aba "Aula" — o seletor fica em "Gerenciamento de Rodadas", logo acima da lista de rodadas.
                    </TooltipContent>
                  </Tooltip>
                )}
                {activeRound && (
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    onClick={() => pedirEncerramento(activeRound.id)}
                    disabled={endRoundMutation.isPending}
                    data-testid="button-quick-end-round"
                  >
                    <Pause className="h-4 w-4 mr-1" />
                    Encerrar
                  </Button>
                )}
                {/* Item 2: "Configurar Mercado" saiu daqui — é uma ação rara
                    (não do dia a dia), então passou a viver só dentro da aba
                    "Configurar", junto com o resto do que se mexe pouco. */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setLocation(`/professor/analytics/${selectedClass}`)}
                      data-testid="button-quick-analytics"
                    >
                      <BarChart3 className="h-4 w-4" />
                      <span className="hidden sm:inline">Analytics</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Analytics da Turma</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setLocation(`/professor/relatorio/${selectedClass}`)}
                      data-testid="button-quick-relatorio"
                    >
                      <FileText className="h-4 w-4" />
                      <span className="hidden sm:inline">Relatório da rodada</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Por que cada equipe teve o resultado que teve</TooltipContent>
                </Tooltip>
                <BotaoVerComoEquipe classId={selectedClass ?? ""} />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setLocation(`/professor/fechamento/${selectedClass}`)}
                      data-testid="button-quick-annual-review"
                    >
                      <CalendarCheck className="h-4 w-4" />
                      <span className="hidden sm:inline">Fechamento anual</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Fechamento anual e reflexões das equipes</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setLocation(`/professor/simulacao/${selectedClass}`)}
                      data-testid="button-quick-simulacao"
                    >
                      <FlaskConical className="h-4 w-4" />
                      <span className="hidden sm:inline">Simulação do mercado</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Recalcula uma rodada encerrada e compara com o gravado (não altera nada)</TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* ======== SEM TURMA SELECIONADA ======== */}
        {!selectedClass && (
          <Card className="border-dashed">
            <CardContent className="py-12">
              <div className="text-center">
                <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
                  <Building2 className="h-8 w-8 text-muted-foreground" />
                </div>
                {classes.length === 0 ? (
                  <>
                    <h3 className="text-lg font-semibold mb-2">Nenhuma turma criada</h3>
                    <p className="text-muted-foreground mb-4">Crie sua primeira turma para começar</p>
                    <Button onClick={() => setIsDialogOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Criar Primeira Turma
                    </Button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-semibold mb-2">Selecione uma turma</h3>
                    <p className="text-muted-foreground mb-4">Use o seletor acima para gerenciar uma turma</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {classes.slice(0, 3).map((cls) => (
                        <Button 
                          key={cls.id} 
                          variant="outline" 
                          onClick={() => setSelectedClass(cls.id)}
                          data-testid={`button-quick-select-${cls.id}`}
                        >
                          {cls.name}
                        </Button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ======== CONTEÚDO DA TURMA SELECIONADA ======== */}
        {selectedClass && currentClass && (
          <>
            {/* ======== SITUAÇÃO DA AULA - SEÇÃO PRINCIPAL ======== */}
            <Card className="border-0 bg-gradient-to-br from-[#2c2a9e] to-[#7c3aed] text-white shadow-lg shadow-[#6d28d9]/25" data-testid="card-class-situation">
              <CardContent className="pt-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                  {/* Info da Aula */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-xl bg-white/15 flex items-center justify-center">
                        <GraduationCap className="h-6 w-6 text-white" />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold">Situação da Aula</h2>
                        <div className="h-1 w-10 rounded-full bg-[#ffcc00] mt-1 mb-1" />
                        <p className="text-sm text-white/75">Aqui você controla o andamento da aula.</p>
                      </div>
                    </div>

                    {/* Indicadores Compactos */}
                    <div className="flex flex-wrap gap-3">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15">
                        <Building2 className="h-4 w-4 text-white/80" />
                        <span className="text-sm font-medium">{currentClass.name}</span>
                      </div>
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15">
                        <Calendar className="h-4 w-4 text-white/80" />
                        <span className="text-sm">
                          {activeRound ? (
                            <span className="font-medium text-[#ffcc00]">Rodada {activeRound.roundNumber} ativa</span>
                          ) : (
                            <span>Rodada {currentClass.currentRound}/{currentClass.maxRounds}</span>
                          )}
                        </span>
                      </div>
                      {activeRound && (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15">
                          <Users className="h-4 w-4 text-white/80" />
                          <span className="text-sm">
                            <span className="font-medium">{submissionStats.submitted}</span> de {submissionStats.total} equipes enviaram
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Alerta de equipes pendentes */}
                    {activeRound && submissionStats.pending.length > 0 && submissionStats.pending.length <= 3 && (
                      <div className="flex items-center gap-2 text-sm text-[#ffe28a]">
                        <AlertTriangle className="h-4 w-4" />
                        <span>Aguardando: {submissionStats.pending.join(", ")}</span>
                      </div>
                    )}
                    {activeRound && submissionStats.pending.length > 3 && (
                      <div className="flex items-center gap-2 text-sm text-[#ffe28a]">
                        <AlertTriangle className="h-4 w-4" />
                        <span>{submissionStats.pending.length} equipes ainda não enviaram</span>
                      </div>
                    )}

                    {/* Nov/2026: próxima abertura automática (dia, horários, produtos). */}
                    <AvisoProximaRodada rounds={rounds} />

                    {/* Item 4 (2026-09): agendamento de abertura/encerramento
                        automático de rodada. Antes este atalho só trocava para
                        a aba "Aula" e deixava o professor procurar, entre os
                        cards de "Rodadas da Turma", qual delas ainda podia ser
                        agendada (só rodadas "Bloqueada" têm o botão Agendar/
                        Editar) — na prática o professor não achava (relatado
                        de novo em 2026-09 mesmo após fechar a rodada ativa).
                        Agora o clique já abre direto o diálogo de agendamento
                        da próxima rodada bloqueada, sem precisar localizá-la
                        na lista. */}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-white/80 hover:text-white hover:bg-white/10 h-auto py-1 px-2 -ml-2 self-start"
                      onClick={() => {
                        setActiveTab("aula");
                        const nextLockedRound = [...rounds]
                          .sort((a, b) => a.roundNumber - b.roundNumber)
                          .find((r) => r.status === "locked");
                        if (nextLockedRound) {
                          handleScheduleRound(nextLockedRound);
                        } else {
                          toast({
                            title: "Nenhuma rodada disponível para agendar",
                            description: "Todas as rodadas já foram iniciadas ou concluídas. Adicione uma nova rodada em \"Gerenciamento de Rodadas\" para poder agendar abertura e encerramento.",
                          });
                        }
                      }}
                      data-testid="button-goto-schedule-round"
                    >
                      <Clock className="h-3.5 w-3.5 mr-1.5" />
                      Agendar abertura/encerramento automático de rodadas
                    </Button>
                  </div>

                  {/* Ação Principal */}
                  <div className="flex flex-col items-center lg:items-end gap-3">
                    <p className="text-sm text-white/75 font-medium">Qual é a próxima ação?</p>
                    {classState.action && (
                      <>
                        {classState.action.type === "start_round" && (
                          <div className="flex flex-col items-center lg:items-end gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-white/75">Produtos nesta rodada:</span>
                              <Select
                                value={String(nextRoundProductCount)}
                                onValueChange={(value) => setNextRoundProductCount(Number(value))}
                              >
                                {/* Bug relatado pelo professor (2026-09): número selecionado
                                    aparecia em branco (ilegível) — este seletor fica dentro do
                                    card roxo "Situação da Aula" (texto branco por padrão), mas
                                    o SelectTrigger não define cor de texto própria e herdava o
                                    branco do card, ficando texto branco sobre fundo claro.
                                    text-foreground força a cor de texto padrão do tema
                                    independente do texto branco ao redor. */}
                                <SelectTrigger className="w-[80px] text-foreground" data-testid="select-round-product-count">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from({ length: maxRoundProducts }, (_, i) => i + 1).map((n) => (
                                    <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            {/* Inconsistência de auditoria (2026-09), item 2: este texto usava
                                uma conta linear própria (Δ×10%), diferente da fórmula que o
                                servidor de fato aplica ao orçamento das equipes (inverso
                                multiplicativo quando a quantidade de produtos diminui) — os dois
                                só coincidiam quando a quantidade aumentava. Agora usa a mesma
                                função (shared/budgetUtils.ts) que o servidor usa para aplicar o
                                ajuste de verdade, então a prévia sempre bate com o valor real. */}
                            {nextRoundProductCount !== previousRoundProductCount && (() => {
                              const preview = getProductCountBudgetPreview(previousRoundProductCount, nextRoundProductCount, turmaComRegrasDez2026(currentClass) ? "proporcional" : "reduz-10pct");
                              return (
                                <p className="text-xs text-[#ffe28a]">
                                  {preview.zeroed
                                    ? "Orçamento das equipes será zerado (produtos demais para o orçamento atual)"
                                    : preview.percent < 0
                                    ? `Orçamento das equipes será reduzido em ${Math.abs(preview.percent)}%`
                                    : `Orçamento das equipes será aumentado em ${preview.percent}%`}
                                </p>
                              );
                            })()}
                            <Button
                              size="lg"
                              className="min-w-[200px] h-12 text-base bg-white text-[#2c2a9e] border-transparent hover:bg-white/90"
                              onClick={handleStartRoundClick}
                              disabled={startRoundMutation.isPending}
                              data-testid="button-main-action"
                            >
                              {startRoundMutation.isPending ? (
                                <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                              ) : (
                                <Play className="h-5 w-5 mr-2" />
                              )}
                              {classState.action.label}
                            </Button>
                          </div>
                        )}
                        {classState.action.type === "end_round" && activeRound && (
                          <Button 
                            size="lg"
                            variant="destructive"
                            className="min-w-[200px] h-12 text-base"
                            onClick={() => pedirEncerramento(activeRound.id)}
                            disabled={endRoundMutation.isPending}
                            data-testid="button-main-action"
                          >
                            {endRoundMutation.isPending ? (
                              <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                            ) : (
                              <Pause className="h-5 w-5 mr-2" />
                            )}
                            {classState.action.label}
                          </Button>
                        )}
                        {classState.action.tab && (
                          <Button
                            size="lg"
                            className="min-w-[200px] h-12 text-base bg-white text-[#2c2a9e] border-transparent hover:bg-white/90"
                            onClick={() => setActiveTab(classState.action!.tab!)}
                            data-testid="button-main-action"
                          >
                            {classState.action.tab === "equipes" && <Users className="h-5 w-5 mr-2" />}
                            {classState.action.tab === "aula" && <CircleDot className="h-5 w-5 mr-2" />}
                            {classState.action.tab === "analisar" && <BarChart3 className="h-5 w-5 mr-2" />}
                            {classState.action.label}
                          </Button>
                        )}
                      </>
                    )}
                    <Badge variant="outline" className="text-xs border-white/30 text-white/85 bg-white/10">
                      {classState.label}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* ======== NAVEGAÇÃO POR ABAS SEMÂNTICAS ======== */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full flex flex-col lg:flex-row gap-6 items-start">
              <TabsList className="flex lg:flex-col h-auto w-full lg:w-56 shrink-0 gap-2 rounded-2xl bg-[#2f2a8f] p-4 justify-start overflow-x-auto lg:overflow-visible">
                <TabsTrigger
                  value="aula"
                  className="gap-2 justify-start rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white/75 hover:text-white data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-[#2f2a8f] data-[state=active]:shadow-md"
                  data-testid="tab-aula"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Aula
                  {/* Item 2 (2026-09): o alerta de equipes pendentes segue o
                      acompanhamento de submissões, que agora mora aqui. */}
                  {activeRound && submissionStats.pending.length > 0 && (
                    <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-xs">{submissionStats.pending.length}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="equipes"
                  className="gap-2 justify-start rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white/75 hover:text-white data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-[#2f2a8f] data-[state=active]:shadow-md"
                  data-testid="tab-equipes"
                >
                  <Users className="h-4 w-4" />
                  Equipes
                </TabsTrigger>
                <TabsTrigger
                  value="alunos"
                  className="gap-2 justify-start rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white/75 hover:text-white data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-[#2f2a8f] data-[state=active]:shadow-md"
                  data-testid="tab-alunos"
                >
                  <GraduationCap className="h-4 w-4" />
                  Alunos
                  {sortedEnrolledStudents.some((st: any) => !getStudentTeam(st.id)) && (
                    <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{sortedEnrolledStudents.filter((st: any) => !getStudentTeam(st.id)).length}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="analisar"
                  className="gap-2 justify-start rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white/75 hover:text-white data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-[#2f2a8f] data-[state=active]:shadow-md"
                  data-testid="tab-analisar"
                >
                  <Trophy className="h-4 w-4" />
                  Analisar
                  {lastCompletedRound && (
                    <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">R{lastCompletedRound.roundNumber}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="configurar"
                  className="gap-2 justify-start rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white/75 hover:text-white data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-[#2f2a8f] data-[state=active]:shadow-md"
                  data-testid="tab-configurar"
                >
                  <Settings className="h-4 w-4" />
                  Configurar
                </TabsTrigger>
              </TabsList>

              <div className="flex-1 w-full min-w-0">
                {/* ======== ABA: AULA (Controle do Andamento) ======== */}
                <TabsContent value="aula" className="mt-6 space-y-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Controle da Aula</h2>
                    <p className="text-sm text-muted-foreground">Aqui você controla o andamento da aula e gerencia as rodadas.</p>
                  </div>
                  {/* Resumo rápido com tooltips */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Card className="hover-elevate cursor-help border-0 bg-[#1447e6] text-white shadow-md shadow-[#1447e6]/25" data-testid="card-kpi-teams">
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center">
                                <Users className="h-5 w-5 text-white" />
                              </div>
                              <div>
                                <p className="text-2xl font-bold" data-testid="text-kpi-teams">{teams.length}</p>
                                <p className="text-sm text-white/75">Equipes</p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </TooltipTrigger>
                      <TooltipContent>Total de equipes nesta turma</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Card className="hover-elevate cursor-help border-0 bg-[#1aa15c] text-white shadow-md shadow-[#1aa15c]/25" data-testid="card-kpi-active-round">
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center">
                                <Target className="h-5 w-5 text-white" />
                              </div>
                              <div>
                                <p className="text-2xl font-bold" data-testid="text-kpi-active-round">{rounds.filter(r => r.status === "active").length}</p>
                                <p className="text-sm text-white/75">Rodada Ativa</p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </TooltipTrigger>
                      <TooltipContent>Rodadas em andamento para os alunos</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Card className="hover-elevate cursor-help border-0 bg-[#ff8c1a] text-white shadow-md shadow-[#ff8c1a]/25" data-testid="card-kpi-budget">
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center">
                                <DollarSign className="h-5 w-5 text-white" />
                              </div>
                              <div>
                                <p className="text-2xl font-bold" data-testid="text-kpi-budget">R$ {currentClass.defaultBudget.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                <p className="text-sm text-white/75">Orçamento Base</p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </TooltipTrigger>
                      <TooltipContent>Orçamento inicial das equipes por rodada</TooltipContent>
                    </Tooltip>
                  </div>

                  {/* Item 2 (2026-09): Gerenciamento de Rodadas (com o
                      agendamento de abertura/encerramento) veio de dentro de
                      "Configurar", onde ficava sem relação com o resto —
                      controlar rodadas é a operação mais frequente da aba
                      "Aula", então mora aqui agora. */}
                  <div className="space-y-4">
                    <h3 className="text-base font-medium flex items-center gap-2">
                      <Calendar className="h-5 w-5" />
                      Gerenciamento de Rodadas
                    </h3>

                    {/* Item 1 (problemas relatados pelo professor, 2026-09): a quantidade
                        de produtos por equipe só aparecia no card de ação principal, e só
                        no instante exato de clicar "Iniciar Rodada" — com uma rodada já
                        ativa (o caso mais comum), esse controle sumia da tela inteira e o
                        professor não achava onde ajustar para a próxima rodada. Agora fica
                        sempre visível aqui: mostra o valor fixo da rodada em andamento, ou
                        o seletor para a próxima, quando não há rodada ativa. */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border bg-muted/40" data-testid="row-round-product-count">
                      <div className="flex items-center gap-2 text-sm">
                        <Layers className="h-4 w-4 text-muted-foreground shrink-0" />
                        {activeRound ? (
                          <span>
                            Produtos por equipe na Rodada {activeRound.roundNumber}: <strong>{previousRoundProductCount}</strong>
                            <span className="text-muted-foreground"> (só muda ao iniciar a próxima rodada)</span>
                          </span>
                        ) : (
                          <span>Produtos por equipe na próxima rodada:</span>
                        )}
                      </div>
                      {!activeRound && (
                        <Select
                          value={String(nextRoundProductCount)}
                          onValueChange={(value) => setNextRoundProductCount(Number(value))}
                        >
                          <SelectTrigger className="w-[80px]" data-testid="select-round-product-count-persistent">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: maxRoundProducts }, (_, i) => i + 1).map((n) => (
                              <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>

                    <RoundsTimeline
                      rounds={rounds}
                      activeRound={activeRound}
                      currentClass={currentClass}
                      onStartRound={handleStartRoundClick}
                      onEndRound={(roundId) => pedirEncerramento(roundId)}
                      onScheduleRound={handleScheduleRound}
                      onAddRound={() => addRoundMutation.mutate(selectedClass)}
                      onRemoveRound={(roundNumber) => removeRoundMutation.mutate({ classId: selectedClass, roundNumber })}
                      onUpdateMaxRounds={(maxRounds) => updateMaxRoundsMutation.mutate({ classId: selectedClass, maxRounds })}
                      onToggleLastRound={(round) => lastRoundMutation.mutate({ roundId: round.id, isLastRound: !round.isLastRound })}
                      lastRoundPending={lastRoundMutation.isPending}
                      startRoundPending={startRoundMutation.isPending}
                      endRoundPending={endRoundMutation.isPending}
                      addRoundPending={addRoundMutation.isPending}
                      removeRoundPending={removeRoundMutation.isPending}
                      updateMaxRoundsPending={updateMaxRoundsMutation.isPending}
                    />
                  </div>

                  {/* Acompanhamento de submissões da rodada ativa */}
                  {activeRound && (
                    <Card className="border-0 shadow-sm">
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <h3 className="font-semibold flex items-center gap-2 text-[#1447e6]">
                              <CircleDot className="h-5 w-5 animate-pulse" />
                              Rodada {activeRound.roundNumber} em andamento
                            </h3>
                            <p className="text-sm text-muted-foreground mt-1">
                              {submissionStats.submitted} de {submissionStats.total} equipes enviaram suas decisões
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="text-3xl font-bold text-[#1447e6]">{Math.round((submissionStats.submitted / Math.max(submissionStats.total, 1)) * 100)}%</div>
                            <p className="text-xs text-muted-foreground">concluído</p>
                          </div>
                        </div>
                        <Progress value={(submissionStats.submitted / Math.max(submissionStats.total, 1)) * 100} className="mt-4 h-2 bg-[#e4ebff] [&>div]:bg-[#1447e6]" />

                        {/* Equipes pendentes */}
                        {submissionStats.pending.length > 0 && (
                          <div className="mt-4 p-3 rounded-lg bg-[#fff3d6] border border-[#ffcc00]/50">
                            <p className="text-sm font-medium text-[#7a5300] flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4" />
                              Equipes sem envio: {submissionStats.pending.join(", ")}
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {!activeRound && (
                    <Card className="border-dashed">
                      <CardContent className="py-8 text-center">
                        <CirclePause className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                        <p className="text-muted-foreground">Nenhuma rodada ativa no momento</p>
                        <p className="text-sm text-muted-foreground mt-1">Inicie uma rodada para acompanhar as submissões</p>
                      </CardContent>
                    </Card>
                  )}

                  {/* Dados Econômicos */}
                  {economicData && (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Activity className="h-5 w-5" />
                          Dados Econômicos
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <p className="text-sm text-muted-foreground">Taxa USD/BRL</p>
                            <p className="text-xl font-bold">R$ {(economicData.exchangeRateUSD ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Tendência</p>
                            <div className="flex items-center gap-2">
                              {economicData.analysis?.trend === "up" && <TrendingUp className="h-5 w-5 text-[#1aa15c]" />}
                              {economicData.analysis?.trend === "down" && <TrendingDown className="h-5 w-5 text-[#e5352b]" />}
                              {economicData.analysis?.trend === "stable" && <Minus className="h-5 w-5 text-[#1447e6]" />}
                              <span className="font-medium capitalize">{economicData.analysis?.trend}</span>
                            </div>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Condição</p>
                            <Badge variant={economicData.analysis?.condition === "favorable" ? "default" : "secondary"}>
                              {economicData.analysis?.condition === "favorable" ? "Favorável" : "Neutra"}
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Análises Estratégicas Automáticas — Item 2 (2026-09):
                      também veio de "Configurar"; é conteúdo gerado por IA
                      para a rodada ativa, no mesmo espírito de Eventos de
                      Mercado logo abaixo. */}
                  {activeRound && teams.length > 0 && (
                    <Card className="border-primary/50">
                      <CardContent className="pt-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Sparkles className="h-5 w-5 text-primary" />
                              <h4 className="font-semibold">Análises Estratégicas Automáticas</h4>
                              <Badge variant="secondary">IA</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Gera (ou refaz) as análises SWOT, Porter, BCG e PESTEL da rodada ativa para todas as equipes. Nas turmas do motor competitivo, elas já são preparadas sozinhas antes da abertura.
                            </p>
                          </div>
                          <Button
                            onClick={() => setConfirmarGerarAnalises(activeRound.id)}
                            disabled={generateAnalysesMutation.isPending}
                            data-testid="button-generate-analyses"
                          >
                            {generateAnalysesMutation.isPending ? (
                              <>
                                <Activity className="h-4 w-4 mr-2 animate-spin" />
                                Gerando...
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-4 w-4 mr-2" />
                                Gerar Análises
                              </>
                            )}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Eventos de Mercado */}
                  {rounds.length > 0 && (
                    <Card>
                      <CardContent className="pt-6">
                        <MarketEventsManager classId={selectedClass} rounds={rounds} />
                      </CardContent>
                    </Card>
                  )}

                  {/* Marketing Mix */}
                  <Card>
                    <CardContent className="pt-6">
                      <MarketingMixOverview classId={selectedClass} />
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* ======== ABA: EQUIPES (Elenco, Alunos, Orçamentos) ========
                    Item 2 (problemas relatados pelo professor, 2026-09):
                    antes chamada "Acompanhar", misturava acompanhamento de
                    submissões (que agora mora em "Aula", junto do controle
                    de rodada) com gestão de equipe. Esta aba passou a reunir
                    só o que é "sobre uma equipe": membros, alunos, orçamento
                    e (abaixo) reset de decisões — que antes ficava, sem
                    relação nenhuma, dentro de "Configurar". */}
                <TabsContent value="equipes" className="mt-6 space-y-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Equipes</h2>
                    <p className="text-sm text-muted-foreground">Aqui você gerencia membros, alunos, orçamentos e decisões de cada equipe.</p>
                  </div>
                  {/* Barra de busca e ações */}
                  <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Buscar equipe..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                        data-testid="input-search-teams"
                      />
                    </div>
                    <Button onClick={() => { setNewStudentData({ ...newStudentData, classId: selectedClass }); setIsCreateStudentDialogOpen(true); }} data-testid="button-create-student">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Cadastrar Aluno
                    </Button>
                  </div>

                  {/* Lista de Equipes */}
                  {filteredTeams.length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed rounded-lg">
                      <Users className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">
                        {searchTerm ? "Nenhuma equipe encontrada" : "Nenhuma equipe criada ainda"}
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {filteredTeams.map((team: any) => (
                        <TeamCard
                          key={team.id}
                          team={team}
                          users={users}
                          isExpanded={expandedTeams[team.id] || false}
                          onToggle={(open) => setExpandedTeams({ ...expandedTeams, [team.id]: open })}
                          onAddMember={() => setAddMemberDialog({ open: true, teamId: team.id, teamName: team.name })}
                          onRemoveMember={(teamId, userId, userName) => setMemberToRemove({ teamId, userId, userName })}
                          onViewDecisions={() => setViewDecisionsTeam({ teamId: team.id, teamName: team.name, classId: selectedClass })}
                        />
                      ))}
                    </div>
                  )}

                  {/* Alunos Matriculados: movido para a aba "Alunos" (pedido do professor, out/2026). */}
                  <button type="button" onClick={() => setActiveTab("alunos")} className="w-full rounded-lg border px-4 py-3 text-left text-sm hover:bg-muted/50" data-testid="link-ver-alunos">
                    <span className="font-medium">Alunos matriculados:</span> {sortedEnrolledStudents.length}
                    {(() => {
                      const semEquipe = sortedEnrolledStudents.filter((s: any) => !getStudentTeam(s.id)).length;
                      return semEquipe > 0 ? ` · ${semEquipe} sem equipe` : "";
                    })()}
                    <span className="ml-2 text-primary">Ver na aba Alunos →</span>
                  </button>

                  {/* Orçamentos das Equipes */}
                  {teams.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">Orçamentos das Equipes</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="border rounded-lg overflow-hidden">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Equipe</TableHead>
                                <TableHead>Membros</TableHead>
                                <TableHead className="text-right">Orçamento (R$)</TableHead>
                                <TableHead className="text-right">Ações</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {teams.map((team: any) => (
                                <TableRow key={team.id}>
                                  <TableCell className="font-medium">{team.name}</TableCell>
                                  <TableCell><Badge variant="outline">{team.memberIds?.length || 0}</Badge></TableCell>
                                  <TableCell className="text-right">
                                    {/* Correção (2026-09): mesmo problema dos campos de
                                        orçamento padrão acima — <Input type="number">
                                        não formata como moeda (sem ponto de milhar nem
                                        vírgula decimal), diferente do restante da tela,
                                        que mostra o orçamento em R$ formatado. */}
                                    <FormattedMoneyInput
                                      value={teamBudgetEdits[team.id] ?? team.budget}
                                      onChange={(value) => {
                                        setTeamBudgetEdits({ ...teamBudgetEdits, [team.id]: value });
                                      }}
                                      onBlur={() => {
                                        const editedValue = teamBudgetEdits[team.id];
                                        if (editedValue !== undefined && editedValue !== team.budget && editedValue > 0) {
                                          updateTeamBudgetMutation.mutate({ teamId: team.id, budget: editedValue });
                                        }
                                      }}
                                      disabled={updateTeamBudgetMutation.isPending}
                                      className="w-32 text-right"
                                      testId={`input-budget-${team.id}`}
                                    />
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Button variant="ghost" size="sm" onClick={() => setTeamToDelete(team.id)} data-testid={`button-delete-team-${team.id}`}>
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {selectedClass && <AportesDaTurma classId={selectedClass} />}
                  {selectedClass && <ComunicadosDaTurma classId={selectedClass} />}
                  {selectedClass && <TermosCompromissoDaTurma classId={selectedClass} />}

                  {/* Reset de Decisões — Item 2 (2026-09): veio de dentro de
                      "Configurar", onde ficava sem relação com o resto do
                      que estava lá; é uma ação sobre uma equipe específica,
                      então mora aqui, perto do resto da gestão de equipe. */}
                  {teams.length > 0 && rounds.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                          <RefreshCw className="h-5 w-5" />
                          Gerenciamento de Decisões
                        </CardTitle>
                        <CardDescription>Resete as decisões de uma equipe para permitir que refaçam suas escolhas</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="border rounded-lg overflow-hidden">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Equipe</TableHead>
                                <TableHead>Resetar Decisões</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {teams.map((team: any) => (
                                <TableRow key={team.id}>
                                  <TableCell className="font-medium">{team.name}</TableCell>
                                  <TableCell>
                                    <Select
                                      onValueChange={(roundId) => {
                                        const round = rounds.find(r => r.id === roundId);
                                        if (round) setTeamToReset({ teamId: team.id, teamName: team.name, roundId, roundNumber: round.roundNumber, roundStatus: round.status });
                                      }}
                                    >
                                      <SelectTrigger className="w-[160px]" data-testid={`select-reset-round-${team.id}`}>
                                        <SelectValue placeholder="Selecionar rodada" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {rounds.map((round) => (
                                          <SelectItem key={round.id} value={round.id}>
                                            Rodada {round.roundNumber} ({round.status === 'active' ? 'Ativa' : round.status === 'completed' ? 'Concluída' : 'Bloqueada'})
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                {/* ======== ABA: CONFIGURAR ======== */}
                {/* ======== ABA: ALUNOS (pedido do professor, out/2026) ======== */}
                <TabsContent value="alunos" className="mt-6 space-y-6">
                  <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">Alunos</h2>
                      <p className="text-sm text-muted-foreground">Alunos da turma, agrupados por equipe. Cada equipe precisa ter de 3 a 5 alunos para as rodadas abrirem.</p>
                    </div>
                    <Button onClick={() => { setNewStudentData({ ...newStudentData, classId: selectedClass }); setIsCreateStudentDialogOpen(true); }} data-testid="button-create-student-alunos">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Cadastrar Aluno
                    </Button>
                  </div>
                  {/* Alunos Matriculados */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Alunos por equipe</CardTitle>
                      <CardDescription>
                        {sortedEnrolledStudents.length} {sortedEnrolledStudents.length === 1 ? "aluno" : "alunos"} na turma
                        {(() => {
                          const semEquipe = sortedEnrolledStudents.filter((s: any) => !getStudentTeam(s.id)).length;
                          return semEquipe > 0 ? ` · ${semEquipe} sem equipe` : "";
                        })()}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-2 mb-4">
                        <Select value={selectedStudentToAdd} onValueChange={setSelectedStudentToAdd} disabled={unenrolledStudents.length === 0}>
                          <SelectTrigger className="flex-1" data-testid="select-student-to-add">
                            <SelectValue placeholder={unenrolledStudents.length === 0 ? "Todos matriculados" : "Selecione um aluno"} />
                          </SelectTrigger>
                          <SelectContent>
                            {unenrolledStudents.map((student: any) => (
                              <SelectItem key={student.id} value={student.id}>{student.name} ({student.email})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          onClick={() => { if (selectedStudentToAdd && selectedClass) addStudentToClassMutation.mutate({ classId: selectedClass, studentId: selectedStudentToAdd }); }}
                          disabled={!selectedStudentToAdd || addStudentToClassMutation.isPending}
                          data-testid="button-add-student"
                        >
                          <UserPlus className="h-4 w-4 mr-2" />
                          Adicionar
                        </Button>
                      </div>

                      {sortedEnrolledStudents.length > 0 && (() => {
                        // Pedido do professor (out/2026): alunos agrupados por
                        // equipe — Equipe | Alunos na equipe | Nome de login.
                        const grupos = [...teams]
                          .sort((a: any, b: any) => (a.name || "").localeCompare(b.name || "", "pt-BR"))
                          .map((t: any) => ({
                            team: t,
                            alunos: sortedEnrolledStudents.filter((st: any) => t.memberIds?.includes(st.id)),
                          }))
                          .filter((g) => g.alunos.length > 0 || (g.team.memberIds?.length ?? 0) === 0);
                        const semEquipe = sortedEnrolledStudents.filter((st: any) => !getStudentTeam(st.id));
                        const acoes = (student: any) => (
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setPasswordResetStudent({ studentId: student.id, studentName: student.name, studentEmail: student.email })}
                                  data-testid={`button-reset-password-${student.id}`}
                                >
                                  <Key className="h-4 w-4 text-primary" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Redefinir Senha</TooltipContent>
                            </Tooltip>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setStudentToRemove({ studentId: student.id, studentName: student.name })}
                                  data-testid={`button-remove-student-${student.id}`}
                                >
                                  <UserMinus className="h-4 w-4 text-destructive" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Remover da Turma</TooltipContent>
                            </Tooltip>
                          </div>
                        );
                        const celulaEquipe = (nome: string, n: number, rowSpan: number, semTime: boolean) => {
                          const fora = !semTime && (n < MIN_ALUNOS_POR_EQUIPE || n > MAX_ALUNOS_POR_EQUIPE);
                          return (
                            <TableCell rowSpan={rowSpan} className="align-top font-medium border-r">
                              <div className="flex flex-col gap-1">
                                <span className="break-words">{nome}</span>
                                {semTime ? (
                                  <Badge variant="outline" className="w-fit gap-1 bg-[#fff3d6] text-[#7a5300] border-transparent">
                                    <AlertTriangle className="h-3 w-3" />
                                    {n} {n === 1 ? "aluno" : "alunos"}
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className={`w-fit gap-1 border-transparent ${fora ? "bg-[#fde8e6] text-[#b42318]" : "bg-[#e6f7ee] text-[#0f7a44]"}`}
                                    data-testid={`badge-team-size-${nome}`}
                                  >
                                    {fora ? <AlertTriangle className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                                    {n} {n === 1 ? "aluno" : "alunos"}{fora ? ` · precisa de ${MIN_ALUNOS_POR_EQUIPE} a ${MAX_ALUNOS_POR_EQUIPE}` : ""}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                          );
                        };
                        return (
                          <div className="border rounded-lg overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Equipe</TableHead>
                                  <TableHead>Alunos na equipe</TableHead>
                                  <TableHead>Nome de login</TableHead>
                                  <TableHead className="text-right">Ações</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {grupos.map(({ team: t, alunos }) =>
                                  alunos.length === 0 ? (
                                    <TableRow key={t.id}>
                                      {celulaEquipe(t.name, 0, 1, false)}
                                      <TableCell colSpan={3} className="text-muted-foreground text-sm">Equipe sem alunos</TableCell>
                                    </TableRow>
                                  ) : (
                                    alunos.map((student: any, i: number) => (
                                      <TableRow key={student.id}>
                                        {i === 0 && celulaEquipe(t.name, alunos.length, alunos.length, false)}
                                        <TableCell>
                                          {student.name}
                                          {t.leaderId === student.id && <span className="ml-1 text-[10px] font-semibold text-[#0f7a44]">(líder)</span>}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground break-all">{student.email}</TableCell>
                                        <TableCell className="text-right">{acoes(student)}</TableCell>
                                      </TableRow>
                                    ))
                                  )
                                )}
                                {semEquipe.map((student: any, i: number) => (
                                  <TableRow key={student.id}>
                                    {i === 0 && celulaEquipe("Sem equipe", semEquipe.length, semEquipe.length, true)}
                                    <TableCell>{student.name}</TableCell>
                                    <TableCell className="text-muted-foreground break-all">{student.email}</TableCell>
                                    <TableCell className="text-right">{acoes(student)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        );
                      })()}
                    </CardContent>
                  </Card>

                </TabsContent>

                <TabsContent value="configurar" className="mt-6 space-y-6">
                  {/* Item 2 (problemas relatados pelo professor, 2026-09):
                      esta aba misturava ações do dia a dia (agendar rodada,
                      gerar análises por IA, resetar decisões) com
                      configurações raras — agora só ficam aqui as raras:
                      mercado, acessos, comunicações e exclusão da turma. O
                      resto foi para "Aula" (operação de rodada) e "Equipes"
                      (reset de decisões, por ser uma ação sobre uma equipe). */}
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Configurações da Turma</h2>
                    <p className="text-sm text-muted-foreground">O que se mexe pouco: parâmetros de mercado, acessos, comunicações e exclusão da turma.</p>
                  </div>
                  <div className="space-y-4">

                  {/* Seção: Configuração de Mercado */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Settings className="h-5 w-5" />
                        Configuração de Mercado
                      </CardTitle>
                      <CardDescription>Tamanho de mercado, crescimento, concorrência e orçamento-base das equipes.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button variant="outline" onClick={() => setIsMarketDialogOpen(true)} data-testid="button-configure-market">
                        <Settings className="h-4 w-4 mr-2" />
                        Abrir Configurações de Mercado
                      </Button>
                    </CardContent>
                  </Card>

                  {/* Conjuntura Brasil usada pela IA (out/2026) */}
                  {selectedClass && <ConjunturaEditor classId={selectedClass} />}

                  {/* Seção: Relatório de Acessos */}
                  <Collapsible className="border rounded-lg">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="w-full justify-between p-4 h-auto" data-testid="button-expand-access-logs">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-5 w-5" />
                          <span className="font-medium">Relatório de Acessos</span>
                        </div>
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-4">
                      <AccessLogsReport classId={selectedClass} rounds={rounds} teams={teams} />
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Seção: E-mails de atenção (pendência 22) */}
                  <Collapsible className="border rounded-lg">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="w-full justify-between p-4 h-auto" data-testid="button-expand-emails-atencao">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5" />
                          <span className="font-medium">E-mails de atenção da rodada encerrada</span>
                          <ContadorEmailsDeAtencao classId={selectedClass} />
                        </div>
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-4">
                      <EmailsDeAtencao classId={selectedClass} />
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Seção: Comunicação por Email */}
                  <Collapsible className="border rounded-lg">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="w-full justify-between p-4 h-auto" data-testid="button-expand-email">
                        <div className="flex items-center gap-2">
                          <Mail className="h-5 w-5" />
                          <span className="font-medium">Enviar Email para Equipes</span>
                        </div>
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-4">
                      <SendEmailToTeams classId={selectedClass} teams={teams} className={currentClass.name} />
                    </CollapsibleContent>
                  </Collapsible>

                  {/* Seção: Zona de Perigo */}
                  <Card className="border-destructive/50">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2 text-destructive">
                        <AlertTriangle className="h-5 w-5" />
                        Zona de Perigo
                      </CardTitle>
                      <CardDescription>
                        Ações irreversíveis. Exclua esta turma apenas se tiver certeza — todos os dados (equipes, alunos, rodadas e decisões) serão apagados permanentemente.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div>
                          <p className="text-sm font-medium">Excluir turma "{currentClass.name}"</p>
                          <p className="text-sm text-muted-foreground">Esta ação não pode ser desfeita.</p>
                        </div>
                        <Button
                          variant="destructive"
                          onClick={() => setClassToDelete(selectedClass)}
                          data-testid="button-delete-class"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Excluir Turma
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                  </div>
                </TabsContent>

                {/* ======== ABA: ANALISAR (Resultados, Rankings, Notas) ======== */}
                <TabsContent value="analisar" className="mt-6 space-y-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">Analisar Resultados</h2>
                    <p className="text-sm text-muted-foreground">Aqui você analisa o desempenho após encerrar a rodada.</p>
                  </div>
                  {/* Ranking */}
                  {rankingResults.length > 0 && lastCompletedRound && (
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 flex-wrap">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Trophy className="h-5 w-5 text-[#ffcc00]" />
                          Ranking - Rodada {lastCompletedRound.roundNumber}
                        </CardTitle>
                        <BulkFeedbackButton
                          teams={rankingResults.map((result: any) => ({
                            teamId: result.teamId,
                            teamName: result.companyName || result.teamName,
                          }))}
                          roundId={lastCompletedRound.id}
                        />
                      </CardHeader>
                      <CardContent>
                        <div className="border rounded-lg overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Equipe</TableHead>
                                <TableHead className="text-right">Receita</TableHead>
                                <TableHead className="text-right">Lucro</TableHead>
                                <TableHead className="text-right">ROI</TableHead>
                                <TableHead className="text-right">Market Share</TableHead>
                                <TableHead className="text-right">Feedback</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {[...rankingResults].sort((a, b) => b.profit - a.profit).map((result: any, index: number) => (
                                <TableRow key={result.id}>
                                  <TableCell className="font-medium">
                                    {index === 0 && <Trophy className="h-4 w-4 text-[#c9871a] inline mr-1" />}
                                    {index + 1}
                                  </TableCell>
                                  <TableCell>
                                    <div>
                                      <p className="font-medium">{result.companyName || result.teamName}</p>
                                      {result.companyName && <p className="text-xs text-muted-foreground">{result.teamName}</p>}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right">R$ {result.revenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                  <TableCell className="text-right">
                                    <span className={result.profit > 0 ? "text-[#1aa15c]" : "text-[#e5352b]"}>
                                      R$ {result.profit.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-right">{result.roi.toFixed(1)}%</TableCell>
                                  <TableCell className="text-right">{result.marketShare.toFixed(1)}%</TableCell>
                                  <TableCell className="text-right">
                                    <FeedbackButton
                                      teamId={result.teamId}
                                      roundId={lastCompletedRound.id}
                                      teamName={result.companyName || result.teamName}
                                      hasFeedback={feedbackMap.get(result.teamId) || false}
                                      isLoadingFeedbacks={feedbacksLoading}
                                      isFetchingFeedbacks={feedbacksFetching}
                                    />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Relatório de Alinhamento */}
                  {teams.length > 0 && (
                    <AlignmentTeamReport classId={selectedClass} lastCompletedRound={lastCompletedRound || null} />
                  )}

                  {/* Relatório de semelhança (out/2026): só o professor vê */}
                  {teams.length > 0 && <RelatorioSemelhanca classId={selectedClass} rounds={rounds} />}

                  {/* Feedback Automático por Equipe */}
                  {teams.length > 0 && lastCompletedRound && (
                    <FeedbackAccordionSection 
                      teams={teams} 
                      roundId={lastCompletedRound.id} 
                    />
                  )}

                  {/* Mensagem quando não há resultados */}
                  {!lastCompletedRound && (
                    <div className="text-center py-12 border-2 border-dashed rounded-lg">
                      <Trophy className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Nenhuma rodada concluída ainda</p>
                      <p className="text-sm text-muted-foreground mt-1">Os resultados aparecerão após a primeira rodada ser encerrada</p>
                    </div>
                  )}

                  {/* Sistema de Notas */}
                  {rounds.filter(r => r.status === "completed" && !r.isPractice).length > 0 && (
                    <>
                      <div className="pt-4 border-t">
                        <h3 className="text-base font-medium flex items-center gap-2 mb-4">
                          <Award className="h-5 w-5" />
                          Sistema de Notas
                        </h3>
                      </div>
                      <GradesRanking 
                        classId={selectedClass} 
                        teams={teams} 
                        rounds={rounds}
                        users={users}
                      />
                      <div className="mt-6">
                        <AvaliacaoAprendizagem classId={selectedClass} />
                      </div>
                    </>
                  )}
                </TabsContent>
              </div>
            </Tabs>
          </>
        )}
      </div>

      {/* ======== DIALOGS E MODAIS ======== */}
      
      {/* Dialog para criar nova turma */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-create-class">
          <DialogHeader>
            <DialogTitle>Criar Nova Turma</DialogTitle>
            <DialogDescription>Configure os parâmetros iniciais da turma</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome da Turma *</Label>
                <Input id="name" value={newClass.name} onChange={(e) => setNewClass({ ...newClass, name: e.target.value })} placeholder="Ex: Marketing 2025-1" data-testid="input-class-name" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="maxRounds">Número de Rodadas</Label>
                <Input id="maxRounds" type="number" min={1} max={52} value={newClass.maxRounds} onChange={(e) => setNewClass({ ...newClass, maxRounds: parseInt(e.target.value) || 10 })} data-testid="input-max-rounds" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="course">Curso da turma *</Label>
              <Select value={newClass.course} onValueChange={(value) => setNewClass({ ...newClass, course: value })}>
                <SelectTrigger id="course" data-testid="select-course">
                  <SelectValue placeholder="Selecione o curso" />
                </SelectTrigger>
                <SelectContent>
                  {CURSOS.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Aparece no termo de ciência que o aluno assina no primeiro acesso.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sector">Setor de Mercado</Label>
                <Select value={newClass.sector} onValueChange={(value) => setNewClass({ ...newClass, sector: value })}>
                  <SelectTrigger id="sector" data-testid="select-sector">
                    <SelectValue placeholder="Selecione o setor" />
                  </SelectTrigger>
                  <SelectContent>
                    {marketSectors.filter((sector: any) => sector.disponivel !== false).map((sector: any) => (
                      <SelectItem key={sector.id} value={sector.id}>{sector.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="businessType">Tipo de Comércio</Label>
                <Select value={newClass.businessType} onValueChange={(value) => setNewClass({ ...newClass, businessType: value })}>
                  <SelectTrigger id="businessType" data-testid="select-business-type">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {businessTypes.map((type: any) => (
                      <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="defaultBudget">Orçamento Padrão (R$)</Label>
                {/* Correção (2026-09): campo era <Input type="number">, que o
                    navegador sempre exibe como dígitos puros — sem separador de
                    milhar nem vírgula decimal (HTML não permite formatação de
                    moeda dentro de um input numérico nativo). Trocado pelo
                    componente já usado em decisoes.tsx, que mantém o valor
                    formatado (R$ X.XXX,XX) enquanto edita. */}
                <FormattedMoneyInput id="defaultBudget" value={newClass.defaultBudget} onChange={(value) => setNewClass({ ...newClass, defaultBudget: value || 100000 })} testId="input-default-budget" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="competitionLevel">Nível de Concorrência</Label>
                <Select value={newClass.competitionLevel} onValueChange={(value) => setNewClass({ ...newClass, competitionLevel: value })}>
                  <SelectTrigger id="competitionLevel" data-testid="select-competition-level">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {competitionLevels.map((level: any) => (
                      <SelectItem key={level.id} value={level.id}>{level.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
            <Button onClick={() => createClassMutation.mutate(newClass)} disabled={!newClass.name || !newClass.course || createClassMutation.isPending} data-testid="button-submit-class">
              {createClassMutation.isPending ? "Criando..." : "Criar Turma"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para configurar mercado */}
      <Dialog open={isMarketDialogOpen} onOpenChange={setIsMarketDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-market-config">
          <DialogHeader>
            <DialogTitle>Configurações de Mercado</DialogTitle>
            <DialogDescription>Ajuste os parâmetros de mercado da turma</DialogDescription>
          </DialogHeader>
          {marketConfigEdits && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Curso da turma</Label>
                <Select value={marketConfigEdits.course} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, course: value })}>
                  <SelectTrigger data-testid="select-edit-course"><SelectValue placeholder="Selecione o curso" /></SelectTrigger>
                  <SelectContent>
                    {CURSOS.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Vale para os termos de ciência assinados depois da mudança; os já assinados não mudam.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Setor</Label>
                  <Select value={marketConfigEdits.sector} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, sector: value })}>
                    <SelectTrigger data-testid="select-edit-sector"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {marketSectors.filter((s: any) => s.disponivel !== false || s.id === marketConfigEdits.sector).map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tipo de Comércio</Label>
                  <Select value={marketConfigEdits.businessType} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, businessType: value })}>
                    <SelectTrigger data-testid="select-edit-business-type"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {businessTypes.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {/* Dados reais do setor (pedido do professor, out/2026): estes três
                  campos não tinham onde ser preenchidos e apareciam zerados para
                  os alunos. O botão traz os números da tabela de setores, com fonte. */}
              {(() => {
                const setor = marketSectors.find((s: any) => s.id === marketConfigEdits.sector);
                const fmtBi = (v: number) => `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
                return (
                  <div className="space-y-4 rounded-lg border p-4" data-testid="market-real-data">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="text-sm">
                        <p className="font-medium">Dados reais do setor</p>
                        {setor?.fonte ? (
                          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                            <li>Tamanho: {fmtBi(setor.marketSize)} — {setor.fonte.tamanho}{setor.fonte.estimativa ? " (estimativa)" : ""}</li>
                            <li>Crescimento: {setor.growthRate.toLocaleString("pt-BR")}% ao ano — {setor.fonte.crescimento}</li>
                            {setor.consumidoresPotenciais ? <li>Consumidores potenciais: {setor.consumidoresPotenciais.toLocaleString("pt-BR")} — {setor.fonteConsumidores}</li> : null}
                          </ul>
                        ) : (
                          <p className="mt-1 text-xs text-muted-foreground">Escolha o setor para ver os dados de referência.</p>
                        )}
                      </div>
                      {setor?.fonte && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setMarketConfigEdits({
                            ...marketConfigEdits,
                            marketSize: setor.marketSize,
                            marketGrowthRate: setor.growthRate,
                            targetConsumers: setor.consumidoresPotenciais ?? marketConfigEdits.targetConsumers,
                          })}
                          data-testid="button-fill-real-data"
                        >
                          Preencher com dados reais do setor
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Tamanho do Mercado (R$)</Label>
                        <FormattedMoneyInput value={marketConfigEdits.marketSize || 0} onChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, marketSize: value > 0 ? value : null })} testId="input-edit-market-size" />
                      </div>
                      <div className="space-y-2">
                        <Label>Crescimento (% ao ano)</Label>
                        <Input type="number" step="0.1" value={marketConfigEdits.marketGrowthRate ?? ""} onChange={(e) => setMarketConfigEdits({ ...marketConfigEdits, marketGrowthRate: e.target.value === "" ? 0 : parseFloat(e.target.value) })} data-testid="input-edit-growth" />
                      </div>
                      <div className="space-y-2">
                        <Label>Consumidores Potenciais</Label>
                        <FormattedNumberInput value={marketConfigEdits.targetConsumers || 0} onChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, targetConsumers: value > 0 ? Math.round(value) : null })} testId="input-edit-target-consumers" />
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Orçamento Padrão (R$)</Label>
                  {/* Correção (2026-09): mesmo problema do campo irmão em
                      "Criar Turma" — <Input type="number"> não formata como
                      moeda (sem ponto de milhar nem vírgula decimal). */}
                  <FormattedMoneyInput value={marketConfigEdits.defaultBudget} onChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, defaultBudget: value || 100000 })} testId="input-edit-default-budget" />
                </div>
                <div className="space-y-2">
                  <Label>Nível de Concorrência</Label>
                  <Select value={marketConfigEdits.competitionLevel} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, competitionLevel: value })}>
                    <SelectTrigger data-testid="select-edit-competition"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {competitionLevels.map((l: any) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Número de Concorrentes</Label>
                  <Input type="number" value={marketConfigEdits.numberOfCompetitors ?? ""} onChange={(e) => setMarketConfigEdits({ ...marketConfigEdits, numberOfCompetitors: e.target.value ? parseInt(e.target.value) : null })} data-testid="input-edit-num-competitors" />
                </div>
                <div className="space-y-2">
                  {/* Item 2 (problemas relatados pelo professor, 2026-09): rótulo corrigido de
                      "Concentração de Mercado" para "Estrutura de Mercado" — as opções abaixo
                      (Monopólio, Oligopólio, Concorrência Monopolística, Concorrência Perfeita,
                      Fragmentado) são categorias de estrutura de mercado, não de concentração
                      (que se mede por índices como HHI/CR4). O campo interno (marketConcentration,
                      na URL da API e no banco) não foi renomeado — só o texto visível. */}
                  <Label>Estrutura de Mercado</Label>
                  <Select value={marketConfigEdits.marketConcentration} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, marketConcentration: value })}>
                    <SelectTrigger data-testid="select-edit-market-concentration"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monopolio">Monopólio</SelectItem>
                      <SelectItem value="oligopolio">Oligopólio</SelectItem>
                      <SelectItem value="concorrencia_monopolistica">Concorrência Monopolística</SelectItem>
                      <SelectItem value="concorrencia_perfeita">Concorrência Perfeita</SelectItem>
                      <SelectItem value="fragmentado">Fragmentado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Força dos Concorrentes</Label>
                <Select value={marketConfigEdits.competitorStrength} onValueChange={(value) => setMarketConfigEdits({ ...marketConfigEdits, competitorStrength: value })}>
                  <SelectTrigger data-testid="select-edit-competitor-strength"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fraca">Fraca</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="forte">Forte</SelectItem>
                    <SelectItem value="muito_forte">Muito Forte</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsMarketDialogOpen(false)} data-testid="button-close-market-dialog">Cancelar</Button>
            <Button
              onClick={() => {
                if (selectedClass && marketConfigEdits) {
                  updateMarketConfigMutation.mutate({ classId: selectedClass, ...marketConfigEdits });
                }
              }}
              disabled={updateMarketConfigMutation.isPending}
              data-testid="button-save-market-config"
            >
              {updateMarketConfigMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para adicionar membro à equipe */}
      <Dialog open={addMemberDialog.open} onOpenChange={(open) => !open && setAddMemberDialog({ open: false, teamId: null, teamName: "" })}>
        <DialogContent data-testid="dialog-add-team-member">
          <DialogHeader>
            <DialogTitle>Adicionar Membro</DialogTitle>
            <DialogDescription>Adicione um aluno à equipe "{addMemberDialog.teamName}"</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Email do Aluno</Label>
              <Input type="email" placeholder="aluno@email.com" value={newMemberEmail} onChange={(e) => setNewMemberEmail(e.target.value)} data-testid="input-member-email" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setAddMemberDialog({ open: false, teamId: null, teamName: "" }); setNewMemberEmail(""); }} data-testid="button-cancel-add-member">Cancelar</Button>
            <Button
              onClick={() => { if (addMemberDialog.teamId && newMemberEmail) addTeamMemberMutation.mutate({ teamId: addMemberDialog.teamId, email: newMemberEmail }); }}
              disabled={!newMemberEmail || addTeamMemberMutation.isPending}
              data-testid="button-submit-add-member"
            >
              {addTeamMemberMutation.isPending ? "Adicionando..." : "Adicionar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rodadas semanais (out/2026): datas da rodada no calendário */}
      <DialogoDatasRodada
        open={isScheduleDialogOpen}
        onOpenChange={(open) => { setIsScheduleDialogOpen(open); if (!open) setRoundBeingScheduled(null); }}
        round={rounds.find((r) => r.id === roundBeingScheduled) ?? null}
        rodadas={rounds}
        pending={scheduleRoundMutation.isPending}
        onSalvar={({ inicio, fim, isPractice, productCount }) => { if (roundBeingScheduled) scheduleRoundMutation.mutate({ roundId: roundBeingScheduled, inicio, fim, isPractice, productCount }); }}
        maxProdutos={maxRoundProducts}
        onRemover={() => { if (roundBeingScheduled) scheduleRoundMutation.mutate({ roundId: roundBeingScheduled, clear: true }); }}
      />

      <DialogoIniciarRodada
        open={showStartRoundDialog}
        onOpenChange={setShowStartRoundDialog}
        numeroRodada={(currentClass?.currentRound ?? 0) + 1}
        rodadas={rounds}
        pending={startRoundMutation.isPending}
        onConfirmar={(fim, isPractice) => { if (selectedClass) startRoundMutation.mutate({ classId: selectedClass, fim, isPractice }); }}
      />

      {/* Dialog para cadastrar novo aluno */}
      <Dialog open={isCreateStudentDialogOpen} onOpenChange={setIsCreateStudentDialogOpen}>
        <DialogContent data-testid="dialog-create-student">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Cadastrar Novo Aluno
            </DialogTitle>
            <DialogDescription>O aluno será automaticamente aprovado</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome Completo *</Label>
              <Input value={newStudentData.name} onChange={(e) => setNewStudentData({ ...newStudentData, name: e.target.value })} placeholder="Nome do aluno" data-testid="input-student-name" />
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input type="email" value={newStudentData.email} onChange={(e) => setNewStudentData({ ...newStudentData, email: e.target.value })} placeholder="email@exemplo.com" data-testid="input-student-email" />
            </div>
            <div className="space-y-2">
              <Label>Senha Inicial *</Label>
              <Input type="password" value={newStudentData.password} onChange={(e) => setNewStudentData({ ...newStudentData, password: e.target.value })} placeholder="Senha inicial" data-testid="input-student-password" />
            </div>
            <div className="space-y-2">
              <Label>Matricular na Turma</Label>
              <Select value={newStudentData.classId || "none"} onValueChange={(value) => setNewStudentData({ ...newStudentData, classId: value === "none" ? null : value })}>
                <SelectTrigger data-testid="select-student-class"><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não matricular ainda</SelectItem>
                  {classes.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsCreateStudentDialogOpen(false); setNewStudentData({ name: "", email: "", password: "", classId: "" }); }}>Cancelar</Button>
            <Button
              onClick={() => createStudentMutation.mutate(newStudentData)}
              disabled={!newStudentData.name || !newStudentData.email || !newStudentData.password || createStudentMutation.isPending}
              data-testid="button-submit-create-student"
            >
              {createStudentMutation.isPending ? "Cadastrando..." : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Item 5 (problema relatado pelo professor, 2026-09): aviso não-bloqueante
          antes de iniciar uma rodada, quando algo comum de esquecer não foi
          configurado. Acionado por handleStartRoundClick, chamado pelos três
          lugares que iniciam uma rodada (botão de início rápido no cabeçalho,
          card de ação principal e "Gerenciamento de Rodadas"). */}
      <AlertDialog open={showPreRoundWarnings} onOpenChange={setShowPreRoundWarnings}>
        <AlertDialogContent data-testid="dialog-pre-round-warnings">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[#c88a00]" />
              Antes de iniciar a rodada
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-foreground">
                <p>Encontrei alguns pontos que podem precisar de atenção antes de começar:</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  {preRoundWarnings.map((warning, i) => (
                    <li key={i}>{warning}</li>
                  ))}
                </ul>
                <p className="text-muted-foreground">Se for intencional (por exemplo, uma turma de teste), pode iniciar mesmo assim.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-start-round-warning">Corrigir agora</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowPreRoundWarnings(false);
                setShowStartRoundDialog(true);
              }}
              data-testid="button-confirm-start-round-anyway"
            >
              Iniciar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialogs de confirmação */}
      <AlertDialog open={!!confirmarEncerramento} onOpenChange={(open) => !open && !endRoundMutation.isPending && setConfirmarEncerramento(null)}>
        <AlertDialogContent data-testid="dialog-encerrar-rodada">
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar a rodada agora?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>O sistema calcula os resultados de todas as equipes e a rodada não pode ser reaberta.</p>
                {submissionStats.total === 0 ? (
                  <p>A turma ainda não tem equipes formadas.</p>
                ) : submissionStats.pending.length > 0 ? (
                  <p className="font-medium text-[#b42318]">
                    {submissionStats.pending.length} de {submissionStats.total} equipe(s) ainda não enviaram a decisão e ficarão com nota 0 nesta rodada: {submissionStats.pending.join(", ")}.
                  </p>
                ) : (
                  <p>Todas as equipes enviaram a decisão.</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={endRoundMutation.isPending} data-testid="button-cancel-encerrar">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); if (confirmarEncerramento) endRoundMutation.mutate(confirmarEncerramento); }}
              disabled={endRoundMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-encerrar"
            >
              {endRoundMutation.isPending ? "Encerrando..." : "Encerrar rodada"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmarGerarAnalises} onOpenChange={(open) => !open && setConfirmarGerarAnalises(null)}>
        <AlertDialogContent data-testid="dialog-gerar-analises">
          <AlertDialogHeader>
            <AlertDialogTitle>Refazer as análises da rodada?</AlertDialogTitle>
            <AlertDialogDescription>
              A IA gera de novo as análises estratégicas da rodada ativa para todas as equipes. Use quando a preparação automática falhou. Pode levar alguns minutos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-gerar-analises">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (confirmarGerarAnalises) generateAnalysesMutation.mutate(confirmarGerarAnalises); setConfirmarGerarAnalises(null); }}
              data-testid="button-confirm-gerar-analises"
            >
              Refazer análises
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!classToDelete} onOpenChange={(open) => !open && setClassToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão da turma</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir a turma "{classes.find((c) => c.id === classToDelete)?.name ?? ""}"? Todas as equipes, alunos, rodadas e decisões associadas serão apagados permanentemente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-class">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => classToDelete && deleteClassMutation.mutate(classToDelete)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-delete-class">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!teamToDelete} onOpenChange={(open) => !open && setTeamToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza que deseja excluir esta equipe?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-team">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => teamToDelete && deleteTeamMutation.mutate(teamToDelete)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-delete-team">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => !open && setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar remoção</AlertDialogTitle>
            <AlertDialogDescription>Remover {memberToRemove?.userName} da equipe?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-remove-member">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => memberToRemove && removeMemberMutation.mutate({ teamId: memberToRemove.teamId, userId: memberToRemove.userId })} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-remove-member">
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!studentToRemove} onOpenChange={(open) => !open && setStudentToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar remoção</AlertDialogTitle>
            <AlertDialogDescription>Remover {studentToRemove?.studentName} da turma?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-remove-student">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (studentToRemove) {
                  const classIdToUse = studentToRemove.classId || selectedClass;
                  if (classIdToUse) removeStudentFromClassMutation.mutate({ classId: classIdToUse, studentId: studentToRemove.studentId });
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-remove-student"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!teamToReset} onOpenChange={(open) => !open && setTeamToReset(null)}>
        <AlertDialogContent data-testid="dialog-reset-decisions">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-[#ff8c1a]" />
              Resetar Decisões
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>Resetar decisões de <strong>{teamToReset?.teamName}</strong> (Rodada {teamToReset?.roundNumber})?</p>
              <p className="text-xs text-muted-foreground">Isso apagará: Análises Estratégicas, Recomendações IA, Mix de Marketing, Configuração de Produtos e os Resultados já calculados para esta equipe nesta rodada.</p>
              {/* Inconsistência de auditoria (2026-09), item 5: resetar
                  decisões de uma rodada já "completed" apagava também os
                  resultados calculados a partir delas, sem nenhum aviso —
                  o professor só percebia depois, ao ver o resultado da
                  equipe sumir do fechamento da rodada. Não bloqueamos a
                  ação (pode ser intencional, ex.: corrigir um erro depois
                  de fechar a rodada), mas agora ela é clara sobre a
                  consequência antes de confirmar. */}
              {teamToReset?.roundStatus === "completed" && (
                <p className="text-xs font-semibold text-destructive">
                  Atenção: esta rodada já está concluída. Resultados, ranking e feedback já gerados para esta equipe nesta rodada serão apagados junto com as decisões.
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-reset">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => teamToReset && resetTeamDecisionsMutation.mutate({ teamId: teamToReset.teamId, roundId: teamToReset.roundId })}
              disabled={resetTeamDecisionsMutation.isPending}
              className="bg-[#ff8c1a] text-white hover:bg-[#e07800]"
              data-testid="button-confirm-reset"
            >
              {resetTeamDecisionsMutation.isPending ? "Resetando..." : "Confirmar Reset"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog para visualizar decisões da equipe */}
      {viewDecisionsTeam && (
        <TeamDecisionsViewer
          teamId={viewDecisionsTeam.teamId}
          teamName={viewDecisionsTeam.teamName}
          classId={viewDecisionsTeam.classId}
          rounds={rounds}
          onClose={() => setViewDecisionsTeam(null)}
        />
      )}

      {/* Dialog de confirmação para redefinir senha */}
      <AlertDialog open={!!passwordResetStudent} onOpenChange={(open) => !open && setPasswordResetStudent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Key className="h-5 w-5 text-primary" />
              Redefinir Senha
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>Deseja gerar uma senha temporária para <strong>{passwordResetStudent?.studentName}</strong>?</p>
              <p className="text-xs text-muted-foreground">
                Email: {passwordResetStudent?.studentEmail}
              </p>
              <p className="text-xs text-muted-foreground">
                A senha temporária expira em 1 hora. O aluno deverá alterá-la após o primeiro login.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-reset-password">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => passwordResetStudent && resetPasswordMutation.mutate(passwordResetStudent.studentId)}
              disabled={resetPasswordMutation.isPending}
              data-testid="button-confirm-reset-password"
            >
              {resetPasswordMutation.isPending ? "Gerando..." : "Gerar Senha"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog com a senha temporária gerada */}
      <Dialog open={!!generatedPassword} onOpenChange={(open) => !open && setGeneratedPassword(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1aa15c]">
              <CheckCircle2 className="h-5 w-5" />
              Senha Temporária Gerada
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Aluno:</p>
              <p className="font-medium">{generatedPassword?.userName}</p>
              <p className="text-sm text-muted-foreground">{generatedPassword?.userEmail}</p>
            </div>
            <div className="p-4 bg-primary/10 border-2 border-primary rounded-lg text-center">
              <p className="text-sm text-muted-foreground mb-2">Senha Temporária:</p>
              <p className="text-2xl font-mono font-bold tracking-widest text-primary" data-testid="text-temporary-password">
                {generatedPassword?.password}
              </p>
            </div>
            <div className="text-sm text-muted-foreground space-y-1">
              <p className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#ff8c1a]" />
                A senha expira em 1 hora
              </p>
              <p className="text-xs">
                Informe esta senha ao aluno. Após o login, ele deverá criar uma nova senha.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setGeneratedPassword(null)} data-testid="button-close-password-dialog">
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


/** Dez/2026 (item 11.1, turmas novas): pedidos de aporte de verba das equipes (só leitura). */
// Dez/2026 (item 11.2; turmas novas): memorandos da diretoria e cartas do
// conselho de cada equipe, com quem abriu e a resposta ao conselho.
function ComunicadosDaTurma({ classId }: { classId: string }) {
  const { data: equipes = [] } = useQuery<any[]>({ queryKey: [`/api/professor/comunicados/${classId}`] });
  if (equipes.length === 0) return null;
  return (
    <Card data-testid="card-comunicados-turma">
      <CardHeader>
        <CardTitle className="text-base">Memorandos da diretoria e cartas do conselho</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {equipes.map((e) => (
          <div key={e.equipe} className="rounded-md border p-3 space-y-2">
            <p className="font-medium">{e.equipe}</p>
            {e.intervencao?.ativa && (
              <p className="text-[#b42318]" data-testid="intervencao-ativa">
                Sob intervenção do conselho desde a carta da Rodada {e.intervencao.desdeRodada}: usa no máximo 80% da verba e não pode pedir aporte.
              </p>
            )}
            {e.comunicados.map((c: any) => (
              <div key={c.id} className="border-t pt-2 space-y-1">
                <p>{c.titulo}</p>
                <p className="text-muted-foreground">Abriram ({c.abriram.length} de {e.membros}): {c.abriram.length ? c.abriram.join(", ") : "ninguém"}</p>
                {c.exigeResposta && (c.resposta
                  ? <p className="whitespace-pre-wrap"><span className="text-muted-foreground">Resposta ({c.resposta.autor}): </span>{c.resposta.texto}</p>
                  : <p className="text-[#b42318]">Ainda sem resposta ao conselho.</p>)}
              </div>
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// Dez/2026 (item 11.4): verificação de leitura do relatório gerencial e
// termos de ciência dos alunos que acertaram as perguntas (turmas novas).
async function baixarTermoCiencia(classId: string, roundId: string, userId: string) {
  return baixarPdfDoProfessor(`/api/professor/termo-ciencia/${classId}/${roundId}/${userId}`);
}

async function baixarPdfDoProfessor(endereco: string) {
  const res = await fetch(endereco, { credentials: "include" });
  if (!res.ok) {
    let msg = "Não foi possível baixar o PDF.";
    try { msg = (await res.json()).error || msg; } catch { /* sem JSON */ }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const nome = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "Termo_ciencia.pdf";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Dez/2026 (pendência 24): termos de ciência, compromisso e avaliação
// acadêmica aceitos pelos alunos (turmas novas).
function TermosCompromissoDaTurma({ classId }: { classId: string }) {
  const { toast } = useToast();
  const { data } = useQuery<{ ativo: boolean; alunos: any[] }>({ queryKey: [`/api/professor/termos-compromisso/${classId}`] });
  if (!data?.ativo) return null;
  const aceitos = data.alunos.filter((a) => a.aceitoEm).length;
  const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <Card data-testid="card-termos-compromisso">
      <CardHeader>
        <CardTitle className="text-base">Termos de ciência, compromisso e avaliação acadêmica ({aceitos} de {data.alunos.length} alunos)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {data.alunos.length === 0 && <p className="text-muted-foreground">Nenhum aluno na turma ainda.</p>}
        {data.alunos.map((a) => (
          <div key={a.userId} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 first:border-t-0 first:pt-0">
            <span className={a.aceitoEm ? "" : "text-muted-foreground"}>
              {a.nome ?? a.cadastro}{a.aceitoEm ? ` · assinado em ${quando(a.aceitoEm)}` : " · ainda não aceitou o termo"}
            </span>
            {a.aceitoEm && (
              <Button size="sm" variant="outline" data-testid={`button-termo-compromisso-${a.userId}`}
                onClick={() => baixarPdfDoProfessor(`/api/professor/termo-compromisso/${classId}/${a.userId}`).catch((err) => toast({ title: "Erro", description: err.message, variant: "destructive" }))}>
                <FileText className="mr-2 h-4 w-4" />
                Baixar PDF
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function VerificacaoLeituraDaTurma({ classId }: { classId: string }) {
  const { toast } = useToast();
  const { data: equipes = [] } = useQuery<any[]>({ queryKey: [`/api/professor/verificacao-leitura/${classId}`] });
  const { data: termos = [] } = useQuery<any[]>({ queryKey: [`/api/professor/termos-ciencia/${classId}`] });
  if (equipes.length === 0 && termos.length === 0) return null;
  const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <Card data-testid="card-verificacao-leitura-turma">
      <CardHeader>
        <CardTitle className="text-base">Leitura do relatório gerencial e termos de ciência</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {equipes.map((e) => (
          <div key={e.equipe} className="rounded-md border p-3 space-y-1">
            <p className="font-medium">{e.equipe} · relatório da Rodada {e.rodadaRelatorio}</p>
            {e.alunos.map((a: any) => (
              <p key={a.nome} className={a.aprovado ? "" : "text-muted-foreground"}>
                {a.nome}: {a.baixou ? "baixou o relatório" : "não baixou o relatório"}
                {" · "}
                {a.aprovado ? `acertou as perguntas (${a.tentativas} ${a.tentativas === 1 ? "tentativa" : "tentativas"})` : a.tentativas ? `ainda não acertou (${a.tentativas} ${a.tentativas === 1 ? "tentativa" : "tentativas"}; última: ${a.ultima.acertos} de ${a.ultima.total})` : "não respondeu"}
              </p>
            ))}
          </div>
        ))}
        {termos.length > 0 && (
          <div className="rounded-md border p-3 space-y-2">
            <p className="font-medium">Termos de ciência (PDF para imprimir)</p>
            {termos.map((t) => (
              <div key={`${t.relatorioRoundId}-${t.userId}`} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <span>Rodada {t.rodadaRelatorio} · {t.equipe} · {t.aluno} · {quando(t.aprovadoEm)}</span>
                <Button size="sm" variant="outline" data-testid={`button-termo-${t.userId}`}
                  onClick={() => baixarTermoCiencia(classId, t.relatorioRoundId, t.userId).catch((err) => toast({ title: "Erro", description: err.message, variant: "destructive" }))}>
                  <FileText className="mr-2 h-4 w-4" />
                  Baixar PDF
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AportesDaTurma({ classId }: { classId: string }) {
  const { data: aportes = [] } = useQuery<any[]>({ queryKey: [`/api/professor/aportes/${classId}`] });
  if (aportes.length === 0) return null;
  const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const status: Record<string, string> = { proposto: "Aguardando a equipe", aceito: "Aceito", "recusado-pela-equipe": "Recusado pela equipe", negado: "Negado" };
  return (
    <Card data-testid="card-aportes-turma">
      <CardHeader>
        <CardTitle className="text-base">Pedidos de aporte de verba</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {aportes.map((a) => (
          <div key={a.id} className="rounded-md border p-3 space-y-1">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">Rodada {a.roundNumber} · {a.equipe}</span>
              <span>{status[a.status] ?? a.status}</span>
            </div>
            <p>Pedido {moeda(a.valorPedido)}{a.valorOferecido > 0 ? ` · oferecido ${moeda(a.valorOferecido)}` : ""}{a.financiado ? " · com juros (caixa negativo)" : ""}</p>
            <p className="text-muted-foreground">Destino: {(a.destinos ?? []).join(", ")}</p>
            <p className="text-muted-foreground whitespace-pre-wrap">{a.justificativa}</p>
            {a.status === "negado" && <p className="text-muted-foreground">Motivo: {a.motivo}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
