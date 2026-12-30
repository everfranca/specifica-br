export const ETAPAS = ['prd', 'techspec', 'planejar-tasks', 'tasks', 'certificar-tasks', 'execucao'] as const;
export type Etapa = typeof ETAPAS[number];
export type Harness = 'codex' | 'claude-code' | 'opencode' | 'executor';
export const METRICAS = ['entrada', 'cacheCriacao', 'cacheLeitura', 'saida', 'raciocinio', 'turnos', 'interacoesModelo', 'duracaoMs', 'esperaMs', 'custoUsd', 'janela'] as const;
export type NomeMetrica = typeof METRICAS[number];
export interface Metrica {
  valor: number | null;
  origem: string;
  condicao: 'observada' | 'estimada' | 'indisponivel';
}
export type Metricas = Record<NomeMetrica, Metrica>;
export interface Revisao {
  commit: string | null;
  assinatura: string;
  artefatos: Record<string, string | null>;
}
export interface IdentidadeTelemetria {
  projeto: string;
  copia: string;
  raiz: string;
  nome: string;
}
export const CONTADORES_CORE = ['bytes', 'secoes', 'reutilizadas', 'invalidadas', 'detectadas', 'reapresentadas'] as const;
export type ContadoresCore = Partial<Record<typeof CONTADORES_CORE[number], number>>;

export interface RegistroTelemetria {
  core?: ContadoresCore;
  versao: 1;
  id: string;
  tipo: 'inicio' | 'fim' | 'vinculo' | 'consumo' | 'marco' | 'aviso' | 'reconciliacao';
  ts: string | null;
  tentativa: string | null;
  feature: string | null;
  etapa: Etapa | null;
  task: string | null;
  origem: string;
  sessao: string | null;
  harness: Harness | null;
  registro: string | null;
  assinaturasTurnos?: string[];
  posicao: number | null;
  fontes?: Array<{ origem: string; posicao: number | null }>;
  metricas: Metricas;
  revisao?: Revisao;
  anterior?: string | null;
  desfecho?: 'sucesso' | 'falha' | 'interrompida';
  simulado?: boolean;
  contabilizadoNoOrcamento?: boolean;
  resultado?: 'sucesso' | 'falha' | 'indisponivel';
  parcial?: boolean;
  modelo?: string | null;
  esforco?: string | null;
  ferramenta?: string | null;
  totalTokens?: number | null;
  ferramentaVersao?: string | null;
  skills?: Record<string, { versao: string | null; assinatura: string | null }>;
  intervalo?: { inicio: number; fim: number };
  marco?: string;
  referencia?: string | null;
  secao?: string | null;
  volume?: number | null;
  entrega?: 'preparado' | 'enviado' | 'recuperado' | 'leitura-local';
  incluidoNaTentativa?: boolean;
  run?: string;
  estrategia?: string;
  revisaoInicial?: string;
  assinaturaContexto?: string;
  preparadoBytes?: number | null;
  enviadoBytes?: number | null;
  reconstruido?: boolean;
  preparoMs?: number | null;
  expansoes?: number | null;
  lacunas?: number | null;
  referencias?: number | null;
  consultasFontes?: number | null;
  expansoesFontes?: number | null;
  testesAprovados?: number | null;
}
export interface LeituraTelemetria {
  registros: RegistroTelemetria[];
  avisos: string[];
  formato: string;
}
