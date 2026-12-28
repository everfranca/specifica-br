import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { RunLoggerService, buildRunId } from '../dist/utils/run-logger.js';

let dir: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rl-'));
});

afterEach(async () => {
  await fs.remove(dir);
});

test('buildRunId produz YYYYMMDD_HHmmss em horario local com zeros a esquerda', () => {
  const id = buildRunId(new Date(2026, 0, 5, 3, 7, 9));
  assert.strictEqual(id, '20260105_030709');
});

test('open cria o diretorio de registros e os dois arquivos, inclusive o .stderr vazio', async () => {
  const logsDir = path.join(dir, 'logs', 'projeto-x');
  const logger = new RunLoggerService();
  await logger.open(logsDir, '20260105_030709');
  await logger.close();

  assert.strictEqual(await fs.pathExists(path.join(logsDir, 'run_20260105_030709.jsonl')), true);
  const stderr = path.join(logsDir, 'run_20260105_030709.stderr');
  assert.strictEqual(await fs.pathExists(stderr), true);
  assert.strictEqual(await fs.readFile(stderr, 'utf-8'), '');
});

test('logEvent grava uma linha JSON valida por evento, com \\n ao final', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent({ event: 'start', ts: '', task: 'task-1.md' } as never);
  await logger.logEvent({ event: 'end', ts: '2026-01-01T00:00:00.000Z', task: 'task-1.md' } as never);
  await logger.close();

  const texto = await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8');
  const linhas = texto.split('\n');
  assert.strictEqual(linhas.length, 3);
  assert.strictEqual(linhas[2], '');
  const primeiro = JSON.parse(linhas[0]);
  assert.strictEqual(primeiro.event, 'start');
  assert.ok(primeiro.ts.length > 0);
});

test('os arquivos sao abertos em append e eventos anteriores sobrevivem a uma reabertura', async () => {
  const logsDir = path.join(dir, 'logs', 'p');

  const primeiro = new RunLoggerService();
  await primeiro.open(logsDir, 'RID');
  await primeiro.logEvent({ event: 'start', ts: 'x', task: 'a' } as never);
  await primeiro.close();

  const segundo = new RunLoggerService();
  await segundo.open(logsDir, 'RID');
  await segundo.logEvent({ event: 'end', ts: 'y', task: 'a' } as never);
  await segundo.close();

  const linhas = (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8'))
    .split('\n')
    .filter(Boolean);
  assert.strictEqual(linhas.length, 2);
});

test('appendStderr grava no arquivo e nao escreve em stdout', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');

  const original = process.stdout.write.bind(process.stdout);
  let chamadas = 0;
  process.stdout.write = ((...args: unknown[]) => {
    chamadas += 1;
    return (original as (...a: unknown[]) => boolean)(...args);
  }) as typeof process.stdout.write;

  try {
    logger.appendStderr('linha de erro\n');
  } finally {
    process.stdout.write = original;
  }

  await logger.close();

  assert.strictEqual(chamadas, 0);
  assert.strictEqual(
    await fs.readFile(path.join(logsDir, 'run_RID.stderr'), 'utf-8'),
    'linha de erro\n'
  );
});

test('open lanca a mensagem nominal quando o diretorio nao e gravavel', async (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('processo rodando como root ignora permissoes de diretorio');
    return;
  }

  const logsDir = path.join(dir, 'logs', 'projeto-x');
  await fs.ensureDir(logsDir);
  await fs.chmod(logsDir, 0o500);

  try {
    await assert.rejects(new RunLoggerService().open(logsDir, 'RID'), {
      message: 'sem permissao de escrita em ~/.specifica-br/logs/<projeto>/',
    });
  } finally {
    await fs.chmod(logsDir, 0o700);
  }
});

test('nenhum valor de variavel de ambiente e gravado', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  process.env.SEGREDO_DE_TESTE = 'valor-secreto-xyz';
  await logger.logEvent({ event: 'run_start', ts: 'x', feature: 'f' } as never);
  await logger.close();
  delete process.env.SEGREDO_DE_TESTE;

  const texto = await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8');
  assert.ok(!texto.includes('valor-secreto-xyz'));
  assert.ok(!texto.includes('SEGREDO_DE_TESTE'));
});

test('readPreviousRuns ignora linhas invalidas sem lancar', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  await fs.ensureDir(logsDir);
  await fs.writeFile(
    path.join(logsDir, 'run_A.jsonl'),
    '{"event":"start","ts":"x"}\nlixo nao json\n{"event":"end","ts":"y"}\n'
  );

  const eventos = await new RunLoggerService().readPreviousRuns(logsDir);
  assert.deepStrictEqual(
    eventos.map((e) => e.event),
    ['start', 'end']
  );
});

test('readPreviousRuns le apenas as 100 execucoes mais recentes', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  await fs.ensureDir(logsDir);

  for (let i = 0; i < 103; i += 1) {
    const id = String(i).padStart(3, '0');
    await fs.writeFile(
      path.join(logsDir, `run_${id}.jsonl`),
      `{"event":"skip","ts":"x","task":"task-${id}.md","motivo":"DONE","selecionada":true}\n`
    );
  }

  const eventos = await new RunLoggerService().readPreviousRuns(logsDir);
  const tasks = eventos.map((e) => (e as { task: string }).task);
  assert.strictEqual(tasks.length, 100);
  assert.ok(!tasks.includes('task-000.md'));
  assert.ok(!tasks.includes('task-002.md'));
  assert.ok(tasks.includes('task-003.md'));
  assert.ok(tasks.includes('task-102.md'));
});

test('os dois eventos novos sao gravados com todos os campos de CT-043', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent({
    event: 'aguardando_limite',
    ts: '',
    task: 'task-7.md',
    tentativa: 1,
    origem_horario: 'informado',
    renovacao_prevista: '2026-09-05T00:00:00.000Z',
    espera_planejada_segundos: 6387,
    espera_acumulada_segundos_antes: 0,
    teto_espera_segundos: 21600,
  });
  await logger.logEvent({
    event: 'retomada',
    ts: '',
    task: 'task-7.md',
    tentativa: 2,
    espera_efetiva_segundos: 6387,
    espera_acumulada_segundos_depois: 6387,
    janela_renovada: true,
  });
  await logger.close();

  const linhas = (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8'))
    .split('\n')
    .filter(Boolean)
    .map((linha) => JSON.parse(linha));

  assert.deepStrictEqual(
    Object.keys(linhas[0]).sort(),
    [
      'espera_acumulada_segundos_antes',
      'espera_planejada_segundos',
      'event',
      'origem_horario',
      'renovacao_prevista',
      'task',
      'tentativa',
      'teto_espera_segundos',
      'ts',
    ]
  );
  assert.deepStrictEqual(
    Object.keys(linhas[1]).sort(),
    [
      'espera_acumulada_segundos_depois',
      'espera_efetiva_segundos',
      'event',
      'janela_renovada',
      'task',
      'tentativa',
      'ts',
    ]
  );

  // Duracoes numericas e cruas, nunca em forma humana.
  assert.strictEqual(typeof linhas[0].espera_planejada_segundos, 'number');
  assert.strictEqual(typeof linhas[0].teto_espera_segundos, 'number');
  assert.strictEqual(typeof linhas[1].espera_efetiva_segundos, 'number');
  assert.strictEqual(linhas[1].janela_renovada, true);
});

test('os campos novos de rate_limited convivem com os vigentes, sem remocao nem renomeacao', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent({
    event: 'rate_limited',
    ts: '',
    task: 'task-7.md',
    tentativa: 1,
    renovacao_prevista: null,
    origem_horario: 'sondagem',
    contexto: 'task',
  });
  await logger.close();

  const linha = JSON.parse(
    (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8')).split('\n')[0]
  );

  assert.strictEqual(linha.event, 'rate_limited');
  assert.strictEqual(linha.task, 'task-7.md');
  assert.strictEqual(linha.renovacao_prevista, null);
  assert.strictEqual(linha.contexto, 'task');
});

test('o texto bruto da ferramenta nao aparece no .jsonl da espera', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');

  const bruto = 'Claude usage limit reached for account conta-secreta-123';
  logger.appendStderr(`${bruto}\n`);
  await logger.logEvent({
    event: 'aguardando_limite',
    ts: '',
    task: 'task-7.md',
    tentativa: 1,
    origem_horario: 'informado',
    renovacao_prevista: '2026-09-05T00:00:00.000Z',
    espera_planejada_segundos: 60,
    espera_acumulada_segundos_antes: 0,
    teto_espera_segundos: 21600,
  });
  await logger.close();

  const jsonl = await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8');
  assert.ok(!jsonl.includes('conta-secreta-123'));
  assert.ok(!jsonl.includes('usage limit'));
  assert.ok(
    (await fs.readFile(path.join(logsDir, 'run_RID.stderr'), 'utf-8')).includes('conta-secreta-123')
  );
});

test('confirmacao_execucao e gravavel nos quatro valores de decisao (RF-025)', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');

  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'confirmado',
    motivo_pulo: null,
  });
  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'recusado',
    motivo_pulo: null,
  });
  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'interrompido',
    motivo_pulo: null,
  });
  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'pulado',
    motivo_pulo: 'nao_interativo',
  });
  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'pulado',
    motivo_pulo: 'yes',
  });
  await logger.logEvent({
    event: 'confirmacao_execucao',
    ts: '',
    decisao: 'pulado',
    motivo_pulo: 'dry_run',
  });
  await logger.close();

  const linhas = (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8'))
    .split('\n')
    .filter(Boolean)
    .map((linha) => JSON.parse(linha));

  assert.deepStrictEqual(
    linhas.map((linha) => [linha.event, linha.decisao, linha.motivo_pulo]),
    [
      ['confirmacao_execucao', 'confirmado', null],
      ['confirmacao_execucao', 'recusado', null],
      ['confirmacao_execucao', 'interrompido', null],
      ['confirmacao_execucao', 'pulado', 'nao_interativo'],
      ['confirmacao_execucao', 'pulado', 'yes'],
      ['confirmacao_execucao', 'pulado', 'dry_run'],
    ]
  );
});

test('run_end aceita cancelado_na_confirmacao com contadores zerados (RF-025)', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent({
    event: 'run_end',
    ts: '',
    motivo: 'cancelado_na_confirmacao',
    tasks_executadas: 0,
    tasks_com_erro: 0,
    tokens_gastos_total: 0,
    custo_total_usd: '0.000000',
    tempo_total_segundos: 0,
    tempo_em_espera_segundos: 0,
    consumo_nao_contabilizado: false,
    duracao_nao_contabilizada_segundos: 0,
  });
  await logger.close();

  const linha = JSON.parse(
    (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8')).split('\n')[0]
  );

  assert.strictEqual(linha.event, 'run_end');
  assert.strictEqual(linha.motivo, 'cancelado_na_confirmacao');
  assert.strictEqual(linha.tasks_executadas, 0);
  assert.strictEqual(linha.custo_total_usd, '0.000000');
});

// ---------------------------------------------------------------------------
// task-1 (roteamento-execucao-por-task) — congelamento do run_start vigente:
// campos, ordem e ausencia do campo roteamento (CT-057)
// ---------------------------------------------------------------------------

const RUN_START_CHAVES = [
  'event',
  'ts',
  'feature',
  'tool',
  'cli_version',
  'model',
  'effort',
  'fallback_model',
  'total_tasks',
  'total_tasks_feature',
  'task_selection',
  'tasks_selecionadas',
  'window_budget_tokens',
  'max_budget_usd',
  'auto_approve',
  'permission_mode',
  'extra_dirs',
  'cache_tuning',
  'context_pack',
  'pack_model',
  'pack_effort',
  'pack_max_tokens',
  'dry_run',
  'layout',
  'capacidades_ausentes',
  'context_injection',
  'cli_version_abaixo_do_piso',
  'max_wait_segundos',
  'wait_on_limit',
  'cabecalho',
  'modo_de_execucao',
];

const RUN_START_EVENTO: Record<string, unknown> = {
  event: 'run_start',
  ts: '2026-01-05T03:07:09.000Z',
  feature: 'specs/features/minha-feature',
  tool: 'opencode',
  cli_version: '2.0.29',
  model: 'zai/glm-4.6',
  effort: 'high',
  fallback_model: '',
  total_tasks: 2,
  total_tasks_feature: 7,
  task_selection: '1-2',
  tasks_selecionadas: [1, 2],
  window_budget_tokens: 0,
  max_budget_usd: 0,
  auto_approve: true,
  permission_mode: 'bypassPermissions',
  extra_dirs: [],
  cache_tuning: true,
  context_pack: true,
  pack_model: 'zai/glm-4.6',
  pack_effort: 'high',
  pack_max_tokens: 8000,
  dry_run: false,
  layout: 'coluna',
  capacidades_ausentes: [],
  context_injection: 'prompt',
  cli_version_abaixo_do_piso: false,
  max_wait_segundos: 21600,
  wait_on_limit: true,
  cabecalho: 'painel',
  modo_de_execucao: 'processo_privado',
};

test('run_start grava a linha JSON com os campos e a ordem vigentes, byte a byte (CT-057)', async () => {
  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent(RUN_START_EVENTO as never);
  await logger.close();

  const linha = (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8')).trimEnd();
  assert.strictEqual(linha, JSON.stringify(RUN_START_EVENTO));
  assert.deepStrictEqual(Object.keys(JSON.parse(linha)), RUN_START_CHAVES);
  assert.strictEqual(linha.includes('roteamento'), false);
});

test('run_start sem modo_de_execucao congela as chaves do adapter que nao declara modo (CT-057, CT-054)', async () => {
  const semModo: Record<string, unknown> = { ...RUN_START_EVENTO };
  delete semModo.modo_de_execucao;

  const logsDir = path.join(dir, 'logs', 'p');
  const logger = new RunLoggerService();
  await logger.open(logsDir, 'RID');
  await logger.logEvent(semModo as never);
  await logger.close();

  const linha = (await fs.readFile(path.join(logsDir, 'run_RID.jsonl'), 'utf-8')).trimEnd();
  assert.deepStrictEqual(Object.keys(JSON.parse(linha)), RUN_START_CHAVES.slice(0, -1));
  assert.strictEqual('modo_de_execucao' in JSON.parse(linha), false);
});

test('o comando inclui versões por ferramenta em run_start e preserva os demais campos sem roteamento (CT-057)', () => {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const fonte = readFileSync(path.join(raiz, 'src', 'commands', 'executar-tasks.ts'), 'utf-8');

  const inicio = fonte.indexOf("event: 'run_start',");
  assert.notEqual(inicio, -1);
  const comecoDaLinha = fonte.lastIndexOf('\n', inicio) + 1;
  const bloco = fonte.slice(comecoDaLinha, fonte.indexOf('});', inicio));
  const chaves = [...bloco.matchAll(/^ {4}([a-z_]+):/gm)].map((casamento) => casamento[1]);

  const esperadas = RUN_START_CHAVES.slice(0, -1);
  esperadas.splice(esperadas.indexOf('cli_version') + 1, 0, 'tool_versions');
  esperadas.splice(esperadas.indexOf('context_pack'), 0, 'revisao_inicial', 'context_strategy');
  assert.deepStrictEqual(chaves, esperadas);
  assert.strictEqual((bloco.match(/modo_de_execucao/g) ?? []).length, 1);
  assert.ok(bloco.includes('adapter.modoDeExecucao !== null'));
  assert.strictEqual(/\broteamento\s*:/.test(bloco), false);
});
