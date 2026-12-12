import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LogOut, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import logoImage from "@assets/brand/simula-logo-compacta.svg";

// Dez/2026 (pendência 24): Termo de Ciência, Compromisso e Avaliação
// Acadêmica, aceito antes do primeiro acesso ao simulador (turmas novas).
// O registro e a trava das gravações ficam no servidor
// (server/services/termoCompromisso.ts).

export const CHAVE_TERMO = ["/api/termo-compromisso"];

export interface SituacaoTermo {
  exigido: boolean;
  aceito?: boolean;
  turma?: string;
  /** Ex.: "do curso de Administração" (curso da turma). */
  cursoFrase?: string;
  nomeCadastro?: string;
  versao?: string;
  itens?: { titulo: string; texto: string }[];
  declaracao?: string;
  agora?: string;
}

export function TelaTermoCompromisso({ termo, onLogout }: { termo: SituacaoTermo; onLogout: () => void }) {
  const { toast } = useToast();
  const caixa = useRef<HTMLDivElement>(null);
  const [leuAteOFim, setLeuAteOFim] = useState(false);
  const [concordo, setConcordo] = useState(false);
  const [nome, setNome] = useState(termo.nomeCadastro ?? "");
  const nomeExibido = nome.trim() || "[seu nome completo]";

  // Se o texto couber inteiro na tela, não há o que rolar.
  useEffect(() => {
    const el = caixa.current;
    if (el && el.scrollHeight <= el.clientHeight + 4) setLeuAteOFim(true);
  }, []);

  const aoRolar = () => {
    const el = caixa.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 4) setLeuAteOFim(true);
  };

  const aceitar = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/termo-compromisso", { nome, concordo });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_TERMO });
      toast({ title: "Termo aceito", description: "Seu acesso ao simulador foi liberado." });
    },
    onError: (error: any) => toast({ title: "Não foi possível aceitar", description: error.message, variant: "destructive" }),
  });

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/30">
      <Card className="w-full max-w-3xl" data-testid="card-termo-compromisso">
        <CardHeader className="space-y-3 text-center">
          <img src={logoImage} alt="Simula+" className="h-12 mx-auto" />
          <CardTitle className="text-xl">Termo de Ciência, Compromisso e Avaliação Acadêmica</CardTitle>
          <CardDescription>Leia o termo até o fim. O acesso ao simulador é liberado depois do aceite.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div
            ref={caixa}
            onScroll={aoRolar}
            className="max-h-[45vh] overflow-y-auto rounded-md border bg-background p-4 space-y-3 leading-relaxed"
            data-testid="texto-termo-compromisso"
          >
            <p className="text-center font-semibold">TERMO DE CIÊNCIA, COMPROMISSO E AVALIAÇÃO ACADÊMICA</p>
            <p><strong>Identificação do Discente:</strong> {nomeExibido}<br />
              <strong>Disciplina / Turma:</strong> {termo.turma}<br />
              <strong>Data e Hora de Acesso:</strong> {termo.agora}</p>
            <p>
              Pelo presente instrumento, eu, {nomeExibido}, devidamente matriculado(a) na disciplina acima identificada {termo.cursoFrase ?? "do curso de Administração"}, declaro para os devidos fins acadêmicos e avaliativos que estou plenamente ciente e de acordo com as
              seguintes diretrizes de funcionamento do Simulador de Marketing:
            </p>
            {(termo.itens ?? []).map((i, k) => (
              <p key={k} className="text-justify"><strong>{k + 1}. {i.titulo}:</strong> {i.texto}</p>
            ))}
            <p>
              Por ser expressão da verdade e estar de pleno acordo com as regras estabelecidas pelo docente, firmo o presente termo
              eletronicamente para liberar meu acesso à plataforma.
            </p>
          </div>
          {!leuAteOFim && <p className="text-muted-foreground">Role o texto até o fim para continuar.</p>}

          <div className="space-y-1">
            <Label htmlFor="termo-nome">Seu nome completo, por extenso (assinatura)</Label>
            <Input id="termo-nome" value={nome} onChange={(e) => setNome(e.target.value)} disabled={!leuAteOFim} data-testid="input-termo-nome" />
            <p className="text-xs text-muted-foreground">Nome e sobrenome, sem abreviações.</p>
          </div>

          <label className="flex items-start gap-2 cursor-pointer">
            <Checkbox checked={concordo} onCheckedChange={(v) => setConcordo(v === true)} disabled={!leuAteOFim} data-testid="checkbox-termo-concordo" />
            <span>{termo.declaracao}</span>
          </label>

          <p className="text-xs text-muted-foreground">
            Ao aceitar, o Simula+ registra a sua assinatura eletrônica: nome digitado, e-mail, data e hora, endereço IP e um código de autenticação.
          </p>

          <Button className="w-full" size="lg" onClick={() => aceitar.mutate()}
            disabled={!leuAteOFim || !concordo || nome.trim().split(/\s+/).length < 2 || aceitar.isPending} data-testid="button-termo-aceitar">
            <ShieldCheck className="h-4 w-4 mr-2" /> Aceitar e acessar o simulador
          </Button>
          <Button variant="ghost" className="w-full" onClick={onLogout} data-testid="button-termo-sair">
            <LogOut className="h-4 w-4 mr-2" /> Sair
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
