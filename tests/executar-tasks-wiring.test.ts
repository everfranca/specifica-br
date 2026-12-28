import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  FabricaDeAdapters,
  montarAdapter,
  prepararArquivoDeApoio,
} from '../dist/utils/executar-tasks-wiring.js';
import { OpenCodeExecutorConfigService } from '../dist/utils/opencode-executor-config.js';
import { lerCorpoDeExecucao } from '../dist/utils/corpo-execucao.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function homeTemporario(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'specifica-wiring-'));
}

/**
 * O teste que faltava: afirma o ambiente montado pela **producao**, e nao por
 * construcao manual do adapter. E ele que pega a divergencia de instancia que
 * fazia `OPENCODE_CONFIG` nunca ser exportada (ENV-002).
 */
test('o adapter montado pelo comando exporta OPENCODE_CONFIG do arquivo que o proprio comando gravou', async () => {
  const home = await homeTemporario();

  const { adapter, servico } = montarAdapter({
    ferramenta: 'opencode',
    home,
    onAviso: () => undefined,
  });
  const { executorConfig, avisosDoAllow } = await prepararArquivoDeApoio(servico, {
    runId: 'RUN',
    pid: 4242,
    opcoes: { contextInjection: 'prompt', allow: [] },
  });

  assert.notEqual(servico, null);
  assert.notEqual(executorConfig, null);
  assert.deepEqual(avisosDoAllow, []);

  const caminho = servico!.caminho;
  assert.equal(typeof caminho, 'string');
  assert.equal(adapter.buildEnv(false, { PATH: '/usr/bin' }).OPENCODE_CONFIG, caminho);
  assert.equal(await fs.pathExists(caminho as string), true);

  await fs.remove(home);
});

test('o arquivo gravado traz o agente allow-all de RF-007 e a forma de injecao', async () => {
  const home = await homeTemporario();
  const { servico } = montarAdapter({
    ferramenta: 'opencode',
    home,
    onAviso: () => undefined,
  });
  await prepararArquivoDeApoio(servico, {
    runId: 'RUN',
    pid: 1,
    opcoes: { contextInjection: 'prompt', allow: ['Bash(git status)'] },
  });

  const conteudo = await fs.readJson(servico!.caminho as string);
  const agente = conteudo.agents['specifica-executor'];

  assert.deepEqual(agente.permissions[0], { action: '*', resource: '*', effect: 'allow' });
  assert.deepEqual(agente.permissions[1], { action: 'shell', resource: 'git status', effect: 'allow' });
  assert.equal('instructions' in conteudo, false);

  await fs.remove(home);
});

test('aplicarDestilado regrava a chave instructions no MESMO arquivo lido pelo adapter', async () => {
  const home = await homeTemporario();
  const destilado = path.join(home, 'destilado.md');
  await fs.writeFile(destilado, '# contexto');

  const { adapter, servico } = montarAdapter({
    ferramenta: 'opencode',
    home,
    onAviso: () => undefined,
  });
  const { executorConfig } = await prepararArquivoDeApoio(servico, {
    runId: 'RUN',
    pid: 7,
    opcoes: { contextInjection: 'instructions', allow: [] },
  });

  await executorConfig!.aplicarDestilado(destilado);

  const caminho = adapter.buildEnv(false, {}).OPENCODE_CONFIG as string;
  const conteudo = await fs.readJson(caminho);
  assert.deepEqual(conteudo.instructions, [destilado]);

  await executorConfig!.remover();
  assert.equal(await fs.pathExists(caminho), false);

  await fs.remove(home);
});

test('regra de --allow nao traduzivel volta como aviso para o cabecalho', async () => {
  const home = await homeTemporario();
  const { servico } = montarAdapter({
    ferramenta: 'opencode',
    home,
    onAviso: () => undefined,
  });

  const { avisosDoAllow } = await prepararArquivoDeApoio(servico, {
    runId: 'RUN',
    pid: 2,
    opcoes: { contextInjection: 'prompt', allow: ['Bash(git status)', 'nao/traduzivel!'] },
  });

  assert.deepEqual(avisosDoAllow, [
    'regra de permissao nao/traduzivel! sem equivalente no OpenCode - ignorada durante o lote',
  ]);

  await fs.remove(home);
});

test('o canal de avisos montado pelo comando chega ao adapter', () => {
  const avisos: string[] = [];
  const { adapter } = montarAdapter({
    ferramenta: 'opencode',
    home: os.tmpdir(),
    onAviso: (mensagem) => avisos.push(mensagem),
  });

  adapter.modoDePermissaoEfetivo({ permissionMode: 'dontAsk' } as never);

  assert.deepEqual(avisos, [
    '--permission-mode dontAsk nao tem equivalente no OpenCode - ignorado',
  ]);
});

test('em ClaudeCode nao ha servico nem executorConfig, e nenhum OPENCODE_CONFIG e exportado', async () => {
  const { adapter, servico } = montarAdapter({
    ferramenta: 'claudecode',
    home: os.tmpdir(),
    onAviso: () => undefined,
  });
  const { executorConfig, avisosDoAllow } = await prepararArquivoDeApoio(servico, {
    runId: 'RUN',
    pid: 3,
    opcoes: { contextInjection: 'prompt', allow: [] },
  });

  assert.equal(servico, null);
  assert.equal(executorConfig, null);
  assert.deepEqual(avisosDoAllow, []);
  assert.equal(adapter.buildEnv(false, { PATH: '/usr/bin' }).OPENCODE_CONFIG, undefined);
});

test('ferramenta sem contrato validado e recusada na montagem, antes de qualquer I/O', () => {
  assert.throws(
    () =>
      montarAdapter({
        ferramenta: 'kiro',
        home: os.tmpdir(),
        onAviso: () => undefined,
      }),
    /contrato de execucao de Kiro ainda nao validado/
  );
});

test('a instancia usada e a informada pelo seam, nunca uma criada por dentro', async () => {
  const home = await homeTemporario();
  const informada = new OpenCodeExecutorConfigService(home);

  const { servico } = montarAdapter({
    ferramenta: 'opencode',
    home: '/caminho/ignorado',
    onAviso: () => undefined,
    criarConfigService: () => informada,
  });

  assert.equal(servico, informada);

  await fs.remove(home);
});

test('a fabrica devolve o MESMO AdapterMontado nas montagens seguintes do mesmo slug', async () => {
  const home = await homeTemporario();
  const fabrica = new FabricaDeAdapters({ home, onAviso: () => undefined });

  const primeira = fabrica.montar('opencode');
  const segunda = fabrica.montar('opencode');

  assert.equal(primeira === segunda, true);
  assert.equal(primeira.servico === segunda.servico, true);

  await fs.remove(home);
});

test('plano com opencode e claudecode monta dois adapters sem erro, com servico apenas no OpenCode', async () => {
  const home = await homeTemporario();
  const fabrica = new FabricaDeAdapters({ home, onAviso: () => undefined });

  const aberto = fabrica.montar('opencode');
  const fechado = fabrica.montar('claudecode');

  assert.notEqual(aberto.adapter, fechado.adapter);
  assert.notEqual(aberto.servico, null);
  assert.equal(fechado.servico, null);
  assert.equal(fabrica.montar('claudecode') === fechado, true);

  await fs.remove(home);
});

test('a recusa nominal de contrato alcanca cada ferramenta do plano e nao e memoizada', () => {
  const fabrica = new FabricaDeAdapters({ home: os.tmpdir(), onAviso: () => undefined });

  fabrica.montar('claudecode');
  assert.throws(() => fabrica.montar('kiro'), /contrato de execucao de Kiro ainda nao validado/);
  assert.throws(() => fabrica.montar('kiro'), /contrato de execucao de Kiro ainda nao validado/);
  assert.equal(fabrica.montar('claudecode').adapter.slug, 'claudecode');
});

test('a montagem memoizada mantem OPENCODE_CONFIG apontando para o arquivo gravado pelo comando (ENV-002)', async () => {
  const home = await homeTemporario();
  const fabrica = new FabricaDeAdapters({ home, onAviso: () => undefined });

  const { adapter } = fabrica.montar('opencode');
  const { executorConfig } = await prepararArquivoDeApoio(fabrica.montar('opencode').servico, {
    runId: 'RUN',
    pid: 88,
    opcoes: { contextInjection: 'prompt', allow: [] },
  });

  assert.notEqual(executorConfig, null);
  const caminho = fabrica.montar('opencode').servico!.caminho;
  assert.equal(adapter.buildEnv(false, { PATH: '/usr/bin' }).OPENCODE_CONFIG, caminho);
  assert.equal(await fs.pathExists(caminho as string), true);

  await fs.remove(home);
});

test('o comando fia K ferramentas: fabrica memoizada, base com padrao.tool, apoio e preflight pelo plano (RF-003, RF-006, CT-062, CT-035)', () => {
  const fonte = readFileSync(
    path.join(raiz, 'src', 'commands', 'executar-tasks.ts'),
    'utf-8'
  );

  assert.ok(
    fonte.includes('validadas.tool ||\n    planoRoteamento?.padrao?.tool ||\n    planoRoteamento?.ferramentasDistintas[0]'),
    'a ferramenta base deveria aceitar padrao.tool e as ferramentas do plano como entradas equivalentes a --tool'
  );
  assert.ok(fonte.includes('new FabricaDeAdapters('), 'o comando deveria usar a fabrica memoizada');
  assert.ok(
    fonte.includes("ferramentasDoPlano.includes('opencode')"),
    'o arquivo de apoio deveria ser gravado quando o plano contem opencode'
  );
  assert.ok(
    fonte.includes('(slug) => fabrica.montar(slug).adapter'),
    'o preflight deveria receber o adapter memoizado de cada ferramenta do plano'
  );
  assert.ok(
    fonte.includes('ferramentas: ferramentasDoPlano'),
    'o contexto do preflight deveria carregar as ferramentas do plano'
  );
});

test('o adapter montado carrega o Corpo de Execucao Empacotado ao preparar (RF-003.1)', async () => {
  const home = await homeTemporario();
  const { adapter } = montarAdapter({
    ferramenta: 'opencode',
    home,
    onAviso: () => undefined,
  });
  const corpo = await lerCorpoDeExecucao();

  assert.equal(typeof adapter.preparar, 'function');
  await adapter.preparar?.();

  const args = adapter.buildTaskArgs({
    taskPath: '/abs/task-1.md',
    opcoes: {
      tool: 'opencode',
      model: 'modelo-x',
      effort: 'medium',
      fallbackModel: '',
      autoApprove: true,
      permissionMode: '',
      skillDirs: true,
      maxBudgetUsd: 0,
      windowBudgetTokens: 0,
      stopOnFailure: false,
      sleep: 0,
      cacheTuning: true,
      contextPack: true,
      contextInjection: 'prompt',
      maxWait: '6h',
      waitOnLimit: true,
      packMaxTokens: 8000,
      packTimeout: 900,
      tasks: '',
      allow: [],
      preflight: true,
      skipPreflight: false,
      requireCmd: [],
      mcpTimeout: 15,
      mcpCheck: true,
      dryRun: false,
      yes: false,
    },
    extraDirs: [],
    contextoExecucaoPath: null,
    contextoExecucaoConteudo: null,
  });

  assert.equal(args[args.length - 1], `TELEMETRIA_GERIDA_PELA_CLI=1\n\n${corpo}\n\n/abs/task-1.md`);
  assert.ok(corpo.trim().length > 0);

  await fs.remove(home);
});

const CAMPOS_DE_DADOS_DE_ABERTURA = [
  'feature',
  'tasksSelecionadas',
  'tasksTotal',
  'criterioDeSelecao',
  'ferramenta',
  'executavel',
  'versao',
  'model',
  'effort',
  'fallbackModel',
  'permissoes',
  'contextoLigado',
  'contextoSimulado',
  'contextoTeto',
  'contextoInjecao',
  'cacheTuning',
  'dirsExtras',
  'tetoCustoPorTask',
  'tetoJanela',
  'tetoEspera',
  'registroPath',
];

test('o comando monta DadosDeAbertura com todos os campos da secao 3.1 (CT-046, RF-005)', () => {
  const fonte = readFileSync(
    path.join(raiz, 'src', 'commands', 'executar-tasks.ts'),
    'utf-8'
  );

  const abertura = fonte.indexOf('layout.header({');
  assert.notEqual(abertura, -1, 'o comando deveria chamar layout.header com dados');
  const trecho = fonte.slice(abertura, fonte.indexOf('});', abertura));

  for (const campo of CAMPOS_DE_DADOS_DE_ABERTURA) {
    const preenchido = trecho.includes(`${campo}:`) || trecho.includes(`${campo},`);
    assert.ok(preenchido, `DadosDeAbertura deveria preencher ${campo}`);
  }
});

test('nenhuma string de cabecalho e montada dentro do comando (RF-005)', () => {
  const fonte = readFileSync(
    path.join(raiz, 'src', 'commands', 'executar-tasks.ts'),
    'utf-8'
  );

  assert.ok(
    !fonte.includes("from '../utils/cabecalho"),
    'o comando nao deveria importar a familia do cabecalho'
  );
  assert.ok(!fonte.includes('renderCabecalho'), 'renderCabecalho nao pertence ao comando');

  const caracteresDeMoldura = ['═', '─', '│', '┌', '┐', '└', '┘', '├', '┤', '╭', '╮', '╯', '╰'];
  for (const caractere of caracteresDeMoldura) {
    assert.ok(
      !fonte.includes(caractere),
      `o comando nao deveria conter o caractere de moldura ${caractere}`
    );
  }
});

test('o adapter do OpenCode declara modoDeExecucao processo_privado e o do ClaudeCode declara null (CT-054)', () => {
  const aberto = montarAdapter({
    ferramenta: 'opencode',
    home: os.tmpdir(),
    onAviso: () => undefined,
  });
  assert.equal(aberto.adapter.modoDeExecucao, 'processo_privado');

  const fechado = montarAdapter({
    ferramenta: 'claudecode',
    home: os.tmpdir(),
    onAviso: () => undefined,
  });
  assert.equal(fechado.adapter.modoDeExecucao, null);
});

test('o run_start grava modo_de_execucao so quando o adapter declara (CT-054, RF-008)', () => {
  const fonte = readFileSync(
    path.join(raiz, 'src', 'commands', 'executar-tasks.ts'),
    'utf-8'
  );

  assert.equal((fonte.match(/modo_de_execucao/g) ?? []).length, 1);
  assert.ok(fonte.includes('adapter.modoDeExecucao !== null'));
  assert.ok(
    !fonte.includes('processo_privado'),
    'o valor vem do adapter, nunca hardcoded no comando'
  );
});

test('nenhuma linha de saida visivel comunica o modo de execucao (RF-008)', () => {
  const fonte = readFileSync(
    path.join(raiz, 'src', 'commands', 'executar-tasks.ts'),
    'utf-8'
  );

  const abertura = fonte.indexOf('layout.header({');
  assert.notEqual(abertura, -1);
  const trechoCabecalho = fonte.slice(abertura, fonte.indexOf('});', abertura));
  assert.ok(!trechoCabecalho.includes('modo_de_execucao'));
  assert.ok(!trechoCabecalho.includes('modoDeExecucao'));
  assert.ok(!/layout\.(message|summary)\([^)]*modo/i.test(fonte));
});
