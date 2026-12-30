import { readFile, mkdtemp, mkdir, writeFile, utimes, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(process.argv[2] ?? '.');
const nomes = ['gerar-prd', 'gerar-techspec', 'planejar-tasks', 'gerar-tasks', 'certificar-tasks', 'executar-task'];
const recursos = {
  'gerar-prd': ['SKILL.md', 'assets/prd-template.md'],
  'gerar-techspec': ['SKILL.md', 'assets/techspec-template.md', 'references/descoberta-skills-mcps.md', 'references/gate-qualidade.md', 'references/varredura-fronteiras.md'],
  'planejar-tasks': ['SKILL.md', 'assets/plano-tasks-template.md', 'references/cruzamento-core.md', 'references/consistencia-core.md'],
  'certificar-tasks': ['SKILL.md'],
  'gerar-tasks': ['SKILL.md', 'assets/task-template.md', 'assets/tasks-template.md', 'references/cruzamento-core.md', 'references/descoberta-skills-mcps.md'],
  'executar-task': ['SKILL.md'],
};
const estaticos = {};
for (const nome of nomes) {
  const textos = await Promise.all(recursos[nome].map(recurso => readFile(path.join(raiz, 'src/assets/boilerplate/skills', nome, recurso), 'utf8')));
  estaticos[nome] = textos.reduce((soma, texto) => soma + [...texto].length, 0) / 4;
}
const carregar = nome => import(pathToFileURL(path.join(raiz, 'dist/utils', nome + '.js')));
const { ContextPackService } = await carregar('context-pack-service');
const { AccountingService } = await carregar('accounting');
const { OpenCodeAdapter } = await carregar('tool-adapters/opencode-adapter');
const { ClaudeCodeAdapter } = await carregar('tool-adapters/claude-code-adapter');
const { CodexAdapter } = await carregar('tool-adapters/codex-adapter');
const opcoes = {
  model: 'fixture-v1', effort: 'low', cacheTuning: false, contextPack: true,
  packMaxTokens: 8000, packTimeoutSegundos: 0, allow: [], permissionMode: '',
};
const raizSintetica = await mkdtemp(path.join(tmpdir(), 'sdd-medicao-'));
const tarefa = '# RF-001'.padEnd(6000);
const pacote = '# Contexto\nRF-001: aceitar dados válidos.'.padEnd(8000);
const fontes = ['# PRD\nRF-001: aceitar dados válidos.'.padEnd(4000), '# Tech Spec\nCT-001'.padEnd(8000)];
const t4 = texto => [...texto].length / 4;
const cenariosEstimados = {};
const construcoesSinteticas = {};

async function medirPrompts(featureDir, numero, conteudo) {
  const taskPath = path.join(featureDir, 'task-' + numero + '.md');
  await writeFile(taskPath, tarefa);
  const contextoExecucaoPath = conteudo ? path.join(featureDir, 'contexto-execucao.md') : null;
  const entrada = { taskPath, opcoes, extraDirs: [], contextoExecucaoPath, contextoExecucaoConteudo: null };
  const open = new OpenCodeAdapter();
  const claude = new ClaudeCodeAdapter();
  await Promise.all([open.preparar(), claude.preparar()]);
  const prompt = open.buildTaskArgs({
    ...entrada, opcoes: { ...opcoes, contextInjection: 'prompt' }, contextoExecucaoConteudo: conteudo,
  }).at(-1);
  const instrucoes = open.buildTaskArgs({
    ...entrada, opcoes: { ...opcoes, contextInjection: 'instructions' },
  }).at(-1);
  const args = claude.buildTaskArgs(entrada);
  const codex = new CodexAdapter({ run: async () => ({ exitCode: 0, stdout: 'true' }) });
  let volumeCodex;
  codex.executarDialogo = async (_opcoes, _cwd, texto, _stderr, _signal, config) => {
    volumeCodex = t4(texto) + t4(config.developerInstructions ?? '');
    return { isError: false };
  };
  await codex.runTask(entrada, raizSintetica);
  if (volumeCodex === undefined) {
    throw new Error('Não foi possível capturar o prompt do Codex');
  }
  return {
    opencodePrompt: t4(prompt),
    opencodeInstructions: t4(instrucoes) + t4(conteudo ?? ''),
    claudecode: t4(args[1]) + (args.includes('--append-system-prompt-file') ? t4(conteudo) : 0),
    codex: volumeCodex,
  };
}

try {
  for (const cenario of ['normal', 'ausente', 'sem_contexto', 'incompleto', 'falha', 'toque', 'desatualizado', 'retomada', 'retomada_alterada']) {
    const featureDir = path.join(raizSintetica, 'feature');
    await mkdir(featureDir);
    const prd = path.join(featureDir, 'prd.md');
    await writeFile(prd, fontes[0]);
    await writeFile(path.join(featureDir, 'techspec.md'), fontes[1]);
    const accounting = new AccountingService();
    let chamadas = 0;
    let construcao = 0;
    const conteudo = cenario === 'incompleto' ? '# Lacunas\nRF-001' : pacote;
    const adapter = {
      slug: 'simulador-local',
      capacidades: { relatoDeModeloEfetivo: false },
      detectRateLimit: () => false,
      runPack: async prompt => {
        chamadas++;
        const falha = cenario === 'falha';
        construcao += t4(prompt) + t4(fontes.join('')) + (falha ? 0 : t4(conteudo));
        if (!falha) {
          await writeFile(path.join(featureDir, 'contexto-execucao.md'), conteudo);
        }
        return { exitCode: falha ? 1 : 0, isError: falha, inputTokens: 100, outputTokens: 20, cacheCreationInputTokens: 0, cacheReadInputTokens: 30, reasoningTokens: null, costUsd: 0, modelosReportados: opcoes.model, numTurns: 1, durationMs: 0, durationApiMs: 0, contabilidadeParcial: false, rawStdout: '', rawStderr: '' };
      },
    };
    const tentativas = [];
    const logger = {
      async logEvent(evento) {
        if (evento.event === 'attempt_end' && evento.consumo_contabilizado) {
          tentativas.push(evento);
        }
      },
      appendStderr() {},
    };
    const contexto = { featureDir, projectRoot: raizSintetica, cwd: raizSintetica, opcoes };
    const svc = new ContextPackService(adapter, accounting, logger);
    const ligado = cenario !== 'sem_contexto';
    let resultado;
    if (ligado && cenario !== 'ausente') {
      resultado = await svc.ensure(contexto);
    }
    const prompts = {};
    let leituras = 0;
    const ordem = Array.from({ length: 10 }, (_, i) => i + 1);
    if (cenario.startsWith('retomada')) {
      ordem.splice(5, 0, 5);
    }
    for (const [i, numero] of ordem.entries()) {
      if (i === 5 && cenario === 'toque') {
        await utimes(prd, 1800000000, 1800000000);
      }
      if (i === 5 && ['desatualizado', 'retomada_alterada'].includes(cenario)) {
        await writeFile(prd, fontes[0].replace('aceitar', 'validar'));
      }
      if (ligado && (await svc.precisaReconstruir(featureDir, raizSintetica)).reconstruir) {
        resultado = await svc.ensure(contexto);
      }
      const arquivo = resultado && svc.caminhoParaInjecao(resultado);
      const injetado = arquivo ? await readFile(arquivo, 'utf8') : null;
      for (const [nome, volume] of Object.entries(await medirPrompts(featureDir, numero, injetado))) {
        prompts[nome] = (prompts[nome] ?? 0) + volume;
      }
      leituras += t4(tarefa) + (injetado === pacote ? 0 : t4(fontes.join('')));
    }
    const etapas = {
      prd: estaticos['gerar-prd'] + t4(fontes[0]),
      techspec: estaticos['gerar-techspec'] + t4(fontes.join('')),
      'planejar-tasks': estaticos['planejar-tasks'] + t4(fontes.join('')) + 6000 / 4,
      'certificar-tasks': estaticos['certificar-tasks'] + t4(fontes.join('')) + (6000 + 500 + 2000) / 4 + 10 * t4(tarefa),
      tasks: estaticos['gerar-tasks'] + 6000 / 4 + t4(fontes.join('')) + 10 * t4(tarefa) + 500 / 4,
      construcao,
      execucao: prompts.opencodePrompt + leituras,
    };
    cenariosEstimados[cenario] = { tentativas: ordem.length, prompts, leituras, etapas, total: Object.values(etapas).reduce((a, b) => a + b, 0) };
    const tokensFicticios = tentativas.reduce((soma, e) =>
      soma + e.input_tokens + e.cache_creation_input_tokens + e.cache_read_input_tokens +
      e.output_tokens + (e.reasoning_tokens ?? 0), 0);
    if (tentativas.length !== chamadas || tokensFicticios !== accounting.total.tokensGastosAcumulado) {
      throw new Error('Contabilidade divergente no cenário ' + cenario);
    }
    construcoesSinteticas[cenario] = { chamadas, tokensFicticios };
    await rm(featureDir, { recursive: true, force: true });
  }
} finally {
  await rm(raizSintetica, { recursive: true, force: true });
}
console.log(JSON.stringify({
  unidadeEstimada: 'caracteres Unicode / 4 (T4)',
  hipoteses: 'OpenCode prompt, fixture-v1 low, sem cache de provedor. Uma leitura por recurso, PRD 4000, Tech Spec 8000, plano 6000, revisão 2000, índice 500, 10 tasks de 6000, contexto 8000 caracteres. Recuperação integral simulada sem contexto suficiente. Retomada simulada por uma tentativa extra com revalidação. Prompts alternativos separados. Exclui histórico, sistema, código, testes e respostas variáveis. Construções com contadores fictícios fora do total T4.',
  estaticos, cenariosEstimados, construcoesSinteticas,
}, null, 2));
