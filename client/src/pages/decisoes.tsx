import { useState, useEffect } from "react";
import { AvisoRodadaTeste } from "@/components/aviso-rodada-teste";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Save, Package, DollarSign, Store, Megaphone, Lock, AlertTriangle, Send, AlertCircle, CheckCircle2, XCircle, Users, Activity } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Link } from "wouter";
import { Clock, ArrowLeft } from "lucide-react";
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
import { formatarNumeroBR } from "@/lib/formatters";
import { MARKETPLACES } from "@shared/marketplaces";
import { AporteVerbaCard } from "@/components/aporte-verba-card";
import { VersoesProdutoCard } from "@/components/versoes-produto-card";
import { turmaComQuatroPsDetalhados, turmaComRegrasDez2026 } from "@shared/regrasTurma";
import { aceitaGarantiaEstendida, parteOnline, precoPago } from "@shared/quatroPs";
import { DescontoSemanaCard, GarantiaCard, ParcelamentoCard, PrazoEntregaCard } from "@/components/quatro-ps-cards";
import { fichaDaCategoria, custoUnitarioEstimado } from "@shared/fichaProduto";
import { useRodadasEncerradas, useDadosDaRodada, custoUnitarioDaRodada, unidadesVendidas } from "@/hooks/use-rodadas-encerradas";
import { ChoiceCards, ScaleSelector, ToggleTiles, PriceSlider, MediaTile, BudgetMeter, mediaQuantityStep, type ChoiceOption } from "@/components/decision-choices";
import {
  Award, Tag, Lightbulb, ShoppingCart, Boxes, Warehouse, Network, Handshake,
  MapPin, Map as MapIcon, Flag, Globe,
  TrendingDown, Scale, Crown, Gem, Volume, Volume1, Volume2, Megaphone as MegaphoneIcon,
} from "lucide-react";
import { AvisoAntesDeDecidir } from "@/components/aviso-decisao";

// Opções das decisões de Produto e Praça. Os "value" são exatamente os
// valores já aceitos pelo servidor/motor (shared/schema.ts → marketing_mix);
// os testId são os mesmos data-testid dos controles anteriores.
const QUALITY_OPTIONS: ChoiceOption[] = [
  { value: "basico", label: "Básico", description: "Funcional, atende necessidades essenciais", level: 1, testId: "radio-qual-basico" },
  { value: "medio", label: "Médio", description: "Boa qualidade, custo-benefício equilibrado", level: 2, testId: "radio-qual-medio" },
  { value: "premium", label: "Premium", description: "Qualidade superior, diferenciação máxima", level: 3, testId: "radio-qual-premium" },
];

const FEATURES_OPTIONS: ChoiceOption[] = [
  { value: "basico", label: "Básico", description: "Recursos essenciais apenas", level: 1, testId: "radio-feat-basico" },
  { value: "intermediario", label: "Intermediário", description: "Recursos principais + extras", level: 2, testId: "radio-feat-inter" },
  { value: "completo", label: "Completo", description: "Todos os recursos possíveis", level: 3, testId: "radio-feat-completo" },
];

const POSITIONING_OPTIONS: ChoiceOption[] = [
  { value: "qualidade", label: "Qualidade", description: "Líder em qualidade", icon: Award, testId: "radio-pos-qual" },
  { value: "preco", label: "Preço", description: "Melhor custo-benefício", icon: Tag, testId: "radio-pos-preco" },
  { value: "inovacao", label: "Inovação", description: "Pioneiro em tecnologia", icon: Lightbulb, testId: "radio-pos-inov" },
];

const CHANNEL_OPTIONS: ChoiceOption[] = [
  { value: "varejo", label: "Varejo Físico", description: "Lojas físicas tradicionais", icon: Store, testId: "checkbox-varejo" },
  { value: "ecommerce", label: "E-commerce Próprio", description: "Loja online própria", icon: ShoppingCart, testId: "checkbox-ecommerce" },
  { value: "marketplace", label: "Marketplaces", description: "Amazon, Mercado Livre, etc", icon: Boxes, testId: "checkbox-marketplace" },
  { value: "atacado", label: "Atacado", description: "Distribuidores e atacadistas", icon: Warehouse, testId: "checkbox-atacado" },
  { value: "franquias", label: "Franquias", description: "Rede de franquias", icon: Network, testId: "checkbox-franquias" },
  { value: "direto", label: "Venda Direta", description: "Vendedores e consultores", icon: Handshake, testId: "checkbox-direto" },
];

const CHANNEL_LABELS: Record<string, string> = Object.fromEntries(
  CHANNEL_OPTIONS.map((o) => [o.value, o.label]),
);

const COVERAGE_OPTIONS: ChoiceOption[] = [
  { value: "local", label: "Local", description: "Cidade ou região específica", icon: MapPin, testId: "radio-cob-local" },
  { value: "regional", label: "Regional", description: "Múltiplas cidades/estados", icon: MapIcon, testId: "radio-cob-regional" },
  { value: "nacional", label: "Nacional", description: "Todo o país", icon: Flag, testId: "radio-cob-nacional" },
  { value: "internacional", label: "Internacional", description: "Exportação para outros países", icon: Globe, testId: "radio-cob-inter" },
];

// Pendência 27 (turmas com mercado por zonas): três níveis, a partir do estadual.
const COVERAGE_OPTIONS_ZONAS: ChoiceOption[] = [
  { value: "estadual", label: "Estadual", description: "Rio Grande do Sul", icon: MapPin, testId: "radio-cob-estadual" },
  { value: "regional", label: "Região Sul", description: "Rio Grande do Sul, Santa Catarina e Paraná", icon: MapIcon, testId: "radio-cob-regional" },
  { value: "nacional", label: "Nacional", description: "Todo o Brasil", icon: Flag, testId: "radio-cob-nacional" },
];
const NIVEL_COBERTURA_ZONAS: Record<string, number> = { estadual: 1, regional: 2, nacional: 3 };

const PRICE_STRATEGY_OPTIONS: ChoiceOption[] = [
  { value: "penetracao", label: "Penetração", description: "Preço baixo para ganhar mercado rapidamente", icon: TrendingDown, testId: "radio-preco-pen" },
  { value: "competitivo", label: "Competitivo", description: "Preço similar aos concorrentes", icon: Scale, testId: "radio-preco-comp" },
  { value: "skimming", label: "Desnatamento (Skimming)", description: "Preço começa alto e é reduzido aos poucos", icon: Crown, testId: "radio-preco-skim" },
  { value: "valor", label: "Baseado em Valor", description: "Preço baseado no valor percebido", icon: Gem, testId: "radio-preco-valor" },
];

const INTENSITY_OPTIONS: ChoiceOption[] = [
  { value: "baixo", label: "Baixa", description: "Investimento reduzido, menor visibilidade", icon: Volume, testId: "radio-promo-intensidade-baixo" },
  { value: "medio", label: "Média", description: "Investimento e visibilidade equilibrados", icon: Volume1, testId: "radio-promo-intensidade-medio" },
  { value: "alto", label: "Alta", description: "Presença forte na mídia, custo mais elevado", icon: Volume2, testId: "radio-promo-intensidade-alto" },
  { value: "intensivo", label: "Intensiva", description: "Máxima visibilidade possível, maior custo", icon: MegaphoneIcon, testId: "radio-promo-intensidade-intensivo" },
];

const BUSINESS_TYPE_LABELS: Record<string, string> = {
  b2c: "B2C",
  b2b: "B2B",
  hibrido: "Híbrido (B2C + B2B)",
};

interface ProductDecisions {
  productQuality: string;
  productFeatures: string;
  brandPositioning: string;
  priceStrategy: string;
  priceValue: number;
  distributionChannels: string[];
  distributionCoverage: string;
  marketplaces: string[];
  promotionMix: string[];
  promotionIntensity: string;
  promotionBudgets: Record<string, number>;
  garantia: string;
  parcelamento: string;
  prazoEntrega: string;
  descontoPromocional: number;
  submittedAt?: string | null;
}

const createDefaultDecisions = (): ProductDecisions => ({
  productQuality: "medio",
  productFeatures: "basico",
  brandPositioning: "qualidade",
  priceStrategy: "competitivo",
  priceValue: 0, // Out/2026: preço em branco (0 = não definido); obrigatório no envio
  distributionChannels: ["varejo"],
  distributionCoverage: "regional",
  marketplaces: [],
  promotionMix: [],
  promotionIntensity: "medio",
  promotionBudgets: {},
  garantia: "12",
  parcelamento: "avista",
  prazoEntrega: "padrao",
  descontoPromocional: 0,
  submittedAt: null,
});

export default function Decisoes() {
  const { toast } = useToast();
  
  const [productDecisions, setProductDecisions] = useState<Record<string, ProductDecisions>>({});
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  interface RoundStatusResponse {
    round: { id: string; roundNumber: number; status: string } | null;
    decisionsAllowed: boolean;
    reason: "no_team" | "no_active_round" | "round_active";
    message: string;
  }

  const { data: roundStatus, isLoading: isLoadingRound, isFetching: isFetchingRound } = useQuery<RoundStatusResponse>({
    queryKey: ["/api/rounds/active/current"],
  });

  // Extract activeRound from the canonical response structure
  const activeRound = roundStatus?.round ?? null;
  
  // Derive decisionsAllowed with safe default during loading
  const decisionsAllowed = roundStatus?.decisionsAllowed ?? false;
  
  // Derive activeRoundId only when decisions are truly allowed - prevents queries during transition states
  const activeRoundId = decisionsAllowed ? activeRound?.id : undefined;

  const { data: team } = useQuery<any>({
    queryKey: ["/api/team/current"],
  });
  // Dez/2026 (carta do conselho): sob intervenção, a equipe usa no máximo 80% da verba.
  const { data: dadosAporte } = useQuery<any>({ queryKey: ["/api/team/aporte"], enabled: !!team });
  const intervencao: { ativa: boolean; desdeRodada: number | null } | undefined = dadosAporte?.intervencao;
  const verbaUtilizavel = (team?.budget || 0) * (intervencao?.ativa ? 0.8 : 1);

  const { data: currentClass } = useQuery<any>({
    queryKey: ["/api/classes/" + team?.classId],
    enabled: !!team?.classId,
  });

  const { data: custosDecisao } = useQuery<{
    ativo: boolean; receitaReferencia: number; custoCobertura: Record<string, number>; custoPorCanal: number; custoPorTipoDeCanal?: Record<string, number>;
    mercadoPorZonas?: boolean; regioesPorCobertura?: Record<string, number>; coberturaMaximaPorProduto?: Record<string, string>; coberturaMaximaPadrao?: string;
  }>({
    queryKey: ["/api/team/custos-da-decisao"],
    enabled: !!team?.id && decisionsAllowed,
  });
  // Mercado por zonas: cobertura gravada fora dos três níveis (ou ausente) vale como estadual.
  const coberturaZonas = !!custosDecisao?.mercadoPorZonas;
  // Também limita ao nível máximo do produto na rodada (o padrão antigo,
  // "regional", não pode aparecer escolhido quando ainda não é permitido).
  const coberturaMaximaDe = (productId: string | null | undefined) =>
    custosDecisao?.coberturaMaximaPorProduto?.[productId ?? ""] ?? custosDecisao?.coberturaMaximaPadrao ?? "estadual";
  const normalizarCobertura = (c: string | undefined, productId: string | null | undefined = selectedProductId) => {
    if (!coberturaZonas) return c || "regional";
    const valida = c && NIVEL_COBERTURA_ZONAS[c] ? c : "estadual";
    const maxima = coberturaMaximaDe(productId);
    return (NIVEL_COBERTURA_ZONAS[valida] ?? 1) > (NIVEL_COBERTURA_ZONAS[maxima] ?? 1) ? maxima : valida;
  };

  const { data: midias = [] } = useQuery<any[]>({
    queryKey: ["/api/midias"],
  });

  const { data: marketSector } = useQuery<any>({
    queryKey: ["/api/market/sectors/" + currentClass?.sector],
    enabled: !!currentClass?.sector,
  });

  const { data: products = [] } = useQuery<any[]>({
    queryKey: [
      "/api/products/class",
      currentClass?.id ? `${currentClass.id}${activeRoundId ? `?roundId=${activeRoundId}` : ""}` : undefined,
    ],
    enabled: !!currentClass?.id,
  });

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const selectedProduct = products.find((p: any) => p.id === selectedProductId);

  useEffect(() => {
    // Também quando a versão selecionada é retirada de venda.
    if (products.length > 0 && !products.some((p: any) => p.id === selectedProductId)) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  // Inicializar decisões para todos os produtos
  useEffect(() => {
    if (products.length > 0) {
      setProductDecisions(prev => {
        const newDecisions = { ...prev };
        products.forEach((product: any) => {
          if (!newDecisions[product.id]) {
            newDecisions[product.id] = createDefaultDecisions();
          }
        });
        return newDecisions;
      });
    }
  }, [products]);

  // Obter decisões do produto atual
  const getCurrentDecisions = (): ProductDecisions => {
    if (!selectedProductId) return createDefaultDecisions();
    return productDecisions[selectedProductId] || createDefaultDecisions();
  };

  // Atualizar decisões do produto atual
  const updateCurrentDecisions = (updates: Partial<ProductDecisions>) => {
    if (!selectedProductId) return;
    setProductDecisions(prev => ({
      ...prev,
      [selectedProductId]: {
        ...getCurrentDecisions(),
        ...updates,
      },
    }));
  };

  // Variáveis derivadas para o produto atual
  const currentProductDecisions = getCurrentDecisions();
  const productQuality = currentProductDecisions.productQuality;
  const productFeatures = currentProductDecisions.productFeatures;
  const brandPositioning = currentProductDecisions.brandPositioning;
  const priceStrategy = currentProductDecisions.priceStrategy;
  const price = currentProductDecisions.priceValue;
  const distributionChannels = currentProductDecisions.distributionChannels;
  const distributionCoverage = normalizarCobertura(currentProductDecisions.distributionCoverage);
  const marketplacesEscolhidos = currentProductDecisions.marketplaces ?? [];
  const promotionMix = currentProductDecisions.promotionMix;
  const promotionIntensity = currentProductDecisions.promotionIntensity;
  const promotionBudgets = currentProductDecisions.promotionBudgets;

  // Funções setters individuais para manter compatibilidade
  const setProductQuality = (value: string) => updateCurrentDecisions({ productQuality: value });
  const setProductFeatures = (value: string) => updateCurrentDecisions({ productFeatures: value });
  const setBrandPositioning = (value: string) => updateCurrentDecisions({ brandPositioning: value });
  const setPriceStrategy = (value: string) => updateCurrentDecisions({ priceStrategy: value });
  const setPrice = (value: number) => updateCurrentDecisions({ priceValue: value });
  const setDistributionChannels = (value: string[]) => updateCurrentDecisions({ distributionChannels: value });
  const setDistributionCoverage = (value: string) => updateCurrentDecisions({ distributionCoverage: value });
  const setPromotionMix = (value: string[]) => updateCurrentDecisions({ promotionMix: value });
  const setPromotionIntensity = (value: string) => updateCurrentDecisions({ promotionIntensity: value });
  const setPromotionBudgets = (value: Record<string, number>) => updateCurrentDecisions({ promotionBudgets: value });

  // Buscar decisões de todos os produtos
  const { data: savedProductMixes = [] } = useQuery<any[]>({
    queryKey: ["/api/marketing-mix/team", team?.id, "round", activeRoundId, "products"],
    enabled: !!team?.id && !!activeRoundId,
  });

  // Buscar status das ferramentas estratégicas para validação obrigatória
  const { data: strategicTools } = useQuery<any>({
    queryKey: ["/api/strategy", activeRoundId],
    enabled: !!activeRoundId,
  });

  // Out/2026: os cartões "Orientações Estratégicas" (recomendações da IA)
  // saíram da tela de decisões, a pedido do professor — a equipe decide com
  // base nos dados de mercado e descobre as consequências nos resultados.

  // Verificar se todas as ferramentas estratégicas foram preenchidas
  const isSwotComplete = strategicTools?.swot && (
    strategicTools.swot.strengths.length > 0 ||
    strategicTools.swot.weaknesses.length > 0 ||
    strategicTools.swot.opportunities.length > 0 ||
    strategicTools.swot.threats.length > 0
  );

  // Porter: Exigir pelo menos UMA nota preenchida (evidência de análise consciente)
  const isPorterComplete = strategicTools?.porter && (
    (strategicTools.porter.rivalryNotes && strategicTools.porter.rivalryNotes.trim().length > 0) ||
    (strategicTools.porter.supplierNotes && strategicTools.porter.supplierNotes.trim().length > 0) ||
    (strategicTools.porter.buyerNotes && strategicTools.porter.buyerNotes.trim().length > 0) ||
    (strategicTools.porter.substitutesNotes && strategicTools.porter.substitutesNotes.trim().length > 0) ||
    (strategicTools.porter.newEntryNotes && strategicTools.porter.newEntryNotes.trim().length > 0)
  );

  const isBcgComplete = strategicTools?.bcg && strategicTools.bcg.length > 0;

  const isPestelComplete = strategicTools?.pestel && (
    strategicTools.pestel.political.length > 0 ||
    strategicTools.pestel.economic.length > 0 ||
    strategicTools.pestel.social.length > 0 ||
    strategicTools.pestel.technological.length > 0 ||
    strategicTools.pestel.environmental.length > 0 ||
    strategicTools.pestel.legal.length > 0
  );

  // Segmentação de Mercado (5ª ferramenta): o servidor já a exige no envio
  // do mix (ver isSegmentationComplete em server/routes.ts), mas esta tela
  // só mostrava 4 ferramentas — a equipe via tudo verde e recebia erro ao
  // salvar/enviar. Em vez de duplicar a validação aqui, reaproveita o
  // status calculado pelo próprio servidor no endpoint do "Roteiro da
  // Rodada" (mesma função usada no bloqueio). Só exibição: nenhuma regra muda.
  const { data: roundChecklist } = useQuery<{ hasSegmentation?: boolean; isPractice?: boolean }>({
    queryKey: ["/api/team/current-round-status"],
    enabled: !!activeRoundId,
  });
  const isSegmentationComplete = !!roundChecklist?.hasSegmentation;

  // Out/2026: com análises prontas da rodada, a equipe só responde pela Segmentação.
  // Dez/2026 (item 10): nas turmas novas, SWOT, 5 Forças e PESTEL são da equipe; a BCG é do sistema.
  const analisesDasEquipes = !!strategicTools?.analisesDasEquipes;
  const analisesProntas = !!strategicTools?.analisesDaIA && !analisesDasEquipes;
  const allToolsComplete = analisesProntas
    ? isSegmentationComplete
    : analisesDasEquipes
      ? isSwotComplete && isPorterComplete && isPestelComplete && isSegmentationComplete
      : isSwotComplete && isPorterComplete && isBcgComplete && isPestelComplete && isSegmentationComplete;

  // Apenas o líder pode salvar/enviar (o servidor responde 403 aos demais).
  // Antes, o membro não-líder só descobria isso pelo erro ao clicar em salvar.
  const { data: currentUser } = useQuery<{ id: string }>({
    queryKey: ["/api/auth/me"],
  });
  // Grupo I (out/2026): equipe sem líder também fica em modo visualização
  // (o servidor recusa o envio até a equipe escolher o líder).
  const semLider = !!team && !team.leaderId;
  const isNonLeader = !!team && !!currentUser?.id && team.leaderId !== currentUser.id;

  // Carregar decisões salvas para todos os produtos
  useEffect(() => {
    if (savedProductMixes.length > 0) {
      setProductDecisions(prev => {
        const newDecisions = { ...prev };
        savedProductMixes.forEach((mix: any) => {
          if (mix.productId) {
            // Normalizar promotionMix: filtrar strings legadas e manter apenas IDs válidos de mídias
            const validMidiaIds = midias.map((m: any) => m.id);
            const normalizedPromotionMix = (mix.promotionMix || []).filter((id: string) => 
              validMidiaIds.includes(id)
            );
            
            // Normalizar promotionBudgets: remover entradas com chaves legadas
            const normalizedBudgets: Record<string, number> = {};
            if (mix.promotionBudgets && typeof mix.promotionBudgets === 'object') {
              Object.entries(mix.promotionBudgets).forEach(([key, value]) => {
                if (validMidiaIds.includes(key) && normalizedPromotionMix.includes(key)) {
                  normalizedBudgets[key] = value as number;
                }
              });
            }
            
            newDecisions[mix.productId] = {
              productQuality: mix.productQuality || "medio",
              productFeatures: mix.productFeatures || "basico",
              brandPositioning: mix.brandPositioning || "qualidade",
              priceStrategy: mix.priceStrategy || "competitivo",
              priceValue: mix.priceValue ?? 0,
              distributionChannels: mix.distributionChannels || ["varejo"],
              distributionCoverage: mix.distributionCoverage || "regional",
              marketplaces: Array.isArray(mix.marketplaces) ? mix.marketplaces : [],
              promotionMix: normalizedPromotionMix,
              promotionIntensity: mix.promotionIntensity || "medio",
              promotionBudgets: normalizedBudgets,
              garantia: mix.garantia || "12",
              parcelamento: mix.parcelamento || "avista",
              prazoEntrega: mix.prazoEntrega || "padrao",
              descontoPromocional: mix.descontoPromocional ?? 0,
              submittedAt: mix.submittedAt,
            };
          }
        });
        return newDecisions;
      });
    }
  }, [savedProductMixes, midias]);

  // Mutation para salvar rascunho de um produto (pode editar múltiplas vezes)
  const saveDraftMutation = useMutation({
    mutationFn: async (data: any) => {
      if (!selectedProductId) throw new Error("Nenhum produto selecionado");
      if (!team?.id) throw new Error("Equipe não encontrada");
      
      // Pull latest roundStatus from cache to avoid stale state during refetch
      const latestRoundStatus = queryClient.getQueryData<RoundStatusResponse>(["/api/rounds/active/current"]);
      const latestDecisionsAllowed = latestRoundStatus?.decisionsAllowed ?? false;
      const latestRoundId = latestDecisionsAllowed ? latestRoundStatus?.round?.id : undefined;
      
      if (!latestDecisionsAllowed || !latestRoundId) {
        throw new Error("Decisões não permitidas no momento. Verifique se a rodada está ativa.");
      }
      
      const res = await apiRequest("POST", "/api/marketing-mix/product", {
        ...data,
        teamId: team.id,
        roundId: latestRoundId,
        productId: selectedProductId,
        isDraft: true,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketing-mix/team", team?.id, "round", activeRoundId, "products"] });
      toast({
        title: "Rascunho salvo!",
        description: `Decisões do produto ${selectedProduct?.name} foram salvas. Você pode continuar editando.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao salvar rascunho",
        description: error.message || "Não foi possível salvar o rascunho",
        variant: "destructive",
      });
    },
  });

  // Mutation para submeter decisão final de todos os produtos (bloqueia edições)
  const submitMutation = useMutation({
    mutationFn: async () => {
      // Pull latest roundStatus from cache to avoid stale state during refetch
      const latestRoundStatus = queryClient.getQueryData<RoundStatusResponse>(["/api/rounds/active/current"]);
      const latestDecisionsAllowed = latestRoundStatus?.decisionsAllowed ?? false;
      const latestRoundId = latestDecisionsAllowed ? latestRoundStatus?.round?.id : undefined;
      
      if (!latestDecisionsAllowed || !latestRoundId) {
        throw new Error("Decisões não permitidas no momento. Verifique se a rodada está ativa.");
      }
      
      // Filtrar apenas produtos que ainda não foram submetidos
      const productsToSubmit = products.filter((product: any) => {
        const decisions = productDecisions[product.id];
        return !decisions?.submittedAt;
      });

      if (productsToSubmit.length === 0) {
        throw new Error("Todos os produtos já foram submetidos.");
      }

      // Submeter apenas produtos pendentes e coletar erros
      const results = await Promise.allSettled(
        productsToSubmit.map(async (product: any) => {
          try {
            const decisions = productDecisions[product.id] || createDefaultDecisions();
            // Remover submittedAt do payload (não aceito pelo backend)
            const { submittedAt, ...decisionsPayload } = decisions;
            const res = await apiRequest("POST", "/api/marketing-mix/product", {
              teamId: team?.id,
              roundId: latestRoundId,
              productId: product.id,
              isDraft: false,
              ...decisionsPayload,
              distributionCoverage: normalizarCobertura(decisionsPayload.distributionCoverage, product.id),
            });
            const data = await res.json();
            return { product, data };
          } catch (error: any) {
            throw new Error(`Produto ${product.name}: ${error.message || 'Erro desconhecido'}`);
          }
        })
      );

      // Verificar se houve falhas e coletar detalhes
      const failures = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
      if (failures.length > 0) {
        const errorDetails = failures.map(f => f.reason.message).join('; ');
        throw new Error(`Falha ao submeter ${failures.length} produto(s): ${errorDetails}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketing-mix/team", team?.id, "round", activeRoundId, "products"] });
      toast({
        title: "Decisão enviada com sucesso!",
        description: "Todas as decisões dos produtos foram submetidas e não poderão mais ser alteradas.",
      });
      setShowConfirmDialog(false);
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao enviar decisão",
        description: error.message || "Não foi possível enviar a decisão final",
        variant: "destructive",
      });
      setShowConfirmDialog(false);
    },
  });

  const handleChannelToggle = (channel: string) => {
    const newChannels = distributionChannels.includes(channel)
      ? distributionChannels.filter((c) => c !== channel)
      : [...distributionChannels, channel];
    setDistributionChannels(newChannels);
  };

  const handlePromotionToggle = (promo: string) => {
    const adding = !promotionMix.includes(promo);
    const newPromotion = adding
      ? [...promotionMix, promo]
      : promotionMix.filter((p) => p !== promo);
    // Ao ativar uma mídia sem investimento definido, já começa com a compra
    // mínima (1 passo de quantidade), para não ficar abaixo do mínimo.
    // Mix e investimento são atualizados numa única chamada: duas chamadas
    // seguidas a updateCurrentDecisions partem do mesmo estado e a segunda
    // desfaz a primeira.
    if (adding && !(promotionBudgets[promo] > 0)) {
      const midia = midias.find((m: any) => m.id === promo);
      const unitCost = Number(midia?.custoUnitarioMinimo) || 0;
      if (unitCost > 0) {
        const qty = mediaQuantityStep(unitCost);
        updateCurrentDecisions({
          promotionMix: newPromotion,
          promotionBudgets: { ...promotionBudgets, [promo]: Math.round(qty * unitCost * 100) / 100 },
        });
        return;
      }
    }
    // Out/2026: ao desativar, o valor da mídia sai junto. Antes ficava
    // guardado, entrava no total gasto em promoção e era cobrado no
    // encerramento sem a mídia estar marcada.
    if (!adding) {
      const { [promo]: _removida, ...restantes } = promotionBudgets;
      updateCurrentDecisions({ promotionMix: newPromotion, promotionBudgets: restantes });
      return;
    }
    setPromotionMix(newPromotion);
  };

  const handleSaveDraft = () => {
    saveDraftMutation.mutate({
      productQuality,
      productFeatures,
      brandPositioning,
      priceStrategy,
      priceValue: price,
      distributionChannels,
      distributionCoverage,
      marketplaces: marketplacesEscolhidos,
      promotionMix,
      promotionIntensity,
      promotionBudgets,
      garantia: currentProductDecisions.garantia,
      parcelamento: currentProductDecisions.parcelamento,
      prazoEntrega: currentProductDecisions.prazoEntrega,
      descontoPromocional: currentProductDecisions.descontoPromocional,
    });
  };

  // Pendência 1 (turmas novas): garantia, parcelamento, entrega e desconto.
  const comQuatroPs = turmaComQuatroPsDetalhados(currentClass);

  // Dez/2026 (turmas novas): escolha das plataformas no canal Marketplaces.
  const escolheMarketplaces = turmaComRegrasDez2026(currentClass ?? {});
  const handleMarketplaceToggle = (id: string) => {
    updateCurrentDecisions({
      marketplaces: marketplacesEscolhidos.includes(id)
        ? marketplacesEscolhidos.filter((m) => m !== id)
        : [...marketplacesEscolhidos, id],
    });
  };
  const marketplaceOptions: ChoiceOption[] = MARKETPLACES.map((m) => ({
    value: m.id,
    label: m.nome,
    description: `Comissão de ${formatarNumeroBR(m.comissaoPct, 'quantidade')}% por venda${m.tarifaFixaPorItem > 0 ? ` + ${formatarNumeroBR(m.tarifaFixaPorItem, 'moeda')} por item` : ""} · ${m.acessosMilhoes.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi de acessos/mês (jun/2025)`,
    icon: Boxes,
    testId: `checkbox-mkt-${m.id}`,
  }));

  const handleSubmitDecision = async () => {
    // Validar ferramentas estratégicas
    if (!allToolsComplete) {
      toast({
        title: analisesProntas ? "Segmentação de Mercado incompleta" : "Ferramentas estratégicas incompletas",
        description: analisesProntas
          ? "Complete a Segmentação de Mercado antes de enviar a decisão."
          : "Complete todas as ferramentas estratégicas (SWOT, Porter, BCG, PESTEL e Segmentação de Mercado) antes de submeter suas decisões.",
        variant: "destructive",
      });
      return;
    }

    // Dez/2026 (turmas novas): com o canal Marketplaces, ao menos uma plataforma.
    if (escolheMarketplaces) {
      const semPlataforma = products.filter((product: any) => {
        const d = productDecisions[product.id];
        return d && !d.submittedAt && d.distributionChannels.includes("marketplace") && !(d.marketplaces?.length > 0);
      });
      if (semPlataforma.length > 0) {
        toast({
          title: "Marketplaces não escolhidos",
          description: `Na Praça, escolha em quais marketplaces vender: ${semPlataforma.map((p: any) => p.name).join(", ")}.`,
          variant: "destructive",
        });
        return;
      }
    }

    // Linhas de produtos: as duas versões precisam ser diferentes na qualidade ou nas características.
    const versoesIguais = products.filter((p: any, i: number) => {
      const outra = products[i + 1];
      const a = productDecisions[p.id];
      const b = outra?.slug === p.slug ? productDecisions[outra.id] : undefined;
      return a && b && a.productQuality === b.productQuality && a.productFeatures === b.productFeatures;
    });
    if (versoesIguais.length > 0) {
      toast({
        title: "Versões iguais",
        description: `As duas versões precisam ser diferentes na qualidade ou nas características: ${versoesIguais.map((p: any) => p.name).join(", ")}.`,
        variant: "destructive",
      });
      return;
    }

    // Out/2026: preço é obrigatório (começa em branco) em todos os produtos pendentes.
    const semPreco = products.filter((product: any) => {
      const d = productDecisions[product.id];
      return !d?.submittedAt && !((d?.priceValue ?? 0) > 0);
    });
    if (semPreco.length > 0) {
      toast({
        title: "Preço não definido",
        description: `Defina o preço de venda antes de enviar: ${semPreco.map((p: any) => p.name).join(", ")}.`,
        variant: "destructive",
      });
      return;
    }

    // Bloquear se o produto atual já foi submetido
    if (currentProductDecisions.submittedAt) {
      toast({
        title: "Produto já submetido",
        description: `As decisões do produto ${selectedProduct?.name} já foram enviadas. Navegue para um produto pendente para continuar.`,
        variant: "destructive",
      });
      return;
    }

    // Bloquear se todos os produtos já foram submetidos
    const allSubmitted = products.every((product: any) => 
      productDecisions[product.id]?.submittedAt
    );
    if (allSubmitted) {
      toast({
        title: "Decisões já submetidas",
        description: "Todas as decisões dos produtos já foram enviadas e não podem ser alteradas.",
        variant: "destructive",
      });
      return;
    }

    // Salvar drafts de TODOS os produtos pendentes antes da submissão final
    try {
      const productsToSave = products.filter((product: any) => 
        !productDecisions[product.id]?.submittedAt
      );

      for (const product of productsToSave) {
        const decisions = productDecisions[product.id] || createDefaultDecisions();
        const { submittedAt, ...decisionsPayload } = decisions;
        
        await apiRequest("POST", "/api/marketing-mix/product", {
          teamId: team?.id,
          roundId: activeRoundId,
          productId: product.id,
          isDraft: true,
          ...decisionsPayload,
          distributionCoverage: normalizarCobertura(decisionsPayload.distributionCoverage, product.id),
        });
      }

      // Invalidar queries para recarregar dados salvos
      await queryClient.invalidateQueries({ 
        queryKey: ["/api/marketing-mix/team", team?.id, "round", activeRoundId, "products"] 
      });

      // Abrir dialog de confirmação
      setShowConfirmDialog(true);
    } catch (error: any) {
      toast({
        title: "Erro ao salvar rascunhos",
        description: error.message || "Não foi possível salvar todos os rascunhos. Por favor, tente novamente.",
        variant: "destructive",
      });
    }
  };

  const handleConfirmSubmit = () => {
    submitMutation.mutate();
  };

  const handlePromotionBudgetChange = (promo: string, value: number) => {
    const newBudgets = { ...promotionBudgets, [promo]: value };
    setPromotionBudgets(newBudgets);
  };

  const totalPromotionBudget = Object.values(promotionBudgets).reduce((sum, val) => sum + val, 0);

  // Total em promoção somando todos os produtos (o orçamento é da equipe).
  // Só exibição no painel de investimento.
  const allProductsPromotionTotal = products.reduce((sum: number, product: any) => {
    const budgets = (product.id === selectedProductId ? promotionBudgets : productDecisions[product.id]?.promotionBudgets) || {};
    return sum + Object.values(budgets).reduce((s: number, v) => s + (Number(v) || 0), 0);
  }, 0);

  // Out/2026 (motor competitivo): a verba cobre comunicação + distribuição.
  // Custo de distribuição = receita de referência × (cobertura + canais).
  const distribuicaoDoProduto = (channels: string[] | undefined, coverage: string | undefined, productId: string | null | undefined = selectedProductId) => {
    if (!custosDecisao?.ativo) return 0;
    const cob = normalizarCobertura(coverage, productId);
    const cobertura = custosDecisao.custoCobertura[cob] ?? custosDecisao.custoCobertura.regional ?? 0;
    // Grupo D: cada canal tem custo próprio (mesma regra do servidor).
    const porTipo = custosDecisao.custoPorTipoDeCanal ?? {};
    const canais = channels && channels.length > 0
      ? channels.reduce((s, c) => s + (porTipo[c] ?? custosDecisao.custoPorCanal), 0)
      : custosDecisao.custoPorCanal;
    // Mercado por zonas: o custo dos canais se repete em cada região atendida.
    const regioes = coberturaZonas ? (custosDecisao.regioesPorCobertura?.[cob] ?? 1) : 1;
    return custosDecisao.receitaReferencia * (cobertura + canais * regioes);
  };
  const allProductsDistributionTotal = products.reduce((sum: number, product: any) => {
    const d = product.id === selectedProductId
      ? { distributionChannels, distributionCoverage }
      : productDecisions[product.id] ?? { distributionChannels: ["varejo"], distributionCoverage: normalizarCobertura(undefined, product.id) };
    return sum + distribuicaoDoProduto(d.distributionChannels, d.distributionCoverage, product.id);
  }, 0);
  const productDistributionTotal = distribuicaoDoProduto(distributionChannels, distributionCoverage);

  // Grupo A (nov/2026): custo de cada opção da Praça à vista, por rodada.
  // Mesma fórmula de distribuicaoDoProduto; só exibição.
  const regioesDaCobertura = (cobertura: string) =>
    coberturaZonas ? (custosDecisao?.regioesPorCobertura?.[cobertura] ?? 1) : 1;
  const custoCanalPraca = (canal: string) => {
    if (!custosDecisao?.ativo) return 0;
    const porTipo = custosDecisao.custoPorTipoDeCanal;
    return custosDecisao.receitaReferencia * (porTipo?.[canal] ?? custosDecisao.custoPorCanal) * regioesDaCobertura(distributionCoverage);
  };
  const custoCoberturaPraca = (cobertura: string) =>
    custosDecisao?.ativo ? custosDecisao.receitaReferencia * (custosDecisao.custoCobertura[cobertura] ?? 0) : 0;
  const channelOptionsComCusto: ChoiceOption[] = custosDecisao?.ativo
    ? CHANNEL_OPTIONS.map((o) => ({ ...o, description: `${o.description} · ${formatarNumeroBR(custoCanalPraca(o.value), 'moeda')} por rodada` }))
    : CHANNEL_OPTIONS;
  // Mercado por zonas: nível máximo do produto nesta rodada (um nível acima do da rodada anterior).
  const coberturaMaximaDoProduto = coberturaZonas ? coberturaMaximaDe(selectedProductId) : null;
  const opcoesDeCobertura = coberturaZonas ? COVERAGE_OPTIONS_ZONAS : COVERAGE_OPTIONS;
  const coverageOptionsComCusto: ChoiceOption[] = coberturaZonas
    ? COVERAGE_OPTIONS_ZONAS.map((o) => {
        const regioes = regioesDaCobertura(o.value);
        const bloqueada = (NIVEL_COBERTURA_ZONAS[o.value] ?? 1) > (NIVEL_COBERTURA_ZONAS[coberturaMaximaDoProduto ?? "estadual"] ?? 1);
        return {
          ...o,
          disabled: bloqueada,
          description: `${o.description} · custo dos canais ${regioes === 1 ? "de uma região" : `multiplicado por ${regioes} (uma vez por região atendida)`}; frete descontado das vendas em cada região${bloqueada ? " · indisponível nesta rodada" : ""}`,
        };
      })
    : custosDecisao?.ativo
      ? COVERAGE_OPTIONS.map((o) => ({ ...o, description: `${o.description} · ${formatarNumeroBR(custoCoberturaPraca(o.value), 'moeda')} por rodada` }))
      : COVERAGE_OPTIONS;

  const midiaNames: Record<string, string> = Object.fromEntries(
    midias.map((m: any) => [m.id, m.formato ? `${m.nome} — ${m.formato}` : m.nome]),
  );

  // Categoria do setor correspondente ao produto (ex.: "Smartphone"), para
  // usar o preço médio certo. Antes a tela mostrava sempre a 1ª categoria.
  // Out/2026: slug do produto é "<categoria>-<setor>" e o nome pode vir sem
  // acento — mesma regra de server/services/marketBulletin.ts.
  const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const productCategory = (marketSector?.categories ?? []).find((c: any) =>
    c.id === selectedProduct?.slug ||
    `${c.id}-${marketSector?.id}` === selectedProduct?.slug ||
    (c.name && selectedProduct?.name && semAcento(c.name) === semAcento(String(selectedProduct.name)))
  ) ?? marketSector?.categories?.[0];

  // Grupo G (nov/2026): ficha do produto. Descreve, para a categoria do
  // produto, o que cada nível de qualidade e de características representa
  // (exemplos de mercado) e o custo unitário que o motor usa. Só dados.
  const ficha = fichaDaCategoria(marketSector?.id, productCategory?.id);
  const qualityOptions: ChoiceOption[] = ficha
    ? QUALITY_OPTIONS.map((o) => ({ ...o, label: ficha.rotulosQualidade?.[o.value as keyof typeof ficha.qualidade] ?? o.label, description: ficha.qualidade[o.value as keyof typeof ficha.qualidade] ?? o.description }))
    : QUALITY_OPTIONS;
  const featuresOptions: ChoiceOption[] = ficha
    ? FEATURES_OPTIONS.map((o) => ({ ...o, description: ficha.recursos[o.value as keyof typeof ficha.recursos] ?? o.description }))
    : FEATURES_OPTIONS;
  const custoUnitarioFicha = ficha && productCategory?.averagePrice && marketSector?.margemBruta != null
    ? custoUnitarioEstimado(productCategory.averagePrice, marketSector.margemBruta, productQuality, productFeatures)
    : null;

  // Nov/2026 (correções da Rodada 3): o que a equipe praticou na rodada
  // encerrada mais recente (antes da atual) para este produto — preço, custo
  // de produção por unidade (com o fator de dólar e inflação daquela semana)
  // e unidades vendidas. Só dados, sem orientação.
  const rodadaAnterior = useRodadasEncerradas(team?.classId).find((r) => !activeRound || r.roundNumber < activeRound.roundNumber);
  const dadosAnteriores = useDadosDaRodada(team?.id, rodadaAnterior?.id);
  const mixAnterior = selectedProductId ? dadosAnteriores.mixPorProduto.get(selectedProductId) : undefined;
  const resultadoAnterior = selectedProductId ? dadosAnteriores.resultadoPorProduto.get(selectedProductId) : undefined;
  const custoAnterior = custoUnitarioDaRodada(mixAnterior, productCategory?.averagePrice, marketSector?.margemBruta, dadosAnteriores.multiplicadorCusto, resultadoAnterior);
  const unidadesAnteriores = unidadesVendidas(resultadoAnterior, mixAnterior);

  // Out/2026 (Grupo B): conferência de digitação do preço. Antes de enviar,
  // a confirmação lista os produtos com preço abaixo da metade ou acima do
  // dobro do preço médio de referência da categoria (ex.: "2.557" digitado
  // no lugar de "25,57"). É só uma checagem de digitação, não uma
  // orientação: o servidor recusa apenas valores abaixo de 0,2× ou acima de 5×.
  const categoriaDe = (produto: any) => (marketSector?.categories ?? []).find((c: any) =>
    c.id === produto?.slug ||
    `${c.id}-${marketSector?.id}` === produto?.slug ||
    (c.name && produto?.name && semAcento(c.name) === semAcento(String(produto.name)))
  ) ?? marketSector?.categories?.[0];
  const precosParaConferir = products
    .map((p: any) => {
      const ref = Number(categoriaDe(p)?.averagePrice) || 0;
      const preco = Number(productDecisions[p.id]?.priceValue) || 0;
      if (!ref || !preco || productDecisions[p.id]?.submittedAt) return null;
      const razao = preco / ref;
      return razao < 0.5 || razao > 2 ? { nome: p.name as string, preco, ref, razao } : null;
    })
    .filter(Boolean) as { nome: string; preco: number; ref: number; razao: number }[];

  // Use decisionsAllowed from backend as source of truth
  // Only show locked state after initial data has loaded to avoid flash
  // During refetch (isFetching but not isLoading), keep previous state to avoid control flashes
  const hasInitialData = !isLoadingRound && roundStatus !== undefined;
  const isLocked = hasInitialData && !decisionsAllowed;
  // Keep controls enabled during refetch if they were previously enabled
  const controlsDisabled = isLoadingRound || (hasInitialData && !decisionsAllowed);
  const lockReason = roundStatus?.reason;
  const lockMessage = roundStatus?.message;
  
  // Derivar isSubmitted diretamente da fonte autoritativa (savedProductMixes)
  // para evitar lag entre troca de produto e atualização do estado local
  const savedMix = savedProductMixes.find((mix: any) => mix.productId === selectedProductId);
  const isSubmitted = !!savedMix?.submittedAt || !!currentProductDecisions.submittedAt;
  // canEdit uses controlsDisabled which properly handles loading and refetch states
  // Membro que não é líder: tela só de leitura (o servidor já recusava a
  // gravação; agora os controles também ficam travados para não dar a
  // impressão de que as escolhas dele valem).
  const canEdit = !controlsDisabled && !isSubmitted && !isNonLeader;

  return (
    <div className="space-y-8">
      {roundChecklist?.isPractice && <AvisoRodadaTeste className="mt-0" />}
      <AvisoAntesDeDecidir />

      {/* Hero Section */}
      <div className="relative rounded-xl overflow-hidden bg-gradient-to-br from-[#0a1830] via-[#0d2348] to-[#0a1830] p-8">
        <div className="absolute inset-0 opacity-5">
          <div className="absolute top-10 right-20 w-32 h-32 border-4 border-white rounded-full animate-pulse"></div>
          <div className="absolute bottom-10 left-20 w-40 h-40 border-4 border-white rounded-lg rotate-45 animate-pulse delay-75"></div>
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-4">
            <div className="h-16 w-16 rounded-full bg-[#ffcc00] flex items-center justify-center shadow-lg">
              <Megaphone className="h-8 w-8 text-[#0a1830]" />
            </div>
            <div>
              <h1 className="text-4xl md:text-5xl font-bold text-white drop-shadow-lg">
                Mix de Marketing
              </h1>
              <p className="text-white/80 text-lg mt-1">
                Configure as decisões estratégicas dos 4 Ps
              </p>
            </div>
          </div>
          {team && (
            <div className="flex flex-wrap gap-3 mt-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-lg backdrop-blur-sm">
                <Users className="h-4 w-4 text-white" />
                <span className="text-sm text-white font-medium">{team.name}</span>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-lg backdrop-blur-sm">
                <DollarSign className="h-4 w-4 text-white" />
                <span className="text-sm text-white font-medium">R$ {(team.budget ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              {intervencao?.ativa && (
                <div className="flex items-center gap-2 px-4 py-2 bg-[#b42318] rounded-lg" data-testid="aviso-intervencao">
                  <span className="text-sm text-white font-medium">
                    Intervenção do conselho (carta da Rodada {intervencao.desdeRodada}): uso máximo de 80% da verba, R$ {verbaUtilizavel.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}; sem aporte.
                  </span>
                </div>
              )}
              {activeRound && (
                <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-lg backdrop-blur-sm">
                  <Activity className="h-4 w-4 text-white" />
                  <span className="text-sm text-white font-medium">Rodada {activeRound?.roundNumber}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isLoadingRound && (
        <Alert data-testid="alert-loading" className="border-[#1447e6]/40 bg-[#eef2ff] dark:bg-blue-950/20">
          <Activity className="h-4 w-4 text-[#1447e6] animate-pulse" />
          <AlertDescription className="text-[#1447e6] dark:text-blue-200">
            Carregando informações da rodada...
          </AlertDescription>
        </Alert>
      )}

      {!isLoadingRound && isLocked && lockReason === "no_team" && (
        <Alert data-testid="alert-locked-no-team" className="border-[#ffcc00]/50 bg-[#fff3d6] dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 text-[#7a5300]" />
          <AlertTitle className="text-[#7a5300] dark:text-amber-200">Equipe não encontrada</AlertTitle>
          <AlertDescription className="text-[#7a5300] dark:text-amber-200">
            {lockMessage || "Você precisa estar em uma equipe para acessar as decisões."}
          </AlertDescription>
        </Alert>
      )}

      {!isLoadingRound && isLocked && lockReason === "no_active_round" && (
        <Alert data-testid="alert-locked-no-round" className="w-full border-2 border-[#ff8c1a]/50 bg-[#fff0e2] dark:bg-orange-950/30">
          <Clock className="h-5 w-5 text-[#ff8c1a]" />
          <AlertTitle className="text-lg font-semibold text-[#8a4a00] dark:text-orange-200">
            Rodada ainda não iniciada
          </AlertTitle>
          <AlertDescription className="mt-2 space-y-3">
            <p className="text-[#8a4a00] dark:text-orange-300">
              Nenhuma rodada ativa no momento. Aguarde o professor iniciar a próxima rodada.
            </p>
            <p className="text-sm text-[#8a4a00]/80 dark:text-orange-400/80">
              Enquanto isso, revise suas análises estratégicas (SWOT, Porter, BCG, PESTEL).
            </p>
            <div className="pt-2">
              <Link href="/">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-[#ff8c1a] text-[#8a4a00] hover:bg-[#ffe4c7] dark:border-orange-500 dark:text-orange-300 dark:hover:bg-orange-900/40"
                  data-testid="button-back-dashboard"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Voltar ao Dashboard
                </Button>
              </Link>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {isSubmitted && (
        <Alert data-testid="alert-submitted" className="border-[#1aa15c]/40 bg-[#e6f7ee] dark:bg-green-950/20">
          <Lock className="h-4 w-4 text-[#0f7a44]" />
          <AlertDescription className="text-[#0f7a44] dark:text-green-200">
            <strong>Decisão já enviada!</strong> Suas decisões de Mix de Marketing para o produto {selectedProduct?.name} foram submetidas com sucesso. 
            Não é possível fazer alterações até a próxima rodada.
            {currentProductDecisions.submittedAt && (
              <span className="block text-sm mt-1">
                Enviado em: {new Date(currentProductDecisions.submittedAt).toLocaleString('pt-BR')}
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}

      {isNonLeader && !isSubmitted && !isLocked && (
        <Alert data-testid="alert-non-leader" className="border-[#1447e6]/40 bg-[#eef2ff] dark:bg-blue-950/20">
          <Users className="h-4 w-4 text-[#1447e6]" />
          <AlertTitle className="text-[#1447e6] dark:text-blue-200">Modo visualização</AlertTitle>
          <AlertDescription className="text-[#1447e6] dark:text-blue-200">
            {semLider ? (
              <>A equipe ainda não escolheu o líder. Combinem entre vocês e usem "Definir como Líder" no Painel: só o líder altera, salva e envia as decisões.</>
            ) : (
              <>Você está vendo as decisões da sua equipe. Apenas o líder pode alterá-las, salvar e enviar.
              Converse com o líder para propor mudanças.</>
            )}
          </AlertDescription>
        </Alert>
      )}

      <VersoesProdutoCard roundId={activeRoundId} podeEditar={!controlsDisabled && !isNonLeader} />

      {products.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#1447e6] flex items-center justify-center">
                <Package className="h-4 w-4 text-white" />
              </div>
              Selecione o Produto
            </CardTitle>
            <CardDescription>Defina o Mix de Marketing para cada produto individualmente</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={selectedProductId || undefined} onValueChange={setSelectedProductId} className="w-full">
              <TabsList className="grid w-full h-auto p-1" style={{ gridTemplateColumns: `repeat(${products.length}, 1fr)` }}>
                {products.map((product: any) => (
                  <TabsTrigger
                    key={product.id}
                    value={product.id}
                    data-testid={`tab-product-${product.id}`}
                    className="flex flex-col items-center gap-1 px-3 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    <Package className="h-4 w-4" />
                    <span className="text-xs font-medium text-center">{product.name}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </CardContent>
        </Card>
      )}

      {selectedProduct && (
        <Alert className="bg-primary/5 border-primary/20">
          <Package className="h-4 w-4 text-primary" />
          <AlertDescription className="text-sm">
            <strong>Produto Selecionado:</strong> {selectedProduct.name}
            {isSubmitted && <span className="ml-2 text-[#0f7a44] dark:text-green-400">(Decisão Submetida)</span>}
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="produto" className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-auto p-1 bg-muted/50">
          <TabsTrigger 
            value="produto" 
            data-testid="tab-produto"
            className="flex items-center gap-2 px-4 py-3 data-[state=active]:bg-white data-[state=active]:shadow-md dark:data-[state=active]:bg-slate-950"
          >
            <Package className="h-5 w-5" />
            <span className="font-semibold">Produto</span>
          </TabsTrigger>
          <TabsTrigger 
            value="preco" 
            data-testid="tab-preco"
            className="flex items-center gap-2 px-4 py-3 data-[state=active]:bg-white data-[state=active]:shadow-md dark:data-[state=active]:bg-slate-950"
          >
            <DollarSign className="h-5 w-5" />
            <span className="font-semibold">Preço</span>
          </TabsTrigger>
          <TabsTrigger 
            value="praca" 
            data-testid="tab-praca"
            className="flex items-center gap-2 px-4 py-3 data-[state=active]:bg-white data-[state=active]:shadow-md dark:data-[state=active]:bg-slate-950"
          >
            <Store className="h-5 w-5" />
            <span className="font-semibold">Praça</span>
          </TabsTrigger>
          <TabsTrigger 
            value="promocao" 
            data-testid="tab-promocao"
            className="flex items-center gap-2 px-4 py-3 data-[state=active]:bg-white data-[state=active]:shadow-md dark:data-[state=active]:bg-slate-950"
          >
            <Megaphone className="h-5 w-5" />
            <span className="font-semibold">Promoção</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="produto" className="space-y-6 mt-6">

          {marketSector && (
            <Alert>
              <Package className="h-4 w-4" />
              <AlertDescription>
                <strong>Informações do Setor:</strong> {marketSector.name}
                {marketSector.margemBruta != null
                  ? ` – margem bruta média de ${String(marketSector.margemBruta).replace(".", ",")}% (Damodaran, 2026).`
                  : ` – margem média de ${marketSector.averageMargin}%.`}
                {marketSector.categories && marketSector.categories.length > 0 && (
                  <span> Preço médio da categoria {productCategory?.name ?? ''}: R$ {(productCategory?.averagePrice ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.</span>
                )}
              </AlertDescription>
            </Alert>
          )}
          
          <div className="grid gap-6">
            <Card className="border-2 border-slate-200 dark:border-slate-800">
              <CardHeader className="bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#1447e6] flex items-center justify-center">
                    <Package className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Qualidade do Produto</CardTitle>
                    <CardDescription className="text-sm">Nível de qualidade oferecido</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <ChoiceCards
                  value={productQuality}
                  onValueChange={setProductQuality}
                  disabled={!canEdit}
                  options={qualityOptions}
                  columns={3}
                  ariaLabel="Qualidade do produto"
                />
              </CardContent>
            </Card>

            <Card className="border-2 border-slate-200 dark:border-slate-800">
              <CardHeader className="bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#1aa15c] flex items-center justify-center">
                    <Package className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Características do Produto</CardTitle>
                    <CardDescription className="text-sm">Nível de recursos oferecidos</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <ChoiceCards
                  value={productFeatures}
                  onValueChange={setProductFeatures}
                  disabled={!canEdit}
                  options={featuresOptions}
                  columns={3}
                  ariaLabel="Características do produto"
                />
                {custoUnitarioFicha != null && (
                  <div className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm" data-testid="ficha-produto">
                    <p>
                      <strong>Ficha do produto ({productCategory?.name}):</strong> preço médio de referência {formatarNumeroBR(productCategory.averagePrice, 'moeda')}
                      {productCategory?.fontePreco ? ` (${productCategory.fontePreco})` : ""}.
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">As descrições são exemplos de mercado de cada nível. Ficha completa e fórmula: Manual do Aluno, Apêndice C.</p>
                  </div>
                )}
                {custoUnitarioFicha != null && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2" data-testid="quadro-custo-producao">
                    <div className="rounded-lg border-2 border-[#ff8c1a]/60 p-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Custo de produção por unidade</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums" data-testid="text-custo-producao">{formatarNumeroBR(custoUnitarioFicha, 'moeda')}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Com a qualidade e as características escolhidas, antes do efeito do dólar e da inflação desta semana.</p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {rodadaAnterior ? `Na Rodada ${rodadaAnterior.roundNumber}` : "Rodada anterior"}
                      </p>
                      {custoAnterior != null ? (
                        <>
                          <p className="mt-1 text-2xl font-semibold tabular-nums" data-testid="text-custo-anterior">{formatarNumeroBR(custoAnterior, 'moeda')}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Custo de produção por unidade efetivamente cobrado, com dólar e inflação
                            ({mixAnterior?.productQuality === "premium" ? "qualidade premium" : mixAnterior?.productQuality === "basico" ? "qualidade básica" : "qualidade média"},{" "}
                            {mixAnterior?.productFeatures === "completo" ? "características completas" : mixAnterior?.productFeatures === "basico" ? "características básicas" : "características intermediárias"})
                            {unidadesAnteriores != null ? ` · ${unidadesAnteriores.toLocaleString('pt-BR')} unidades vendidas` : ""}.
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {rodadaAnterior ? "A equipe não teve este produto na rodada anterior." : "Ainda não há rodada encerrada."}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-2 border-slate-200 dark:border-slate-800">
              <CardHeader className="bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#7c3aed] flex items-center justify-center">
                    <Package className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Posicionamento de Marca</CardTitle>
                    <CardDescription className="text-sm">Como você quer que sua marca seja percebida</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <ChoiceCards
                  value={brandPositioning}
                  onValueChange={setBrandPositioning}
                  disabled={!canEdit}
                  options={POSITIONING_OPTIONS}
                  columns={3}
                  ariaLabel="Posicionamento de marca"
                />
              </CardContent>
            </Card>
            {comQuatroPs && aceitaGarantiaEstendida(productCategory?.id) && (
              <GarantiaCard value={currentProductDecisions.garantia} onChange={(v) => updateCurrentDecisions({ garantia: v })} disabled={!canEdit} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="preco" className="space-y-6 mt-6">

          {marketSector && (
            <Alert>
              <DollarSign className="h-4 w-4" />
              <AlertDescription>
                {marketSector.margemBruta != null ? (
                  <>
                    <strong>Margens do setor:</strong> bruta de {String(marketSector.margemBruta).replace(".", ",")}% e líquida de {String(marketSector.margemLiquida).replace(".", ",")}% da receita (Damodaran, 2026).
                    {productCategory?.averagePrice ? (
                      <> Preço médio de referência da categoria {productCategory.name}: <strong>{formatarNumeroBR(productCategory.averagePrice, 'moeda')}</strong>{productCategory.unidade ? ` (${productCategory.unidade})` : ""}{productCategory.fontePreco ? `. Fonte: ${productCategory.fontePreco}` : ""}.</>
                    ) : null}
                  </>
                ) : (
                  <><strong>Margem do Setor:</strong> {marketSector.averageMargin}% em média.</>
                )}
              </AlertDescription>
            </Alert>
          )}
          
          <div className="grid gap-6">
            <Card className="border-2 border-slate-200 dark:border-slate-800">
              <CardHeader className="bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#0a1830] flex items-center justify-center">
                    <DollarSign className="h-5 w-5 text-[#ffcc00]" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Estratégia de Precificação</CardTitle>
                    <CardDescription className="text-sm">Abordagem para definir preços</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <ChoiceCards
                  value={priceStrategy}
                  onValueChange={setPriceStrategy}
                  disabled={!canEdit}
                  options={PRICE_STRATEGY_OPTIONS}
                  columns={4}
                  ariaLabel="Estratégia de precificação"
                />
              </CardContent>
            </Card>

            <Card className="border-2 border-slate-200 dark:border-slate-800">
              <CardHeader className="bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#ff8c1a] flex items-center justify-center">
                    <DollarSign className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Valor do Preço</CardTitle>
                    <CardDescription>Arraste para ajustar ou digite o valor exato</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-6">
                <PriceSlider
                  value={price}
                  onChange={setPrice}
                  disabled={!canEdit}
                  reference={productCategory?.averagePrice}
                  inputId="price-input"
                />
                {/* Dez/2026 (pendência 19): markup e margem implícitos no preço
                    digitado, só o fato calculado, sem julgar (BENDLE et al., 2016, p. 75). */}
                {custoUnitarioFicha != null && custoUnitarioFicha > 0 && price > 0 && (
                  <p className="text-sm text-muted-foreground" data-testid="text-markup-implicito">
                    Sobre o custo de produção por unidade ({formatarNumeroBR(custoUnitarioFicha, 'moeda')}), este preço tem markup de{" "}
                    <strong className="text-foreground">{((price / custoUnitarioFicha - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong>{" "}
                    e margem de <strong className="text-foreground">{(((price - custoUnitarioFicha) / price) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong>{" "}
                    sobre o preço, antes dos tributos e das despesas.
                  </p>
                )}
                {rodadaAnterior && (
                  <p className="text-sm text-muted-foreground" data-testid="text-preco-anterior">
                    Preço praticado na Rodada {rodadaAnterior.roundNumber}:{" "}
                    {Number(mixAnterior?.priceValue) > 0
                      ? <strong className="text-foreground">{formatarNumeroBR(precoPago(Number(mixAnterior.priceValue), mixAnterior), 'moeda')}</strong>
                      : "a equipe não teve este produto nessa rodada"}
                    {Number(mixAnterior?.priceValue) > 0 && unidadesAnteriores != null ? ` · ${unidadesAnteriores.toLocaleString('pt-BR')} unidades vendidas` : ""}.
                  </p>
                )}
              </CardContent>
            </Card>
            {comQuatroPs && (
              <ParcelamentoCard value={currentProductDecisions.parcelamento} onChange={(v) => updateCurrentDecisions({ parcelamento: v })} disabled={!canEdit} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="praca" className="space-y-6 mt-6">

          {currentClass?.businessType && (
            <Alert>
              <Store className="h-4 w-4" />
              <AlertDescription>
                {/* O sistema grava "b2c" | "b2b" | "hibrido" (server/data/marketData.ts);
                    antes a comparação era com "B2C"/"B2B"/"Híbrido" e a
                    recomendação nunca aparecia. Só exibição. */}
                <strong>Tipo de Negócio:</strong> {BUSINESS_TYPE_LABELS[currentClass.businessType] ?? currentClass.businessType}.
              </AlertDescription>
            </Alert>
          )}
          
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Canais de Distribuição</CardTitle>
                <CardDescription>Selecione os canais onde o produto será vendido</CardDescription>
              </CardHeader>
              <CardContent>
                <ToggleTiles
                  values={distributionChannels}
                  onToggle={handleChannelToggle}
                  disabled={!canEdit}
                  options={channelOptionsComCusto}
                  ariaLabel="Canais de distribuição"
                />
                {escolheMarketplaces && distributionChannels.includes("marketplace") && (
                  <div className="mt-6 space-y-2" data-testid="escolha-marketplaces">
                    <p className="text-sm font-medium">Em quais marketplaces vender?</p>
                    <p className="text-xs text-muted-foreground">
                      A comissão de cada plataforma é descontada da receita vendida nela. Comissões das políticas publicadas pelas plataformas (dez/2026); acessos: BTG/Similarweb, jun/2025.
                    </p>
                    <ToggleTiles
                      values={marketplacesEscolhidos}
                      onToggle={handleMarketplaceToggle}
                      disabled={!canEdit}
                      options={marketplaceOptions}
                      ariaLabel="Marketplaces"
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Cobertura de Distribuição</CardTitle>
                <CardDescription>Amplitude geográfica da distribuição</CardDescription>
              </CardHeader>
              <CardContent>
                <ScaleSelector
                  value={distributionCoverage}
                  onValueChange={setDistributionCoverage}
                  disabled={!canEdit}
                  options={coverageOptionsComCusto}
                  ariaLabel="Cobertura de distribuição"
                />
                {coberturaZonas && coberturaMaximaDoProduto && (
                  <p className="mt-3 text-sm text-muted-foreground" data-testid="cobertura-maxima">
                    A cobertura avança no máximo um nível por rodada, a partir do estadual; recuar é livre.
                    Nesta rodada, este produto pode chegar até: <strong className="text-foreground">{COVERAGE_OPTIONS_ZONAS.find((o) => o.value === coberturaMaximaDoProduto)?.label}</strong>.
                  </p>
                )}
                <div className="mt-6 p-4 bg-primary/10 rounded-lg border border-primary/20">
                  <p className="text-sm">
                    <strong className="text-primary">Canais selecionados:</strong>{" "}
                    {distributionChannels.length > 0
                      ? distributionChannels.map((c) => CHANNEL_LABELS[c] ?? c).join(", ")
                      : "Nenhum canal selecionado"}
                  </p>
                  {custosDecisao?.ativo && (
                    <div className="mt-3 space-y-1 border-t border-primary/20 pt-3 text-sm" data-testid="praca-custos">
                      <p className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Cobertura {opcoesDeCobertura.find((o) => o.value === distributionCoverage)?.label ?? ""}</span>
                        <span className="tabular-nums">{coberturaZonas ? "sem custo fixo" : formatarNumeroBR(custoCoberturaPraca(distributionCoverage || "regional"), 'moeda')}</span>
                      </p>
                      {distributionChannels.length > 0 ? distributionChannels.map((c) => (
                        <p key={c} className="flex justify-between gap-3">
                          <span className="text-muted-foreground">{CHANNEL_LABELS[c] ?? c}</span>
                          <span className="tabular-nums">{formatarNumeroBR(custoCanalPraca(c), 'moeda')}</span>
                        </p>
                      )) : (
                        <p className="flex justify-between gap-3">
                          <span className="text-muted-foreground">Canal mínimo cobrado</span>
                          <span className="tabular-nums">{formatarNumeroBR(custosDecisao.receitaReferencia * custosDecisao.custoPorCanal, 'moeda')}</span>
                        </p>
                      )}
                      <p className="flex justify-between gap-3 border-t border-primary/20 pt-1 font-semibold">
                        <span>Custo de distribuição{products.length > 1 && selectedProduct?.name ? ` — ${selectedProduct.name}` : ""}</span>
                        <span className="tabular-nums" data-testid="text-praca-total">{formatarNumeroBR(productDistributionTotal, 'moeda')}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">Esse valor sai da mesma verba da Promoção. Fórmula no Manual do Aluno (custos de distribuição).</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            {comQuatroPs && (
              <PrazoEntregaCard value={currentProductDecisions.prazoEntrega} onChange={(v) => updateCurrentDecisions({ prazoEntrega: v })} disabled={!canEdit} temCanalOnline={parteOnline(distributionChannels) > 0} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="promocao" className="space-y-6 mt-6">

          {marketSector?.verbaMarketingPct != null && (
            <Alert>
              <Megaphone className="h-4 w-4" />
              <AlertDescription>
                <strong>Investimento em marketing no setor:</strong> {String(marketSector.verbaMarketingPct).replace(".", ",")}% da receita, em média
                {marketSector.fonteVerbaMarketing ? ` (${marketSector.fonteVerbaMarketing})` : ""}.
                {" "}A verba da equipe é essa parte da receita, que a empresa repassa ao departamento de marketing; não é o faturamento da empresa.
              </AlertDescription>
            </Alert>
          )}

          <AporteVerbaCard />
          
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Catálogo de Mídias</CardTitle>
                <CardDescription>Ative as mídias da campanha e defina quanto investir em cada uma</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {midias.length === 0 && (
                    <p className="text-sm text-muted-foreground">Carregando catálogo de mídias...</p>
                  )}
                  {Object.entries(
                    midias.reduce((acc: any, midia: any) => {
                      if (!acc[midia.categoria]) acc[midia.categoria] = [];
                      acc[midia.categoria].push(midia);
                      return acc;
                    }, {})
                  ).map(([categoria, categoriaMidias]: [string, any]) => (
                    <div key={categoria} className="space-y-3">
                      <h4 className="flex items-center justify-between border-b pb-1 text-sm font-semibold text-muted-foreground">
                        <span>{categoria}</span>
                        <span className="font-normal">
                          {categoriaMidias.filter((m: any) => promotionMix.includes(m.id)).length} de {categoriaMidias.length} ativas
                        </span>
                      </h4>
                      <div className="grid items-start gap-3 sm:grid-cols-2">
                        {categoriaMidias.map((midia: any) => (
                          <MediaTile
                            key={midia.id}
                            id={midia.id}
                            name={midia.formato ? `${midia.nome} — ${midia.formato}` : midia.nome}
                            description={midia.descricao}
                            minCost={midia.custoUnitarioMinimo || 0}
                            unit={midia.unidade}
                            checked={promotionMix.includes(midia.id)}
                            onToggle={() => handlePromotionToggle(midia.id)}
                            budget={promotionBudgets[midia.id] || 0}
                            onBudgetChange={(value) => handlePromotionBudgetChange(midia.id, value)}
                            disabled={!canEdit}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6 lg:sticky lg:top-4 lg:self-start">
              <Card>
                <CardContent className="pt-6">
                  <BudgetMeter
                    productTotal={totalPromotionBudget}
                    allProductsTotal={allProductsPromotionTotal}
                    available={verbaUtilizavel}
                    productName={products.length > 1 ? selectedProduct?.name : undefined}
                    mediaCount={promotionMix.length}
                    showAllProducts={products.length > 1}
                    productDistribution={custosDecisao?.ativo ? productDistributionTotal : undefined}
                    allProductsDistribution={custosDecisao?.ativo ? allProductsDistributionTotal : undefined}
                  />
                  {promotionMix.length > 0 && (
                    <ul className="mt-4 space-y-1.5 border-t pt-4 text-sm">
                      {promotionMix.map((id) => (
                        <li key={id} className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate text-muted-foreground">{midiaNames[id] ?? id}</span>
                          <span className="shrink-0 tabular-nums">{formatarNumeroBR(promotionBudgets[id] || 0, 'moeda')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Intensidade de Promoção</CardTitle>
                  <CardDescription>Nível de investimento e agressividade da campanha</CardDescription>
                </CardHeader>
                <CardContent>
                  <ScaleSelector
                    value={promotionIntensity}
                    onValueChange={setPromotionIntensity}
                    disabled={!canEdit}
                    options={INTENSITY_OPTIONS}
                    ariaLabel="Intensidade de promoção"
                  />
                </CardContent>
              </Card>
            </div>
          </div>
          {comQuatroPs && (
            <DescontoSemanaCard value={currentProductDecisions.descontoPromocional} onChange={(v) => updateCurrentDecisions({ descontoPromocional: v })} disabled={!canEdit} preco={price} />
          )}
        </TabsContent>
      </Tabs>

      {!isSubmitted && activeRound && (
        <Card className="border-2" data-testid="card-strategic-tools-status">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#ff8c1a] flex items-center justify-center">
                <AlertTriangle className="h-4 w-4 text-white" />
              </div>
              Ferramentas Estratégicas Obrigatórias
            </CardTitle>
            <CardDescription>
              {analisesProntas
                ? "SWOT, 5 Forças, BCG e PESTEL são entregues prontas a cada rodada. Para enviar a decisão, a Segmentação de Mercado da equipe precisa estar completa."
                : <>Você deve preencher todas as ferramentas estratégicas antes de enviar sua decisão final. Acesse a aba "Estratégia" para completar cada análise.</>}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!analisesProntas && (<>
              <div className={`flex items-center gap-2 p-3 rounded-lg ${isSwotComplete ? 'bg-[#e6f7ee] dark:bg-green-950' : 'bg-[#fde8e6] dark:bg-red-950'}`} data-testid={`status-swot-${isSwotComplete ? 'complete' : 'incomplete'}`}>
                {isSwotComplete ? (
                  <CheckCircle2 className="h-5 w-5 text-[#0f7a44]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#a3241c]" />
                )}
                <div>
                  <p className="font-medium">Análise SWOT</p>
                  <p className="text-xs text-muted-foreground">
                    {isSwotComplete ? 'Completa' : 'Preencha pelo menos um item'}
                  </p>
                </div>
              </div>

              <div className={`flex items-center gap-2 p-3 rounded-lg ${isPorterComplete ? 'bg-[#e6f7ee] dark:bg-green-950' : 'bg-[#fde8e6] dark:bg-red-950'}`} data-testid={`status-porter-${isPorterComplete ? 'complete' : 'incomplete'}`}>
                {isPorterComplete ? (
                  <CheckCircle2 className="h-5 w-5 text-[#0f7a44]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#a3241c]" />
                )}
                <div>
                  <p className="font-medium">5 Forças de Porter</p>
                  <p className="text-xs text-muted-foreground">
                    {isPorterComplete ? 'Completa' : 'Adicione justificativas para as forças'}
                  </p>
                </div>
              </div>

              <div className={`flex items-center gap-2 p-3 rounded-lg ${isBcgComplete ? 'bg-[#e6f7ee] dark:bg-green-950' : 'bg-[#fde8e6] dark:bg-red-950'}`} data-testid={`status-bcg-${isBcgComplete ? 'complete' : 'incomplete'}`}>
                {isBcgComplete ? (
                  <CheckCircle2 className="h-5 w-5 text-[#0f7a44]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#a3241c]" />
                )}
                <div>
                  <p className="font-medium">Matriz BCG</p>
                  <p className="text-xs text-muted-foreground">
                    {isBcgComplete ? 'Completa' : 'Adicione pelo menos um produto'}
                  </p>
                </div>
              </div>

              <div className={`flex items-center gap-2 p-3 rounded-lg ${isPestelComplete ? 'bg-[#e6f7ee] dark:bg-green-950' : 'bg-[#fde8e6] dark:bg-red-950'}`} data-testid={`status-pestel-${isPestelComplete ? 'complete' : 'incomplete'}`}>
                {isPestelComplete ? (
                  <CheckCircle2 className="h-5 w-5 text-[#0f7a44]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#a3241c]" />
                )}
                <div>
                  <p className="font-medium">Análise PESTEL</p>
                  <p className="text-xs text-muted-foreground">
                    {isPestelComplete ? 'Completa' : 'Preencha pelo menos um fator'}
                  </p>
                </div>
              </div>
              </>)}

              <div className={`flex items-center gap-2 p-3 rounded-lg ${isSegmentationComplete ? 'bg-[#e6f7ee] dark:bg-green-950' : 'bg-[#fde8e6] dark:bg-red-950'}`} data-testid={`status-segmentation-${isSegmentationComplete ? 'complete' : 'incomplete'}`}>
                {isSegmentationComplete ? (
                  <CheckCircle2 className="h-5 w-5 text-[#0f7a44]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#a3241c]" />
                )}
                <div>
                  <p className="font-medium">Segmentação de Mercado</p>
                  <p className="text-xs text-muted-foreground">
                    {isSegmentationComplete ? 'Completa' : 'Preencha todos os critérios exigidos para a turma'}
                  </p>
                </div>
              </div>
            </div>

            {!allToolsComplete && (
              <Alert className="mt-4" variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {analisesProntas
                    ? "Complete a Segmentação de Mercado antes de enviar sua decisão."
                    : "Complete todas as ferramentas estratégicas antes de enviar sua decisão. As ferramentas faltantes estão marcadas em vermelho acima."}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-3 justify-end">
        <Button 
          size="lg" 
          variant="outline"
          onClick={handleSaveDraft} 
          disabled={!canEdit || isNonLeader || saveDraftMutation.isPending}
          data-testid="button-save-draft"
        >
          <Save className="h-4 w-4 mr-2" />
          {saveDraftMutation.isPending ? "Salvando..." : "Salvar Rascunho"}
        </Button>
        
        <Button 
          size="lg" 
          onClick={handleSubmitDecision} 
          disabled={!canEdit || isNonLeader || saveDraftMutation.isPending || submitMutation.isPending || !allToolsComplete}
          data-testid="button-submit-decision"
        >
          <Send className="h-4 w-4 mr-2" />
          {submitMutation.isPending ? "Enviando..." : "Enviar Decisão da Equipe"}
        </Button>
      </div>

      {!isLocked && !isSubmitted && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Rascunho e envio:</strong> o rascunho pode ser salvo quantas vezes for necessário. 
            Quando estiver satisfeito com suas decisões, clique em "Enviar Decisão da Equipe" 
            para submeter oficialmente. Após o envio, não será possível fazer alterações.
          </AlertDescription>
        </Alert>
      )}

      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[#ff8c1a]" />
              Confirmar Envio de Decisão Final
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                <strong>Atenção!</strong> Você está prestes a enviar sua decisão FINAL de Marketing Mix (4 Ps).
              </p>
              <p className="text-destructive font-semibold">
                ⚠️ Após o envio, NÃO será possível modificar esta decisão até a próxima rodada!
              </p>
              <p>
                Certifique-se de que todas as informações estão corretas antes de confirmar.
              </p>
              {precosParaConferir.length > 0 && (
                <div className="rounded-md border border-[#c9871a] bg-[#fff8e6] p-3 text-sm text-[#7a4f00] dark:bg-amber-950/30 dark:text-amber-300" data-testid="aviso-conferir-preco">
                  <p className="font-semibold">Confira o preço digitado:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {precosParaConferir.map((x) => (
                      <li key={x.nome}>
                        {x.nome}: {formatarNumeroBR(x.preco, 'moeda')} equivale a {x.razao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}× o preço médio de referência da categoria ({formatarNumeroBR(x.ref, 'moeda')}).
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1">No campo de preço, a vírgula separa os centavos (ex.: 25,90); o ponto é ignorado.</p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-confirm">Revisar Decisão</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmSubmit} data-testid="button-confirm-submit">
              Confirmar e Enviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
