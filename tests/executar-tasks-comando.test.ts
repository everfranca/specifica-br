import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const execFileAsync = promisify(execFile);
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const binPath = path.join(raiz, 'dist', 'index.js');
const ARGS_PADRAO = ['--tool', 'opencode', '--model', 'glm-5.3', '--effort', 'high'];
const MODELO_AUSENTE =
  '--model é obrigatória. Informe o modelo que a ferramenta deve usar no lote. Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';
const ESFORCO_AUSENTE =
  '--effort é obrigatória. Informe o nível de esforço ou a variante do provedor (ex.: low, medium, high, xhigh, max, default). Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';

const EXEMPLO_CANONICO = `{
  // Roteamento de execucao desta feature.
  "padrao": {
    "tool": "opencode",
    "model": "glm-5.3",
    "effort": "high",
  },
  "grupos": [
    { "nome": "backend", "tasks": "1-4", "model": "glm-5.3", "effort": "xhigh" },
    { "nome": "testes", "tasks": "5-6", "tool": "claudecode", "model": "claude-sonnet-4-5", "effort": "medium" },
  ],
  "tasks": [
    { "numero": 7, "effort": "low" },
  ],
}`;

const MENSAGEM_CODEX =
  'codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex';

interface ResultadoCli {
  codigo: number | undefined;
  stdout: string;
  stderr: string;
}

interface CasoValidacao {
  nome: string;
  arquivo: string;
  mensagem: string;
  args?: string[];
}

const CASOS_VALIDACAO: CasoValidacao[] = [
  {
    nome: 'checagem 1: sintaxe JSONC invalida',
    arquivo: '{ "padrao": { "model": "glm" ',
    mensagem: 'erro de sintaxe em roteamento-tasks.json: ',
  },
  {
    nome: 'checagem 2: campo fora da whitelist',
    arquivo: '{ "extra": true }',
    mensagem: "campo 'extra' invalido em arquivo: campo fora da lista nominal",
  },
  {
    nome: 'checagem 3: tipo errado',
    arquivo: '{ "padrao": { "model": 3 } }',
    mensagem: "campo 'model' invalido em padrao: tipo invalido - esperado string",
  },
  {
    nome: 'checagem 4: valor vazio',
    arquivo: '{ "padrao": { "tasks": "" } }',
    mensagem: "campo 'tasks' invalido em padrao: valor vazio",
  },
  {
    nome: 'checagem 5: campo obrigatorio ausente',
    arquivo: '{ "grupos": [{ "nome": "backend" }] }',
    mensagem: "campo 'tasks' invalido em grupos: obrigatorio",
  },
  {
    nome: 'checagem 6: effort com cerquilha',
    arquivo: '{ "padrao": { "effort": "high#x" } }',
    mensagem: "campo 'effort' invalido em padrao: valor nao pode conter '#'",
  },
  {
    nome: 'checagem 7: nome de grupo duplicado',
    arquivo: '{ "grupos": [{ "nome": "backend", "tasks": "1" }, { "nome": "backend", "tasks": "2" }] }',
    mensagem: "campo 'nome' invalido em grupos: nome duplicado 'backend'",
  },
  {
    nome: 'checagem 8: numero duplicado em tasks',
    arquivo: '{ "tasks": [{ "numero": 1, "model": "a" }, { "numero": 1, "model": "b" }] }',
    mensagem: "campo 'numero' invalido em tasks: task 1 declarada duas vezes",
  },
  {
    nome: 'checagem 9: selecao invalida',
    arquivo: '{ "padrao": { "tasks": "a,b" } }',
    mensagem: 'selecao invalida',
  },
  {
    nome: 'checagem 9: intervalo invertido',
    arquivo: '{ "grupos": [{ "nome": "a", "tasks": "3-1" }] }',
    mensagem: 'intervalo invertido',
  },
  {
    nome: 'checagem 9: trecho invalido',
    arquivo: '{ "grupos": [{ "nome": "a", "tasks": "1-999999999" }] }',
    mensagem: 'trecho invalido',
  },
  {
    nome: 'checagem 9: selecao vazia',
    arquivo: '{ "grupos": [{ "nome": "a", "tasks": "," }] }',
    mensagem: 'selecao vazia',
  },
  {
    nome: 'checagem 10: task inexistente na selecao',
    arquivo: '{ "padrao": { "tasks": "9" } }',
    mensagem: 'task 9 nao existe nesta feature (disponiveis: 1-7)',
  },
  {
    nome: 'checagem 11: ferramenta invalida',
    arquivo: '{ "padrao": { "tool": "vscode" } }',
    mensagem: 'ferramenta vscode invalida. Use um de: claudecode, cursor, gemini-cli, kiro, opencode',
  },
  {
    nome: 'checagem 12: ferramenta sem contrato validado',
    arquivo: '{ "padrao": { "tool": "cursor" } }',
    mensagem: 'contrato de execucao de Cursor ainda nao validado nesta versao. Disponiveis: ClaudeCode, OpenCode',
  },
  {
    nome: 'checagem 13: grupos sobrepostos',
    arquivo: '{ "grupos": [{ "nome": "backend", "tasks": "1-3" }, { "nome": "testes", "tasks": "2-4" }] }',
    mensagem: "task 2 declarada nos grupos 'backend' e 'testes'",
  },
  {
    nome: 'checagem 14: codex em grupo',
    arquivo: '{ "grupos": [{ "nome": "a", "tasks": "1", "tool": "codex" }] }',
    mensagem: MENSAGEM_CODEX,
  },
  {
    nome: 'checagem 14: flag codex com ferramenta em grupo',
    arquivo: '{ "padrao": { "model": "glm-5.3", "effort": "high" }, "grupos": [{ "nome": "a", "tasks": "1", "tool": "opencode" }] }',
    mensagem: MENSAGEM_CODEX,
    args: ['--tool', 'codex', '--model', 'glm-5.3', '--effort', 'high'],
  },
];

const diretorios: string[] = [];

afterEach(async () => {
  await Promise.all(diretorios.splice(0).map((dir) => fs.remove(dir)));
});

async function criarRoot(prefixo: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefixo));
  diretorios.push(dir);
  return dir;
}

async function criarTasks(featureDir: string, quantidade = 7): Promise<void> {
  await fs.ensureDir(featureDir);
  for (let numero = 1; numero <= quantidade; numero += 1) {
    await fs.writeFile(
      path.join(featureDir, `task-${numero}.md`),
      `# Tarefa ${numero}\n\n| Metadata | Details |\n| :--- | :--- |\n| **Status** | TODO |\n`
    );
  }
}

async function criarBinFalso(root: string, marker: string): Promise<string> {
  const bin = path.join(root, 'bin');
  await fs.ensureDir(bin);
  const script = `#!/bin/sh\necho "$0 $@" >> ${JSON.stringify(marker)}\nif [ "$1" = "--version" ]; then\n  echo "opencode 1.18.27"\n  exit 0\nfi\nexit 0\n`;
  for (const nome of ['opencode', 'claude']) {
    const arquivo = path.join(bin, nome);
    await fs.writeFile(arquivo, script);
    await fs.chmod(arquivo, 0o755);
  }
  return bin;
}

function ambienteCli(home: string, bin: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    HOME: home,
    NO_COLOR: '1',
    PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
  };
}

async function rodarCli(args: string[], env: NodeJS.ProcessEnv): Promise<ResultadoCli> {
  return execFileAsync('node', [binPath, ...args], { cwd: raiz, env }).then(
    ({ stdout, stderr }) => ({ codigo: 0, stdout: String(stdout), stderr: String(stderr) }),
    (erro: { code?: number; stdout?: string; stderr?: string }) => ({
      codigo: erro.code,
      stdout: String(erro.stdout ?? ''),
      stderr: String(erro.stderr ?? ''),
    })
  );
}

async function haRegistroDeExecucao(home: string): Promise<boolean> {
  const base = path.join(home, '.specifica-br', 'logs');
  if (!(await fs.pathExists(base))) {
    return false;
  }
  const projetos = await fs.readdir(base);
  for (const projeto of projetos) {
    const arquivos = await fs.readdir(path.join(base, projeto));
    if (arquivos.some((nome) => nome.endsWith('.jsonl'))) {
      return true;
    }
  }
  return false;
}

async function haArquivoDeApoio(home: string): Promise<boolean> {
  const dir = path.join(home, '.specifica-br', 'opencode');
  if (!(await fs.pathExists(dir))) {
    return false;
  }
  const arquivos = await fs.readdir(dir);
  return arquivos.some((nome) => nome.startsWith('executor-'));
}

async function lerRunStart(home: string): Promise<Record<string, unknown>> {
  const base = path.join(home, '.specifica-br', 'logs');
  const projetos = await fs.readdir(base);
  for (const projeto of projetos) {
    const dir = path.join(base, projeto);
    const arquivos = await fs.readdir(dir);
    for (const nome of arquivos.filter((arquivo) => arquivo.endsWith('.jsonl'))) {
      const linhas = (await fs.readFile(path.join(dir, nome), 'utf-8')).trim().split('\n');
      for (const linha of linhas) {
        const evento = JSON.parse(linha) as Record<string, unknown>;
        if (evento.event === 'run_start') {
          return evento;
        }
      }
    }
  }
  assert.fail('run_start nao encontrado');
}

async function cenarioComRoteamento(
  arquivo: string
): Promise<{ root: string; feature: string; home: string; marker: string; bin: string }> {
  const root = await criarRoot('specifica-comando-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  await criarTasks(feature);
  await fs.writeFile(path.join(feature, 'roteamento-tasks.json'), arquivo);
  const bin = await criarBinFalso(root, marker);
  return { root, feature, home, marker, bin };
}

function linhasDeDryRun(saida: string): string[] {
  return saida
    .split('\n')
    .filter((linha) => /dry-run: (opencode|claude|codex) /.test(linha));
}

function linhasDeRoteamento(saida: string): string[] {
  return saida
    .split('\n')
    .map((linha) => /roteamento: task-\d+ .*$/.exec(linha)?.[0] ?? '')
    .filter((linha) => linha !== '');
}

function linhasDeSobreposicao(saida: string): string[] {
  return saida
    .split('\n')
    .map((linha) => /flag --(?:tool|model|effort|tasks) sobrepoe o arquivo de roteamento para o campo (?:tool|model|effort|tasks)$/.exec(linha)?.[0] ?? '')
    .filter((linha) => linha !== '');
}

function assertSemSaidaDeExecucao(resultado: ResultadoCli): void {
  assert.equal(resultado.stdout.includes('dry-run:'), false);
  assert.equal(/dry-run: (opencode|claude|codex) /.test(resultado.stdout), false);
  assert.equal(resultado.stdout.toLowerCase().includes('preflight'), false);
  assert.equal(resultado.stdout.includes('+-alvo'), false);
  assert.equal(resultado.stdout.includes('| Feature'), false);
  assert.equal(resultado.stdout.includes('| Tasks'), false);
  assert.equal(/task-\d+\.md/.test(resultado.stdout), false);
  assert.equal(/task-\d+ \[\d+\/\d+\]/.test(resultado.stdout), false);
}

for (const caso of CASOS_VALIDACAO) {
  test(`portao de validacao do plano: ${caso.nome}`, async () => {
    const cenario = await cenarioComRoteamento(caso.arquivo);
    const args = caso.args ?? ARGS_PADRAO;
    const resultado = await rodarCli(
      ['executar-tasks', cenario.feature, ...args],
      ambienteCli(cenario.home, cenario.bin)
    );

    assert.equal(resultado.codigo, 1);
    assert.ok(
      resultado.stderr.includes(caso.mensagem),
      `mensagem literal ausente no stderr: ${resultado.stderr}`
    );
    assertSemSaidaDeExecucao(resultado);
    assert.equal(await fs.pathExists(cenario.marker), false);
    assert.equal(await haRegistroDeExecucao(cenario.home), false);
    assert.equal(await haArquivoDeApoio(cenario.home), false);
  });
}

test('exemplo canonico valido em --dry-run nao aborta', async () => {
  const cenario = await cenarioComRoteamento(EXEMPLO_CANONICO);
  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--tool',
      'opencode',
      '--model',
      'glm-5.3',
      '--effort',
      'high',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.equal(linhasDeDryRun(resultado.stdout).length, 7);
  const inicio = await lerRunStart(cenario.home);
  assert.deepEqual(inicio.tasks_selecionadas, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(inicio.total_tasks, 7);
});

test('feature vazia com arquivo de roteamento aborta na descoberta', async () => {
  const root = await criarRoot('specifica-comando-vazia-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  await fs.ensureDir(feature);
  await fs.writeFile(
    path.join(feature, 'roteamento-tasks.json'),
    '{ "padrao": { "tool": "opencode", "model": "glm-5.3", "effort": "high" } }'
  );
  const bin = await criarBinFalso(root, marker);

  const resultado = await rodarCli(
    ['executar-tasks', feature, ...ARGS_PADRAO],
    ambienteCli(home, bin)
  );

  assert.equal(resultado.codigo, 1);
  assert.ok(resultado.stderr.includes(`nenhum arquivo task-*.md em ${feature}`));
  assertSemSaidaDeExecucao(resultado);
  assert.equal(await fs.pathExists(marker), false);
  assert.equal(await haRegistroDeExecucao(home), false);
  assert.equal(await haArquivoDeApoio(home), false);
});

test('selecao final: padrao.tasks restringe o lote e flag --tasks vence', async () => {
  const arquivo = `{
    "padrao": { "tool": "opencode", "model": "glm-5.3", "effort": "high", "tasks": "1-4" },
    "grupos": [
      { "nome": "backend", "tasks": "1-4", "effort": "xhigh" }
    ]
  }`;
  const cenarios = [
    { extra: [] as string[], esperado: [1, 2, 3, 4], total: 4 },
    { extra: ['--tasks', '5-7'], esperado: [5, 6, 7], total: 3 },
  ];

  for (const cenario of cenarios) {
    const ambiente = await cenarioComRoteamento(arquivo);
    const resultado = await rodarCli(
      [
        'executar-tasks',
        ambiente.feature,
        '--tool',
        'opencode',
        '--model',
        'glm-5.3',
        '--effort',
        'high',
        '--dry-run',
        '--skip-preflight',
        '--yes',
        ...cenario.extra,
      ],
      ambienteCli(ambiente.home, ambiente.bin)
    );

    assert.equal(resultado.codigo, 0, resultado.stderr);
    const inicio = await lerRunStart(ambiente.home);
    assert.deepEqual(inicio.tasks_selecionadas, cenario.esperado);
    assert.equal(inicio.total_tasks, cenario.total);
    assert.equal(linhasDeDryRun(resultado.stdout).length, cenario.total);
  }
});

test('RF-007: exemplo canonico valido executa o lote em --dry-run sem --model e --effort', async () => {
  const cenario = await cenarioComRoteamento(EXEMPLO_CANONICO);
  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--tool',
      'opencode',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.equal(linhasDeDryRun(resultado.stdout).length, 7);
  const inicio = await lerRunStart(cenario.home);
  assert.deepEqual(inicio.tasks_selecionadas, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(inicio.total_tasks, 7);
});

test('RF-007: sem arquivo, invocacao sem --model e --effort aborta com a mensagem estendida', async () => {
  const root = await criarRoot('specifica-comando-sem-arquivo-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  await criarTasks(feature);
  const bin = await criarBinFalso(root, marker);

  const resultado = await rodarCli(
    ['executar-tasks', feature, '--tool', 'opencode', '--dry-run'],
    ambienteCli(home, bin)
  );

  assert.equal(resultado.codigo, 1);
  assert.ok(resultado.stderr.includes(MODELO_AUSENTE));
  assertSemSaidaDeExecucao(resultado);
  assert.equal(await fs.pathExists(marker), false);
  assert.equal(await haRegistroDeExecucao(home), false);
  assert.equal(await haArquivoDeApoio(home), false);
});

test('RF-007: arquivo sem cobertura completa aborta pela checagem 15 com a mesma mensagem estendida', async () => {
  const casos = [
    {
      arquivo: '{ "padrao": { "tool": "opencode", "model": "glm-5.3" } }',
      mensagem: ESFORCO_AUSENTE,
    },
    {
      arquivo: '{ "padrao": { "tool": "opencode", "effort": "high" } }',
      mensagem: MODELO_AUSENTE,
    },
  ];

  for (const caso of casos) {
    const cenario = await cenarioComRoteamento(caso.arquivo);
    const resultado = await rodarCli(
      [
        'executar-tasks',
        cenario.feature,
        '--tool',
        'opencode',
        '--dry-run',
      ],
      ambienteCli(cenario.home, cenario.bin)
    );

    assert.equal(resultado.codigo, 1);
    assert.ok(resultado.stderr.includes(caso.mensagem), resultado.stderr);
    assertSemSaidaDeExecucao(resultado);
    assert.equal(await fs.pathExists(cenario.marker), false);
    assert.equal(await haRegistroDeExecucao(cenario.home), false);
    assert.equal(await haArquivoDeApoio(cenario.home), false);
  }
});

test('RF-008: dry-run do exemplo canonico audita trio por task, cabecalho e run_start (CT-057, CT-058, CT-059)', async () => {
  const cenario = await cenarioComRoteamento(EXEMPLO_CANONICO);
  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.deepEqual(linhasDeRoteamento(resultado.stdout), [
    'roteamento: task-1 opencode glm-5.3 xhigh',
    'roteamento: task-2 opencode glm-5.3 xhigh',
    'roteamento: task-3 opencode glm-5.3 xhigh',
    'roteamento: task-4 opencode glm-5.3 xhigh',
    'roteamento: task-5 claudecode claude-sonnet-4-5 medium',
    'roteamento: task-6 claudecode claude-sonnet-4-5 medium',
    'roteamento: task-7 opencode glm-5.3 low',
  ]);
  assert.deepEqual(linhasDeSobreposicao(resultado.stdout), []);
  assert.equal(linhasDeDryRun(resultado.stdout).length, 7);
  const linhas = resultado.stdout.split('\n');
  const indiceRoteamento = linhas.findIndex((linha) => linha.includes('roteamento: task-7'));
  const indiceDryRun = linhas.findIndex((linha) => /dry-run: (opencode|claude|codex) /.test(linha));
  assert.ok(
    indiceRoteamento >= 0 && indiceDryRun > indiceRoteamento,
    'as linhas de roteamento devem preceder as linhas dry-run'
  );
  assert.ok(
    resultado.stdout.includes('2 ferramentas, 2 grupos, 7 tasks'),
    resultado.stdout
  );

  const inicio = await lerRunStart(cenario.home);
  assert.equal(inicio.tool, 'opencode');
  assert.equal(inicio.model, 'glm-5.3');
  assert.equal(inicio.effort, 'high');
  assert.deepEqual(inicio.roteamento, {
    arquivo: path.join(cenario.feature, 'roteamento-tasks.json'),
    resolvido: [
      { task: 1, tool: 'opencode', model: 'glm-5.3', effort: 'xhigh' },
      { task: 2, tool: 'opencode', model: 'glm-5.3', effort: 'xhigh' },
      { task: 3, tool: 'opencode', model: 'glm-5.3', effort: 'xhigh' },
      { task: 4, tool: 'opencode', model: 'glm-5.3', effort: 'xhigh' },
      { task: 5, tool: 'claudecode', model: 'claude-sonnet-4-5', effort: 'medium' },
      { task: 6, tool: 'claudecode', model: 'claude-sonnet-4-5', effort: 'medium' },
      { task: 7, tool: 'opencode', model: 'glm-5.3', effort: 'low' },
    ],
    sobreposicoes: [],
  });

  if (await fs.pathExists(cenario.marker)) {
    const chamadas = (await fs.readFile(cenario.marker, 'utf-8'))
      .trim()
      .split('\n')
      .filter(Boolean);
    assert.equal(
      chamadas.some((linha) => /\s(run|-p)\s/.test(linha)),
      false,
      chamadas.join('\n')
    );
  }
});

test('RF-008: --tasks restringe o resumo do cabecalho e o plano do run_start ao lote final', async () => {
  const cenario = await cenarioComRoteamento(EXEMPLO_CANONICO);
  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--tasks',
      '5-7',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.deepEqual(
    linhasDeRoteamento(resultado.stdout).map((linha) => linha.split(' ')[1]),
    ['task-5', 'task-6', 'task-7']
  );
  assert.ok(
    resultado.stdout.includes('2 ferramentas, 1 grupos, 3 tasks'),
    resultado.stdout
  );
  const inicio = await lerRunStart(cenario.home);
  assert.deepEqual(inicio.tasks_selecionadas, [5, 6, 7]);
  assert.equal(inicio.task_selection, '5-7');
  assert.deepEqual(inicio.roteamento, {
    arquivo: path.join(cenario.feature, 'roteamento-tasks.json'),
    resolvido: [
      { task: 5, tool: 'claudecode', model: 'claude-sonnet-4-5', effort: 'medium' },
      { task: 6, tool: 'claudecode', model: 'claude-sonnet-4-5', effort: 'medium' },
      { task: 7, tool: 'opencode', model: 'glm-5.3', effort: 'low' },
    ],
    sobreposicoes: ['tasks'],
  });
});

test('RF-008: flags explicitas anunciam sobreposicoes e vencem o arquivo', async () => {
  const cenario = await cenarioComRoteamento(EXEMPLO_CANONICO);
  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--tool',
      'claudecode',
      '--model',
      'opus',
      '--effort',
      'low',
      '--tasks',
      '5-7',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.deepEqual(linhasDeRoteamento(resultado.stdout), [
    'roteamento: task-5 claudecode opus low',
    'roteamento: task-6 claudecode opus low',
    'roteamento: task-7 claudecode opus low',
  ]);
  assert.deepEqual(linhasDeSobreposicao(resultado.stdout), [
    'flag --tool sobrepoe o arquivo de roteamento para o campo tool',
    'flag --model sobrepoe o arquivo de roteamento para o campo model',
    'flag --effort sobrepoe o arquivo de roteamento para o campo effort',
    'flag --tasks sobrepoe o arquivo de roteamento para o campo tasks',
  ]);
  assert.ok(
    resultado.stdout.includes('1 ferramentas, 1 grupos, 3 tasks'),
    resultado.stdout
  );
  const inicio = await lerRunStart(cenario.home);
  assert.equal(inicio.tool, 'claudecode');
  assert.equal(inicio.model, 'opus');
  assert.equal(inicio.effort, 'low');
  assert.deepEqual(inicio.roteamento, {
    arquivo: path.join(cenario.feature, 'roteamento-tasks.json'),
    resolvido: [
      { task: 5, tool: 'claudecode', model: 'opus', effort: 'low' },
      { task: 6, tool: 'claudecode', model: 'opus', effort: 'low' },
      { task: 7, tool: 'claudecode', model: 'opus', effort: 'low' },
    ],
    sobreposicoes: ['tool', 'model', 'effort', 'tasks'],
  });
});

test('RF-008: sem roteamento, dry-run e run_start nao exibem linhas nem campo novos (RNF-001)', async () => {
  const root = await criarRoot('specifica-comando-sem-roteamento-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  await criarTasks(feature);
  const bin = await criarBinFalso(root, marker);

  const resultado = await rodarCli(
    [
      'executar-tasks',
      feature,
      '--tool',
      'opencode',
      '--model',
      'glm-5.3',
      '--effort',
      'high',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(home, bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.deepEqual(linhasDeRoteamento(resultado.stdout), []);
  assert.deepEqual(linhasDeSobreposicao(resultado.stdout), []);
  assert.equal(
    /\d+ ferramentas, \d+ grupos, \d+ tasks/.test(resultado.stdout),
    false,
    resultado.stdout
  );
  assert.equal(linhasDeDryRun(resultado.stdout).length, 7);
  const inicio = await lerRunStart(home);
  assert.equal('roteamento' in inicio, false);
});

async function criarBinsDeIntegracao(
  root: string,
  marker: string,
  featureDir: string,
  copiaConfig: string
): Promise<string> {
  const bin = path.join(root, 'bin');
  await fs.ensureDir(bin);
  const destilado = path.join(featureDir, 'contexto-execucao.md');
  const opencode = `#!/bin/sh
echo "opencode $@" >> ${JSON.stringify(marker)}
if [ "$1" = "--version" ]; then
  echo "opencode 1.18.27"
  exit 0
fi
if [ -n "$OPENCODE_CONFIG" ] && [ -f "$OPENCODE_CONFIG" ]; then
  cp "$OPENCODE_CONFIG" ${JSON.stringify(copiaConfig)} 2>/dev/null || true
fi
if [ ! -f ${JSON.stringify(destilado)} ]; then
  printf '# contexto\\n' > ${JSON.stringify(destilado)}
fi
echo '{"type":"step_finish","timestamp":1,"sessionID":"ses_x","part":{"type":"step-finish","tokens":{"input":10,"output":2},"cost":0}}'
exit 0
`;
  const claude = `#!/bin/sh
echo "claude $@" >> ${JSON.stringify(marker)}
if [ "$1" = "--version" ]; then
  echo "2.1.0 (Claude Code)"
  exit 0
fi
if [ ! -f ${JSON.stringify(destilado)} ]; then
  printf '# contexto\\n' > ${JSON.stringify(destilado)}
fi
echo '{"type":"result","subtype":"success","is_error":false,"session_id":"s","num_turns":1,"duration_ms":1,"duration_api_ms":1,"total_cost_usd":0,"usage":{"input_tokens":1,"output_tokens":1}}'
exit 0
`;
  for (const [nome, script] of [
    ['opencode', opencode],
    ['claude', claude],
  ] as const) {
    const arquivo = path.join(bin, nome);
    await fs.writeFile(arquivo, script);
    await fs.chmod(arquivo, 0o755);
  }
  return bin;
}

test('F-001: lote sem flags usa o par de padrao na construcao do destilado, no cabecalho e no run_start', async () => {
  const root = await criarRoot('specifica-f001-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  const config = path.join(root, 'config-copia.json');
  await criarTasks(feature, 1);
  await fs.writeFile(
    path.join(feature, 'roteamento-tasks.json'),
    JSON.stringify({ padrao: { tool: 'opencode', model: 'glm-5.3', effort: 'high' } })
  );
  const bin = await criarBinsDeIntegracao(root, marker, feature, config);

  const resultado = await rodarCli(
    ['executar-tasks', feature, '--skip-preflight', '--yes'],
    ambienteCli(home, bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  const chamadas = (await fs.readFile(marker, 'utf-8')).trim().split('\n').filter(Boolean);
  const pack = chamadas.find((linha) => linha.startsWith('opencode run '));
  assert.ok(pack, 'a construcao do destilado deveria invocar o opencode');
  assert.ok(pack?.includes('--model glm-5.3#high'), pack);
  assert.equal(chamadas.some((linha) => linha.includes('--model #')), false);
  const inicio = await lerRunStart(home);
  assert.equal(inicio.model, 'glm-5.3');
  assert.equal(inicio.effort, 'high');
  assert.equal(inicio.pack_model, 'glm-5.3');
  assert.equal(inicio.pack_effort, 'high');
  assert.ok(resultado.stdout.includes('glm-5.3'));
});

test('F-002: lote misto resolve extraDirs pela ferramenta da task e claude recebe --add-dir com base opencode', async () => {
  const cenario = await cenarioComRoteamento(`{
    "padrao": { "tool": "opencode", "model": "glm-5.3", "effort": "high" },
    "grupos": [
      { "nome": "open", "tasks": "1", "tool": "opencode" },
      { "nome": "claude", "tasks": "2", "tool": "claudecode", "model": "claude-sonnet-4-5", "effort": "medium" }
    ]
  }`);
  await fs.ensureDir(path.join(cenario.home, '.claude', 'skills'));

  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.ok(resultado.stdout.includes('dry-run: claude '), resultado.stdout);
  const dirSkills = path.join(cenario.home, '.claude', 'skills');
  assert.ok(resultado.stdout.includes(`--add-dir ${dirSkills}`), resultado.stdout);
});

test('F-003: base claudecode com task opencode entrega instructions no arquivo de apoio', async () => {
  const root = await criarRoot('specifica-f003-');
  const feature = path.join(root, 'feature');
  const home = path.join(root, 'home');
  const marker = path.join(root, 'invocacoes.log');
  const config = path.join(root, 'config-copia.json');
  await criarTasks(feature, 1);
  await fs.writeFile(
    path.join(feature, 'roteamento-tasks.json'),
    JSON.stringify({
      padrao: { tool: 'claudecode', model: 'claude-sonnet-4-5', effort: 'medium' },
      grupos: [{ nome: 'open', tasks: '1', tool: 'opencode' }],
    })
  );
  const bin = await criarBinsDeIntegracao(root, marker, feature, config);

  const resultado = await rodarCli(
    [
      'executar-tasks',
      feature,
      '--context-injection',
      'instructions',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(home, bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.equal(await fs.pathExists(config), true, 'o opencode deveria ter recebido OPENCODE_CONFIG');
  const conteudo = await fs.readJson(config);
  assert.ok(Array.isArray(conteudo.instructions), JSON.stringify(conteudo));
  assert.ok(
    String(conteudo.instructions[0]).endsWith('contexto-execucao.md'),
    JSON.stringify(conteudo.instructions)
  );
});

test('F-004: padrao.tasks aparece como criterio de selecao no cabecalho em vez de todas', async () => {
  const cenario = await cenarioComRoteamento(`{
    "padrao": { "tool": "opencode", "model": "glm-5.3", "effort": "high", "tasks": "1-2" }
  }`);

  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--tool',
      'opencode',
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  assert.match(resultado.stdout, /\(1-2\)/);
  assert.equal(resultado.stdout.includes('(todas)'), false, resultado.stdout);
});

test('F-005: sem --tool a ferramenta base nasce das ferramentas declaradas em grupos', async () => {
  const cenario = await cenarioComRoteamento(`{
    "padrao": { "model": "glm-5.3", "effort": "high" },
    "grupos": [
      { "nome": "open", "tasks": "1-5", "tool": "opencode" },
      { "nome": "claude", "tasks": "6-7", "tool": "claudecode" }
    ]
  }`);

  const resultado = await rodarCli(
    [
      'executar-tasks',
      cenario.feature,
      '--dry-run',
      '--skip-preflight',
      '--yes',
    ],
    ambienteCli(cenario.home, cenario.bin)
  );

  assert.equal(resultado.codigo, 0, resultado.stderr);
  const inicio = await lerRunStart(cenario.home);
  assert.equal(inicio.tool, 'opencode');
  assert.equal(linhasDeDryRun(resultado.stdout).length, 7);
});
