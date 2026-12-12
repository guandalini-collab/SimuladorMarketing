import { Bar, BarChart, Cell, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Pendência 20: painel do aluno com um gráfico por indicador (antes, ROI e
// participação dividiam o mesmo eixo, e a participação ficava ilegível).
// Cada gráfico tem unidade no título, valor escrito em cada rodada, linha do
// zero e a última rodada em destaque. Só dados: nenhuma interpretação.

export interface PontoDaSerie { rodada: number; valor: number | null }

const CINZA = "#7a7a7a";
const DESTAQUE = "#1447e6";
const eixo = { fontSize: 12, fill: "currentColor" };

// Espaço que não quebra (\u00a0): sem ele, o Recharts parte "−219 mil" em duas linhas.
export const dinheiroCurto = (v: number) => {
  const a = Math.abs(v), sinal = v < 0 ? "−" : "";
  if (a >= 1e6) return `${sinal}${(a / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0mi`;
  if (a >= 1e3) return `${sinal}${Math.round(a / 1e3).toLocaleString("pt-BR")}\u00a0mil`;
  return `${sinal}${Math.round(a).toLocaleString("pt-BR")}`;
};
export const umaCasa = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace("-", "−");
const noEixo = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }).replace("-", "−");

export function GraficoDaSerie({ titulo, unidade, nota, pontos, tipo, formato, dominio, marcas, testId }: {
  titulo: string;
  unidade: string;
  nota?: string;
  pontos: PontoDaSerie[];
  tipo: "barras" | "linha";
  formato: (v: number) => string;
  dominio?: [number | "auto", number | "auto"];
  marcas?: number[];
  testId?: string;
}) {
  const dados = pontos.map((p) => ({ nome: `R${p.rodada}`, valor: p.valor }));
  const ultimo = dados.length - 1;
  const descricao = `${titulo}, em ${unidade}. ` + pontos.map((p) => `Rodada ${p.rodada}: ${p.valor === null ? "sem resultado" : formato(p.valor)}`).join("; ");
  const temNegativo = pontos.some((p) => (p.valor ?? 0) < 0);
  const dica = ({ active, payload, label }: any) =>
    active && payload?.length && payload[0].value !== null ? (
      <div className="bg-background/90 px-1 text-sm">Rodada {String(label).slice(1)}: <strong>{formato(Number(payload[0].value))}</strong></div>
    ) : null;
  const margem = { top: 24, right: 24, bottom: 4, left: 8 };
  return (
    <figure className="rounded-xl border-2 border-slate-200 bg-[#fffff8] p-5 dark:border-slate-800 dark:bg-card" data-testid={testId}>
      <figcaption className="mb-2">
        <p className="text-lg font-semibold">{titulo}</p>
        <p className="text-sm text-muted-foreground">{unidade}, por rodada</p>
      </figcaption>
      {dados.length === 0 ? (
        <p className="flex h-[200px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
          O gráfico aparece aqui assim que a primeira rodada da sua equipe for concluída.
        </p>
      ) : (
        <div role="img" aria-label={descricao} className="text-muted-foreground">
          <ResponsiveContainer width="100%" height={220}>
            {tipo === "barras" ? (
              <BarChart data={dados} margin={margem}>
                <XAxis dataKey="nome" tick={eixo} tickLine={false} axisLine={false} tickMargin={temNegativo ? 22 : 6} height={temNegativo ? 46 : 30} />
                <YAxis tick={eixo} tickLine={false} axisLine={false} width={64} tickCount={4} ticks={marcas} tickFormatter={formato === umaCasa ? noEixo : formato} domain={dominio} />
                <ReferenceLine y={0} stroke="currentColor" strokeWidth={1} />
                <Tooltip content={dica} cursor={{ fill: "currentColor", fillOpacity: 0.06 }} />
                <Bar dataKey="valor" maxBarSize={56} isAnimationActive={false}>
                  {dados.map((_, i) => <Cell key={i} fill={i === ultimo ? DESTAQUE : CINZA} />)}
                  <LabelList dataKey="valor" position="top" formatter={(v: any) => (v === null ? "" : formato(Number(v)))} style={{ fontSize: 12, fill: "currentColor" }} />
                </Bar>
              </BarChart>
            ) : (
              <LineChart data={dados} margin={margem}>
                <XAxis dataKey="nome" tick={eixo} tickLine={false} axisLine={false} padding={{ left: 20, right: 20 }} />
                <YAxis tick={eixo} tickLine={false} axisLine={false} width={64} tickCount={4} ticks={marcas} tickFormatter={formato === umaCasa ? noEixo : formato} domain={dominio} />
                {(temNegativo || dominio?.[0] === 0) && <ReferenceLine y={0} stroke="currentColor" strokeWidth={1} />}
                <Tooltip content={dica} cursor={{ stroke: "currentColor", strokeOpacity: 0.3 }} />
                <Line
                  dataKey="valor" stroke={CINZA} strokeWidth={2} isAnimationActive={false}
                  dot={(p: any) => p.value === null || p.value === undefined ? <g key={p.index} /> : <circle key={p.index} cx={p.cx} cy={p.cy} r={p.index === ultimo ? 5 : 3} fill={p.index === ultimo ? DESTAQUE : CINZA} />}
                >
                  <LabelList dataKey="valor" position="top" offset={10} formatter={(v: any) => (v === null ? "" : formato(Number(v)))} style={{ fontSize: 12, fill: "currentColor" }} />
                </Line>
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
      {nota && <p className="mt-2 text-sm text-muted-foreground">{nota}</p>}
    </figure>
  );
}
