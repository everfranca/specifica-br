import type { EffortLevel, ExecutorToolSlug } from './executar-tasks.js';

export interface NivelPadrao {
  tool?: ExecutorToolSlug;
  model?: string;
  effort?: EffortLevel;
  tasks?: string;
}

export interface GrupoDeclarado {
  nome: string;
  tasks: string;
  tool?: ExecutorToolSlug;
  model?: string;
  effort?: EffortLevel;
}

export interface TaskDeclarada {
  numero: number;
  tool?: ExecutorToolSlug;
  model?: string;
  effort?: EffortLevel;
}

export interface RoteamentoArquivo {
  padrao?: NivelPadrao;
  grupos?: GrupoDeclarado[];
  tasks?: TaskDeclarada[];
}

export interface PlanoPorTask {
  tool: ExecutorToolSlug;
  model: string;
  effort: EffortLevel;
}

export type Sobreposicao = 'tool' | 'model' | 'effort' | 'tasks';

export type Sobreposicoes = Sobreposicao[];

export interface FlagsRoteamento {
  tool?: ExecutorToolSlug | '';
  model?: string;
  effort?: EffortLevel | '';
  tasks?: string;
}

export interface PlanoResolvido {
  arquivo: string | null;
  padrao: NivelPadrao;
  grupos: GrupoDeclarado[];
  tasksIndividuais: TaskDeclarada[];
  porTask: Map<number, PlanoPorTask>;
  ferramentasDistintas: ExecutorToolSlug[];
  selecaoFinal: string;
  sobreposicoes: Sobreposicoes;
}
