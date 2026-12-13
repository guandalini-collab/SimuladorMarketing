import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChoiceCards, type ChoiceOption } from "@/components/decision-choices";
import { formatarNumeroBR } from "@/lib/formatters";
import { CUSTO_GARANTIA_POR_ANO, CUSTO_PARCELAMENTO, DESCONTOS_PROMOCIONAIS, FRETE_EXPRESSO, GARANTIAS, PARCELAMENTOS, PRAZOS_ENTREGA } from "@shared/quatroPs";

/**
 * Pendência 1 (turmas novas): garantia, parcelamento, prazo de entrega e
 * desconto da semana. Mostram a opção e o custo dela, nunca o efeito esperado.
 */
const pct = (v: number) => (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

interface Props { value: string; onChange: (v: string) => void; disabled: boolean }

function Quadro({ titulo, descricao, children }: { titulo: string; descricao: string; children: React.ReactNode }) {
  return (
    <Card className="border-2 border-slate-200 dark:border-slate-800">
      <CardHeader className="bg-muted/30">
        <CardTitle className="text-lg">{titulo}</CardTitle>
        <CardDescription className="text-sm">{descricao}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-6">{children}</CardContent>
    </Card>
  );
}

export function GarantiaCard({ value, onChange, disabled }: Props) {
  const options: ChoiceOption[] = GARANTIAS.map((g) => ({
    value: g.id, label: g.nome, testId: `radio-garantia-${g.id}`,
    description: g.anosExtras === 0 ? "Garantia padrão, sem custo adicional." : `Custo: ${pct(CUSTO_GARANTIA_POR_ANO * g.anosExtras)}% da receita do produto na rodada.`,
  }));
  return (
    <Quadro titulo="Garantia do Produto" descricao="Por quanto tempo a empresa conserta ou troca o produto com defeito">
      <ChoiceCards value={value} onValueChange={onChange} disabled={disabled} options={options} columns={3} ariaLabel="Garantia do produto" />
    </Quadro>
  );
}

export function ParcelamentoCard({ value, onChange, disabled }: Props) {
  const options: ChoiceOption[] = PARCELAMENTOS.map((p) => ({
    value: p.id, label: p.nome, testId: `radio-parcelamento-${p.id}`,
    description: p.id === "avista" ? "Sem custo adicional." : `A empresa paga os juros. Custo: ${pct(CUSTO_PARCELAMENTO)}% da receita do produto na rodada.`,
  }));
  return (
    <Quadro titulo="Forma de Pagamento" descricao="Como o cliente pode pagar este produto">
      <ChoiceCards value={value} onValueChange={onChange} disabled={disabled} options={options} columns={2} ariaLabel="Forma de pagamento" />
    </Quadro>
  );
}

export function PrazoEntregaCard({ value, onChange, disabled, temCanalOnline }: Props & { temCanalOnline: boolean }) {
  const options: ChoiceOption[] = PRAZOS_ENTREGA.map((p) => ({
    value: p.id, label: p.nome, testId: `radio-entrega-${p.id}`,
    description: p.id === "padrao" ? "Frete normal." : `O frete das vendas on-line custa ${FRETE_EXPRESSO.toLocaleString("pt-BR")} vez o frete normal.`,
  }));
  return (
    <Quadro titulo="Prazo de Entrega" descricao="Vale só para as vendas on-line (e-commerce próprio e marketplaces)">
      <ChoiceCards value={temCanalOnline ? value : "padrao"} onValueChange={onChange} disabled={disabled || !temCanalOnline} options={options} columns={2} ariaLabel="Prazo de entrega" />
      {!temCanalOnline && <p className="text-sm text-muted-foreground" data-testid="text-entrega-sem-online">Nenhum canal on-line foi escolhido para este produto; esta decisão não se aplica.</p>}
    </Quadro>
  );
}

export function DescontoSemanaCard({ value, onChange, disabled, preco }: Omit<Props, "value" | "onChange"> & { value: number; onChange: (v: number) => void; preco: number }) {
  const options: ChoiceOption[] = DESCONTOS_PROMOCIONAIS.map((d) => ({
    value: String(d), label: d === 0 ? "Sem desconto" : `${d}% de desconto`, testId: `radio-desconto-${d}`,
    description: preco > 0 ? `O cliente paga ${formatarNumeroBR(preco * (1 - d / 100), "moeda")}.` : "Defina o preço na aba Preço para ver o valor pago.",
  }));
  return (
    <Quadro titulo="Desconto Promocional da Semana" descricao="Redução temporária do preço, só nesta rodada; na próxima, o preço volta ao normal">
      <ChoiceCards value={String(value)} onValueChange={(v) => onChange(Number(v))} disabled={disabled} options={options} columns={3} ariaLabel="Desconto promocional da semana" />
    </Quadro>
  );
}
