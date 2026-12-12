import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// Pendência 22: e-mails de atenção preparados no fechamento da rodada
// (prejuízo ou queda de participação). Só saem com a aprovação do professor.
interface Item { teamId: string; equipe: string; integrantes: string[]; motivos: string[]; assunto: string; mensagem: string; situacao: "pendente" | "enviado" | "descartado"; em: string | null }
interface Fila { roundId: string | null; rodada: number | null; emails: Item[] }

const chaveDe = (classId: string) => ["/api/professor/emails-atencao", classId];

export function useEmailsDeAtencao(classId: string) {
  return useQuery<Fila>({ queryKey: chaveDe(classId), enabled: !!classId });
}

export function EmailsDeAtencao({ classId }: { classId: string }) {
  const { toast } = useToast();
  const { data, isLoading, error } = useEmailsDeAtencao(classId);
  const [edicao, setEdicao] = useState<Record<string, { assunto?: string; mensagem?: string }>>({});

  const agir = useMutation({
    mutationFn: async (v: { item: Item; acao: "enviar" | "descartar" }) => {
      const e = edicao[`${data?.roundId}:${v.item.teamId}`] ?? {};
      const res = await apiRequest("POST", `/api/professor/emails-atencao/${classId}/${v.item.teamId}`, {
        acao: v.acao, roundId: data?.roundId, assunto: e.assunto ?? v.item.assunto, mensagem: e.mensagem ?? v.item.mensagem,
      });
      return res.json();
    },
    onSuccess: (_r, v) => toast({ title: v.acao === "enviar" ? "E-mail enviado" : "E-mail descartado", description: v.item.equipe }),
    onError: (e: any) => toast({ title: "Não foi possível concluir", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: chaveDe(classId) }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (error || !data) return <p className="text-sm text-destructive">Não foi possível carregar os e-mails de atenção.</p>;
  if (!data.roundId) return <p className="text-sm text-muted-foreground">Nenhuma rodada encerrada ainda.</p>;
  if (data.emails.length === 0) return <p className="text-sm text-muted-foreground">Rodada {data.rodada}: nenhuma equipe teve prejuízo nem queda de participação.</p>;

  return (
    <div className="space-y-4" data-testid="emails-atencao">
      <p className="text-sm text-muted-foreground">
        Rodada {data.rodada}. O sistema prepara um e-mail para cada equipe com prejuízo ou queda de participação de mercado. Nada é enviado sem o seu clique. O e-mail vai para todos os integrantes, com cópia para você.
      </p>
      {data.emails.map((item) => {
        const k = `${data.roundId}:${item.teamId}`;
        const e = edicao[k] ?? {};
        return (
          <div key={item.teamId} className="space-y-3 rounded-md border p-4" data-testid={`email-atencao-${item.teamId}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{item.equipe}</p>
              <Badge variant={item.situacao === "pendente" ? "default" : "outline"}>
                {item.situacao === "pendente" ? "Aguardando você" : `${item.situacao === "enviado" ? "Enviado" : "Descartado"}${item.em ? ` em ${new Date(item.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}`}
              </Badge>
            </div>
            {item.situacao === "pendente" ? (
              <>
                <Input aria-label="Assunto" value={e.assunto ?? item.assunto} onChange={(ev) => setEdicao({ ...edicao, [k]: { ...e, assunto: ev.target.value } })} />
                <Textarea aria-label="Mensagem" rows={13} value={e.mensagem ?? item.mensagem} onChange={(ev) => setEdicao({ ...edicao, [k]: { ...e, mensagem: ev.target.value } })} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={agir.isPending} onClick={() => agir.mutate({ item, acao: "enviar" })} data-testid={`button-enviar-atencao-${item.teamId}`}>Enviar para a equipe</Button>
                  <Button size="sm" variant="outline" disabled={agir.isPending} onClick={() => agir.mutate({ item, acao: "descartar" })} data-testid={`button-descartar-atencao-${item.teamId}`}>Descartar</Button>
                </div>
              </>
            ) : (
              <ul className="list-disc pl-5 text-sm text-muted-foreground">{item.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Contador de e-mails à espera, para o título da seção. */
export function ContadorEmailsDeAtencao({ classId }: { classId: string }) {
  const { data } = useEmailsDeAtencao(classId);
  const n = data?.emails.filter((e) => e.situacao === "pendente").length ?? 0;
  return n > 0 ? <Badge>{n} aguardando você</Badge> : null;
}
