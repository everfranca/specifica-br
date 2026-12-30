import type { HeaderStyle, LayoutName, ToolSlug } from './config.js';

export type ExecutorToolSlug = ToolSlug | 'codex';

/**
 * Esforco do lote. Os cinco niveis canonicos tem traducao fixa por ferramenta;
 * qualquer outro valor e repassado verbatim como variante do provedor
 * (ex.: `default`), e a recusa do provedor e tratada pelo mecanismo de
 * reexecucao sem variante. A intersecao com `string` mantem o autocomplete dos
 * niveis canonicos sem fechar a uniao.
 */
export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max' | (string & {});

export type PermissionMode = 'acceptEdits' | 'auto' | 'dontAsk' | 'manual' | 'bypassPermissions';

/**
 * Forma de injecao do Contexto de Execucao na ferramenta (CT-030, RF-011).
 * Uniao literal, e nunca `string`, para que um valor fora do conjunto seja erro
 * de compilacao e todo `switch` sobre ela possa ser exaustivo por `never`.
 */
export type ContextInjection = 'prompt' | 'instructions';

/**
 * Desfecho da avaliacao do Contexto de Execucao numa execucao (task-8, CT-013/CT-021).
 * `desligado` = `--no-context-pack`; `falhou` = construcao nao satisfez as tres
 * condicoes de sucesso de CT-021, mas o lote prossegue sem o destilado.
 */
export type PackDecisao =
  | 'reaproveitado'
  | 'construido'
  | 'falhou'
  | 'desligado'
  | 'interrompido';

/**
 * Resultado que o `ContextPackService` devolve ao orquestrador (task-10).
 * `caminho` so e preenchido quando o destilado pode ser injetado em `--append-system-prompt-file`.
 */
export interface PackResult {
  decisao: PackDecisao;
  caminho: string | null;
  bytes: number;
  estTokens: number;
  acimaDoTeto: boolean;
  motivo: string;
  fonteAlterada: string | null;
  tokensGastos: number;
  /**
   * Duracao, em segundos, de uma tentativa de construcao morta por SIGTERM
   * (interrupcao do usuario ou teto de tempo). O consumo dessa tentativa e real
   * mas nao e relatado por nenhum JSON final: o que se registra e o tempo, para
   * que o resumo nunca afirme custo zero para um lote que custou dinheiro.
   * `0` quando nao houve tentativa abortada.
   */
  duracaoNaoContabilizadaSegundos: number;
}

/**
 * Informacao entregue a apresentacao no inicio de uma etapa longa que NAO e uma
 * task - hoje, a construcao do Contexto de Execucao (RF-029).
 *
 * Mesma disciplina de CT-046 aplicada a `TaskStartInfo`: se um dado nao esta
 * aqui, nenhum layout pode inventa-lo; se esta, todas as estrategias o exibem.
 */
export interface EtapaInfo {
  /** O que esta acontecendo, em texto curto: `Construindo o Contexto de Execucao`. */
  rotulo: string;
  /** Modelo usado na etapa. */
  model: string;
  /** Nivel de esforco usado na etapa. */
  effort: string;
}

export interface ExecutarTasksOptions {
  tool: ExecutorToolSlug;
  model: string;
  effort: EffortLevel;
  fallbackModel: string;
  autoApprove: boolean;
  permissionMode: PermissionMode | '';
  skillDirs: boolean;
  maxBudgetUsd: number;
  windowBudgetTokens: number;
  stopOnFailure: boolean;
  sleep: number;
  cacheTuning: boolean;
  contextStrategy?: ContextStrategy;
  contextPack: boolean;
  contextInjection: ContextInjection;
  maxWait: string;
  waitOnLimit: boolean;
  packMaxTokens: number;
  packTimeout: number;
  tasks: string;
  allow: string[];
  preflight: boolean;
  skipPreflight: boolean;
  requireCmd: string[];
  mcpTimeout: number;
  mcpCheck: boolean;
  dryRun: boolean;
  yes: boolean;
}

export interface TaskInfo {
  arquivo: string;
  numero: number;
  caminho: string;
  done: boolean;
  selecionada: boolean;
}

export type PreflightSeveridade = 'OK' | 'INFO' | 'AVISO' | 'ERRO';

export interface PreflightItem {
  grupo: string;
  item: string;
  severidade: PreflightSeveridade;
  mensagem: string;
}

/**
 * Resultado consolidado do preflight (task-7, grupos A a F).
 *
 * O servico classifica e devolve; quem imprime, aborta e define o codigo de saida
 * e o comando (task-10). `temErro` e a invariante de RNF-001: verdadeiro sempre que
 * ha ao menos um item ERRO, e nesse caso nenhum token pode ser gasto.
 */
export interface PreflightResult {
  itens: PreflightItem[];
  erros: number;
  avisos: number;
  temErro: boolean;
}

/**
 * Capacidade (skill ou MCP) declarada na secao 9 de um arquivo de task (CT-014).
 * Resultado da extracao feita pelo grupo E do preflight.
 */
export interface DeclaredCapability {
  nome: string;
  tipo: 'SKILL' | 'MCP';
  taskArquivo: string;
}

/**
 * Entrada do `PreflightService.run`. Todos os caminhos ja chegam resolvidos pelo
 * chamador (task-10); o servico nao le `process.cwd()` nem monta caminhos globais
 * por conta propria, para permanecer deterministico e testavel sem tocar o ambiente
 * real (`projetoDir` e `home` sao injetados em vez de derivados de globais).
 */
export interface PreflightContexto {
  featureDir: string;
  projetoDir: string;
  home: string;
  ferramenta: ExecutorToolSlug;
  /**
   * Ferramentas do plano, em ordem de primeira ocorrencia (CT-062). Ausente ou
   * vazio equivale a `[ferramenta]`: o preflight de um lote de ferramenta unica
   * permanece identico ao congelado (RNF-001).
   */
  ferramentas?: ExecutorToolSlug[];
  tasksSelecionadas: string[];
  logsDir: string;
  opcoes: Pick<
    ExecutarTasksOptions,
    'autoApprove' | 'permissionMode' | 'requireCmd' | 'mcpCheck' | 'mcpTimeout' | 'model' | 'effort'
  >;
}

export interface RunAccounting {
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
  reasoningTokens: number;
  tokensGastosAcumulado: number;
  custoAcumuladoUsd: number;
}

export type RunEndMotivo =
  | 'fim_da_lista'
  | 'orcamento_da_janela'
  | 'orcamento_de_custo'
  | 'limite_de_uso'
  | 'falha_na_task'
  | 'preflight_reprovado'
  | 'interrompido_pelo_usuario'
  | 'cancelado_na_confirmacao';

interface TokenCounters {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

export const ESTRATEGIAS = ['shared', 'directed', 'authored', 'selected', 'hybrid'] as const;
export type ContextStrategy = typeof ESTRATEGIAS[number];

export interface RunEventRunStart {
  context_strategy?: ContextStrategy;
  revisao_inicial?: string;
  event: 'run_start';
  ts: string;
  feature: string;
  tool: ExecutorToolSlug;
  cli_version: string;
  tool_versions?: Partial<Record<ExecutorToolSlug, string>>;
  model: string;
  effort: EffortLevel;
  fallback_model: string;
  total_tasks: number;
  total_tasks_feature: number;
  task_selection: string;
  tasks_selecionadas: number[];
  window_budget_tokens: number;
  max_budget_usd: number;
  auto_approve: boolean;
  permission_mode: string;
  extra_dirs: string[];
  cache_tuning: boolean;
  context_pack: boolean;
  pack_model: string;
  pack_effort: EffortLevel;
  pack_max_tokens: number;
  dry_run: boolean;
  layout: LayoutName;
  capacidades_ausentes: string[];
  context_injection: ContextInjection | 'n/a';
  cli_version_abaixo_do_piso: boolean;
  max_wait_segundos: number;
  wait_on_limit: boolean;
  cabecalho: HeaderStyle;
  modo_de_execucao?: string;
  roteamento?: RunEventRoteamento;
}

export interface RunEventRoteamentoTask {
  task: number;
  tool: ExecutorToolSlug;
  model: string;
  effort: EffortLevel;
}

export interface RunEventRoteamento {
  arquivo: string | null;
  resolvido: RunEventRoteamentoTask[];
  sobreposicoes: Array<'tool' | 'model' | 'effort' | 'tasks'>;
}

export interface RunEventPreflightItem {
  grupo: string;
  item: string;
  severidade: PreflightSeveridade;
  mensagem: string;
}

export interface RunEventPreflight {
  event: 'preflight';
  ts: string;
  erros: number;
  avisos: number;
  itens: RunEventPreflightItem[];
}

export interface RunEventTasksNaoCertificadas {
  event: 'tasks_nao_certificadas';
  ts: string;
  tasks: string[];
  nesta_execucao: string[];
}

export interface RunEventPackReused {
  event: 'pack_reused';
  ts: string;
  arquivo: string;
}

export interface RunEventPackBuild extends TokenCounters {
  event: 'pack_build';
  ts: string;
  motivo: string;
  fonte_alterada: string | null;
  arquivo: string;
  session_id: string;
  pack_model: string;
  pack_effort: EffortLevel;
  /**
   * CT-043: modelo efetivamente reportado pela ferramenta, gravado SEMPRE, com o
   * valor devolvido - a capacidade `relatoDeModeloEfetivo` governa apenas o
   * aviso de divergencia (RF-013).
   */
  pack_model_efetivo: string;
  pack_model_divergente: boolean;
  duracao_segundos: number;
  num_turns: number;
  model_interactions: number | null;
  bytes_pack: number;
  est_tokens_pack: number;
  pack_max_tokens: number;
  pack_over_ceiling: boolean;
  tokens_gastos: number;
  tokens_gastos_acumulado_depois: number;
  custo_usd: string;
  /**
   * CT-051: a construcao roda com `--permission-mode acceptEdits` e `stdin`
   * fechado - por decisao, e nao por esquecimento (ver a Nota de Decisao no
   * techspec). Uma ferramenta nao-edicao de que o prompt precise e negada sem
   * que nada apareca na tela; estes dois campos, mais o aviso correspondente,
   * sao o que torna a negacao visivel.
   */
  permission_denials: number | null;
  ferramentas_negadas: string | null;
}

export interface RunEventPackBuildFailed {
  event: 'pack_build_failed';
  ts: string;
  motivo: string;
  subtype: string;
  exit_code: number;
  tokens_gastos: number;
}

/**
 * Construcao do Contexto de Execucao encerrada por SIGTERM antes de produzir
 * desfecho (CT-050): interrupcao do usuario ou teto de `--pack-timeout`. E um
 * evento PROPRIO, e nao um `pack_build_failed`, porque "o arquivo nao foi
 * gerado" e uma afirmacao falsa sobre um processo que foi morto.
 */
export interface RunEventPackBuildInterrompido {
  event: 'pack_build_interrompido';
  ts: string;
  motivo: 'interrompido_pelo_usuario' | 'timeout';
  duracao_segundos: number;
  /** Sempre `true`: o consumo da tentativa morta nao chega a contabilidade. */
  consumo_nao_contabilizado: boolean;
}

export interface RunEventSkip {
  event: 'skip';
  ts: string;
  task: string;
  motivo: 'DONE';
  selecionada: boolean;
}

export interface RunEventStart {
  event: 'start';
  attempt_id?: string;
  ts: string;
  task: string;
  tool: ExecutorToolSlug;
  model: string;
  effort: EffortLevel;
  usou_contexto_execucao: boolean;
  tokens_gastos_acumulado_antes: number;
  tokens_disponiveis_antes: number | null;
}

export interface RunEventEnd extends TokenCounters {
  testes_aprovados?: number;
  consultas_fontes?: number;
  expansoes_fontes?: number;
  event: 'end';
  ts: string;
  task: string;
  tool: ExecutorToolSlug;
  model_solicitado: string;
  modelos_reportados: string;
  effort: EffortLevel;
  session_id: string;
  subtype: string;
  is_error: boolean;
  exit_code: number;
  usou_contexto_execucao: boolean;
  permission_denials: number | null;
  ferramentas_negadas: string | null;
  reasoning_tokens: number | null;
  contabilidade_parcial: boolean;
  num_turns: number;
  model_interactions: number | null;
  duration_ms: number;
  duration_api_ms: number;
  wall_seconds: number;
  sem_certificacao: boolean;
  caminho_task?: string;
  falha_certificacao?: string;
  chamadas_mcp?: { servidor: string; ferramenta: string; resultado?: 'sucesso' | 'falha' }[];
  tokens_gastos_task: number;
  tokens_gastos_acumulado_depois: number;
  tokens_disponiveis_depois: number | null;
  custo_task_usd: string;
  custo_acumulado_usd: string;
}

export interface RunEventBudgetExhausted {
  event: 'budget_exhausted';
  ts: string;
  tipo: 'janela' | 'custo';
  proxima_task: string;
  tokens_gastos_acumulado: number;
  window_budget_tokens: number;
  custo_acumulado_usd: number;
  max_budget_usd: number;
}

/** Origem do horario de renovacao usado por uma espera (CT-043). */
export type OrigemHorario = 'informado' | 'sondagem';

/** Contexto em que o limite de uso foi detectado (CT-043). */
export type ContextoDeEspera = 'task' | 'context_pack';

export interface RunEventAttemptEnd extends TokenCounters {
  contexto_assinatura?: string;
  contexto_preparado_bytes?: number;
  contexto_reconstruido?: boolean;
  contexto_expansoes?: number;
  contexto_lacunas?: number;
  contexto_referencias?: number;
  contexto_preparo_ms?: number;
  event: 'attempt_end';
  contexto_enviado_bytes?: number;
  skills_enviadas?: string[];
  tokens_janela?: number | null;
  turn_signatures?: string[];
  session_id?: string;
  metricas_telemetria?: Partial<Record<import('./telemetria.js').NomeMetrica, number | null>>;
  attempt_id: string;
  ts: string;
  contexto: ContextoDeEspera;
  task: string;
  tentativa: number;
  tool: string;
  model_solicitado: string;
  modelos_reportados: string;
  effort: EffortLevel;
  reasoning_tokens: number | null;
  num_turns: number;
  model_interactions: number | null;
  wall_seconds: number;
  duration_ms: number;
  duration_api_ms: number;
  custo_usd: number;
  exit_code: number;
  subtype: string;
  is_error: boolean;
  contabilidade_parcial: boolean;
  consumo_contabilizado: boolean;
  dry_run: boolean;
}

export interface RunEventRateLimited {
  event: 'rate_limited';
  ts: string;
  task: string;
  /**
   * Campos acrescentados por CT-043. Opcionais apenas enquanto o loop de tasks
   * (task-9) e a construcao do destilado (task-10) nao os alimentam; nenhum
   * campo existente foi removido ou renomeado (RNF-005).
   */
  tentativa?: number;
  renovacao_prevista?: string | null;
  origem_horario?: OrigemHorario;
  contexto?: ContextoDeEspera;
}

/**
 * Entrada em espera por limite de uso (CT-043, RF-025). `task` e `null` durante
 * a construcao do Contexto de Execucao. Duracoes numericas e cruas, em segundos;
 * o texto bruto da ferramenta nunca e gravado aqui (techspec secao 7).
 */
export interface RunEventAguardandoLimite {
  event: 'aguardando_limite';
  ts: string;
  task: string | null;
  tentativa: number;
  origem_horario: OrigemHorario;
  renovacao_prevista: string | null;
  espera_planejada_segundos: number;
  espera_acumulada_segundos_antes: number;
  teto_espera_segundos: number;
}

/**
 * Retomada apos uma espera bem-sucedida (CT-043, RF-025). `janela_renovada`
 * registra a renovacao do contador da janela de RF-019, que por decisao da
 * secao 4.6 do techspec nao vira um terceiro tipo de evento.
 */
export interface RunEventRetomada {
  event: 'retomada';
  ts: string;
  task: string | null;
  tentativa: number;
  espera_efetiva_segundos: number;
  espera_acumulada_segundos_depois: number;
  janela_renovada: boolean;
}

export interface RunEventInterrompido {
  event: 'interrompido';
  ts: string;
  task: string;
  tasks_concluidas: number;
  total_tasks: number;
}

/**
 * Desfecho da confirmacao de execucao (RF-025). Gravado uma unica vez, apos a
 * decisao do usuario ou a decisao de nao perguntar. `motivo_pulo` so e
 * preenchido com `decisao: 'pulado'`; nos demais e `null`.
 */
export interface RunEventConfirmacaoExecucao {
  event: 'confirmacao_execucao';
  ts: string;
  decisao: 'confirmado' | 'recusado' | 'interrompido' | 'pulado';
  motivo_pulo: 'yes' | 'dry_run' | 'nao_interativo' | null;
}

export interface RunEventRunEnd {
  event: 'run_end';
  ts: string;
  motivo: RunEndMotivo;
  tasks_executadas: number;
  tasks_com_erro: number;
  tokens_gastos_total: number;
  custo_total_usd: string;
  /**
   * Duracoes do lote inteiro, numericas e cruas, em segundos (CT-043, RF-010).
   * `tempo_em_espera_segundos` e o acumulado da instancia unica de
   * `EsperaPorLimiteDeUso`, e vale `0` quando nao houve espera. Nenhum campo
   * existente foi removido ou renomeado (RNF-005).
   */
  tempo_total_segundos: number;
  tempo_em_espera_segundos: number;
  /**
   * CT-050: houve tentativa de construcao do Contexto de Execucao morta por
   * SIGTERM, cujo consumo real nao entrou em `tokens_gastos_total` nem em
   * `custo_total_usd`. `duracao_nao_contabilizada_segundos` e a duracao dessa
   * tentativa, em segundos.
   */
  consumo_nao_contabilizado: boolean;
  duracao_nao_contabilizada_segundos: number;
}

export interface RunEventAttemptStart {
  event: 'attempt_start';
  ts: string;
  attempt_id: string;
  task: string;
  tool: string;
  model: string;
  effort: EffortLevel;
  dry_run: boolean;
}

export interface RunEventMarco {
  event: 'marco_sdd';
  ts: string;
  marco: 'validacao-inicio' | 'aprovacao-solicitada' | 'certificacao-inicio' | 'consulta-arquivo';
  attempt_id?: string;
  task?: string;
  bytes?: number;
}

export type RunEvent =
  | RunEventMarco
  | RunEventAttemptStart
  | RunEventRunStart
  | RunEventAttemptEnd
  | RunEventPreflight
  | RunEventTasksNaoCertificadas
  | RunEventPackReused
  | RunEventPackBuild
  | RunEventPackBuildFailed
  | RunEventPackBuildInterrompido
  | RunEventSkip
  | RunEventStart
  | RunEventEnd
  | RunEventBudgetExhausted
  | RunEventRateLimited
  | RunEventAguardandoLimite
  | RunEventRetomada
  | RunEventInterrompido
  | RunEventConfirmacaoExecucao
  | RunEventRunEnd;

/** Endereco do schema publico da configuracao do OpenCode (CT-035). */
export const OPENCODE_CONFIG_SCHEMA = 'https://opencode.ai/config.json';

/** Nome obrigatorio do agente criado pelo specifica-br (CT-035). */
export const OPENCODE_AGENTE_EXECUTOR = 'specifica-executor';

export interface ExecutorPermissionRule {
  action: string;
  resource: string;
  effect: 'allow';
}

/**
 * Agente nao-interativo declarado pelo arquivo de apoio de execucao (CT-035).
 *
 * `mode: 'primary'` e o que torna o agente selecionavel por `--agent`. O
 * `permissions` comeca sempre pela regra curinga allow-all (RF-007): a
 * avaliacao V2 aplica a ultima regra que casa, e as regras do agente entram
 * depois da global e da do projeto.
 */
export interface ExecutorAgentConfig {
  description: string;
  mode: 'primary';
  permissions: ExecutorPermissionRule[];
}

/**
 * Conteudo do arquivo de apoio de execucao do OpenCode (CT-035), entregue ao
 * processo filho por `OPENCODE_CONFIG` (ENV-002).
 *
 * `instructions` e opcional por contrato: presente apenas com a forma de
 * injecao `instructions` e destilado disponivel, e entao com um unico caminho
 * absoluto. Nunca escrito como lista vazia.
 */
export interface ExecutorConfig {
  $schema: typeof OPENCODE_CONFIG_SCHEMA;
  instructions?: string[];
  agents: Record<typeof OPENCODE_AGENTE_EXECUTOR, ExecutorAgentConfig>;
}

/**
 * Conjunto unico de dados de abertura do lote entregue a camada de
 * apresentacao (RF-005, techspec secao 3.1).
 *
 * E a inversao de responsabilidade da feature: o comando entrega *dados*, e a
 * forma e decidida por `renderCabecalho`. Por isso a lista e fechada — as tres
 * formas exibem **todos** estes campos e nenhum campo fora deles.
 *
 * `contextoInjecao` e `resumoDoPlano` sao os unicos dados condicionais:
 * `contextoInjecao` e `null` quando a ferramenta nao oferece escolha de forma
 * de injecao, caso em que a linha e omitida porque anuncia-la onde nao ha
 * escolha seria mentira (CT-030); `resumoDoPlano` e ausente quando nao ha
 * arquivo de roteamento e a linha segue o mesmo precedente (CT-058). Nenhuma
 * outra linha pode ser suprimida por qualquer forma.
 */
export interface DadosDeAbertura {
  /** Grupo `alvo`: diretorio da feature, como digitado. */
  feature: string;
  /** Grupo `alvo`: quantidade de tasks selecionadas. */
  tasksSelecionadas: number;
  /** Grupo `alvo`: total de tasks encontradas. */
  tasksTotal: number;
  /** Grupo `alvo`: criterio de selecao, ou `'todas'`. */
  criterioDeSelecao: string;
  /** Grupo `motor`: ferramenta resolvida. */
  ferramenta: ExecutorToolSlug;
  /** Grupo `motor`: nome do executavel da ferramenta. */
  executavel: string;
  /** Grupo `motor`: versao da CLI; vazia vira `'desconhecida'` na origem. */
  versao: string;
  /** Grupo `motor`: modelo do lote. */
  model: string;
  /** Grupo `motor`: nivel de esforco do lote. */
  effort: EffortLevel;
  /** Grupo `motor`: modelo de recurso alternativo, ou `'nenhum'`. */
  fallbackModel: string;
  /** Grupo `motor`: descricao do modo de permissao. */
  permissoes: string;
  /**
   * Grupo `motor`: resumo do plano de roteamento no formato
   * `<K> ferramentas, <G> grupos, <N> tasks`, ou ausente/`null` quando nao ha
   * roteamento — linha omitida pelas tres formas (CT-058).
   */
  resumoDoPlano?: string | null;
  /** Grupo `contexto`: mecanismo do Contexto de Execucao ligado. */
  estrategiaContexto?: ContextStrategy;
  contextoLigado: boolean;
  /** Grupo `contexto`: `--dry-run` — ligado, mas nada sera construido. */
  contextoSimulado: boolean;
  /** Grupo `contexto`: teto de tokens ja formatado, ou `'sem teto'`. */
  contextoTeto: string;
  /** Grupo `contexto`: forma de injecao, ou `null` quando nao ha escolha. */
  contextoInjecao: ContextInjection | null;
  /** Grupo `contexto`: otimizacao de cache ligada. */
  cacheTuning: boolean;
  /** Grupo `contexto`: diretorios extras, ja encurtados. */
  dirsExtras: string[];
  /** Grupo `limites`: teto de custo por task, ja formatado. */
  tetoCustoPorTask: string;
  /** Grupo `limites`: teto da janela de execucao, ou `'sem teto'`. */
  tetoJanela: string;
  /** Grupo `limites`: teto de espera ja em forma humana, ou `'desligada'`. */
  tetoEspera: string;
  /** Grupo `registro`: caminho do registro de execucao, ja encurtado. */
  registroPath: string;
}

/**
 * Estado da espera por limite de uso, entregue a apresentacao a cada segundo
 * (RF-022, techspec secao 3.1).
 *
 * A producao do estado e da politica de espera (`EsperaPorLimiteDeUso`); a
 * apresentacao apenas o consome. `restanteSegundos` ja vem na base correta
 * para a natureza: tempo restante total quando a renovacao e conhecida, tempo
 * ate a proxima sondagem quando nao e.
 */
export interface EstadoDeEspera {
  /** Decide se a linha mostra o tempo restante total ou o da proxima sondagem. */
  natureza: 'renovacao_conhecida' | 'sondagem';
  /** Tempo restante, ja na base correta para a natureza. */
  restanteSegundos: number;
  /** Horario absoluto previsto de retomada (ou da proxima sondagem). */
  retomadaEm: Date;
  /** `null` durante a construcao do Contexto de Execucao (RF-021). */
  task: string | null;
  /** Posicao da task no lote. */
  posicao: number;
  /** Total de tasks do lote. */
  total: number;
  /** Numero da proxima tentativa. */
  tentativa: number;
}

/**
 * Porta de tempo (CT-048). Existe para satisfazer RNF-006: nos testes um
 * relogio falso avanca o tempo sem esperar nada, e nenhum teste desta feature
 * aguarda tempo real. `relogioDoSistema`, em `utils/espera-limite.ts`, e o
 * adapter real.
 */
export interface Relogio {
  /** Instante corrente, em milissegundos epoch. */
  agora(): number;
  /** Aguarda `ms`, resolvendo imediatamente quando o `signal` aborta (RNF-003). */
  esperar(ms: number, signal?: AbortSignal): Promise<void>;
}
