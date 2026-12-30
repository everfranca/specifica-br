import { AVISO_CONTEXTO_INJETADO } from '../contexto-injetado.js';
import { readFile } from 'node:fs/promises';
import { interacoesCodex } from '../telemetria/sessao-local.js';
import path from 'node:path';
import type { ExecutarTasksOptions, PreflightContexto } from '../../types/executar-tasks.js';
import type { ProcessStdio, RunOptions, RunResult } from '../../types/process-runner.js';
import type { BuildContextPackArgsInput, BuildTaskArgsInput, DesfechoDoFilho, TaskResult, ToolAdapter, ToolCapabilities } from '../../types/tool-adapter.js';
import { ProcessRunner, processRunner } from '../process-runner.js';
import { lerCorpoDeExecucao } from '../corpo-execucao.js';

const TIMEOUT_RPC_MS = 30_000;
const NOTIFICACOES_DO_TURNO = new Set(['turn/started', 'model/rerouted', 'thread/tokenUsage/updated', 'turn/completed', 'item/completed']);
type OpcoesCodex = Pick<ExecutarTasksOptions, 'model' | 'effort'>;
type ObjetoJson = Record<string, unknown>;
function objeto(valor: unknown): valor is ObjetoJson {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function natural(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

function normalizarUso(total: unknown) {
  if (!objeto(total)) {
    throw new Error('total de tokens ausente');
  }
  const { inputTokens, outputTokens, cachedInputTokens, reasoningOutputTokens, totalTokens } = total;
  const cacheCreationInputTokens = total.cacheWriteInputTokens ?? 0;
  if (!natural(inputTokens) || !natural(outputTokens) || !natural(cachedInputTokens) ||
      !natural(reasoningOutputTokens) || !natural(cacheCreationInputTokens) ||
      !natural(totalTokens) || cachedInputTokens + cacheCreationInputTokens > inputTokens ||
      reasoningOutputTokens > outputTokens || inputTokens + outputTokens !== totalTokens) {
    throw new Error('total de tokens inválido');
  }
  return {
    inputTokens: inputTokens - cachedInputTokens - cacheCreationInputTokens,
    outputTokens: outputTokens - reasoningOutputTokens,
    cacheCreationInputTokens,
    cacheReadInputTokens: cachedInputTokens,
    reasoningTokens: reasoningOutputTokens,
  };
}

function resultado(subtype: string, exitCode: number, rawStderr: string, desfecho: DesfechoDoFilho): TaskResult {
  return {
    sessionId: '',
    subtype,
    isError: subtype !== 'completed' || exitCode !== 0,
    exitCode,
    numTurns: 0,
    modelInteractions: null,
    durationMs: 0,
    durationApiMs: 0,
    costUsd: 0,
    model: '',
    modelosReportados: '',
    inputTokens: 0,
    outputTokens: 0,
    cacheCreationInputTokens: 0,
    cacheReadInputTokens: 0,
    reasoningTokens: null,
    permissionDenials: null,
    ferramentasNegadas: null,
    contabilidadeParcial: true,
    rawStdout: '',
    rawStderr,
    ...desfecho,
  };
}

export class CodexAdapter implements ToolAdapter {
  readonly slug = 'codex';
  readonly contratoValidado = true;
  readonly modoDeExecucao = 'app-server';
  readonly capacidades: ToolCapabilities = {
    execucaoNaoInterativa: true,
    modoSemPromptDePermissao: true,
    saidaEstruturadaComTokens: true,
    identificadorDeSessao: true,
    injecaoDeContextoNoSystemPrompt: true,
    liberacaoDeDiretoriosDeLeitura: false,
    consultaAosMcps: false,
    relatoDeCustoEmUSD: false,
    tetoDeCustoNativo: false,
    modeloDeFallback: false,
    otimizacaoDeCacheDePrompt: false,
    relatoDeNegacoesDePermissao: false,
    formaDeInjecaoSelecionavel: false,
    relatoDeModeloEfetivo: true,
  };

  private nomeacaoDesativada = false;

  constructor(
    private readonly runner: ProcessRunner = processRunner,
    private readonly onAviso?: (mensagem: string) => void
  ) {}

  buildTaskArgs(): string[] {
    return ['app-server', '--listen', 'stdio://'];
  }

  buildContextPackArgs(): string[] {
    return this.buildTaskArgs();
  }

  buildEnv(_cacheTuning: boolean, envBase = process.env): NodeJS.ProcessEnv {
    return envBase;
  }

  detectRateLimit(): boolean {
    return false;
  }

  async getVersion(): Promise<string> {
    const linha = await this.runner.runCapturingFirstLine(this.slug, ['--version'], { timeoutMs: 5000 });
    return /^codex-cli (\d+\.\d+\.\d+(?:[-+][\w.-]+)?)\s*$/.exec(linha)?.[1] ?? '';
  }

  async listMcps(): Promise<[]> {
    return [];
  }

  async resolveExtraDirs(): Promise<[]> {
    return [];
  }

  async mcpListRaw(): Promise<null> {
    return null;
  }

  interpretMcpStatus(): Map<string, 'OK' | 'AVISO'> {
    return new Map();
  }

  async runPack(
    prompt: string,
    entrada: BuildContextPackArgsInput,
    cwd: string,
    onStderrChunk?: (chunk: string) => void,
    signal?: AbortSignal,
    timeoutMs?: number
  ): Promise<TaskResult> {
    return this.executarDialogo(
      { model: entrada.packModel, effort: entrada.packEffort },
      cwd, prompt, onStderrChunk, signal, { args: this.buildContextPackArgs(), timeoutMs }
    );
  }

  modoDePermissaoEfetivo(): 'danger-full-access' {
    return 'danger-full-access';
  }

  parseResult(exitCode: number, _stdout: string, stderr: string, desfecho: DesfechoDoFilho = {}): TaskResult {
    const subtype = desfecho.aborted ? 'interrupted'
      : desfecho.timedOut ? 'timeout'
        : desfecho.signal ? 'signal'
          : exitCode !== 0 ? 'process_exit' : 'protocol_error';
    return resultado(subtype, exitCode, stderr, desfecho);
  }

  async verificarPreflight(
    contexto: PreflightContexto,
    processo?: Pick<RunOptions, 'signal' | 'onStderrChunk'>
  ): Promise<void> {
    await this.verificarGit(contexto.projetoDir, processo?.signal);
    await this.carregarProcedimento();
    const execucao = await this.executarDialogo(
      contexto.opcoes, contexto.projetoDir, null, processo?.onStderrChunk, processo?.signal
    );
    if (execucao.isError) {
      throw new Error(execucao.subtype);
    }
  }

  async runTask(
    entrada: BuildTaskArgsInput,
    cwd: string,
    onStderrChunk?: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TaskResult> {
    let prompt: string;
    const tarefa = path.resolve(cwd, entrada.taskPath);
    try {
      await this.verificarGit(cwd, signal);
      const procedimento = await this.carregarProcedimento();
      prompt = 'TELEMETRIA_GERIDA_PELA_CLI=1\n\n' + procedimento.replace(/\{\{([\s\S]*?)\}\}/g, (marcador, chave: string) => {
        switch (chave) {
          case 'content_of_task_XX_md': return `Leia a tarefa no caminho absoluto ${JSON.stringify(tarefa)}.`;
          case 'user_input_context': return 'Sem instruções adicionais para esta execução.';
          case '[Link PRD]': return 'Consulte a referência PRD na tabela de metadados da tarefa.';
          case '[Link TECHSPEC]': return 'Consulte a referência Tech Spec na tabela de metadados da tarefa.';
          case 'content_of_agents_md': return `Consulte ${JSON.stringify(path.join(cwd, 'AGENTS.md'))} para as regras do projeto.`;
          default: return marcador;
        }
      });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'Falha nos pré-requisitos do Codex';
      onStderrChunk?.(`${mensagem}\n`);
      this.onAviso?.(mensagem);
      return resultado('prerequisite_error', -1, mensagem, { aborted: signal?.aborted });
    }
    const dirigido = entrada.opcoes.contextStrategy === 'directed';
    if (dirigido && entrada.contextoTask) {
      prompt += '\n\n' + entrada.contextoTask;
    }
    const developerInstructions = entrada.contextoExecucaoPath === null
      ? undefined
      : await readFile(entrada.contextoExecucaoPath, 'utf8').catch(() => {
        this.onAviso?.('Não foi possível ler o Contexto de Execução. Seguindo sem ele.');
        return undefined;
      });
    const execucao = await this.executarDialogo(entrada.opcoes, cwd, prompt, onStderrChunk, signal, {
      sessionTitle: entrada.sessionTitle,
      developerInstructions: (dirigido ? undefined : entrada.contextoTask) ?? (developerInstructions?.trim() ? `${AVISO_CONTEXTO_INJETADO}\n\n${developerInstructions}` : undefined),
    });
    if (dirigido && entrada.contextoTask && execucao.numTurns > 0) {
      execucao.contextoEnviadoBytes = Buffer.byteLength(entrada.contextoTask);
    }
    return execucao;
  }

  private async verificarGit(cwd: string, signal?: AbortSignal): Promise<void> {
    const git = await this.runner.run('git', ['rev-parse', '--is-inside-work-tree'], { cwd, timeoutMs: 5000, signal });
    if (git.exitCode !== 0 || git.stdout.trim() !== 'true') {
      throw new Error('Codex exige um diretório de trabalho em um repositório Git');
    }
  }

  private async carregarProcedimento(): Promise<string> {
    try {
      return await lerCorpoDeExecucao();
    } catch {
      throw new Error('Procedimento empacotado executar-task/SKILL.md ausente, vazio ou ilegível');
    }
  }

  private async executarDialogo(
    opcoes: OpcoesCodex,
    cwd: string,
    prompt: string | null,
    onStderrChunk?: (chunk: string) => void,
    signal?: AbortSignal,
    execucao: { sessionTitle?: string; developerInstructions?: string; args?: string[]; timeoutMs?: number } = {}
  ): Promise<TaskResult> {
    const inicio = Date.now();
    const sandbox = this.modoDePermissaoEfetivo();
    let io: ProcessStdio;
    let buffer = '';
    let sequencia = 0;
    let pendente: { id: number; metodo: string; receber: (r: ObjetoJson) => void } | undefined;
    let timer: NodeJS.Timeout | undefined;
    let falha: { codigo: string; mensagem: string } | undefined;
    let sessao = '';
    let turno = '';
    let arquivoSessao: string | undefined;
    const iniciados = new Set<string>();
    const confirmados = new Set<string>();
    const cursores = new Set<string>();
    let pedidoHistorico: number | undefined;
    let consultouHistorico = false;
    let status = '';
    let abrindoTurno = false;
    let cancelando = false;
    let uso: ReturnType<typeof normalizarUso> | undefined;
    const modelos: string[] = [];
    let criacaoInformada = false;
    const chamadasMcp: NonNullable<TaskResult['chamadasMcp']> = [];
    const antecipadas: { metodo: string; params: ObjetoJson }[] = [];

    const enviar = (msg: ObjetoJson): boolean => io.write(`${JSON.stringify(msg)}\n`);
    const falhar = (codigo: string, mensagem: string): void => {
      if (!falha) {
        falha = { codigo, mensagem };
        onStderrChunk?.(`${mensagem}\n`);
        clearTimeout(timer);
        io.close();
      }
    };
    const pedir = (metodo: string, params: ObjetoJson, receber: (r: ObjetoJson) => void): void => {
      const id = ++sequencia;
      pendente = { id, metodo, receber };
      timer = setTimeout(() => falhar('timeout', `Codex excedeu o tempo de resposta em ${metodo}`), TIMEOUT_RPC_MS);
      if (!enviar({ id, method: metodo, params })) {
        falhar('protocol_error', `Canal de entrada do Codex indisponível em ${metodo}`);
      }
    };

    let pedidoNome: number | undefined;
    let nomeacaoConfirmada: boolean | undefined;
    const concluirNomeacao = (sucesso: boolean): void => {
      clearTimeout(timer);
      nomeacaoConfirmada = sucesso;
      if (!sucesso) {
        this.onAviso?.('Não foi possível nomear a sessão do Codex.');
      }
      io.close();
    };

    const nomearSessao = (): void => {
      if (!execucao.sessionTitle || this.nomeacaoDesativada || signal?.aborted || status === 'interrupted') {
        io.close();
        return;
      }
      pedidoNome = ++sequencia;
      timer = setTimeout(() => concluirNomeacao(false), 2000);
      const params = { threadId: sessao, name: execucao.sessionTitle };
      if (!enviar({ id: pedidoNome, method: 'thread/name/set', params })) {
        concluirNomeacao(false);
      }
    };

    const concluirHistorico = (sucesso: boolean): void => {
      clearTimeout(timer);
      pedidoHistorico = undefined;
      consultouHistorico = sucesso && confirmados.size === iniciados.size;
      if (!consultouHistorico) {
        this.onAviso?.('Histórico de turnos do Codex indisponível ou incompleto. Usando os turnos observados no protocolo.');
      }
      nomearSessao();
    };

    const consultarHistorico = (cursor?: string): void => {
      pedidoHistorico = ++sequencia;
      timer = setTimeout(() => concluirHistorico(false), 2000);
      const params = { threadId: sessao, itemsView: 'notLoaded', cursor };
      if (!enviar({ id: pedidoHistorico, method: 'thread/turns/list', params })) {
        concluirHistorico(false);
      }
    };

    const receberHistorico = (msg: unknown): void => {
      if (objeto(msg) && typeof msg.method === 'string') {
        return;
      }
      clearTimeout(timer);
      if (!objeto(msg) || msg.id !== pedidoHistorico || msg.error || !objeto(msg.result) || !Array.isArray(msg.result.data)) {
        concluirHistorico(false);
        return;
      }
      for (const item of msg.result.data) {
        if (objeto(item) && texto(item.id) && iniciados.has(item.id)) {
          confirmados.add(item.id);
        }
      }
      const cursor = msg.result.nextCursor;
      if (cursor == null) {
        concluirHistorico(true);
      } else if (texto(cursor) && !cursores.has(cursor)) {
        cursores.add(cursor);
        consultarHistorico(cursor);
      } else {
        concluirHistorico(false);
      }
    };

    const notificar = (metodo: string, params: ObjetoJson): void => {
      if (!texto(params.threadId)) {
        throw new Error('notificação sem threadId');
      }
      if (params.threadId !== sessao) {
        return;
      }
      if (metodo === 'turn/started') {
        if ((abrindoTurno || turno) && !status && objeto(params.turn) && texto(params.turn.id)) {
          iniciados.add(params.turn.id);
        }
        return;
      }
      const identificador = metodo === 'turn/completed' && objeto(params.turn) ? params.turn.id : params.turnId;
      if (!texto(identificador)) {
        throw new Error('notificação sem identificador de turno');
      }
      if (abrindoTurno) {
        antecipadas.push({ metodo, params });
        return;
      }
      if (identificador !== turno) {
        return;
      }
      if (metodo === 'model/rerouted') {
        if (!texto(params.fromModel) || !texto(params.toModel) || !texto(params.reason)) {
          throw new Error('redirecionamento sem modelo válido');
        }
        modelos.push(params.toModel);
        this.onAviso?.(`Codex reportou redirecionamento de ${params.fromModel} para ${params.toModel}`);
      } else if (metodo === 'thread/tokenUsage/updated') {
        const total = objeto(params.tokenUsage) ? params.tokenUsage.total : undefined;
        uso = normalizarUso(total);
        criacaoInformada = objeto(total) && natural(total.cacheWriteInputTokens);
      } else if (metodo === 'item/completed') {
        const item = params.item;
        if (!status && objeto(item) && item.type === 'mcpToolCall' && texto(item.server) && texto(item.tool) &&
            (item.status === 'completed' || item.status === 'failed')) {
          const falhou = item.status === 'failed' || item.error != null ||
            (objeto(item.result) && item.result.isError === true);
          chamadasMcp.push({ servidor: item.server, ferramenta: item.tool, resultado: falhou ? 'falha' : 'sucesso' });
        }
      } else if (!status && objeto(params.turn)) {
        const recebido = params.turn.status;
        if (recebido !== 'completed' && recebido !== 'failed' && recebido !== 'interrupted') {
          throw new Error('status terminal inválido');
        }
        status = recebido;
        if (status !== 'completed') {
          const mensagem = 'Codex encerrou o turno com status ' + status;
          falha = { codigo: status, mensagem };
          onStderrChunk?.(mensagem + '\n');
        }
        consultarHistorico();
      }
    };

    const iniciarTurno = (textoPrompt: string): void => {
      abrindoTurno = true;
      pedir('turn/start', {
        threadId: sessao,
        input: [{ type: 'text', text: textoPrompt, text_elements: [] }],
        ...(opcoes.effort !== 'default' ? { effort: opcoes.effort } : {}),
      }, (r) => {
        if (!objeto(r.turn) || !texto(r.turn.id)) {
          throw new Error('turn/start sem turno válido');
        }
        turno = r.turn.id;
        iniciados.add(turno);
        abrindoTurno = false;
        for (const evento of antecipadas) {
          notificar(evento.metodo, evento.params);
        }
        antecipadas.length = 0;
      });
    };

    const abrirSessao = (): void => {
      pedir('thread/start', {
        cwd, model: opcoes.model, approvalPolicy: 'never', sandbox,
        ...(execucao.developerInstructions ? { developerInstructions: execucao.developerInstructions } : {}),
        ...(prompt === null ? { ephemeral: true } : {}),
      }, (r) => {
        if (!objeto(r.thread) || !texto(r.thread.id) || !texto(r.model)) {
          throw new Error('thread/start sem sessão ou modelo válido');
        }
        sessao = r.thread.id;
        arquivoSessao = texto(r.thread.path) ? r.thread.path : undefined;
        modelos.push(r.model);
        if (r.approvalPolicy !== 'never' || !objeto(r.sandbox) || r.sandbox.type !== 'dangerFullAccess') {
          falhar('permission_error', `Codex não confirmou a sandbox ${sandbox} com política never`);
          return;
        }
        if (prompt === null) {
          status = 'completed';
          io.close();
          return;
        }
        if (r.model !== opcoes.model) {
          this.onAviso?.(`Codex resolveu o modelo solicitado ${opcoes.model} como ${r.model}`);
        }
        iniciarTurno(prompt);
      });
    };

    const ler = (linha: string): void => {
      if (nomeacaoConfirmada !== undefined) {
        return;
      }
      const msg: unknown = JSON.parse(linha);
      if (pedidoHistorico !== undefined) {
        receberHistorico(msg);
        return;
      }
      if (pedidoNome !== undefined) {
        if (objeto(msg) && typeof msg.method === 'string') {
          return;
        }
        if (objeto(msg) && msg.id === pedidoNome && objeto(msg.error) && msg.error.code === -32601) {
          this.nomeacaoDesativada = true;
        }
        concluirNomeacao(objeto(msg) && msg.id === pedidoNome && objeto(msg.result) && !('error' in msg));
        return;
      }
      if (!objeto(msg) || (msg.jsonrpc !== undefined && msg.jsonrpc !== '2.0')) {
        throw new Error('mensagem JSON-RPC inválida');
      }
      if (typeof msg.method === 'string') {
        if ('id' in msg) {
          if (typeof msg.id !== 'string' && !natural(msg.id)) {
            throw new Error('pedido do servidor com id inválido');
          }
          enviar({ id: msg.id, error: { code: -32601, message: 'Solicitação interativa indisponível' } });
          falhar('permission_error', `Codex solicitou interação durante execução headless: ${msg.method}`);
        } else if (NOTIFICACOES_DO_TURNO.has(msg.method)) {
          if (!objeto(msg.params)) {
            throw new Error('notificação sem parâmetros');
          }
          notificar(msg.method, msg.params);
        }
        return;
      }
      if (!pendente || pendente.id !== msg.id) {
        throw new Error('resposta sem pedido correspondente');
      }
      const { metodo, receber } = pendente;
      pendente = undefined;
      clearTimeout(timer);
      if (objeto(msg.error) && Number.isInteger(msg.error.code) && texto(msg.error.message) && !('result' in msg)) {
        falhar('rpc_error', `Codex recusou ${metodo} (RPC ${msg.error.code})`);
      } else if (objeto(msg.result) && !('error' in msg)) {
        receber(msg.result);
      } else {
        throw new Error('resposta JSON-RPC inválida');
      }
    };

    let filho: RunResult;
    try {
      filho = await this.runner.run(this.slug, execucao.args ?? this.buildTaskArgs(), {
        cwd,
        timeoutMs: execucao.timeoutMs,
        signal,
        onStderrChunk,
        dialogue: {
          onStart: (stdio) => {
            io = stdio;
            pedir('initialize', { clientInfo: { name: 'specifica-br', version: '1' } }, (r) => {
              if (!texto(r.userAgent)) {
                throw new Error('initialize sem identificação do App Server');
              }
              enviar({ method: 'initialized' });
              if (prompt === null) {
                pedir('account/read', { refreshToken: false }, (r) => {
                  const tipos = ['apiKey', 'chatgpt', 'amazonBedrock', 'gcp'];
                  if (typeof r.requiresOpenaiAuth !== 'boolean') {
                    throw new Error('account/read sem estado de autenticação válido');
                  }
                  if (!objeto(r.account) || typeof r.account.type !== 'string' || !tipos.includes(r.account.type)) {
                    falhar('auth_error', 'Autenticação indisponível no App Server. Autentique-se no Codex.');
                    return;
                  }
                  abrirSessao();
                });
              } else {
                abrirSessao();
              }
            });
          },
          onStdout: (chunk) => {
            if (cancelando || (falha && !status)) {
              return;
            }
            buffer += chunk;
            let quebra: number;
            while ((quebra = buffer.indexOf('\n')) >= 0) {
              const linha = buffer.slice(0, quebra);
              buffer = buffer.slice(quebra + 1);
              try {
                ler(linha);
              } catch (erro) {
                if (pedidoHistorico !== undefined) {
                  concluirHistorico(false);
                  break;
                }
                if (pedidoNome !== undefined) {
                  concluirNomeacao(false);
                  break;
                }
                const motivo = erro instanceof SyntaxError ? 'JSON inválido' : erro instanceof Error ? erro.message : 'mensagem inválida';
                falhar('protocol_error', `Protocolo Codex: ${motivo}`);
              }
              if (falha && !status) {
                break;
              }
            }
          },
          beforeAbort: () => {
            cancelando = true;
            clearTimeout(timer);
            return Boolean(sessao && turno && !status && enviar({
              id: ++sequencia, method: 'turn/interrupt', params: { threadId: sessao, turnId: turno },
            }));
          },
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (pedidoHistorico !== undefined && !filho.aborted) {
      this.onAviso?.('Codex desconectado durante a consulta de turnos. Usando os turnos observados no protocolo.');
      buffer = '';
      filho = { ...filho, exitCode: 0, signal: null, timedOut: false };
    }
    if (pedidoNome !== undefined && !nomeacaoConfirmada && !filho.aborted) {
      if (nomeacaoConfirmada === undefined) {
        this.onAviso?.('Codex desconectado durante a nomeação da sessão.');
      }
      filho = { ...filho, exitCode: 0, signal: null, timedOut: false };
    }
    if (pedidoNome === undefined && buffer.trim() && !falha && !filho.aborted && !filho.signal && filho.exitCode === 0) {
      falhar('protocol_error', 'Protocolo Codex: saída JSON truncada');
    }
    const desfecho = {
      signal: filho.signal,
      timedOut: filho.timedOut || falha?.codigo === 'timeout',
      aborted: filho.aborted,
    };
    const base = this.parseResult(filho.exitCode, '', filho.stderr, desfecho);
    const subtype = filho.aborted ? 'interrupted'
      : filho.spawnFailed ? 'spawn_failed'
        : falha ? falha.codigo
          : filho.timedOut || filho.signal || filho.exitCode !== 0 ? base.subtype
            : status || 'protocol_error';
    if (subtype === 'spawn_failed') {
      onStderrChunk?.('Não foi possível iniciar o App Server do Codex\n');
    } else if (subtype === 'protocol_error' && !falha) {
      onStderrChunk?.('Protocolo Codex: processo encerrou antes de completar o diálogo\n');
    }
    const saida = resultado(subtype, filho.exitCode, filho.stderr, desfecho);
    if (falha?.codigo === 'prerequisite_error') {
      saida.falhaCertificacao = falha.mensagem;
      if (prompt !== null) {
        this.onAviso?.(falha.mensagem);
      }
    }
    if (prompt === null && saida.isError) {
      saida.subtype = falha?.mensagem ?? `App Server do Codex falhou no preflight (${subtype})`;
    }
    const turnos = consultouHistorico ? confirmados : iniciados;
    const duracao = Date.now() - inicio;
    const modelInteractions = await interacoesCodex(sessao, turnos, inicio, arquivoSessao);
    return {
      ...saida,
      ...uso,
      ...(turno && execucao.developerInstructions ? { contextoEnviadoBytes: Buffer.byteLength(execucao.developerInstructions) } : {}),
      metricasTelemetria: {
        entrada: uso?.inputTokens ?? null, saida: uso?.outputTokens ?? null,
        cacheCriacao: criacaoInformada ? uso?.cacheCreationInputTokens ?? null : null, cacheLeitura: uso?.cacheReadInputTokens ?? null,
        raciocinio: uso?.reasoningTokens ?? null, turnos: turnos.size || null, interacoesModelo: modelInteractions, duracaoMs: duracao,
      },
      sessionId: sessao,
      numTurns: turnos.size,
      turnIds: [...turnos],
      modelInteractions,
      durationMs: duracao,
      model: modelos[modelos.length - 1] ?? '',
      modelosReportados: modelos.join(', '),
      contabilidadeParcial: uso === undefined,
      ...(chamadasMcp.length > 0 ? { chamadasMcp } : {}),
    };
  }
}
