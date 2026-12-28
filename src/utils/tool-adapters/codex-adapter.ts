import { assinatura } from '../telemetria/comum.js';
import { AVISO_CONTEXTO_INJETADO } from '../contexto-injetado.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ExecutarTasksOptions, PreflightContexto } from '../../types/executar-tasks.js';
import type { ProcessStdio, RunOptions, RunResult } from '../../types/process-runner.js';
import type { BuildContextPackArgsInput, BuildTaskArgsInput, DesfechoDoFilho, TaskResult, ToolAdapter, ToolCapabilities } from '../../types/tool-adapter.js';
import { ProcessRunner, processRunner } from '../process-runner.js';
import { removerFrontmatter } from '../corpo-execucao.js';
import { impedimentosCodex, lerDependenciasDeSkill, lerRequisitosCodex, temEvidenciaCodex, type RequisitoCodex } from './codex-task-requirements.js';

const PROCEDIMENTO = new URL('../../boilerplate/skills/executar-task/SKILL.md', import.meta.url);
const TIMEOUT_RPC_MS = 30_000;
const NOTIFICACOES_DO_TURNO = new Set(['model/rerouted', 'thread/tokenUsage/updated', 'turn/completed', 'item/completed']);
type OpcoesCodex = Pick<ExecutarTasksOptions, 'model' | 'effort'>;
type ObjetoJson = Record<string, unknown>;
type SkillCodex = { type: 'skill'; name: string; path: string };

async function resolverSkills(catalogo: unknown[], requisitos: RequisitoCodex[]): Promise<SkillCodex[]> {
  const carregadas = new Map<string, SkillCodex>();
  const visitando = new Set<string>();

  async function resolver(nome: string, escopos: string[], dependente?: string, alternativa?: string): Promise<void> {
    const rotulo = dependente ? `Pré-requisito obrigatório ${nome} da skill ${dependente}`
      : 'Skill obrigatória';
    let nomeResolvido = nome;
    let caminhos = new Set<string>();
    for (const candidato of alternativa ? [nome, alternativa] : [nome]) {
      for (const escopo of escopos) {
        caminhos = new Set(catalogo.flatMap((item) =>
          objeto(item) && item.name === candidato && item.enabled === true && item.scope === escopo &&
          texto(item.path) && path.isAbsolute(item.path) ? [item.path] : []));
        if (caminhos.size > 0) {
          break;
        }
      }
      if (caminhos.size > 0) {
        nomeResolvido = candidato;
        break;
      }
    }
    const [caminho] = caminhos;
    if (caminhos.size !== 1) {
      const nomes = alternativa ? `${nome} ou ${alternativa}` : nome;
      throw new Error(dependente
        ? `${rotulo} ${caminhos.size ? 'ambíguo' : 'indisponível'} (${nomes}; ${escopos.join(', ')})`
        : `${rotulo} ${caminhos.size ? 'ambígua' : 'indisponível'}: ${nomes} (${escopos.join(', ')})`);
    }
    if (visitando.has(caminho)) {
      throw new Error(`${rotulo}: dependência circular em ${nome}`);
    }
    if (carregadas.has(caminho)) {
      return;
    }
    const conteudo = await readFile(caminho, 'utf8').catch(() => {
      throw new Error(`${rotulo}: arquivo SKILL.md ilegível para ${nome}`);
    });
    visitando.add(caminho);
    for (const dependencia of lerDependenciasDeSkill(conteudo)) {
      await resolver(dependencia.nome, ['repo', 'user'], nomeResolvido, dependencia.alternativa);
    }
    visitando.delete(caminho);
    carregadas.set(caminho, { type: 'skill', name: nomeResolvido, path: caminho });
  }

  for (const requisito of requisitos) {
    await resolver(requisito.nome, [requisito.origem === 'PROJETO' ? 'repo' : 'user']);
  }
  return [...carregadas.values()];
}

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
    const requisitos = (await Promise.all(contexto.tasksSelecionadas.map(async (arquivo) =>
      lerRequisitosCodex(await readFile(path.resolve(contexto.projetoDir, arquivo), 'utf8'))))).flat();
    const execucao = await this.executarDialogo(
      contexto.opcoes, contexto.projetoDir, null, processo?.onStderrChunk, processo?.signal, { requisitos }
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
    let requisitos: RequisitoCodex[];
    let conteudoInicial: string;
    const tarefa = path.resolve(cwd, entrada.taskPath);
    try {
      await this.verificarGit(cwd, signal);
      const procedimento = await this.carregarProcedimento();
      conteudoInicial = await readFile(tarefa, 'utf8');
      requisitos = lerRequisitosCodex(conteudoInicial);
      prompt = 'TELEMETRIA_GERIDA_PELA_CLI=1\n\n' + procedimento.replace(/\{\{([\s\S]*?)\}\}/g, (marcador, chave: string) => {
        switch (chave) {
          case 'content_of_task_XX_md': return `Leia a tarefa no caminho absoluto ${JSON.stringify(tarefa)}.`;
          case 'user_input_context': return requisitos.length === 0
            ? 'Sem instruções adicionais para esta execução.'
            : 'No lote Codex, todos os itens da seção 9 são obrigatórios. Aplique cada skill nos passos declarados e conclua uma chamada bem-sucedida por MCP declarado, usando a ferramenta indicada quando houver. Registre cada item na seção 8. Esta regra do lote prevalece sobre a orientação geral de prosseguir sem itens indisponíveis. Se algum requisito não puder ser cumprido, interrompa a task sem marcar DONE e registre o item declarado na tabela da seção 8 como INDISPONIVEL ou CARREGADO E NAO UTILIZADO, informando o nome do pré-requisito e o motivo na última coluna.';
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
      developerInstructions: (dirigido ? undefined : entrada.contextoTask) ?? (developerInstructions?.trim() ? `${AVISO_CONTEXTO_INJETADO}\n\n${developerInstructions}` : undefined), requisitos,
    });
    if (dirigido && entrada.contextoTask && execucao.numTurns > 0) {
      execucao.contextoEnviadoBytes = Buffer.byteLength(entrada.contextoTask);
    }
    if (requisitos.length === 0 || (execucao.isError && execucao.numTurns === 0)) {
      return execucao;
    }
    const conteudo = await readFile(tarefa, 'utf8').catch(() => '');
    const impedimentos = impedimentosCodex(conteudoInicial, conteudo, requisitos);
    if (impedimentos.length > 0) {
      execucao.falhaCertificacao = impedimentos.join(' | ');
    } else if (!execucao.isError) {
      const faltantes = requisitos.filter((item) => !temEvidenciaCodex(conteudo, item) ||
        (item.tipo === 'MCP' && !execucao.chamadasMcp?.some((chamada) =>
          chamada.resultado === 'sucesso' && chamada.servidor === item.nome &&
          (!item.ferramenta || chamada.ferramenta === item.ferramenta))));
      if (faltantes.length > 0) {
        execucao.falhaCertificacao = `uso obrigatório sem comprovação para ${faltantes.map((item) => item.nome).join(', ')}`;
      }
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
    const conteudo = await readFile(PROCEDIMENTO, 'utf8').catch(() => '');
    const corpo = removerFrontmatter(conteudo);
    if (!corpo.trim()) {
      throw new Error('Procedimento empacotado executar-task/SKILL.md ausente, vazio ou ilegível');
    }
    return corpo;
  }

  private async executarDialogo(
    opcoes: OpcoesCodex,
    cwd: string,
    prompt: string | null,
    onStderrChunk?: (chunk: string) => void,
    signal?: AbortSignal,
    execucao: { developerInstructions?: string; args?: string[]; timeoutMs?: number; requisitos?: RequisitoCodex[] } = {}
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
    let status = '';
    let abrindoTurno = false;
    let cancelando = false;
    let uso: ReturnType<typeof normalizarUso> | undefined;
    const modelos: string[] = [];
    let skills: SkillCodex[] = [];
    let criacaoInformada = false;
    const chamadasMcp: NonNullable<TaskResult['chamadasMcp']> = [];
    const skillsExigidas = execucao.requisitos?.filter((item) => item.tipo === 'SKILL') ?? [];
    const mcpsExigidos = execucao.requisitos?.filter((item) => item.tipo === 'MCP') ?? [];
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

    const notificar = (metodo: string, params: ObjetoJson): void => {
      if (!texto(params.threadId)) {
        throw new Error('notificação sem threadId');
      }
      if (params.threadId !== sessao) {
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
          falhar(status, `Codex encerrou o turno com status ${status}`);
        }
        io.close();
      }
    };

    const iniciarTurno = (textoPrompt: string): void => {
      abrindoTurno = true;
      pedir('turn/start', {
        threadId: sessao,
        input: [{ type: 'text', text: textoPrompt, text_elements: [] }, ...skills],
        ...(opcoes.effort !== 'default' ? { effort: opcoes.effort } : {}),
      }, (r) => {
        if (!objeto(r.turn) || !texto(r.turn.id)) {
          throw new Error('turn/start sem turno válido');
        }
        turno = r.turn.id;
        abrindoTurno = false;
        for (const evento of antecipadas) {
          notificar(evento.metodo, evento.params);
        }
        antecipadas.length = 0;
      });
    };

    const verificarMcp = (indice: number, continuar: () => void): void => {
      const requisito = mcpsExigidos[indice];
      if (!requisito) {
        continuar();
        return;
      }
      pedir('mcpServerStatus/list', { threadId: sessao, serverName: requisito.nome, detail: 'toolsAndAuthOnly' }, (r) => {
        if (!Array.isArray(r.data)) {
          throw new Error('mcpServerStatus/list sem catálogo válido');
        }
        const disponivel = r.data.some((item: unknown) => objeto(item) &&
          item.name === requisito.nome && item.authStatus !== 'notLoggedIn' && item.toolsError == null &&
          (item.runtimeStatus == null || item.runtimeStatus === 'connected') && objeto(item.tools) &&
          (requisito.ferramenta ? Object.keys(item.tools).includes(requisito.ferramenta) : Object.keys(item.tools).length > 0));
        if (!disponivel) {
          falhar('prerequisite_error', `MCP obrigatório indisponível: ${requisito.nome}${requisito.ferramenta ? ` / ${requisito.ferramenta}` : ''}`);
          return;
        }
        verificarMcp(indice + 1, continuar);
      });
    };

    const verificarSkills = (continuar: () => void): void => {
      if (skillsExigidas.length === 0) {
        continuar();
        return;
      }
      pedir('skills/list', { cwds: [cwd], forceReload: true }, (r) => {
        if (!Array.isArray(r.data)) {
          throw new Error('skills/list sem catálogo válido');
        }
        const entrada = r.data.find((item: unknown) => objeto(item) && item.cwd === cwd);
        if (!objeto(entrada) || !Array.isArray(entrada.skills)) {
          throw new Error('skills/list sem catálogo para o diretório de trabalho');
        }
        void resolverSkills(entrada.skills, skillsExigidas).then((encontradas) => {
          if (!falha && !cancelando) {
            skills = encontradas;
            continuar();
          }
        }).catch((erro: unknown) => {
          if (!cancelando) {
            falhar('prerequisite_error', erro instanceof Error ? erro.message : 'Falha ao resolver skills obrigatórias');
          }
        });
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
        verificarMcp(0, () => iniciarTurno(prompt));
      });
    };

    const ler = (linha: string): void => {
      const msg: unknown = JSON.parse(linha);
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
                  verificarSkills(abrirSessao);
                });
              } else {
                verificarSkills(abrirSessao);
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

    if (buffer.trim() && !falha && !filho.aborted && !filho.signal && filho.exitCode === 0) {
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
    return {
      ...saida,
      ...uso,
      ...(turno && skills.length ? { skillsEnviadas: skills.map((skill) => assinatura(skill.path)) } : {}),
      ...(turno && execucao.developerInstructions ? { contextoEnviadoBytes: Buffer.byteLength(execucao.developerInstructions) } : {}),
      metricasTelemetria: {
        entrada: uso?.inputTokens ?? null, saida: uso?.outputTokens ?? null,
        cacheCriacao: criacaoInformada ? uso?.cacheCreationInputTokens ?? null : null, cacheLeitura: uso?.cacheReadInputTokens ?? null,
        raciocinio: uso?.reasoningTokens ?? null, turnos: turno ? 1 : null, duracaoMs: Date.now() - inicio,
      },
      sessionId: sessao,
      numTurns: turno ? 1 : 0,
      durationMs: Date.now() - inicio,
      model: modelos[modelos.length - 1] ?? '',
      modelosReportados: modelos.join(', '),
      contabilidadeParcial: uso === undefined,
      ...(mcpsExigidos.length > 0 || chamadasMcp.length > 0 ? { chamadasMcp } : {}),
    };
  }
}
