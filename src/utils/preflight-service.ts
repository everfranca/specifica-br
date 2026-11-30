import path from 'node:path';
import process from 'node:process';
import fs from 'fs-extra';
import semver from 'semver';
import type {
  DeclaredCapability,
  ExecutorToolSlug,
  PreflightContexto,
  PreflightItem,
  PreflightResult,
  PreflightSeveridade,
} from '../types/executar-tasks.js';
import type { ToolSlug } from '../types/config.js';
import type { RunOptions } from '../types/process-runner.js';
import type { GlobalPath, ToolMapping } from '../types/init.js';
import type { McpCheckResult, ToolAdapter } from '../types/tool-adapter.js';
import type { ProcessRunner } from './process-runner.js';
import type { FileService } from './file-service.js';
import type { TaskDiscoveryService } from './task-discovery.js';
import { getExecutavel, getToolDisplayName } from './tool-adapters/tool-registry.js';
import { resolverTemplateDoComando, detectarMarcadores } from './opencode-command-template.js';
import { parseJsonc } from './jsonc.js';

const COMANDO_EXECUTAR_TASK = 'executar-task.md';
const SKILL_EXECUTAR_TASK = path.join('executar-task', 'SKILL.md');

/**
 * Piso de versao da CLI por ferramenta (CT-034). Versao abaixo do piso e AVISO, nunca
 * ERRO: o lote pode funcionar, so nao ha garantia. Versao irreconhecivel por `semver`
 * nao gera aviso algum, porque um formato inesperado nao e evidencia de defasagem.
 */
const PISO_DE_VERSAO: Partial<Record<ExecutorToolSlug, string>> = {
  opencode: '2.0.0',
};

/**
 * Ferramentas cujo proprio carregador de configuracao aceita comentarios e virgula
 * final. Para elas o preflight usa a leitura tolerante de CT-036: classificar como
 * ERRO um arquivo que a ferramenta le sem reclamar abortaria o lote sem motivo.
 */
const CONFIG_TOLERANTE_A_JSONC: ReadonlySet<ToolSlug> = new Set<ToolSlug>(['opencode']);

/**
 * Diretorio, relativo ao home, onde vive o arquivo de apoio de execucao de CT-035.
 */
const DIR_APOIO_OPENCODE = ['.specifica-br', 'opencode'];

/**
 * Arquivos de configuracao que cada ferramenta le em silencio: um JSON invalido
 * ali e ignorado sem aviso pela propria ferramenta, entao o preflight o promove a
 * ERRO. A lista vem da secao 5.1 (passo 10) da techspec, complementada pelas
 * convencoes de cada CLI. Caminhos relativos a raiz do projeto.
 */
const CONFIGS_POR_SLUG: Record<ToolSlug, string[]> = {
  claudecode: ['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'],
  cursor: ['.cursor/mcp.json'],
  'gemini-cli': ['.gemini/settings.json'],
  kiro: ['.kiro/settings/mcp.json'],
  opencode: ['opencode.json', 'opencode.jsonc'],
};

/** Cabecalho da secao 9 do arquivo de task. */
const HEADER_SECAO_9 = /^##\s+9\.?\s+/m;
/** Item declarado na secao 9: `- [ ] **<nome>**`. */
const ITEM_SECAO_9 = /^[ \t]*-[ \t]*\[[ xX ]\][ \t]*\*\*([^*]+)\*\*/;
/** Linha de tipo de um item da secao 9. */
const TIPO_SECAO_9 = /\*Tipo:\*\s*(SKILL|MCP)\b/i;

/**
 * Executa os seis grupos de verificacao previa (RF-006) e classifica cada item em
 * OK, AVISO ou ERRO.
 *
 * O servico apenas classifica e devolve `PreflightResult`. A impressao, o aborto e
 * o codigo de saida sao da task-10. Nenhuma verificacao lanca: uma falha inesperada
 * vira um item AVISO, nunca um crash (RNF-001 exige que um cenario de erro nunca
 * gaste tokens, e um crash impediria o diagnostico).
 *
 * A CLI da ferramenta e invocada no maximo duas vezes em toda a execucao:
 * `--version` (CT-023) e `mcp list` (CT-022). Nenhuma task e executada.
 */
export class PreflightService {
  private itens: PreflightItem[] = [];

  constructor(
    private readonly runner: ProcessRunner,
    private readonly adapter: ToolAdapter,
    private readonly fileService: FileService,
    private readonly taskDiscovery: TaskDiscoveryService
  ) {}

  /**
   * Roda os grupos A a F e devolve o resultado consolidado.
   */
  public async run(
    contexto: PreflightContexto,
    processo?: Pick<RunOptions, 'signal' | 'onStderrChunk'>
  ): Promise<PreflightResult> {
    this.itens = [];

    let mapping: ToolMapping | null = null;
    if (contexto.ferramenta !== 'codex') {
      try {
        const todas = await this.fileService.loadToolsMapping();
        mapping = todas.find((m) => m.name === getToolDisplayName(contexto.ferramenta)) ?? null;
      } catch (erro) {
        this.add('B', 'tools-mapping', 'AVISO', `nao foi possivel ler tools-mapping.json: ${mensagemDe(erro)}`);
      }
    }

    await this.protegido('A', 'grupo-a', () => this.grupoA(contexto));
    const { ferramenta } = contexto;
    if (ferramenta === 'codex') {
      this.add('B', 'modo-de-permissao', 'OK', `Sandbox solicitada: ${this.adapter.modoDePermissaoEfetivo(contexto.opcoes)}`);
      if (!this.itens.some((item) => item.severidade === 'ERRO')) {
        try {
          if (!this.adapter.verificarPreflight) {
            throw new Error('Contrato de preflight do Codex indisponível');
          }
          await this.adapter.verificarPreflight(contexto, processo);
          this.add('B', 'codex-app-server', 'OK', 'Procedimento, Git, autenticação e permissões verificados');
        } catch (erro) {
          this.add('B', 'codex-app-server', 'ERRO', mensagemDe(erro));
        }
      }
    } else {
      await this.protegido('B', 'grupo-b', () => this.grupoB(contexto, mapping));
      await this.protegido('C', 'grupo-c', () => this.grupoC(contexto, ferramenta));
    }
    await this.protegido('D', 'grupo-d', () => this.grupoD(contexto));
    if (contexto.ferramenta !== 'codex') {
      await this.protegido('E', 'grupo-e', () => this.grupoE(contexto, mapping));
    }
    await this.protegido('F', 'grupo-f', () => this.grupoF(contexto));

    const erros = this.itens.filter((i) => i.severidade === 'ERRO').length;
    const avisos = this.itens.filter((i) => i.severidade === 'AVISO').length;

    return { itens: this.itens, erros, avisos, temErro: erros > 0 };
  }

  private add(
    grupo: string,
    item: string,
    severidade: PreflightSeveridade,
    mensagem: string
  ): void {
    this.itens.push({ grupo, item, severidade, mensagem });
  }

  /** Isola cada grupo: uma excecao inesperada vira AVISO e nao derruba o preflight. */
  private async protegido(
    grupo: string,
    item: string,
    fn: () => Promise<void>
  ): Promise<void> {
    try {
      await fn();
    } catch (erro) {
      this.add(grupo, item, 'AVISO', `verificacao interrompida: ${mensagemDe(erro)}`);
    }
  }

  private async grupoA(contexto: PreflightContexto): Promise<void> {
    const { ferramenta } = contexto;
    const executavel = getExecutavel(ferramenta);
    const mensagemAusente = `CLI de ${this.nomeNaMensagem(ferramenta)} nao encontrada no PATH. Abortado antes de gastar tokens.`;

    const caminho = await this.runner.which(executavel);
    if (!caminho) {
      this.add('A', `cli-${executavel}`, 'ERRO', mensagemAusente);
    } else {
      this.add('A', `cli-${executavel}`, 'OK', `${executavel} encontrado em ${caminho}`);
    }

    const versao = await this.adapter.getVersion();
    if (!versao) {
      if (ferramenta === 'opencode' && caminho) {
        this.add('A', 'cli-versao', 'AVISO', 'nao foi possivel obter a versao do OpenCode - seguindo sem essa informacao');
      } else {
        this.add('A', 'cli-versao', 'ERRO', ferramenta === 'codex' && caminho
          ? 'Não foi possível identificar a versão do Codex'
          : mensagemAusente);
      }
    } else if (abaixoDoPiso(ferramenta, versao)) {
      this.add(
        'A',
        'cli-versao',
        'AVISO',
        `${this.nomeNaMensagem(ferramenta)} ${versao} abaixo do piso suportado ${PISO_DE_VERSAO[ferramenta]} - o lote pode falhar`
      );
    } else {
      this.add('A', 'cli-versao', 'OK', `${executavel} ${versao}${caminho ? ` em ${caminho}` : ''}`);
    }

    for (const cmd of contexto.opcoes.requireCmd) {
      const alvo = await this.runner.which(cmd);
      if (!alvo) {
        this.add('A', `require-cmd:${cmd}`, 'ERRO', `comando exigido por --require-cmd nao encontrado no PATH: ${cmd}`);
      } else {
        this.add('A', `require-cmd:${cmd}`, 'OK', `${cmd} encontrado em ${alvo}`);
      }
    }
  }

  /**
   * Grupo B: o executor do lote depende do artefato `executar-task`.
   *
   * No ramo OpenCode a resolucao e delegada a CT-053: projeto, global e pacote,
   * nesta ordem. No ClaudeCode a verificacao de comandos e skills permanece
   * com a logica atual, congelada desde a task-1.
   */
  private async grupoB(
    contexto: PreflightContexto,
    mapping: ToolMapping | null
  ): Promise<void> {
    if (contexto.ferramenta === 'opencode') {
      const resolvido = await resolverTemplateDoComando(contexto.projetoDir, contexto.home);
      if (resolvido === null) {
        this.add(
          'B',
          'comando-executar-task',
          'ERRO',
          'comando executar-task nao instalado para OpenCode. Rode: specifica-br init'
        );
        return;
      }
      this.add('B', 'comando-executar-task', 'OK', `comando executar-task instalado: ${resolvido.caminho}`);
      if (detectarMarcadores(resolvido.corpo)) {
        this.add(
          'B',
          'comando-executar-task-marcadores',
          'AVISO',
          'o comando executar-task instalado usa marcadores nao expandidos na execucao em lote - serao entregues literalmente ao modelo'
        );
      }
      return;
    }

    if (!mapping) {
      this.add('B', 'comando-executar-task', 'AVISO', 'ferramenta sem mapeamento de comandos - verificacao pulada');
      return;
    }

    const candidatosComando: string[] = [];
    if (mapping.commands) {
      candidatosComando.push(path.resolve(contexto.projetoDir, mapping.commands, COMANDO_EXECUTAR_TASK));
    }
    if (mapping.global?.commands) {
      candidatosComando.push(path.join(this.caminhoGlobal(mapping.global.commands, contexto.home), COMANDO_EXECUTAR_TASK));
    }

    for (const candidato of candidatosComando) {
      if (await fs.pathExists(candidato)) {
        this.add('B', 'comando-executar-task', 'OK', `comando executar-task instalado: ${candidato}`);
        return;
      }
    }

    const candidatosSkill: string[] = [];
    if (mapping.skills) {
      candidatosSkill.push(path.resolve(contexto.projetoDir, mapping.skills, SKILL_EXECUTAR_TASK));
    }
    if (mapping.global?.skills) {
      candidatosSkill.push(path.join(this.caminhoGlobal(mapping.global.skills, contexto.home), SKILL_EXECUTAR_TASK));
    }

    for (const candidato of candidatosSkill) {
      if (await fs.pathExists(candidato)) {
        this.add('B', 'comando-executar-task', 'OK', `comando executar-task disponivel via skill: ${candidato}`);
        return;
      }
    }

    this.add(
      'B',
      'comando-executar-task',
      'ERRO',
      `comando executar-task nao instalado para ${this.nomeNaMensagem(contexto.ferramenta)}. Rode: specifica-br init`
    );
  }

  private async grupoC(contexto: PreflightContexto, ferramenta: ToolSlug): Promise<void> {
    const modo = this.adapter.modoDePermissaoEfetivo(contexto.opcoes);

    if (!modo) {
      this.add(
        'C',
        'permissao',
        'ERRO',
        'nenhuma permissao concedida - as tasks travariam nos prompts. Use --auto-approve'
      );
    } else {
      this.add('C', 'permissao', 'OK', `modo de permissao efetivo: ${modo}`);
    }

    for (const relativo of CONFIGS_POR_SLUG[ferramenta]) {
      const arquivo = path.resolve(contexto.projetoDir, relativo);
      if (!(await fs.pathExists(arquivo))) {
        continue;
      }

      const tolerante = CONFIG_TOLERANTE_A_JSONC.has(ferramenta);

      let parsed: unknown;
      try {
        const conteudo = await fs.readFile(arquivo, 'utf-8');
        parsed = tolerante ? parseJsonc(conteudo) : JSON.parse(conteudo);
      } catch {
        this.add('C', `config:${relativo}`, 'ERRO', `${arquivo} invalido - a ferramenta o ignora em silencio`);
        continue;
      }

      this.add('C', `config:${relativo}`, 'OK', `configuracao valida: ${arquivo}`);
      await this.verificarGanchos(parsed, contexto.projetoDir, relativo);
    }

    if (contexto.ferramenta === 'opencode') {
      await this.itensDoOpenCode(contexto);
    }
  }

  /**
   * Itens do grupo C exclusivos do OpenCode (RF-007, RF-017).
   *
   * Nao existe item de `deny` bloqueante: com o agente de permissao total, uma negacao
   * no `opencode.json` do usuario nao impede mais nada. O que resta e o relato de
   * transparencia sobre um bypass deliberado, sempre informativo.
   */
  private async itensDoOpenCode(contexto: PreflightContexto): Promise<void> {
    const apoio = await this.localizarArquivoDeApoio(contexto.home);
    if (!apoio) {
      this.add('C', 'arquivo-apoio', 'ERRO', 'arquivo de apoio de execucao do specifica-br ausente ou ilegivel');
    } else {
      this.add('C', 'arquivo-apoio', 'OK', `arquivo de apoio de execucao legivel: ${apoio}`);
    }

    if (process.env.OPENCODE_CONFIG) {
      this.add(
        'C',
        'opencode-config-preexistente',
        'AVISO',
        'configuracao de ambiente do OpenCode definida pelo usuario sera sobrescrita durante o lote'
      );
    }

    this.add(
      'C',
      'permissao-sobreposta',
      'INFO',
      'as regras de permissao do seu projeto serao sobrepostas durante o lote'
    );
  }

  /**
   * Localiza o arquivo de apoio de execucao deste processo (CT-035).
   *
   * O nome carrega o `RUN_ID` e o PID, e o `RUN_ID` nao chega ao preflight. O PID,
   * porem, e unico para este processo: o arquivo terminado em `-<pid>.json` dentro de
   * `~/.specifica-br/opencode/` so pode ser o desta execucao.
   *
   * @returns O caminho do arquivo legivel, ou `null` quando ausente ou ilegivel
   */
  private async localizarArquivoDeApoio(home: string): Promise<string | null> {
    const dir = path.join(home, ...DIR_APOIO_OPENCODE);
    const sufixo = `-${process.pid}.json`;

    let entradas: string[];
    try {
      entradas = await fs.readdir(dir);
    } catch {
      return null;
    }

    for (const entrada of entradas) {
      if (!entrada.startsWith('executor-') || !entrada.endsWith(sufixo)) {
        continue;
      }
      const arquivo = path.join(dir, entrada);
      if (await this.acessivel(arquivo, fs.constants.R_OK)) {
        return arquivo;
      }
    }

    return null;
  }

  /**
   * Nome da ferramenta como ela aparece nas mensagens ao usuario.
   *
   * O ClaudeCode mantem o slug: suas mensagens de preflight estao congeladas em teste
   * desde a task-1, e a introducao de uma segunda ferramenta nao pode altera-las.
   */
  private nomeNaMensagem(slug: ExecutorToolSlug): string {
    return slug === 'claudecode' ? slug : getToolDisplayName(slug);
  }

  /** Verifica que os arquivos referenciados por ganchos da configuracao existem. */
  private async verificarGanchos(config: unknown, projetoDir: string, origem: string): Promise<void> {
    const comandos: string[] = [];
    const coletar = (valor: unknown): void => {
      if (Array.isArray(valor)) {
        valor.forEach(coletar);
        return;
      }
      if (valor && typeof valor === 'object') {
        for (const [chave, filho] of Object.entries(valor as Record<string, unknown>)) {
          if (chave === 'command' && typeof filho === 'string') {
            comandos.push(filho);
          } else {
            coletar(filho);
          }
        }
      }
    };

    if (config && typeof config === 'object' && 'hooks' in (config as Record<string, unknown>)) {
      coletar((config as Record<string, unknown>).hooks);
    }

    for (const comando of comandos) {
      const primeiro = comando.split(/\s+/)[0] ?? '';
      if (!primeiro.includes('/') && !primeiro.includes(path.sep)) {
        continue;
      }
      const alvo = path.resolve(projetoDir, primeiro);
      if (!(await fs.pathExists(alvo))) {
        this.add('C', `gancho:${origem}`, 'AVISO', `gancho referenciado nao encontrado: ${path.basename(primeiro)}`);
      }
    }
  }

  private async grupoD(contexto: PreflightContexto): Promise<void> {
    const registrosOk = await this.diretorioGravavel(contexto.logsDir);
    if (!registrosOk) {
      this.add(
        'D',
        'registros',
        'ERRO',
        `sem permissao de escrita em ~/.specifica-br/logs/${path.basename(contexto.logsDir)}/`
      );
    } else {
      this.add('D', 'registros', 'OK', `diretorio de registros gravavel: ${contexto.logsDir}`);
    }

    for (const caminho of contexto.tasksSelecionadas) {
      const arquivo = path.basename(caminho);
      if (!(await this.acessivel(caminho, fs.constants.R_OK))) {
        this.add('D', `task:${arquivo}`, 'ERRO', `arquivo de task selecionada nao e legivel: ${arquivo}`);
        continue;
      }
      if (!(await this.acessivel(caminho, fs.constants.W_OK))) {
        this.add(
          'D',
          `task:${arquivo}`,
          'AVISO',
          `arquivo de task legivel mas nao gravavel: ${arquivo} - a task nao conseguiria se certificar`
        );
        continue;
      }
      this.add('D', `task:${arquivo}`, 'OK', `task legivel e gravavel: ${arquivo}`);
    }

    const tasksMd = await this.taskDiscovery.isTasksMdWritable(contexto.featureDir);
    if (!tasksMd.existe) {
      this.add('D', 'tasks-md', 'AVISO', 'tasks.md ausente - o comando manda atualiza-lo');
    } else if (!tasksMd.gravavel) {
      this.add('D', 'tasks-md', 'AVISO', 'tasks.md presente mas nao gravavel - o comando nao conseguiria atualiza-lo');
    } else {
      this.add('D', 'tasks-md', 'OK', 'tasks.md presente e gravavel');
    }

    const artefatos: Array<[string, string]> = [
      ['prd.md', path.join(contexto.featureDir, 'prd.md')],
      ['techspec.md', path.join(contexto.featureDir, 'techspec.md')],
      ['architecture.md', path.join(contexto.projetoDir, 'specs', 'core', 'architecture.md')],
    ];

    for (const [nome, caminho] of artefatos) {
      if (await this.acessivel(caminho, fs.constants.R_OK)) {
        this.add('D', `contexto:${nome}`, 'OK', `artefato de contexto legivel: ${nome}`);
      } else {
        this.add(
          'D',
          `contexto:${nome}`,
          'AVISO',
          `artefato de contexto ausente ou ilegivel: ${nome} - o Contexto de Execucao degrada sem ele`
        );
      }
    }
  }

  private async grupoE(
    contexto: PreflightContexto,
    mapping: ToolMapping | null
  ): Promise<void> {
    const capacidades = await this.extrairCapacidades(contexto.tasksSelecionadas);
    const skills = capacidades.filter((c) => c.tipo === 'SKILL');
    const mcps = capacidades.filter((c) => c.tipo === 'MCP');

    const dirsSkills = this.diretoriosDeSkills(mapping, contexto);

    for (const skill of skills) {
      const encontrada = await this.localizarSkill(skill.nome, dirsSkills);
      if (encontrada) {
        this.add('E', `skill:${skill.nome}`, 'OK', `skill:${skill.nome} encontrada em ${encontrada}`);
      } else {
        this.add(
          'E',
          `skill:${skill.nome}`,
          'AVISO',
          `skill:${skill.nome} declarada e nao encontrada - a task prosseguira sem ela`
        );
      }
    }

    if (mcps.length === 0) {
      return;
    }

    if (!contexto.opcoes.mcpCheck) {
      this.add('E', 'mcp-check', 'OK', 'verificacao de MCPs desligada por --no-mcp-check');
      return;
    }

    const nomes = [...new Set(mcps.map((m) => m.nome))];
    const resultados = await this.adapter.listMcps(nomes, contexto.opcoes.mcpTimeout);
    const porNome = new Map(resultados.map((r) => [r.nome, r]));

    for (const nome of nomes) {
      const resultado: McpCheckResult | undefined = porNome.get(nome);
      const severidade = resultado?.severidade ?? 'AVISO';
      if (severidade === 'OK') {
        this.add('E', `mcp:${nome}`, 'OK', `mcp:${nome} conectado`);
        continue;
      }
      if (contexto.ferramenta === 'opencode') {
        const estado = resultado?.estado ?? 'desconhecido';
        if (estado === 'falhou') {
          this.add(
            'E',
            `mcp:${nome}`,
            'AVISO',
            `mcp:${nome} declarado e nao conectado - a task prosseguira sem ele`
          );
        } else {
          this.add(
            'E',
            `mcp:${nome}`,
            'AVISO',
            `nao foi possivel confirmar o estado de mcp:${nome} no OpenCode`
          );
        }
        continue;
      }
      this.add(
        'E',
        `mcp:${nome}`,
        'AVISO',
        `mcp:${nome} declarado e nao verificavel ou nao conectado - a task prosseguira sem ele`
      );
    }
  }

  private async grupoF(contexto: PreflightContexto): Promise<void> {
    const base = path.join(contexto.home, '.specifica-br');
    const logsBase = path.join(base, 'logs');

    const alvo = path.resolve(contexto.logsDir);
    const raiz = path.resolve(logsBase);
    const descendente = alvo === raiz || alvo.startsWith(raiz + path.sep);

    if (!descendente) {
      this.add(
        'F',
        'logs-descendente',
        'ERRO',
        `diretorio de registros fora de ~/.specifica-br/logs/: ${contexto.logsDir}`
      );
    } else {
      this.add('F', 'logs-descendente', 'OK', 'diretorio de registros dentro de ~/.specifica-br/logs/');
    }

    if (!(await this.diretorioGravavel(base))) {
      this.add('F', 'base-gravavel', 'ERRO', 'sem permissao de escrita em ~/.specifica-br/');
    } else {
      this.add('F', 'base-gravavel', 'OK', '~/.specifica-br/ gravavel');
    }
  }

  private diretoriosDeSkills(mapping: ToolMapping | null, contexto: PreflightContexto): string[] {
    if (!mapping) {
      return [];
    }
    const dirs: string[] = [];
    if (mapping.skills) {
      dirs.push(path.resolve(contexto.projetoDir, mapping.skills));
    }
    if (mapping.global?.skills) {
      dirs.push(this.caminhoGlobal(mapping.global.skills, contexto.home));
    }
    return dirs;
  }

  private async localizarSkill(nome: string, dirs: string[]): Promise<string | null> {
    for (const dir of dirs) {
      const comoDir = path.join(dir, nome);
      const comoArquivo = path.join(dir, `${nome}.md`);
      if (await fs.pathExists(comoDir)) {
        return comoDir;
      }
      if (await fs.pathExists(comoArquivo)) {
        return comoArquivo;
      }
    }
    return null;
  }

  private async extrairCapacidades(tasks: string[]): Promise<DeclaredCapability[]> {
    const capacidades: DeclaredCapability[] = [];
    for (const caminho of tasks) {
      let conteudo: string;
      try {
        conteudo = await fs.readFile(caminho, 'utf-8');
      } catch {
        continue;
      }
      capacidades.push(...this.parseSecao9(conteudo, path.basename(caminho)));
    }
    return capacidades;
  }

  /**
   * Extrai as capacidades declaradas na secao 9 conforme CT-014: dentro do bloco
   * iniciado por `## 9.`, cada item `- [ ] **<nome>**` seguido, ate o proximo item,
   * de uma linha `*Tipo:* SKILL` ou `*Tipo:* MCP`. Item sem tipo reconhecivel e
   * ignorado.
   */
  private parseSecao9(conteudo: string, arquivo: string): DeclaredCapability[] {
    const inicio = HEADER_SECAO_9.exec(conteudo);
    if (!inicio) {
      return [];
    }

    const linhas = conteudo.slice(inicio.index).split(/\r?\n/);
    const capacidades: DeclaredCapability[] = [];

    for (let i = 1; i < linhas.length; i += 1) {
      if (/^##\s+(?!9\b)/.test(linhas[i]) || /^#\s/.test(linhas[i])) {
        break;
      }

      const item = ITEM_SECAO_9.exec(linhas[i]);
      if (!item) {
        continue;
      }

      const nome = item[1].trim();
      let tipo: 'SKILL' | 'MCP' | null = null;

      for (let j = i + 1; j < linhas.length; j += 1) {
        if (ITEM_SECAO_9.test(linhas[j]) || /^##\s+/.test(linhas[j])) {
          break;
        }
        const t = TIPO_SECAO_9.exec(linhas[j]);
        if (t) {
          tipo = t[1].toUpperCase() as 'SKILL' | 'MCP';
          break;
        }
      }

      if (nome && tipo) {
        capacidades.push({ nome, tipo, taskArquivo: arquivo });
      }
    }

    return capacidades;
  }

  private caminhoGlobal(entry: GlobalPath, home: string): string {
    const base =
      entry.base === 'config'
        ? process.platform === 'win32'
          ? process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming')
          : process.env.XDG_CONFIG_HOME ?? path.join(home, '.config')
        : home;
    return path.join(base, entry.path);
  }

  private async acessivel(caminho: string, modo: number): Promise<boolean> {
    try {
      await fs.access(caminho, modo);
      return true;
    } catch {
      return false;
    }
  }

  private async diretorioGravavel(dir: string): Promise<boolean> {
    try {
      await fs.ensureDir(dir);
      await fs.access(dir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Verdadeiro quando a versao capturada e reconhecivel por `semver` e esta abaixo do
 * piso declarado para a ferramenta (CT-034). Fonte unica do predicado, consumida pelo
 * preflight e pelo campo `cli_version_abaixo_do_piso` do evento `run_start`.
 */
export function abaixoDoPiso(slug: ExecutorToolSlug, versao: string): boolean {
  const piso = PISO_DE_VERSAO[slug];
  if (!piso) {
    return false;
  }
  const limpa = semver.valid(versao.trim());
  return limpa !== null && semver.lt(limpa, piso);
}

function mensagemDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}
