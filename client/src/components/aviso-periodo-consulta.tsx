import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";

// Pendência 21: encerrada a última rodada, o aluno tem 15 dias só de consulta.
export function AvisoPeriodoDeConsulta() {
  const { data } = useQuery<{ fase: "jogo" | "consulta" | "encerrado"; ate?: string }>({
    queryKey: ["/api/acesso-aluno"],
    retry: false,
  });
  if (data?.fase !== "consulta" || !data.ate) return null;
  const ate = new Date(data.ate).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-[#8a5a00]/30 bg-[#fff6e0] p-4 text-[#8a5a00] dark:bg-yellow-900/20 dark:text-yellow-200" role="status" data-testid="aviso-periodo-consulta">
      <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">A última rodada foi encerrada: acesso só para consulta até {ate}</p>
        <p className="text-sm">Até essa data, é possível baixar os relatórios gerenciais e responder ao fechamento anual. Depois, o acesso ao simulador é bloqueado.</p>
      </div>
    </div>
  );
}
