import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface Marca { em: string; vezes: number }
interface Rodada { rodada: number; equipes: { equipe: string; alunos: string[]; linhas: { atividade: string; marcas: (Marca | null)[] }[] }[] }

const quando = (d: string) =>
  new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/**
 * Alunos sem nenhuma atividade na rodada e alunos que só entraram no painel.
 * É o registro do sistema, não prova de que o aluno não ajudou a equipe.
 */
export function ausentesDaRodada(r: Rodada): { nada: string[]; soPainel: string[] } {
  const nada: string[] = [], soPainel: string[] = [];
  for (const e of r.equipes) {
    e.alunos.forEach((a, i) => {
      const feitas = e.linhas.filter((l) => l.marcas[i]);
      if (feitas.length === 0) nada.push(`${a} (${e.equipe})`);
      else if (feitas.every((l) => l.atividade === "Acesso ao painel")) soPainel.push(`${a} (${e.equipe})`);
    });
  }
  return { nada, soPainel };
}

/** Aviso ao professor na aba Aula: quem ainda não participou da rodada mais recente. */
export function AvisoAlunosAusentes({ classId, onVer }: { classId: string; onVer: () => void }) {
  const { data: rodadas = [] } = useQuery<Rodada[]>({ queryKey: [`/api/professor/registro-atividades/${classId}`] });
  if (!rodadas.length) return null;
  const { nada, soPainel } = ausentesDaRodada(rodadas[0]);
  if (!nada.length && !soPainel.length) return null;
  return (
    <div className="space-y-1 rounded-lg border border-[#f0c36d] bg-[#fff6e0] px-4 py-3 text-sm text-[#5c3d00]" role="status" data-testid="aviso-alunos-ausentes">
      <p className="font-medium">Participação na Rodada {rodadas[0].rodada}</p>
      {nada.length > 0 && <p>Sem nenhuma atividade registrada: {nada.join(", ")}.</p>}
      {soPainel.length > 0 && <p>Só acessaram o painel: {soPainel.join(", ")}.</p>}
      <button type="button" className="underline" onClick={onVer}>Ver o registro de atividades</button>
    </div>
  );
}

/** Pedido do professor (13/12/2026): o que cada aluno fez em cada rodada. */
export function RegistroDeAtividades({ classId, baixarPdf }: { classId: string; baixarPdf: (endereco: string) => Promise<void> }) {
  const { toast } = useToast();
  const [escolhida, setEscolhida] = useState<string>("");
  const { data: rodadas = [] } = useQuery<Rodada[]>({ queryKey: [`/api/professor/registro-atividades/${classId}`] });
  if (!rodadas.length) return null;
  const atual = rodadas.find((r) => String(r.rodada) === escolhida) ?? rodadas[0];
  return (
    <Card data-testid="card-registro-atividades">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">Registro de atividades dos alunos</CardTitle>
          <CardDescription>X = atividade registrada, com data e horário da primeira vez e o número de vezes. Traço = sem registro.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(atual.rodada)} onValueChange={setEscolhida}>
            <SelectTrigger className="w-[130px]" aria-label="Rodada" data-testid="select-registro-rodada"><SelectValue /></SelectTrigger>
            <SelectContent>
              {rodadas.map((r) => <SelectItem key={r.rodada} value={String(r.rodada)}>Rodada {r.rodada}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" data-testid="button-registro-pdf"
            onClick={() => baixarPdf(`/api/professor/registro-atividades/${classId}/${atual.rodada}/pdf`).catch((err) => toast({ title: "Erro", description: err.message, variant: "destructive" }))}>
            <FileText className="mr-2 h-4 w-4" />
            Baixar PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {atual.equipes.map((e, i) => (
          <div key={`${e.equipe}-${i}`} className="overflow-x-auto">
            <p className="mb-2 font-medium">{e.equipe}</p>
            {e.alunos.length === 0 ? <p className="text-muted-foreground">Equipe sem alunos.</p> : (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">Atividade</th>
                    {e.alunos.map((a, j) => <th scope="col" key={j} className="px-2 py-2 text-center font-medium">{a}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {e.linhas.map((l) => (
                    <tr key={l.atividade} className="border-b last:border-b-0">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">{l.atividade}</th>
                      {l.marcas.map((m, j) => (
                        <td key={j} className="px-2 py-2 text-center">
                          {m ? (
                            <>
                              <span className="font-semibold">X</span>
                              <span className="block whitespace-nowrap text-xs text-muted-foreground">{quando(m.em)}{m.vezes > 1 ? ` · ${m.vezes} vezes` : ""}</span>
                            </>
                          ) : <span className="text-muted-foreground">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
