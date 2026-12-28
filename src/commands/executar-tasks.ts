import { Command } from 'commander';
import path from 'node:path';
import process from 'node:process';
import fs from 'fs-extra';

import { updateNotifierMiddleware } from '../utils/update-notifier-middleware.js';
import {
  createPainter,
  detectLevel,
  detectGlyphLevel,
  status,
} from '../utils/terminal/index.js';
import { createLayout } from '../utils/layouts/index.js';
import { GlobalConfigService } from '../utils/global-config-service.js';
import { FileService } from '../utils/file-service.js';
import { ProcessRunner } from '../utils/process-runner.js';
import { ProjectIdentityService } from '../utils/project-identity.js';
import { ToolResolver } from '../utils/tool-resolver.js';
import { getExecutavel, getToolDisplayName } from '../utils/tool-adapters/tool-registry.js';
import type { ToolAdapter } from '../types/tool-adapter.js';
import { TaskDiscoveryService } from '../utils/task-discovery.js';
import { RoteamentoService } from '../utils/roteamento-service.js';
import type { FlagsRoteamento, PlanoResolvido } from '../types/roteamento.js';
import { AccountingService } from '../utils/accounting.js';
import { RunLoggerService, buildRunId } from '../utils/run-logger.js';
import { revisao } from '../utils/telemetria/identidade.js';
import { TelemetriaService } from '../utils/telemetria/service.js';
import { PreflightService, abaixoDoPiso } from '../utils/preflight-service.js';
import { ContextPackService } from '../utils/context-pack-service.js';
import type { ContextPackContexto } from '../utils/context-pack-service.js';
import { resolveHome, shortenPath } from '../utils/path-resolver.js';
import { formatarDuracao } from '../utils/formatos.js';
import { EsperaPorLimiteDeUso, relogioDoSistema } from '../utils/espera-limite.js';
import { validateOptions } from '../utils/executar-tasks-validation.js';
import {
  confirmarExecucao,
  devePerguntar,
  montarPergunta,
} from '../utils/confirmacao-execucao.js';
import { TaskRunner, ajustarPorCapacidades } from '../utils/task-runner.js';
import type { RunnerExecutorConfig } from '../utils/task-runner.js';
import { FabricaDeAdapters, prepararArquivoDeApoio } from '../utils/executar-tasks-wiring.js';
import type {
  ExecutarTasksOptions,
  ExecutorToolSlug,
  PreflightContexto,
  RunEventRunStart,
  TaskInfo,
} from '../types/executar-tasks.js';

/** Erro esperado que aborta a execucao com codigo 1 e mensagem nominal. */
class AbortoExecucao extends Error {}

/** Acumula os valores das opcoes repetiveis (`--allow`, `--require-cmd`). */
function colecionar(valor: string, acumulado: string[]): string[] {
  acumulado.push(valor);
  return acumulado;
}

function descricaoPermissoes(opcoes: ExecutarTasksOptions): string {
  const modo =
    opcoes.permissionMode || (opcoes.autoApprove ? 'bypassPermissions' : '');
  if (!modo) {
    return 'nenhuma (o preflight classifica como ERRO)';
  }
  if (modo === 'bypassPermissions') {
    return 'ACESSO TOTAL (bypassPermissions) - Read/Write/Bash/Skill/MCP';
  }
  return modo;
}

/**
 * Resumo auditavel do plano resolvido (CT-058): `<K> ferramentas, <G> grupos,
 * <N> tasks`. K sao as ferramentas distintas do lote, N o tamanho do lote e G
 * os grupos declarados cuja selecao intersecta o lote — com `--tasks`
 * restringindo, grupo que fica de fora sai da contagem. O plural e fixo,
 * inclusive para `1` (formato literal, sem pluralizacao condicional).
 */
function resumirPlanoDeRoteamento(
  plano: PlanoResolvido,
  numerosExistentes: number[],
  lote: number[],
  descoberta: TaskDiscoveryService
): string {
  const gruposNoLote = plano.grupos.filter((grupo) => {
    const selecao = descoberta.expandSelection(grupo.tasks, numerosExistentes);
    return selecao.some((numero) => lote.includes(numero));
  });
  return `${plano.ferramentasDistintas.length} ferramentas, ${gruposNoLote.length} grupos, ${lote.length} tasks`;
}

function roteamentoDoRunStart(
  plano: PlanoResolvido | null
): Pick<RunEventRunStart, 'roteamento'> {
  if (plano === null) {
    return {};
  }
  return {
    roteamento: {
      arquivo: plano.arquivo,
      resolvido: [...plano.porTask.entries()]
        .sort(([a], [b]) => a - b)
        .map(([task, trio]) => ({ task, ...trio })),
      sobreposicoes: plano.sobreposicoes,
    },
  };
}

async function executar(
  featureDirArg: string,
  brutas: Record<string, unknown>
): Promise<void> {
  let featureDir = path.resolve(
    process.cwd(),
    featureDirArg.replace(/[/\\]+$/, '')
  );
  if (/^[a-zA-Z0-9_-]+$/.test(featureDirArg) && !await fs.pathExists(featureDir)) {
    featureDir = path.resolve('specs', 'features', featureDirArg);
  }
  const roteamentoService = new RoteamentoService();
  let temArquivoRoteamento: boolean;
  try {
    temArquivoRoteamento = await roteamentoService.existe(featureDir);
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }

  // 1. Validacao de argumentos (RF-021). Zero tokens gastos.
  let validadas;
  try {
    validadas = validateOptions(brutas, {
      roteamentoAtivo: temArquivoRoteamento,
    });
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }

  // 2. Resolucao do diretorio da feature, com a barra final removida.
  const existe = await fs.pathExists(featureDir);
  const ehDiretorio = existe && (await fs.stat(featureDir)).isDirectory();
  if (!ehDiretorio) {
    throw new AbortoExecucao(`diretorio da feature nao encontrado: ${featureDir}`);
  }

  let todasComRoteamento: TaskInfo[] | null = null;
  let planoRoteamento: PlanoResolvido | null = null;
  let loteRoteamento: number[] | null = null;
  if (temArquivoRoteamento) {
    const descoberta = new TaskDiscoveryService();
    let descobertas: TaskInfo[] = [];
    try {
      descobertas = await descoberta.discover(featureDir);
      if (descobertas.length > 0) {
        const declaracao = await roteamentoService.ler(featureDir);
        const numerosExistentes = descobertas.map((task) => task.numero);
        const flagsRoteamento: FlagsRoteamento = {
          tool: validadas.tool,
          model: validadas.model,
          effort: validadas.effort,
          tasks: validadas.tasks,
        };
        roteamentoService.validar(declaracao, numerosExistentes, flagsRoteamento);
        const selecaoExplicita =
          flagsRoteamento.tasks && flagsRoteamento.tasks.trim() !== ''
            ? flagsRoteamento.tasks
            : typeof declaracao.padrao?.tasks === 'string'
              ? declaracao.padrao.tasks
              : null;
        const lote =
          selecaoExplicita === null
            ? [...new Set(numerosExistentes)].sort((a, b) => a - b)
            : descoberta.expandSelection(selecaoExplicita, numerosExistentes);
        planoRoteamento = roteamentoService.resolver(
          declaracao,
          flagsRoteamento,
          lote,
          numerosExistentes
        );
        todasComRoteamento = descobertas;
        loteRoteamento = selecaoExplicita === null ? null : lote;
      }
    } catch (erro) {
      throw new AbortoExecucao((erro as Error).message);
    }
    if (descobertas.length === 0) {
      throw new AbortoExecucao(`nenhum arquivo task-*.md em ${featureDir}`);
    }
  }

  // 3. Leitura da configuracao global (CT-010). Arquivo invalido nao e sobrescrito.
  const configService = new GlobalConfigService();
  let config;
  try {
    config = await configService.load();
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }
  const layoutName = config.layout ?? 'coluna';

  // 4. Identificacao do projeto (CT-024) e diretorio central de registros (RF-023).
  let home: string;
  try {
    home = resolveHome();
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }
  const processRunner = new ProcessRunner();
  const identityService = new ProjectIdentityService(processRunner);
  const identidade = await identityService.resolve(process.cwd());
  let logsDir: string;
  try {
    logsDir = identityService.logsDirFor(identidade, configService.logsBaseDir);
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }
  try {
    await fs.ensureDir(logsDir);
    await fs.access(logsDir, fs.constants.W_OK);
  } catch {
    throw new AbortoExecucao(
      `sem permissao de escrita em ~/.specifica-br/logs/${identidade.nome}/`
    );
  }

  // 5. Resolucao da ferramenta (RF-003.2). Sempre gravada pelo resolver.
  // O `painter` e criado aqui, antes do layout, porque a resolucao da ferramenta
  // pode falar com o usuario e toda saida do comando passa pela paleta (RF-013).
  const painter = createPainter(detectLevel());
  const emitirInfo = (texto: string): void => {
    process.stdout.write(`${status('info', texto, painter)}\n`);
  };
  // O layout nasce aqui, antes da resolucao da ferramenta: o adapter e
  // construido no passo 6 ja com o canal de avisos ligado a ele (RF-007, RF-009),
  // e um canal criado depois nunca receberia o aviso emitido durante a montagem.
  const glyphLevel = detectGlyphLevel();
  const isTTY = Boolean(process.stdout.isTTY);
  const layout = createLayout(layoutName, {
    painter,
    glyphLevel,
    isTTY,
    largura: process.stdout.columns || 80,
    stream: process.stdout,
    estiloCabecalho: config.cabecalho,
  });

  const fileService = new FileService();
  const toolResolver = new ToolResolver(
    configService,
    undefined,
    undefined,
    emitirInfo
  );
  // RF-003.2 estendida pelo roteamento: a base nasce da flag, do `padrao.tool`
  // ou da primeira ferramenta do proprio plano — o que evita o prompt interativo
  // por uma ferramenta que pode nao executar task alguma quando as ferramentas
  // estao declaradas apenas em grupos/tasks.
  const ferramentaDeclarada =
    validadas.tool ||
    planoRoteamento?.padrao?.tool ||
    planoRoteamento?.ferramentasDistintas[0] ||
    undefined;
  let ferramenta: ExecutorToolSlug | null;
  try {
    ferramenta = ferramentaDeclarada === 'codex'
      ? 'codex'
      : await toolResolver.resolve(identidade.nome, ferramentaDeclarada);
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }
  if (!ferramenta) {
    throw new AbortoExecucao(
      'nenhuma ferramenta registrada para este projeto. Informe --tool ou registre com: specifica-br config ferramenta <slug>'
    );
  }

  const ferramentasDoPlano: ExecutorToolSlug[] =
    planoRoteamento !== null ? planoRoteamento.ferramentasDistintas : [ferramenta];

  // 6. Contrato de capacidades (RF-012) e K ferramentas (RF-006). A fabrica
  // memoiza um adapter por slug do plano e a recusa nominal de contrato de cada
  // ferramenta distinta acontece aqui, antes do inicio do lote. A instancia
  // unica do servico do arquivo de apoio, compartilhada entre o comando e o
  // adapter do OpenCode, e a mesma montagem memoizada: e dela que sai o
  // `OPENCODE_CONFIG` de ENV-002.
  const fabrica = new FabricaDeAdapters({
    home,
    onAviso: (mensagem) => layout.message('aviso', mensagem),
  });
  let adapter: ToolAdapter;
  try {
    adapter = fabrica.montar(ferramenta).adapter;
    for (const slug of ferramentasDoPlano) {
      fabrica.montar(slug);
    }
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }
  const opcoesPorFerramenta = new Map<ExecutorToolSlug, ExecutarTasksOptions>();
  const avisosCapacidade: string[] = [];
  const ajustarDaFerramenta = (slug: ExecutorToolSlug): ExecutarTasksOptions => {
    const memoizadas = opcoesPorFerramenta.get(slug);
    if (memoizadas !== undefined) {
      return memoizadas;
    }
    const { opcoes: ajustadas, avisos } = ajustarPorCapacidades(
      {
        ...validadas,
        tool: slug,
        autoApprove: slug === 'codex' || validadas.autoApprove,
      } as ExecutarTasksOptions,
      fabrica.montar(slug).adapter.capacidades,
      getToolDisplayName(slug)
    );
    opcoesPorFerramenta.set(slug, ajustadas);
    avisosCapacidade.push(...avisos);
    return ajustadas;
  };
  const opcoes = ajustarDaFerramenta(ferramenta);
  for (const slug of ferramentasDoPlano) {
    ajustarDaFerramenta(slug);
  }
  const sandboxCodex = ferramenta === 'codex' ? adapter.modoDePermissaoEfetivo(opcoes) : undefined;
  const capacidadesAusentes = Object.entries(adapter.capacidades)
    .filter(([, ligada]) => !ligada)
    .map(([nome]) => nome);

  // 7. Descoberta e ordenacao (RF-003, RF-005).
  const taskDiscovery = new TaskDiscoveryService();
  const todas = todasComRoteamento ?? (await taskDiscovery.discover(featureDir));
  if (todas.length === 0) {
    throw new AbortoExecucao(`nenhum arquivo task-*.md em ${featureDir}`);
  }

  const logger = new RunLoggerService();
  if (ferramenta === 'codex' && todas.some((task) => task.done)) {
    const anteriores = await logger.readPreviousRuns(logsDir, Infinity);
    const certificacao = new Map<string, boolean>();
    for (const evento of anteriores) {
      if (evento.event === 'end' && evento.tool === 'codex' && evento.caminho_task) {
        if (evento.falha_certificacao) {
          certificacao.set(evento.caminho_task, false);
        } else if (!evento.is_error && !evento.sem_certificacao) {
          certificacao.set(evento.caminho_task, true);
        }
      }
    }
    for (const task of todas) {
      if (certificacao.get(task.caminho) === false) {
        task.done = false;
      }
    }
  }
  let selecionadas: TaskInfo[];
  if (todasComRoteamento !== null) {
    selecionadas = taskDiscovery.applySelection(todas, loteRoteamento);
  } else {
    let numerosSelecionados: number[] | null = null;
    if (opcoes.tasks.trim() !== '') {
      try {
        numerosSelecionados = taskDiscovery.expandSelection(
          opcoes.tasks,
          todas.map((task) => task.numero)
        );
      } catch (erro) {
        throw new AbortoExecucao((erro as Error).message);
      }
    }
    selecionadas = taskDiscovery.applySelection(todas, numerosSelecionados);
  }

  // CT-058: o resumo do plano e contado sobre o lote final — K ferramentas
  // distintas, G grupos cuja selecao intersecta o lote, N tasks do lote. Sem
  // roteamento, `null`: a linha do cabecalho nao existe (RNF-001).
  const numerosDoLote = selecionadas.map((task) => task.numero);
  const resumoDoPlano =
    planoRoteamento === null
      ? null
      : resumirPlanoDeRoteamento(
          planoRoteamento,
          todas.map((task) => task.numero),
          numerosDoLote,
          taskDiscovery
        );
  // CT-057/D10: o par do lote e o nivel mais largo — flag, `padrao` ou, na
  // ausencia de ambos, o trio da primeira task do lote (a cobertura garantida
  // por verificarCobertura assegura que toda task do lote o declara). O par
  // alimenta o run_start, o cabecalho e a construcao do destilado: nunca
  // sobra vazio para uma invocacao de CLI.
  const primeiraTaskDoLote =
    planoRoteamento !== null
      ? [...planoRoteamento.porTask.values()][0]
      : undefined;
  const modelDoLote =
    opcoes.model.trim() !== ''
      ? opcoes.model
      : planoRoteamento?.padrao.model ?? primeiraTaskDoLote?.model ?? opcoes.model;
  const effortDoLote =
    opcoes.effort !== ''
      ? opcoes.effort
      : planoRoteamento?.padrao.effort ?? primeiraTaskDoLote?.effort ?? opcoes.effort;

  // 8. Abertura dos registros, `run_start` e cabecalho.
  const runId = buildRunId();
  try {
    await logger.open(logsDir, runId);
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }

  let revisaoInicial: string | undefined;
  try {
    const telemetria = await TelemetriaService.abrir(process.cwd(), configService.logsBaseDir);
    revisaoInicial = (await revisao(telemetria.identidade.raiz, featureDir)).assinatura;
    logger.observador = await telemetria.observadorExecutor(path.join(logsDir, `run_${runId}.jsonl`), featureDir);
  } catch {
    console.error('Telemetria local indisponível; os registros do executor poderão ser importados depois.');
  }

  const accounting = new AccountingService();
  const versao = await adapter.getVersion();
  const versoesPorFerramenta: Partial<Record<ExecutorToolSlug, string>> = { [ferramenta]: versao };
  // CT-020 por ferramenta do plano (RF-006): cada adapter resolve os diretorios
  // que a SUA ferramenta libera, com as opcoes ajustadas dela — o lote misto
  // nao herda o vazio de uma base que nao libera leitura. O cabecalho e o
  // run_start exibem a uniao; o runner consome o mapa pela ferramenta da task.
  const extraDirsPorFerramenta = new Map<ExecutorToolSlug, string[]>();
  for (const slug of [ferramenta, ...ferramentasDoPlano]) {
    if (!extraDirsPorFerramenta.has(slug)) {
      const ajustadas = opcoesPorFerramenta.get(slug) ?? opcoes;
      if (versoesPorFerramenta[slug] === undefined) {
        try {
          versoesPorFerramenta[slug] = await fabrica.montar(slug).adapter.getVersion();
        } catch {
          versoesPorFerramenta[slug] = '';
        }
      }
      extraDirsPorFerramenta.set(
        slug,
        await fabrica.montar(slug).adapter.resolveExtraDirs(
          ajustadas,
          home,
          process.cwd()
        )
      );
    }
  }
  const extraDirs = [...new Set([...extraDirsPorFerramenta.values()].flat())];

  // Arquivo de apoio de execucao do OpenCode (CT-035, revisado). Gravado quando
  // o plano contem o OpenCode, ainda que as tasks dele venham depois de tasks de
  // outra ferramenta: gravado uma vez ANTES do preflight, que e quem verifica a
  // presenca e a legibilidade dele, e dormente durante as tasks das demais
  // ferramentas porque `OPENCODE_CONFIG` so e exportada nas invocacoes do
  // OpenCode. Recolhe os restos de lotes mortos e o arquivo deste lote. Sem
  // OpenCode no plano nada disso existe, e o `null` propaga isso ate o
  // encerramento do runner.
  const servicoApoio = ferramentasDoPlano.includes('opencode')
    ? fabrica.montar('opencode').servico
    : null;
  // CT-030/CT-035 (caso extremo 30): a forma de injecao do arquivo de apoio e a
  // da propria ferramenta que o le — as opcoes ajustadas do OpenCode do plano —,
  // nao a da ferramenta base, que pode ter a forma forcada em `prompt` por nao
  // oferecer escolha.
  const formaDeInjecaoDoApoio =
    opcoesPorFerramenta.get('opencode')?.contextInjection ?? opcoes.contextInjection;
  let executorConfig: RunnerExecutorConfig | null;
  try {
    const preparado = await prepararArquivoDeApoio(servicoApoio, {
      runId,
      pid: process.pid,
      opcoes: { contextInjection: formaDeInjecaoDoApoio, allow: opcoes.allow },
    });
    executorConfig = preparado.executorConfig;
    avisosCapacidade.push(...preparado.avisosDoAllow);
  } catch (erro) {
    throw new AbortoExecucao((erro as Error).message);
  }

  const jsonlPathCurto = shortenPath(path.join(logsDir, `run_${runId}.jsonl`));
  const tetoTexto =
    opcoes.packMaxTokens > 0
      ? `${accounting.formatMilhar(opcoes.packMaxTokens)} tokens`
      : 'sem teto';
  const janelaTexto =
    opcoes.windowBudgetTokens > 0
      ? `${accounting.formatMilhar(opcoes.windowBudgetTokens)} tokens`
      : 'sem teto';

  await logger.logEvent({
    event: 'run_start',
    ts: '',
    feature: featureDirArg,
    tool: ferramenta,
    cli_version: versao,
    tool_versions: versoesPorFerramenta,
    model: modelDoLote,
    effort: effortDoLote,
    fallback_model: opcoes.fallbackModel,
    total_tasks: selecionadas.length,
    total_tasks_feature: todas.length,
    task_selection:
      planoRoteamento !== null ? planoRoteamento.selecaoFinal : opcoes.tasks,
    tasks_selecionadas: selecionadas.map((task) => task.numero),
    window_budget_tokens: opcoes.windowBudgetTokens,
    max_budget_usd: opcoes.maxBudgetUsd,
    auto_approve: opcoes.autoApprove,
    permission_mode: sandboxCodex ?? opcoes.permissionMode,
    extra_dirs: extraDirs,
    cache_tuning: opcoes.cacheTuning,
    revisao_inicial: revisaoInicial,
    context_strategy: opcoes.contextStrategy,
    context_pack: opcoes.contextPack,
    pack_model: modelDoLote,
    pack_effort: effortDoLote,
    pack_max_tokens: opcoes.packMaxTokens,
    dry_run: opcoes.dryRun,
    layout: layoutName,
    capacidades_ausentes: capacidadesAusentes,
    context_injection: adapter.capacidades.formaDeInjecaoSelecionavel
      ? opcoes.contextInjection
      : 'n/a',
    cli_version_abaixo_do_piso: abaixoDoPiso(ferramenta, versao),
    max_wait_segundos: validadas.maxWaitSegundos,
    wait_on_limit: validadas.waitOnLimit,
    cabecalho: config.cabecalho,
    ...(adapter.modoDeExecucao !== null ? { modo_de_execucao: adapter.modoDeExecucao } : {}),
    ...roteamentoDoRunStart(planoRoteamento),
  });

  // Cabecalho por dados (RF-005): o comando entrega `DadosDeAbertura` e a
  // forma e do estilo configurado. Nenhuma string de cabecalho e montada aqui.
  layout.header({
    feature: featureDirArg,
    tasksSelecionadas: selecionadas.length,
    tasksTotal: todas.length,
    // CT-058/F-004: o criterio reflete a selecao efetiva — flag, `padrao.tasks`
    // do roteamento ou todas; nunca anuncia "todas" quando o plano restringe.
    criterioDeSelecao:
      planoRoteamento !== null
        ? planoRoteamento.selecaoFinal
        : opcoes.tasks.trim() || 'todas',
    ferramenta,
    executavel: getExecutavel(ferramenta),
    versao: versao || 'desconhecida',
    model: modelDoLote,
    effort: effortDoLote,
    fallbackModel: opcoes.fallbackModel || 'nenhum',
    permissoes: sandboxCodex ?? descricaoPermissoes(opcoes),
    resumoDoPlano,
    estrategiaContexto: opcoes.contextStrategy,
    contextoLigado: opcoes.contextPack || ['selected', 'authored', 'hybrid'].includes(opcoes.contextStrategy ?? ''),
    contextoSimulado: opcoes.dryRun,
    contextoTeto: tetoTexto,
    contextoInjecao: adapter.capacidades.formaDeInjecaoSelecionavel
      ? opcoes.contextInjection
      : null,
    cacheTuning: opcoes.cacheTuning,
    dirsExtras: extraDirs.map((dir) => shortenPath(dir)),
    tetoCustoPorTask: `$${opcoes.maxBudgetUsd}`,
    tetoJanela: janelaTexto,
    tetoEspera: validadas.waitOnLimit
      ? formatarDuracao(validadas.maxWaitSegundos)
      : 'desligada',
    registroPath: jsonlPathCurto,
  });

  for (const aviso of avisosCapacidade) {
    layout.message('aviso', aviso);
  }

  // Instancia unica da politica de espera do lote (CT-048, Passo 1 da secao
  // 5.1). E ela que faz o teto de `--max-wait` valer para o lote inteiro,
  // somando as esperas das tasks e as da construcao do destilado. A ligacao com
  // o `TaskRunner` e com o `ContextPackService` e das tasks 9 e 10.
  const esperaPorLimite = new EsperaPorLimiteDeUso({
    relogio: relogioDoSistema,
    layout,
    logger,
    isTTY: isTTY && !process.env.CI,
    tetoAcumuladoSegundos: validadas.maxWaitSegundos,
    ligada: validadas.waitOnLimit,
  });

  const accountingRef = accounting;
  // CT-048: a MESMA instancia de espera injetada no `TaskRunner`. E o que faz o
  // teto de `--max-wait` valer para o lote inteiro, somando as esperas das tasks
  // e as da construcao do destilado (RF-016, RF-021).
  const contextPack = new ContextPackService(
    adapter,
    accountingRef,
    logger,
    esperaPorLimite,
    relogioDoSistema
  );
  const packContexto: ContextPackContexto = {
    featureDir,
    projectRoot: process.cwd(),
    cwd: process.cwd(),
    opcoes: {
      // RF-012/D10: o modelo e o esforco da construcao sao os do nivel mais
      // largo do lote — o mesmo par do cabecalho e do run_start.
      contextPack: opcoes.contextPack,
      model: modelDoLote,
      effort: effortDoLote,
      packMaxTokens: opcoes.packMaxTokens,
      cacheTuning: opcoes.cacheTuning,
      packTimeoutSegundos: opcoes.packTimeout,
    },
    // RF-003: canal unico. O layout monta o rotulo, encerra o indicador de
    // progresso e escreve a linha.
    onMensagem: (kind, texto) => layout.message(kind, texto),
    // RF-029: par de etapa longa. O indicador e ligado ANTES da invocacao da
    // ferramenta e substituido pela linha final na mesma linha - sem ele a
    // construcao do destilado nao produz byte algum na tela enquanto roda.
    onEtapaInicio: (info) => layout.etapaStart(info),
    onEtapaFim: (kind, texto) => layout.etapaEnd(kind, texto),
  };

  const adaptersDoLote = new Map<ExecutorToolSlug, ToolAdapter>();
  for (const slug of [ferramenta, ...ferramentasDoPlano]) {
    if (!adaptersDoLote.has(slug)) {
      adaptersDoLote.set(slug, fabrica.montar(slug).adapter);
    }
  }

  const runner = new TaskRunner({
    adapter,
    contextPack,
    accounting: accountingRef,
    logger,
    layout,
    // CT-048: a MESMA instancia do `ContextPackService` - e o que faz o teto de
    // `--max-wait` valer para o lote inteiro.
    espera: esperaPorLimite,
    relogio: relogioDoSistema,
    opcoes,
    ferramenta,
    featureDir,
    projectRoot: process.cwd(),
    cwd: process.cwd(),
    extraDirs,
    extraDirsPorFerramenta,
    packContexto,
    windowBudgetTokens: opcoes.windowBudgetTokens,
    packPathInicial: null,
    totalTasks: selecionadas.length,
    executorConfig,
    plano: planoRoteamento,
    adapters: adaptersDoLote,
    opcoesPorFerramenta,
  });

  // SIGINT/SIGTERM (RF-024): mata a task corrente, restaura o cursor, grava e
  // exibe o resumo parcial e sai com 130 (143 em SIGTERM). A task interrompida
  // nao vira concluida.
  //
  // O handler nao chama `process.exit`: isso truncaria o fluxo assincrono e
  // faria justamente o `run_end` e o resumo parcial se perderem. Ele apenas
  // dispara `interromper()`; o encerramento normal segue pelo fluxo do comando,
  // e o codigo de saida e fixado no `finally`.
  let sinalRecebido: NodeJS.Signals | null = null;
  const preflightCodex = ferramenta === 'codex' ? new AbortController() : undefined;
  const codigoDoSinal = (sinal: NodeJS.Signals): number =>
    sinal === 'SIGTERM' ? 143 : 130;
  const aoSinal = (sinal: NodeJS.Signals): void => {
    if (sinalRecebido) {
      // Segundo sinal: o usuario quer sair agora. Unica saida abrupta do fluxo,
      // e ainda assim com o cursor devolvido ao terminal (RNF-004).
      process.stdout.write('\x1b[?25h');
      process.exit(codigoDoSinal(sinal));
    }
    sinalRecebido = sinal;
    preflightCodex?.abort();
    void runner.interromper().catch(() => undefined);
  };
  const aoSigint = (): void => aoSinal('SIGINT');
  const aoSigterm = (): void => aoSinal('SIGTERM');
  process.on('SIGINT', aoSigint);
  process.on('SIGTERM', aoSigterm);

  try {
    // 9. Guarda de tasks nao certificadas (RF-018).
    await emitirGuardaNaoCertificadas(logger, layout, logsDir, todas, selecionadas);

    // 10. Preflight (RF-006).
    if (!opcoes.skipPreflight) {
      const preflightService = new PreflightService(
        processRunner,
        adapter,
        fileService,
        taskDiscovery,
        (slug) => fabrica.montar(slug).adapter
      );
      const contextoPreflight: PreflightContexto = {
        featureDir,
        projetoDir: process.cwd(),
        home,
        ferramenta,
        ferramentas: ferramentasDoPlano,
        tasksSelecionadas: selecionadas.map((task) => task.caminho),
        logsDir,
        opcoes,
      };

      await logger.logEvent({ event: 'marco_sdd', ts: '', marco: 'validacao-inicio' });
      const preflight = await preflightService.run(contextoPreflight, preflightCodex && {
        signal: preflightCodex.signal,
        onStderrChunk: (chunk) => logger.appendStderr(chunk),
      });
      if (preflightCodex?.signal.aborted) {
        await runner.encerrar('interrompido_pelo_usuario');
        return;
      }
      await logger.logEvent({
        event: 'preflight',
        ts: '',
        erros: preflight.erros,
        avisos: preflight.avisos,
        itens: preflight.itens,
      });

      for (const item of preflight.itens) {
        if (item.severidade === 'OK') {
          continue;
        }
        layout.message(
          item.severidade === 'ERRO' ? 'erro' : item.severidade === 'INFO' ? 'info' : 'aviso',
          `[${item.grupo}] ${item.item}: ${item.mensagem}`
        );
      }

      const seguirMesmoComErro = opcoes.dryRun || opcoes.preflight;
      if (preflight.temErro && seguirMesmoComErro) {
        layout.message(
          'info',
          '(--dry-run/--preflight: seguindo mesmo com erro, para o diagnostico completo)'
        );
      }

      if (opcoes.preflight) {
        await runner.encerrar(
          preflight.temErro ? 'preflight_reprovado' : 'fim_da_lista'
        );
        process.exitCode = preflight.temErro ? 1 : 0;
        return;
      }

      if (preflight.temErro && !opcoes.dryRun) {
        await runner.encerrar('preflight_reprovado');
        process.exitCode = 1;
        return;
      }
    }

    if (ferramenta === 'codex' && opcoes.preflight) {
      await runner.encerrar('fim_da_lista');
      process.exitCode = 0;
      return;
    }

    // 10.5 Confirmacao de execucao (RF-025): a ultima porta antes do primeiro
    // gasto real. O resumo e o cabecalho ja exibido; aqui so entram as linhas
    // que faltavam para uma decisao informada e a pergunta unica.
    const tasksDoneSelecionadas = selecionadas.filter((task) => task.done);
    if (tasksDoneSelecionadas.length > 0) {
      layout.message(
        'info',
        `tasks DONE que serao puladas: ${tasksDoneSelecionadas
          .map((task) => task.arquivo.replace(/\.md$/i, ''))
          .join(', ')}`
      );
    }

    const condicoesDeConfirmacao = {
      yes: opcoes.yes,
      dryRun: opcoes.dryRun,
      stdinIsTTY: Boolean(process.stdin.isTTY),
      ci: process.env.CI !== undefined,
    };
    if (!devePerguntar(condicoesDeConfirmacao)) {
      const motivoPulo = opcoes.yes
        ? 'yes'
        : opcoes.dryRun
          ? 'dry_run'
          : 'nao_interativo';
      await logger.logEvent({
        event: 'confirmacao_execucao',
        ts: '',
        decisao: 'pulado',
        motivo_pulo: motivoPulo,
      });
    } else {
      const modoPermissao =
        opcoes.permissionMode || (opcoes.autoApprove ? 'bypassPermissions' : '');
      await logger.logEvent({ event: 'marco_sdd', ts: '', marco: 'aprovacao-solicitada' });
      const decisao = await confirmarExecucao(
        montarPergunta({
          tasks: selecionadas.length,
          ferramenta,
          model: opcoes.model,
          effort: opcoes.effort,
          acessoTotal: modoPermissao === 'bypassPermissions' || sandboxCodex === 'danger-full-access',
          ...(planoRoteamento !== null
            ? { ferramentasDoPlano: planoRoteamento.ferramentasDistintas }
            : {}),
        }),
        { entrada: process.stdin, saida: process.stdout, painter }
      );
      await logger.logEvent({
        event: 'confirmacao_execucao',
        ts: '',
        decisao,
        motivo_pulo: null,
      });

      if (decisao === 'recusado') {
        layout.message('aviso', 'execucao cancelada pelo usuario');
        await runner.encerrar('cancelado_na_confirmacao');
        process.exitCode = 0;
        return;
      }
      if (decisao === 'interrompido') {
        if (sinalRecebido) {
          // Ctrl+C no prompt: o handler de sinal (RF-024) ja anunciou a
          // interrupcao e e inofensivo sem task em curso; falta fechar o
          // registro e o codigo 130, que o finally define.
          await runner.encerrar('interrompido_pelo_usuario');
        } else {
          // EOF sem resposta: na duvida, nao gasta. Mesmo desfecho da recusa.
          layout.message('aviso', 'execucao cancelada pelo usuario');
          await runner.encerrar('cancelado_na_confirmacao');
          process.exitCode = 0;
        }
        return;
      }
    }

    // 10.6 Auditoria do roteamento no dry-run (CT-059): uma linha por task do
    // lote, na ordem numerica, com o trio efetivo resolvido, e uma linha por
    // campo vencido por flag. As linhas `dry-run:` por task seguem no runner,
    // com o executavel e os argumentos da task corrente. Zero chamadas a CLI
    // acontecem aqui (RF-008).
    if (opcoes.dryRun && planoRoteamento !== null) {
      const roteamentos = [...planoRoteamento.porTask.entries()].sort(
        ([a], [b]) => a - b
      );
      for (const [numero, trio] of roteamentos) {
        layout.message(
          'info',
          `roteamento: task-${numero} ${trio.tool} ${trio.model} ${trio.effort}`
        );
      }
      for (const campo of planoRoteamento.sobreposicoes) {
        layout.message(
          'info',
          `flag --${campo} sobrepoe o arquivo de roteamento para o campo ${campo}`
        );
      }
    }

    // 11. Contexto de Execucao (RF-007). Em `--dry-run` a construcao e pulada:
    // ela invoca a CLI de verdade e custa tokens reais, e a opcao promete o
    // oposto ("sem invocar a CLI", RF-002).
    if (opcoes.dryRun && opcoes.contextPack) {
      layout.message(
        'info',
        'dry-run: o Contexto de Execucao seria construido/reaproveitado aqui - nenhuma chamada a CLI foi feita'
      );
    } else {
      const packResult = await contextPack.ensure(packContexto);

      // RF-021: esgotada a espera durante a construcao, o lote encerra com
      // motivo de limite de uso e codigo 1, SEM iniciar nenhuma task e SEM
      // reaproveitar destilado desatualizado.
      if (packResult.decisao === 'falhou' && packResult.motivo === 'limite_de_uso') {
        await runner.encerrar('limite_de_uso');
        process.exitCode = 1;
        return;
      }

      runner.registrarPack(packResult);
    }

    // 12 e 13. Loop das tasks e encerramento.
    const motivo = await runner.run(selecionadas);
    await runner.encerrar(motivo);
    // RF-020: a desistencia da espera encerra com codigo 1 - diferente de zero
    // e distinto do codigo de conclusao normal (CT-040).
    process.exitCode = motivo === 'falha_na_task' || motivo === 'limite_de_uso' ? 1 : 0;
  } finally {
    process.removeListener('SIGINT', aoSigint);
    process.removeListener('SIGTERM', aoSigterm);
    // O sinal vence qualquer codigo definido no caminho normal: em RF-024 a
    // saida de uma interrupcao e 130 (143 em SIGTERM).
    if (sinalRecebido) {
      process.exitCode = codigoDoSinal(sinalRecebido);
    }
  }
}

/**
 * Passo 9: varre os `run_*.jsonl` anteriores do mesmo projeto, coleta as tasks
 * que terminaram sem erro e sem `dry_run` e relata as que hoje ainda nao estao
 * DONE, separando as que serao reexecutadas agora das que estao fora da selecao.
 */
async function emitirGuardaNaoCertificadas(
  logger: RunLoggerService,
  layout: ReturnType<typeof createLayout>,
  logsDir: string,
  todas: { arquivo: string; done: boolean }[],
  selecionadas: { arquivo: string }[]
): Promise<void> {
  const eventos = await logger.readPreviousRuns(logsDir);
  const doneAtual = new Map(todas.map((task) => [task.arquivo, task.done]));
  const naSelecao = new Set(selecionadas.map((task) => task.arquivo));

  const naoCertificadas = new Set<string>();
  for (const evento of eventos) {
    const bruto = evento as unknown as Record<string, unknown>;
    if (
      bruto.event === 'end' &&
      bruto.is_error === false &&
      bruto.dry_run !== true &&
      typeof bruto.task === 'string' &&
      doneAtual.get(bruto.task) === false
    ) {
      naoCertificadas.add(bruto.task);
    }
  }

  if (naoCertificadas.size === 0) {
    return;
  }

  const lista = [...naoCertificadas];
  const nestaExecucao = lista.filter((arquivo) => naSelecao.has(arquivo));
  const foraDaSelecao = lista.filter((arquivo) => !naSelecao.has(arquivo));

  await logger.logEvent({
    event: 'tasks_nao_certificadas',
    ts: '',
    tasks: lista,
    nesta_execucao: nestaExecucao,
  });

  if (nestaExecucao.length > 0) {
    layout.message(
      'info',
      `tasks nao certificadas que serao reexecutadas agora: ${nestaExecucao
        .map((a) => a.replace(/\.md$/i, ''))
        .join(', ')}`
    );
  }
  if (foraDaSelecao.length > 0) {
    layout.message(
      'info',
      `tasks nao certificadas fora da selecao atual: ${foraDaSelecao
        .map((a) => a.replace(/\.md$/i, ''))
        .join(', ')}`
    );
  }
}

async function acao(
  featureDir: string,
  brutas: Record<string, unknown>
): Promise<void> {
  const painter = createPainter(detectLevel());
  try {
    await executar(featureDir, brutas);
  } catch (erro) {
    if (erro instanceof AbortoExecucao) {
      const mensagem = erro.message;
      process.stderr.write(
        /^Erro:/.test(mensagem)
          ? `${mensagem}\n`
          : `${status('erro', mensagem, painter)}\n`
      );
      process.exitCode = 1;
      return;
    }
    throw erro;
  }
}

async function acaoEnvolvida(
  featureDir: string,
  brutas: Record<string, unknown>
): Promise<void> {
  await updateNotifierMiddleware.wrap('executar-tasks', () =>
    acao(featureDir, brutas)
  );
}

/**
 * Subcomando `executar-tasks` (CT-001). As 26 opcoes da secao 4.1 do techspec
 * mais a `--yes` de RF-025 e a `--no-auto-approve`, na forma exata da coluna
 * "Declaracao Commander". As quatro negativas sao
 * declaradas sozinhas: em Commander 14 isso lhes da default `true` e `false`
 * quando informadas, e nenhuma opcao positiva correspondente e exposta. A
 * excecao e `--auto-approve`: default `true` em todas as ferramentas (o lote
 * nao tem quem responda prompts de permissao), com a negativa `--no-auto-approve`
 * para desativar — a unica opcao cujas formas positiva e negativa convivem.
 * `--model` e `--effort` nao usam `requiredOption` de proposito: a mensagem
 * literal com exemplo de invocacao (RF-011) e produzida por `validateOptions`,
 * primeira instrucao da acao. `allowUnknownOption` fica desligado (padrao),
 * rejeitando opcao desconhecida antes de qualquer execucao — e o que recusa
 * `--pack-model` e `--pack-effort`, removidas sem convivencia (RF-028, D12).
 */
export const executarTasksCommand = new Command('executar-tasks')
  .description('Executa em lote os arquivos task-*.md de uma feature')
  .argument('<feature-dir>', 'Caminho do diretorio da feature')
  .option('--tool <slug>', 'Ferramenta de IA (codex vale apenas para o lote)')
  .option('--model <modelo>', 'Modelo da ferramenta (obrigatoria)')
  .option('--effort <nivel>', 'Nivel de esforco ou variante do provedor, repassado verbatim (ex.: low|medium|high|xhigh|max|default) (obrigatoria)')
  .option('--fallback-model <modelo>', 'Modelo de fallback', '')
  .option('--auto-approve', 'Concede acesso total sem prompts de permissao (default; --no-auto-approve desativa)', true)
  .option('--no-auto-approve', 'Desativa o acesso total do lote')
  .option('--permission-mode <modo>', 'Modo de permissao explicito')
  .option('--no-skill-dirs', 'Nao adiciona os diretorios de skills como --add-dir')
  .option('--max-budget-usd <n>', 'Teto de custo por task em USD', '0')
  .option('--window-budget-tokens <n>', 'Teto de tokens da janela de execucao', '0')
  .option('--stop-on-failure', 'Interrompe o lote na primeira task com erro', false)
  .option('--sleep <segundos>', 'Pausa entre tasks em segundos', '0')
  .option('--no-cache-tuning', 'Desliga a otimizacao de cache do prompt')
  .option('--context-strategy <modo>', 'shared (padrão), directed, authored, selected ou hybrid')
  .option('--no-context-pack', 'Leitura dirigida sem construir, injetar ou consultar pacote existente')
  .option(
    '--context-injection <forma>',
    'Forma de injecao do Contexto de Execucao (prompt|instructions)',
    'prompt'
  )
  .option(
    '--max-wait <duracao>',
    'Teto de espera acumulada por limite de uso (ex.: 90, 30m, 6h, 1h30m)',
    '6h'
  )
  .option(
    '--no-wait-on-limit',
    'Nao aguarda a renovacao da cota; encerra o lote no primeiro limite de uso'
  )
  .option('--pack-max-tokens <n>', 'Teto de tamanho do Contexto de Execucao (default 0, sem teto)', '0')
  .option(
    '--pack-timeout <segundos>',
    'Teto de tempo da construcao do Contexto de Execucao (0 desliga)',
    '900'
  )
  .option('--tasks <selecao>', 'Selecao de tasks (ex.: 1-3,7)', '')
  .option('--allow <regra>', 'Regra adicional de --allowedTools (repetivel)', colecionar, [])
  .option('--preflight', 'Executa apenas as verificacoes previas e encerra', false)
  .option('--skip-preflight', 'Pula as verificacoes previas', false)
  .option('--require-cmd <cmd>', 'Comando que deve existir no PATH (repetivel)', colecionar, [])
  .option('--mcp-timeout <seg>', 'Timeout da verificacao de MCPs em segundos', '15')
  .option('--no-mcp-check', 'Nao verifica os MCPs declarados no preflight')
  .option('--dry-run', 'Mostra o que seria executado sem invocar a CLI', false)
  .option('-y, --yes', 'Pula a confirmacao antes de iniciar o lote', false)
  .action(acaoEnvolvida);
