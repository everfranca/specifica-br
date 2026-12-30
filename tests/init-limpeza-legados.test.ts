import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import prompts from 'prompts';
import { runInitCommand } from '../dist/commands/init.js';

const FERRAMENTAS = ['ClaudeCode', 'OpenCode', 'Codex'];
const SKILL = '.claude/skills/gerar-prd/SKILL.md';
const TEMPLATE = 'specs/templates/prd-template.md';
const ORIGINAL = process.cwd();
let home: string;
let logs: string[];

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'init-escopo-'));
  process.chdir(home);
  mock.method(os, 'homedir', () => home);
  logs = [];
  mock.method(console, 'log', (...args: unknown[]) => {
    logs.push(args.join(' '));
  });
});

afterEach(async () => {
  mock.restoreAll();
  process.chdir(ORIGINAL);
  await fs.remove(home);
});

test('init em HOME instala e atualiza os dois destinos sem oferecer limpeza', async () => {
  const legado = '.claude/commands/gerar-prd.md';
  await fs.outputFile(legado, 'legado');
  for (let rodada = 0; rodada < 2; rodada++) {
    prompts.inject([FERRAMENTAS, true]);
    await runInitCommand();
    for (const dir of ['.claude/skills', '.agents/skills']) {
      assert.equal((await fs.readdir(dir)).length, 11);
      const arquivo = path.join(dir, 'gerar-prd/SKILL.md');
      assert.match(await fs.readFile(arquivo, 'utf8'), /gerar-prd/);
      await fs.writeFile(arquivo, 'anterior');
    }
  }
  assert.equal(await fs.readFile(legado, 'utf8'), 'legado');
  assert.doesNotMatch(logs.join('\n'), /instalação antiga|comandos legados|serão sobrescritos/i);
});

test('init global preserva a instalação local e os arquivos extras no destino', async () => {
  const extra = path.join(home, '.claude/skills/gerar-prd/pessoal.md');
  await fs.outputFile(extra, '{{SKILL_DIR}}');
  await fs.ensureDir('projeto');
  process.chdir('projeto');
  await fs.outputFile(SKILL, 'local');
  prompts.inject([FERRAMENTAS, true]);
  await runInitCommand();
  assert.equal(await fs.readFile(SKILL, 'utf8'), 'local');
  assert.equal(await fs.readFile(extra, 'utf8'), '{{SKILL_DIR}}');
  assert.doesNotMatch(logs.join('\n'), /instalação antiga/i);
});

test('init local ignora arquivos de terceiros e ferramentas não selecionadas', async () => {
  const terceiro = '.claude/skills/externa/SKILL.md';
  await fs.outputFile(terceiro, '{{SKILL_DIR}}');
  await fs.outputFile('.agents/skills/gerar-prd/SKILL.md', 'outro');
  prompts.inject([['ClaudeCode'], true]);
  await runInitCommand({ local: true });
  assert.equal(await fs.pathExists(SKILL), true);
  assert.equal(await fs.readFile(terceiro, 'utf8'), '{{SKILL_DIR}}');
  assert.doesNotMatch(logs.join('\n'), /serão sobrescritos/);
});

test('init local identifica conflitos aninhados e só copia após autorização', async () => {
  const arquivo = '.claude/skills/gerar-prd/assets/prd-template.md';
  await fs.outputFile(arquivo, 'personalizado');
  prompts.inject([FERRAMENTAS, true, false]);
  await runInitCommand({ local: true });
  assert.ok(logs.some(line => line.includes(path.normalize(arquivo))));
  assert.equal(await fs.readFile(arquivo, 'utf8'), 'personalizado');
  assert.equal(await fs.pathExists(SKILL), false);
  assert.equal(await fs.pathExists('.agents'), false);

  prompts.inject([FERRAMENTAS, true, true]);
  await runInitCommand({ local: true });
  assert.notEqual(await fs.readFile(arquivo, 'utf8'), 'personalizado');
  assert.equal(await fs.pathExists(SKILL), true);
});

for (const local of [true, false]) {
  test(`init ${local ? 'local' : 'global'} protege templates do projeto antes de copiar`, async () => {
    await fs.outputFile(TEMPLATE, 'personalizado');
    prompts.inject([FERRAMENTAS, true, false]);
    await runInitCommand({ local, templates: true });
    assert.equal(await fs.readFile(TEMPLATE, 'utf8'), 'personalizado');
    assert.equal(await fs.pathExists(SKILL), false);
  });
}
