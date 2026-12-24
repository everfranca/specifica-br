import fs from 'fs-extra';
import path from 'node:path';
import { parseJsonc } from './jsonc.js';
import { TaskDiscoveryService } from './task-discovery.js';
import {
  getAdapter,
  isContratoValidado,
  normalizeToolSlug,
} from './tool-adapters/tool-registry.js';
import { TOOL_SLUGS } from '../types/config.js';
import type {
  FlagsRoteamento,
  GrupoDeclarado,
  NivelPadrao,
  PlanoPorTask,
  PlanoResolvido,
  RoteamentoArquivo,
  Sobreposicao,
  TaskDeclarada,
} from '../types/roteamento.js';
import type { EffortLevel, ExecutorToolSlug } from '../types/executar-tasks.js';

const NOME_DO_ARQUIVO = 'roteamento-tasks.json';
const CAMPOS_RAIZ = ['padrao', 'grupos', 'tasks'];
const CAMPOS_PADRAO = ['tool', 'model', 'effort', 'tasks'];
const CAMPOS_GRUPO = ['nome', 'tasks', 'tool', 'model', 'effort'];
const CAMPOS_TASK = ['numero', 'tool', 'model', 'effort'];
const MENSAGEM_CODEX =
  'codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex';
const MENSAGEM_MODELO =
  '--model é obrigatória. Informe o modelo que a ferramenta deve usar no lote. Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';
const MENSAGEM_ESFORCO =
  '--effort é obrigatória. Informe o nível de esforço ou a variante do provedor (ex.: low, medium, high, xhigh, max, default). Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';

interface BrutoNivel {
  tool?: unknown;
  model?: unknown;
  effort?: unknown;
  tasks?: unknown;
}

interface BrutoGrupo extends BrutoNivel {
  nome?: unknown;
}

interface BrutoTask {
  numero?: unknown;
  tool?: unknown;
  model?: unknown;
  effort?: unknown;
}

interface GrupoComSelecao {
  grupo: GrupoDeclarado;
  selecao: number[];
}

function objetoSimples(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function verificarWhitelist(
  objeto: Record<string, unknown>,
  permitidos: string[],
  nivel: string
): void {
  for (const campo of Object.keys(objeto)) {
    if (!permitidos.includes(campo)) {
      throw new Error(
        `campo '${campo}' invalido em ${nivel}: campo fora da lista nominal`
      );
    }
  }
}

function verificarObjeto(
  valor: unknown,
  campo: string,
  nivel: string
): Record<string, unknown> {
  if (!objetoSimples(valor)) {
    throw new Error(
      `campo '${campo}' invalido em ${nivel}: tipo invalido - esperado objeto`
    );
  }
  return valor;
}

function verificarArray(
  valor: unknown,
  campo: string,
  nivel: string
): unknown[] {
  if (!Array.isArray(valor)) {
    throw new Error(
      `campo '${campo}' invalido em ${nivel}: tipo invalido - esperado array`
    );
  }
  return valor;
}

function verificarTexto(
  objeto: Record<string, unknown>,
  campo: string,
  nivel: string
): void {
  if (objeto[campo] !== undefined && typeof objeto[campo] !== 'string') {
    throw new Error(
      `campo '${campo}' invalido em ${nivel}: tipo invalido - esperado string`
    );
  }
}

function verificarVazio(
  objeto: Record<string, unknown>,
  campo: string,
  nivel: string
): void {
  const valor = objeto[campo];
  if (typeof valor === 'string' && valor.trim() === '') {
    throw new Error(
      `campo '${campo}' invalido em ${nivel}: valor vazio`
    );
  }
}

function verificarObrigatorio(
  objeto: Record<string, unknown>,
  campo: string,
  nivel: string
): void {
  if (objeto[campo] === undefined) {
    throw new Error(
      `campo '${campo}' invalido em ${nivel}: obrigatorio`
    );
  }
}

function verificarHash(
  objeto: Record<string, unknown>,
  nivel: string
): void {
  const effort = objeto.effort;
  if (typeof effort === 'string' && effort.includes('#')) {
    throw new Error(
      `campo 'effort' invalido em ${nivel}: valor nao pode conter '#'`
    );
  }
}

function normalizarFerramenta(valor: string): ExecutorToolSlug {
  const texto = valor.trim();
  if (texto.toLowerCase() === 'codex') {
    return 'codex';
  }
  const slug = normalizeToolSlug(texto);
  if (!slug) {
    throw new Error(
      `ferramenta ${valor} invalida. Use um de: ${[...TOOL_SLUGS, 'codex'].join(', ')}`
    );
  }
  return slug;
}

function normalizarFerramentaFlag(valor: unknown): ExecutorToolSlug | undefined {
  if (typeof valor !== 'string' || valor.trim() === '') {
    return undefined;
  }
  return normalizarFerramenta(valor);
}

function textoPresente(valor: unknown): string | undefined {
  if (typeof valor !== 'string' || valor.trim() === '') {
    return undefined;
  }
  return valor;
}

function selecaoPresente(valor: unknown): string | undefined {
  if (typeof valor !== 'string' || valor.trim() === '') {
    return undefined;
  }
  return valor.trim();
}

function normalizarNivelPadrao(bruto: BrutoNivel): NivelPadrao {
  const nivel: NivelPadrao = {};
  if (typeof bruto.tool === 'string') {
    nivel.tool = normalizarFerramenta(bruto.tool);
  }
  if (typeof bruto.model === 'string') {
    nivel.model = bruto.model;
  }
  if (typeof bruto.effort === 'string') {
    nivel.effort = bruto.effort as EffortLevel;
  }
  if (typeof bruto.tasks === 'string') {
    nivel.tasks = bruto.tasks;
  }
  return nivel;
}

function normalizarGrupo(bruto: BrutoGrupo): GrupoDeclarado {
  const grupo: GrupoDeclarado = {
    nome: typeof bruto.nome === 'string' ? bruto.nome : '',
    tasks: typeof bruto.tasks === 'string' ? bruto.tasks : '',
  };
  if (typeof bruto.tool === 'string') {
    grupo.tool = normalizarFerramenta(bruto.tool);
  }
  if (typeof bruto.model === 'string') {
    grupo.model = bruto.model;
  }
  if (typeof bruto.effort === 'string') {
    grupo.effort = bruto.effort as EffortLevel;
  }
  return grupo;
}

function normalizarTask(bruto: BrutoTask): TaskDeclarada {
  const task: TaskDeclarada = {
    numero: typeof bruto.numero === 'number' ? bruto.numero : 0,
  };
  if (typeof bruto.tool === 'string') {
    task.tool = normalizarFerramenta(bruto.tool);
  }
  if (typeof bruto.model === 'string') {
    task.model = bruto.model;
  }
  if (typeof bruto.effort === 'string') {
    task.effort = bruto.effort as EffortLevel;
  }
  return task;
}

function verificarCodex(
  padraoTool: ExecutorToolSlug | undefined,
  grupoTools: (ExecutorToolSlug | undefined)[],
  taskTools: (ExecutorToolSlug | undefined)[],
  flagTool: ExecutorToolSlug | undefined
): void {
  const algumaFerramentaEmGrupoOuTask =
    grupoTools.some((tool) => tool !== undefined) ||
    taskTools.some((tool) => tool !== undefined);
  const codexEmGrupoOuTask =
    grupoTools.includes('codex') || taskTools.includes('codex');
  const codexNoLote = padraoTool === 'codex' || flagTool === 'codex';

  if (codexEmGrupoOuTask || (codexNoLote && algumaFerramentaEmGrupoOuTask)) {
    throw new Error(MENSAGEM_CODEX);
  }
}

function verificarCobertura(
  padrao: NivelPadrao,
  grupos: GrupoComSelecao[],
  tasks: TaskDeclarada[],
  flags: FlagsRoteamento,
  lote: number[]
): void {
  const flagModel = textoPresente(flags.model);
  const flagEffort = textoPresente(flags.effort);
  const ordenado = [...new Set(lote)].sort((a, b) => a - b);

  for (const numero of ordenado) {
    const task = tasks.find((item) => item.numero === numero);
    const grupo = grupos.find((item) => item.selecao.includes(numero))?.grupo;
    const model = flagModel ?? task?.model ?? grupo?.model ?? padrao.model;

    if (model === undefined || model.trim() === '') {
      throw new Error(MENSAGEM_MODELO);
    }

    const effort = flagEffort ?? task?.effort ?? grupo?.effort ?? padrao.effort;

    if (effort === undefined || String(effort).trim() === '') {
      throw new Error(MENSAGEM_ESFORCO);
    }
  }
}

function faixaExibida(numerosExistentes: number[]): string {
  if (numerosExistentes.length === 0) {
    return 'nenhuma';
  }
  return `${Math.min(...numerosExistentes)}-${Math.max(...numerosExistentes)}`;
}

function somenteComentarios(texto: string): boolean {
  let indice = 0;

  while (indice < texto.length) {
    const atual = texto[indice];

    if (/\s/.test(atual)) {
      indice += 1;
      continue;
    }

    if (atual === '/' && texto[indice + 1] === '/') {
      const fim = texto.indexOf('\n', indice + 2);
      indice = fim === -1 ? texto.length : fim + 1;
      continue;
    }

    if (atual === '/' && texto[indice + 1] === '*') {
      const fim = texto.indexOf('*/', indice + 2);
      if (fim === -1) {
        return false;
      }
      indice = fim + 2;
      continue;
    }

    return false;
  }

  return true;
}

function declaracaoAtiva(valor: unknown): boolean {
  if (!objetoSimples(valor)) {
    return true;
  }

  for (const chave of Object.keys(valor)) {
    const item = valor[chave];

    if (chave === 'padrao') {
      if (objetoSimples(item) && Object.keys(item).length === 0) {
        continue;
      }
      return true;
    }

    if (chave === 'grupos' || chave === 'tasks') {
      if (Array.isArray(item) && item.length === 0) {
        continue;
      }
      return true;
    }

    return true;
  }

  return false;
}

export class RoteamentoService {
  private readonly descoberta = new TaskDiscoveryService();
  private arquivoLido: string | null = null;
  private textoEmCache: { caminho: string; mtimeMs: number; texto: string } | null =
    null;

  private caminho(featureDir: string): string {
    return path.join(featureDir, NOME_DO_ARQUIVO);
  }

  /**
   * Leitura única por arquivo: `existe` e `ler` compartilham o mesmo texto
   * quando o caminho e o mtime nao mudaram, o que elimina a segunda leitura e
   * a janela de divergencia entre a deteccao de atividade e o consumo.
   */
  private async lerTexto(caminho: string, mtimeMs: number): Promise<string> {
    if (
      this.textoEmCache !== null &&
      this.textoEmCache.caminho === caminho &&
      this.textoEmCache.mtimeMs === mtimeMs
    ) {
      return this.textoEmCache.texto;
    }
    const texto = await fs.readFile(caminho, 'utf-8');
    this.textoEmCache = { caminho, mtimeMs, texto };
    return texto;
  }

  public async existe(featureDir: string): Promise<boolean> {
    const caminho = this.caminho(featureDir);
    let info: fs.Stats;

    try {
      info = await fs.stat(caminho);
    } catch (erro) {
      const codigo = (erro as NodeJS.ErrnoException).code;
      if (codigo === 'ENOENT' || codigo === 'ENOTDIR') {
        return false;
      }
      throw erro;
    }

    if (!info.isFile()) {
      return false;
    }

    const texto = await this.lerTexto(caminho, info.mtimeMs);

    if (somenteComentarios(texto)) {
      return false;
    }

    try {
      return declaracaoAtiva(parseJsonc(texto));
    } catch (erro) {
      if (erro instanceof SyntaxError) {
        return true;
      }
      throw erro;
    }
  }

  public async ler(featureDir: string): Promise<RoteamentoArquivo> {
    const caminho = this.caminho(featureDir);
    const info = await fs.stat(caminho);
    const texto = await this.lerTexto(caminho, info.mtimeMs);
    let valor: unknown;

    try {
      valor = parseJsonc(texto);
    } catch (erro) {
      if (erro instanceof SyntaxError) {
        if (somenteComentarios(texto)) {
          this.arquivoLido = null;
          return {};
        }
        throw new Error(
          `erro de sintaxe em roteamento-tasks.json: ${erro.message}`
        );
      }
      throw erro;
    }

    if (!declaracaoAtiva(valor)) {
      this.arquivoLido = null;
      return {};
    }

    this.arquivoLido = caminho;
    return valor as RoteamentoArquivo;
  }

  public validar(
    declaracao: unknown,
    numerosExistentes: number[],
    flags?: FlagsRoteamento,
    lote?: number[]
  ): void {
    if (!objetoSimples(declaracao)) {
      throw new Error(
        "campo 'arquivo' invalido em arquivo: tipo invalido - esperado objeto"
      );
    }

    verificarWhitelist(declaracao, CAMPOS_RAIZ, 'arquivo');

    let padrao: Record<string, unknown> = {};
    if (declaracao.padrao !== undefined) {
      padrao = verificarObjeto(declaracao.padrao, 'padrao', 'arquivo');
      verificarWhitelist(padrao, CAMPOS_PADRAO, 'padrao');
    }

    const gruposBrutos: unknown[] =
      declaracao.grupos === undefined
        ? []
        : verificarArray(declaracao.grupos, 'grupos', 'arquivo');
    const tasksBrutos: unknown[] =
      declaracao.tasks === undefined
        ? []
        : verificarArray(declaracao.tasks, 'tasks', 'arquivo');

    const grupos = gruposBrutos.map((item) =>
      verificarObjeto(item, 'grupo', 'grupos')
    );
    const tasks = tasksBrutos.map((item) =>
      verificarObjeto(item, 'task', 'tasks')
    );

    for (const grupo of grupos) {
      verificarWhitelist(grupo, CAMPOS_GRUPO, 'grupos');
    }
    for (const task of tasks) {
      verificarWhitelist(task, CAMPOS_TASK, 'tasks');
    }

    for (const campo of CAMPOS_PADRAO) {
      verificarTexto(padrao, campo, 'padrao');
    }
    for (const grupo of grupos) {
      for (const campo of CAMPOS_GRUPO) {
        verificarTexto(grupo, campo, 'grupos');
      }
    }
    for (const task of tasks) {
      if (
        task.numero !== undefined &&
        (typeof task.numero !== 'number' || !Number.isInteger(task.numero))
      ) {
        throw new Error(
          "campo 'numero' invalido em tasks: tipo invalido - esperado numero inteiro"
        );
      }
      for (const campo of ['tool', 'model', 'effort']) {
        verificarTexto(task, campo, 'tasks');
      }
    }

    for (const campo of CAMPOS_PADRAO) {
      verificarVazio(padrao, campo, 'padrao');
    }
    for (const grupo of grupos) {
      for (const campo of CAMPOS_GRUPO) {
        verificarVazio(grupo, campo, 'grupos');
      }
    }
    for (const task of tasks) {
      for (const campo of ['tool', 'model', 'effort']) {
        verificarVazio(task, campo, 'tasks');
      }
    }

    for (const grupo of grupos) {
      verificarObrigatorio(grupo, 'nome', 'grupos');
      verificarObrigatorio(grupo, 'tasks', 'grupos');
    }
    for (const task of tasks) {
      verificarObrigatorio(task, 'numero', 'tasks');
    }

    verificarHash(padrao, 'padrao');
    for (const grupo of grupos) {
      verificarHash(grupo, 'grupos');
    }
    for (const task of tasks) {
      verificarHash(task, 'tasks');
    }

    const nomes = new Set<string>();
    for (const grupo of grupos) {
      const nome = grupo.nome as string;
      if (nomes.has(nome)) {
        throw new Error(
          `campo 'nome' invalido em grupos: nome duplicado '${nome}'`
        );
      }
      nomes.add(nome);
    }

    const numeros = new Set<number>();
    for (const task of tasks) {
      const numero = task.numero as number;
      if (numeros.has(numero)) {
        throw new Error(
          `campo 'numero' invalido em tasks: task ${numero} declarada duas vezes`
        );
      }
      numeros.add(numero);
    }

    if (typeof padrao.tasks === 'string') {
      this.descoberta.expandSelection(padrao.tasks, numerosExistentes);
    }

    const selecoesGrupos = grupos.map((grupo) =>
      this.descoberta.expandSelection(grupo.tasks as string, numerosExistentes)
    );

    const existentes = new Set(numerosExistentes);
    for (const task of tasks) {
      const numero = task.numero as number;
      if (!existentes.has(numero)) {
        throw new Error(
          `task ${numero} nao existe nesta feature (disponiveis: ${faixaExibida(numerosExistentes)})`
        );
      }
    }

    const padraoTool =
      padrao.tool === undefined
        ? undefined
        : normalizarFerramenta(padrao.tool as string);
    const grupoTools = grupos.map((grupo) =>
      grupo.tool === undefined
        ? undefined
        : normalizarFerramenta(grupo.tool as string)
    );
    const taskTools = tasks.map((task) =>
      task.tool === undefined
        ? undefined
        : normalizarFerramenta(task.tool as string)
    );
    const ferramentas = [padraoTool, ...grupoTools, ...taskTools].filter(
      (ferramenta): ferramenta is ExecutorToolSlug => ferramenta !== undefined
    );

    for (const ferramenta of ferramentas) {
      if (ferramenta !== 'codex' && !isContratoValidado(ferramenta)) {
        getAdapter(ferramenta);
      }
    }

    const donoPorTask = new Map<number, string>();
    for (let indice = 0; indice < grupos.length; indice += 1) {
      const nome = grupos[indice].nome as string;
      for (const numero of selecoesGrupos[indice]) {
        const anterior = donoPorTask.get(numero);
        if (anterior !== undefined && anterior !== nome) {
          throw new Error(
            `task ${numero} declarada nos grupos '${anterior}' e '${nome}'`
          );
        }
        donoPorTask.set(numero, nome);
      }
    }

    const flagTool = normalizarFerramentaFlag(flags?.tool);
    verificarCodex(padraoTool, grupoTools, taskTools, flagTool);

    if (flags !== undefined) {
      const loteFinal =
        lote ?? this.calcularLote(padrao, flags, numerosExistentes);
      const padraoNormalizado = normalizarNivelPadrao(padrao);
      const gruposNormalizados = grupos.map((grupo, indice) => ({
        grupo: normalizarGrupo(grupo),
        selecao: selecoesGrupos[indice],
      }));
      const tasksNormalizadas = tasks.map((task) => normalizarTask(task));
      verificarCobertura(
        padraoNormalizado,
        gruposNormalizados,
        tasksNormalizadas,
        flags,
        loteFinal
      );
    }
  }

  /**
   * Resolve o plano campo a campo para o lote informado. As selecoes dos grupos
   * sao expandidas pelo MESMO contrato do `--tasks` (`expandSelection`), sob as
   * regras estritas de `validar`: recusa nominal de trecho invalido, intervalo
   * invertido e task inexistente — nunca a expansao silenciosa.
   */
  public resolver(
    declaracao: RoteamentoArquivo,
    flags: FlagsRoteamento,
    lote: number[],
    numerosExistentes: number[]
  ): PlanoResolvido {
    const raiz: RoteamentoArquivo = objetoSimples(declaracao)
      ? declaracao
      : {};
    const padrao = objetoSimples(raiz.padrao)
      ? normalizarNivelPadrao(raiz.padrao)
      : {};
    const gruposBrutos = Array.isArray(raiz.grupos) ? raiz.grupos : [];
    const tasksBrutos = Array.isArray(raiz.tasks) ? raiz.tasks : [];
    const grupos = gruposBrutos.map((grupo) => normalizarGrupo(grupo));
    const tasksIndividuais = tasksBrutos.map((task) => normalizarTask(task));
    const selecoesGrupos = grupos.map((grupo) =>
      this.descoberta.expandSelection(grupo.tasks, numerosExistentes)
    );
    const gruposComSelecao: GrupoComSelecao[] = grupos.map((grupo, indice) => ({
      grupo,
      selecao: selecoesGrupos[indice],
    }));
    const flagTool = normalizarFerramentaFlag(flags.tool);

    verificarCodex(
      padrao.tool,
      grupos.map((grupo) => grupo.tool),
      tasksIndividuais.map((task) => task.tool),
      flagTool
    );

    const loteOrdenado = [...new Set(lote)].sort((a, b) => a - b);
    verificarCobertura(
      padrao,
      gruposComSelecao,
      tasksIndividuais,
      flags,
      loteOrdenado
    );

    const flagModel = textoPresente(flags.model);
    const flagEffort = textoPresente(flags.effort);
    const porTask = new Map<number, PlanoPorTask>();
    const ferramentasDistintas: ExecutorToolSlug[] = [];

    for (const numero of loteOrdenado) {
      const task = tasksIndividuais.find((item) => item.numero === numero);
      const grupo = gruposComSelecao.find((item) =>
        item.selecao.includes(numero)
      )?.grupo;
      const tool = flagTool ?? task?.tool ?? grupo?.tool ?? padrao.tool;
      const model = flagModel ?? task?.model ?? grupo?.model ?? padrao.model;
      const effort = flagEffort ?? task?.effort ?? grupo?.effort ?? padrao.effort;

      if (tool === undefined) {
        throw new Error(
          'ferramenta obrigatoria: informe --tool ou declare tool no roteamento'
        );
      }
      if (model === undefined) {
        throw new Error(MENSAGEM_MODELO);
      }
      if (effort === undefined) {
        throw new Error(MENSAGEM_ESFORCO);
      }

      porTask.set(numero, { tool, model, effort: effort as EffortLevel });

      if (!ferramentasDistintas.includes(tool)) {
        ferramentasDistintas.push(tool);
      }
    }

    const selecaoFlag = selecaoPresente(flags.tasks);
    const selecaoFinal = selecaoFlag ?? padrao.tasks ?? 'todas';
    const sobreposicoes: Sobreposicao[] = [];

    if (flagTool !== undefined) {
      sobreposicoes.push('tool');
    }
    if (flagModel !== undefined) {
      sobreposicoes.push('model');
    }
    if (flagEffort !== undefined) {
      sobreposicoes.push('effort');
    }
    if (selecaoFlag !== undefined) {
      sobreposicoes.push('tasks');
    }

    return {
      arquivo: declaracaoAtiva(raiz) ? this.arquivoLido : null,
      padrao,
      grupos,
      tasksIndividuais,
      porTask,
      ferramentasDistintas,
      selecaoFinal,
      sobreposicoes,
    };
  }

  private calcularLote(
    padrao: Record<string, unknown>,
    flags: FlagsRoteamento,
    numerosExistentes: number[]
  ): number[] {
    const selecaoFlag = selecaoPresente(flags.tasks);
    if (selecaoFlag !== undefined) {
      return this.descoberta.expandSelection(selecaoFlag, numerosExistentes);
    }
    if (typeof padrao.tasks === 'string') {
      return this.descoberta.expandSelection(padrao.tasks, numerosExistentes);
    }
    return [...new Set(numerosExistentes)].sort((a, b) => a - b);
  }
}
