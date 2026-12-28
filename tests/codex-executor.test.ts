import { AVISO_CONTEXTO_INJETADO } from '../dist/utils/contexto-injetado.js';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { GlobalConfigService } from '../dist/utils/global-config-service.js';
import { RunLoggerService } from '../dist/utils/run-logger.js';
import { normalizeToolSlug } from '../dist/utils/tool-adapters/tool-registry.js';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(RAIZ, '../dist/index.js');
const FIXTURE = path.join(RAIZ, 'fixtures/codex-app-server.cjs');

async function preparar(t: TestContext, cenario = 'sucesso', contextoPorPadrao = false) {
  const temporario = await mkdtemp(path.join(os.tmpdir(), 'specifica-codex-'));
  t.after(() => rm(temporario, { force: true, recursive: true }));
  const cwd = path.join(temporario, 'projeto');
  const home = path.join(temporario, 'home');
  const bin = path.join(temporario, 'bin');
  const feature = path.join(cwd, 'feature com espaços');
  const trace = path.join(temporario, 'rpc.ndjson');
  const logs = path.join(home, '.specifica-br', 'logs', 'projeto');
  await Promise.all([mkdir(feature, { recursive: true }), mkdir(home), mkdir(bin)]);
  const git = spawnSync('which', ['git'], { encoding: 'utf8' });
  assert.equal(git.status, 0);
  await symlink(git.stdout.trim(), path.join(bin, 'git'));
  if (cenario !== 'git') {
    const init = spawnSync('git', ['init', '-q', cwd]);
    assert.equal(init.status, 0, init.stderr.toString());
  }
  for (const numero of [1, 2]) {
    await writeFile(path.join(feature, `task-${numero}.md`),
      '# Tarefa\n\n| Metadata | Details |\n| :--- | :--- |\n| **Status** | TODO |\n');
  }
  const guia = path.join(cwd, '.agents/skills/guia');
  await mkdir(guia, { recursive: true });
  await writeFile(path.join(guia, 'SKILL.md'), '# Guia');
  await writeFile(trace, '');
  if (cenario !== 'binario') {
    const arquivo = path.join(bin, 'codex');
    const fonte = cenario === 'spawn' ? '#!/caminho-ausente/codex\n'
      : `#!${process.execPath}\n${await readFile(FIXTURE, 'utf8')}`;
    await writeFile(arquivo, fonte, { mode: 0o755 });
  }
  let cli = CLI;
  if (cenario === 'pacote' || cenario === 'procedimento') {
    const pacote = path.join(temporario, 'pacote');
    await mkdir(pacote);
    await cp(path.dirname(CLI), path.join(pacote, 'dist'), { recursive: true });
    await cp(path.resolve(RAIZ, '../package.json'), path.join(pacote, 'package.json'));
    await symlink(path.resolve(RAIZ, '../node_modules'), path.join(pacote, 'node_modules'), 'dir');
    cli = path.join(pacote, 'dist', 'index.js');
    if (cenario === 'procedimento') {
      await rm(path.join(pacote, 'dist/boilerplate/skills/executar-task/SKILL.md'));
    }
  }
  const env = {
    HOME: home,
    PATH: bin,
    CI: '1',
    NO_COLOR: '1',
    SPECIFICA_CODEX_CENARIO: cenario,
    SPECIFICA_CODEX_TRACE: trace,
    SPECIFICA_CODEX_FEATURE: feature,
  };

  function abrir(extras: string[], explicito: boolean) {
    const args = [cli, 'executar-tasks', feature, '--model', 'modelo-x',
      ...(explicito ? [] : ['--yes']),
      ...(extras.includes('--effort') ? [] : ['--effort', 'default']),
      ...(explicito ? ['--tool', ' CoDeX '] : []),
      ...(contextoPorPadrao || extras.includes('--no-context-pack') ? [] : ['--no-context-pack']),
      ...extras];
    return spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  }

  function rodar(extras: string[] = [], explicito = true) {
    return capturar(abrir(extras, explicito));
  }

  async function chamadas(): Promise<{ pid: number; method: string; params: Record<string, unknown> }[]> {
    const dados = (await readFile(trace, 'utf8')).trim();
    return dados ? dados.split('\n').map((item) => JSON.parse(item)) : [];
  }

  return { cwd, feature, home, logs, abrir, rodar, chamadas,
    eventos: () => new RunLoggerService().readPreviousRuns(logs) };
}

function capturar(filho: ReturnType<typeof spawn>) {
  let saida = '';
  filho.stdout?.on('data', (chunk) => { saida += chunk; });
  filho.stderr?.on('data', (chunk) => { saida += chunk; });
  return new Promise<{ codigo: number | null; saida: string }>((resolve, reject) => {
    filho.once('error', reject);
    filho.once('close', (codigo) => resolve({ codigo, saida }));
  });
}

const posix = { skip: process.platform === 'win32' };

test('lote Codex exige as skills e MCPs da task antes do turno e na certificação', posix, async (t) => {
  for (const cenario of ['requisitos', 'skill-ausente', 'mcp-ausente', 'mcp-sem-uso', 'skill-sem-evidencia',
    'mcp-so-sondagem', 'mcp-falhou', 'mcp-erro-no-resultado']) {
    await t.test(cenario, async (sub) => {
      const f = await preparar(sub, cenario);
      const tarefa = path.join(f.feature, 'task-1.md');
      const anterior = cenario === 'dependencia-bloqueada' ? `
## 8. Evidências
### Evidência de Skills e MCPs
| typescript-best-practices | SKILL | GLOBAL | CARREGADO E UTILIZADO | Passo anterior | Evidência histórica |

### Nova sessão
` : '';
      await writeFile(tarefa, (await readFile(tarefa, 'utf8')) + anterior + `
## 9. Skills e MCPs

- [ ] **guia**
  - *Tipo:* SKILL
  - *Origem:* PROJETO

| Nome | Tipo | Origem | Ferramenta |
| --- | --- | --- | --- |
| docs | MCP | GLOBAL | consultar |
`);
      const args = ['--skip-preflight', '--tasks', '1', '--stop-on-failure'];
      const execucao = await f.rodar(args);
      const chamadas = await f.chamadas();
      const turnos = chamadas.filter((c) => c.method === 'turn/start');
      if (cenario === 'skill-ausente' || cenario === 'mcp-ausente') {
        assert.equal(execucao.codigo, 1, execucao.saida);
        assert.match(execucao.saida, /obrigatóri[oa] indisponível/);
        assert.equal(turnos.length, 0);
        return;
      }
      assert.equal(execucao.codigo, 0, execucao.saida);
      assert.equal(turnos.length, 1);
      assert.deepEqual((turnos[0].params.input as unknown[]).slice(1), [{
        type: 'skill', name: 'guia', path: path.join(f.cwd, '.agents/skills/guia/SKILL.md'),
      }]);
      const fim = (await f.eventos()).find((evento) => evento.event === 'end');
      assert.equal(fim?.sem_certificacao, cenario !== 'requisitos');
      const falhou = ['mcp-falhou', 'mcp-erro-no-resultado'].includes(cenario);
      assert.ok(chamadas.some((c) => c.method === 'mcpServerStatus/list'));
      assert.equal(fim?.exit_code, 0);
      assert.deepEqual(fim?.chamadas_mcp, cenario === 'mcp-so-sondagem' ? [] : [{
        servidor: 'docs', ferramenta: cenario === 'mcp-sem-uso' ? 'listar' : 'consultar',
        resultado: falhou ? 'falha' : 'sucesso',
      }]);
      if (falhou || cenario === 'mcp-so-sondagem') {
        assert.match(fim?.falha_certificacao ?? '', /sem comprovação para docs/);
      }
      if (cenario === 'mcp-sem-uso') {
        assert.match(execucao.saida, /sem comprovação para docs/);
        assert.equal((await f.rodar(args)).codigo, 0);
        assert.equal((await f.chamadas()).filter((c) => c.method === 'turn/start').length, 2);
      }
      if (cenario === 'skill-sem-evidencia') {
        assert.match(execucao.saida, /sem comprovação para guia/);
      }
    });
  }
});

test('Codex diagnostica o pré-requisito da skill antes do turno ou na evidência da sessão', posix, async (t) => {
  for (const cenario of ['dependencia-presente', 'dependencia-nome-oficial', 'dependencia-ausente', 'dependencia-sem-mcp', 'dependencia-durante', 'dependencia-bloqueada']) {
    await t.test(cenario, async (sub) => {
      const f = await preparar(sub, cenario);
      const global = path.join(f.home, '.agents/skills');
      const skill = path.join(global, 'typescript-best-practices/SKILL.md');
      const nome = cenario === 'dependencia-nome-oficial' ? 'principle-type-system-discipline' : 'type-system-discipline';
      const dependencia = path.join(global, nome, 'SKILL.md');
      await mkdir(path.dirname(skill), { recursive: true });
      const durante = ['dependencia-durante', 'dependencia-bloqueada'].includes(cenario);
      await writeFile(skill, durante
        ? 'Siga os pré-requisitos detalhados nas referências da skill.'
        : 'Apply the **type-system-discipline** principle skill first; this skill grounds it in TypeScript syntax.');
      if (['dependencia-presente', 'dependencia-nome-oficial'].includes(cenario)) {
        await mkdir(path.dirname(dependencia), { recursive: true });
        await writeFile(dependencia, '# Disciplina de tipos');
      }
      const tarefa = path.join(f.feature, 'task-1.md');
      const anterior = cenario === 'dependencia-bloqueada' ? `
## 8. Evidências
### Evidência de Skills e MCPs
| typescript-best-practices | SKILL | GLOBAL | CARREGADO E UTILIZADO | Passo anterior | Evidência histórica |

### Nova sessão
` : '';
      await writeFile(tarefa, (await readFile(tarefa, 'utf8')) + anterior + `
## 9. Skills e MCPs
| Nome | Tipo | Origem | Ferramenta |
| --- | --- | --- | --- |
| typescript-best-practices | SKILL | GLOBAL | |
| context7 | MCP | GLOBAL | query-docs |
`);
      const antesDoTurno = ['dependencia-ausente', 'dependencia-sem-mcp'].includes(cenario);
      const execucao = await f.rodar([
        ...(cenario === 'dependencia-sem-mcp' ? ['--skip-preflight'] : []), '--tasks', '1', '--stop-on-failure',
      ]);
      const chamadas = await f.chamadas();
      const turno = chamadas.find((c) => c.method === 'turn/start');
      const fim = (await f.eventos()).find((evento) => evento.event === 'end');
      if (antesDoTurno) {
        assert.equal(execucao.codigo, 1, execucao.saida);
        assert.match(execucao.saida, /type-system-discipline/);
        if (cenario === 'dependencia-ausente') {
          assert.equal(execucao.saida.split('\n').filter((linha) => linha.includes('Pré-requisito obrigatório')).length, 1);
        }
        assert.equal(turno, undefined);
        assert.ok(!chamadas.some((c) => c.method === 'mcpServerStatus/list'));
        assert.match(await readFile(tarefa, 'utf8'), /\| TODO \|/);
        return;
      }
      assert.equal(execucao.codigo, 0, execucao.saida);
      assert.ok(turno);
      assert.equal(fim?.exit_code, 0);
      assert.equal(fim?.sem_certificacao, durante);
      if (durante) {
        assert.deepEqual(fim?.chamadas_mcp, ['resolve-library-id', 'query-docs'].map((ferramenta) => ({
          servidor: 'context7', ferramenta, resultado: 'sucesso',
        })));
        assert.match(fim?.falha_certificacao ?? '', /type-system-discipline.*ausente/);
        assert.match(await readFile(tarefa, 'utf8'), /\| TODO \|/);
      } else {
        assert.deepEqual((turno.params.input as unknown[]).slice(1), [
          { type: 'skill', name: nome, path: dependencia },
          { type: 'skill', name: 'typescript-best-practices', path: skill },
        ]);
      }
    });
  }
});

test('Codex constrói e reutiliza o contexto por padrão e respeita --no-context-pack', posix, async (t) => {
  const f = await preparar(t, 'contexto', true);
  const arquivo = path.join(f.feature, 'contexto-execucao.md');
  const opcoes = ['--effort', 'high'];
  const semContexto = await f.rodar([...opcoes, '--no-context-pack']);
  assert.equal(semContexto.codigo, 0, semContexto.saida);
  await assert.rejects(readFile(arquivo, 'utf8'), { code: 'ENOENT' });
  const semContextoChamadas = await f.chamadas();
  assert.equal(semContextoChamadas.filter((c) => c.method === 'turn/start').length, 2, semContexto.saida);
  assert.ok(semContextoChamadas.every((c) => c.params?.developerInstructions === undefined));

  const construindo = await f.rodar(opcoes);
  assert.equal(construindo.codigo, 0, construindo.saida);
  const conteudo = await readFile(arquivo, 'utf8');
  const aposConstrucao = (await f.chamadas()).slice(semContextoChamadas.length);
  assert.ok(aposConstrucao.filter((c) => c.method === 'thread/start').every(
    (c) => c.params.sandbox === 'danger-full-access' && c.params.approvalPolicy === 'never'
  ));
  const turnos = aposConstrucao.filter((c) => c.method === 'turn/start');
  assert.equal(turnos.length, 3);
  assert.ok(turnos.every((c) => c.params.effort === 'high'));
  assert.deepEqual(aposConstrucao.filter((c) => c.method === 'thread/start').map((c) =>
    c.params.developerInstructions), [undefined, undefined, `${AVISO_CONTEXTO_INJETADO}\n\n${conteudo}`, `${AVISO_CONTEXTO_INJETADO}\n\n${conteudo}`]);

  const reutilizando = await f.rodar(opcoes);
  assert.equal(reutilizando.codigo, 0, reutilizando.saida);
  const chamadasReuso = (await f.chamadas()).slice(semContextoChamadas.length + aposConstrucao.length);
  assert.equal(chamadasReuso.filter((c) => c.method === 'turn/start').length, 2);
  assert.deepEqual(chamadasReuso.filter((c) => c.method === 'thread/start').map((c) =>
    c.params.developerInstructions), [undefined, `${AVISO_CONTEXTO_INJETADO}\n\n${conteudo}`, `${AVISO_CONTEXTO_INJETADO}\n\n${conteudo}`]);
});

test('a CLI compilada usa o procedimento do pacote e mantém uma sessão independente por tarefa', posix, async (t) => {
  const f = await preparar(t, 'pacote');
  const execucao = await f.rodar();
  assert.equal(execucao.codigo, 0, execucao.saida);
  const chamadas = await f.chamadas();
  assert.equal(chamadas.filter((c) => c.method === 'account/read').length, 1);
  const sessoes = chamadas.filter((c) => c.method === 'thread/start');
  assert.equal(sessoes.length, 3);
  assert.equal(sessoes[0].params.ephemeral, true);
  assert.ok(sessoes.every((s) => s.params.sandbox === 'danger-full-access'));
  const turnos = chamadas.filter((c) => c.method === 'turn/start');
  assert.equal(turnos.length, 2);
  for (const [i, turno] of turnos.entries()) {
    assert.equal(turno.params.effort, undefined);
    assert.equal(turno.params.threadId, `thread-${turno.pid}`);
    const entrada = turno.params.input;
    assert.ok(Array.isArray(entrada));
    const prompt = entrada[0].text;
    assert.ok(prompt.includes(JSON.stringify(path.join(f.feature, `task-${i + 1}.md`))));
    assert.ok(prompt.includes('CERTIFICACAO'));
    assert.ok(prompt.includes('Referência PRD'));
    assert.ok(prompt.includes(path.join(f.cwd, 'AGENTS.md')));
    assert.doesNotMatch(prompt, /\{\{/);
  }
  const eventos = await f.eventos();
  const fins = eventos.filter((e) => e.event === 'end');
  assert.equal(fins.length, 2);
  assert.notEqual(fins[0].session_id, fins[1].session_id);
  for (const fim of fins) {
    assert.equal(fim.subtype, 'completed');
    assert.equal(fim.model_solicitado, 'modelo-x');
    assert.equal(fim.modelos_reportados, 'modelo-x');
    assert.equal(fim.tokens_gastos_task, 130);
    assert.equal(fim.input_tokens, 55);
    assert.equal(fim.cache_read_input_tokens, 40);
    assert.equal(fim.cache_creation_input_tokens, 5);
    assert.equal(fim.output_tokens, 20);
    assert.equal(fim.reasoning_tokens, 10);
  }
  assert.equal(eventos.find((e) => e.event === 'run_end')?.tokens_gastos_total, 260);
  const arquivos = await readdir(f.logs);
  assert.ok(arquivos.some((a) => /^run_.*\.jsonl$/.test(a)));
  const stderr = arquivos.find((a) => /^run_.*\.stderr$/.test(a));
  assert.ok(stderr);
  assert.match(await readFile(path.join(f.logs, stderr), 'utf8'), /diagnóstico controlado/);
});

test('Codex explícito sobrepõe a preferência somente no lote e simula sem iniciar turno', posix, async (t) => {
  const f = await preparar(t);
  const homeAnterior = process.env.HOME;
  process.env.HOME = f.home;
  try {
    await new GlobalConfigService().setProjectTool('projeto', 'opencode');
  } finally {
    if (homeAnterior === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = homeAnterior;
    }
  }
  const emCodex = await f.rodar(['--dry-run', '--max-budget-usd', '1']);
  assert.equal(emCodex.codigo, 0, emCodex.saida);
  assert.match(emCodex.saida, /danger-full-access/);
  assert.match(emCodex.saida, /--max-budget-usd indisponível/);
  assert.ok(!(await f.chamadas()).some((c) => c.method === 'turn/start'));
  const eventos = await f.eventos();
  assert.equal(eventos.find((e) => e.event === 'run_start')?.tool, 'codex');
  assert.equal(eventos.find((e) => e.event === 'confirmacao_execucao')?.motivo_pulo, 'dry_run');
  assert.ok(eventos.some((e) => e.event === 'end' && e.subtype === 'dry_run'));
  const semOpcao = await f.rodar(['--dry-run', '--skip-preflight', '--no-context-pack'], false);
  assert.equal(semOpcao.codigo, 0, semOpcao.saida);
  assert.match(semOpcao.saida, /dry-run: opencode/);
  assert.equal(normalizeToolSlug('codex'), null);
});

test('preflight Codex sem inferência e com diagnósticos dos pré-requisitos', posix, async (t) => {
  for (const [cenario, esperado] of Object.entries({
    sucesso: /danger-full-access/, binario: /não encontrada|nao encontrada/, versao: /identificar a versão/,
    git: /repositório Git/, procedimento: /Procedimento empacotado/, credencial: /Autenticação indisponível/,
    politica: /recusou thread\/start/, 'sandbox-alterada': /não confirmou a sandbox/,
  })) {
    await t.test(cenario, async (sub) => {
      const f = await preparar(sub, cenario);
      const resultado = await f.rodar(['--preflight']);
      assert.equal(resultado.codigo, cenario === 'sucesso' ? 0 : 1, resultado.saida);
      assert.match(resultado.saida, esperado);
      assert.ok(!(await f.chamadas()).some((c) => c.method === 'turn/start'));
    });
  }
  const f = await preparar(t);
  for (const extra of [['--allow', 'Read'], ['--permission-mode', 'auto'], ['--permission-mode', '']]) {
    const resultado = await f.rodar(extra);
    assert.equal(resultado.codigo, 1, resultado.saida);
    assert.match(resultado.saida, /Codex não aceita/);
  }
  assert.equal((await f.rodar(['--preflight', '--skip-preflight'])).codigo, 0);
  assert.deepEqual(await f.chamadas(), []);
});

test('resolução e redirecionamento reportam modelos na ordem; falhas mantêm a política do lote', posix, async (t) => {
  for (const [cenario, subtype] of Object.entries({
    divergencia: 'completed', reroute: 'completed', 'sem-modelo': 'protocol_error',
    rpc: 'rpc_error', spawn: 'spawn_failed', saida: 'process_exit', sinal: 'signal',
    truncado: 'protocol_error', timeout: 'timeout',
  })) {
    await t.test(cenario, async (sub) => {
      const f = await preparar(sub, cenario);
      const resultado = await f.rodar(['--skip-preflight', '--stop-on-failure', '--effort', 'high']);
      assert.equal(resultado.codigo, subtype === 'completed' ? 0 : 1, resultado.saida);
      const fins = (await f.eventos()).filter((e) => e.event === 'end');
      assert.equal(fins.length, subtype === 'completed' ? 2 : 1);
      assert.equal(fins[0].subtype, subtype);
      const chamadas = await f.chamadas();
      assert.ok(!chamadas.some((c) => c.method === 'account/read'));
      if (cenario === 'sem-modelo') {
        assert.ok(!chamadas.some((c) => c.method === 'turn/start'));
      }
      if (cenario === 'divergencia' || cenario === 'reroute') {
        assert.match(resultado.saida, cenario === 'divergencia' ? /resolveu o modelo/ : /redirecionamento/);
        assert.equal(fins[0].modelos_reportados,
          cenario === 'divergencia' ? 'modelo-resolvido' : 'modelo-x, modelo-y, modelo-z');
        assert.equal(chamadas.find((c) => c.method === 'turn/start')?.params.effort, 'high');
      }
    });
  }
});

test('o lote segue para a próxima tarefa depois de falha sem --stop-on-failure', posix, async (t) => {
  const f = await preparar(t, 'continuar');
  const execucao = await f.rodar(['--skip-preflight']);
  assert.equal(execucao.codigo, 0, execucao.saida);
  const fins = (await f.eventos()).filter((e) => e.event === 'end');
  assert.deepEqual(fins.map((e) => e.subtype), ['rpc_error', 'completed']);
});

test('SIGINT interrompe o turno, encerra o filho direto e mantém o histórico parcial', posix, async (t) => {
  const f = await preparar(t, 'cancelar');
  const filho = f.abrir(['--skip-preflight'], true);
  t.after(() => { if (filho.exitCode === null) { filho.kill('SIGKILL'); } });
  const capturado = capturar(filho);
  const limite = Date.now() + 5000;
  while (!(await f.chamadas()).some((c) => c.method === 'turn/start')) {
    assert.ok(Date.now() < limite, 'turno não iniciou');
    await esperar(20);
  }
  await esperar(100);
  filho.kill('SIGINT');
  const resultado = await capturado;
  assert.equal(resultado.codigo, 130, resultado.saida);
  const chamadas = await f.chamadas();
  assert.equal(chamadas.filter((c) => c.method === 'turn/start').length, 1);
  const interrupcao = chamadas.find((c) => c.method === 'turn/interrupt');
  assert.ok(interrupcao);
  assert.throws(() => process.kill(interrupcao.pid, 0), { code: 'ESRCH' });
  const eventos = await f.eventos();
  assert.ok(eventos.some((e) => e.event === 'interrompido'));
  assert.ok(!eventos.some((e) => e.event === 'end'));
  assert.equal(eventos.find((e) => e.event === 'run_end')?.tasks_executadas, 0);
});

test('Codex ignora pacote existente em directed e envia apenas a seção de authored', posix, async t => {
  const f = await preparar(t, 'sucesso', true);
  await writeFile(path.join(f.feature, 'contexto-execucao.md'), 'CONTEUDO OBSOLETO');
  await writeFile(path.join(f.feature, 'task-1.md'), '# Task: 1.0 - Exemplo\n| **Status** | TODO |\n### Contexto específico\nTrecho autoral');
  const dirigido = await f.rodar(['--no-context-pack', '--tasks', '1']);
  assert.equal(dirigido.codigo, 0, dirigido.saida);
  const chamadas = await f.chamadas();
  assert.match(JSON.stringify(chamadas), /CONTEXTO DIRIGIDO/);
  assert.doesNotMatch(JSON.stringify(chamadas), /CONTEUDO OBSOLETO/);
  await writeFile(path.join(f.feature, 'task-2.md'), '# Task: 2.0 - Exemplo\n| **Status** | TODO |\n### Contexto específico\nTrecho autoral');
  const autoral = await f.rodar(['--context-strategy', 'authored', '--tasks', '2']);
  assert.equal(autoral.codigo, 0, autoral.saida);
  const novas = (await f.chamadas()).slice(chamadas.length);
  assert.ok(novas.some(c => String(c.params?.developerInstructions).includes('Trecho autoral')));
  assert.doesNotMatch(JSON.stringify(novas), /CONTEUDO OBSOLETO/);
});
