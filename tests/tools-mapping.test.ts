import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { FileService } from '../dist/utils/file-service.js';

const RAIZ_PROJETO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAMINHO_MAPPING = path.join(RAIZ_PROJETO, 'src', 'assets', 'tools-mapping.json');

let cwdOriginal: string;
let dirTemp: string;

beforeEach(async () => {
  cwdOriginal = process.cwd();
  dirTemp = await fs.mkdtemp(path.join(os.tmpdir(), 'tools-mapping-'));
  process.chdir(dirTemp);
});

afterEach(async () => {
  process.chdir(cwdOriginal);
  await fs.remove(dirTemp);
});

test('tools-mapping.json v2 tem 6 ferramentas apenas com skills e templates', () => {
  const mappings = JSON.parse(readFileSync(CAMINHO_MAPPING, 'utf-8'));

  assert.equal(mappings.length, 6);

  for (const entrada of mappings) {
    assert.equal(entrada.commands, undefined, `${entrada.name} nao pode mapear comandos distribuidos`);
    assert.equal(entrada.legacyCommands, undefined, `${entrada.name} nao pode mapear comandos legados`);
    assert.equal(entrada.global.commands, undefined, `${entrada.name} nao pode mapear comandos globais`);
    assert.equal(typeof entrada.skills, 'string');
    assert.equal(typeof entrada.templates, 'string');
    assert.equal(entrada.global.skills.base, 'home');
    assert.equal(typeof entrada.global.skills.path, 'string');
  }

  const codex = mappings.find((m: { name: string }) => m.name === 'Codex');

  assert.ok(codex, 'entrada do Codex ausente');
  assert.equal(codex.skills, '.agents/skills/');
  assert.equal(codex.templates, 'specs/templates/');
  assert.equal(codex.global.skills.base, 'home');
  assert.equal(codex.global.skills.path, '.agents/skills/');
});

test('loadToolsMapping valida e devolve as 6 entradas', async () => {
  const fileService = new FileService();
  const mappings = await fileService.loadToolsMapping();

  assert.equal(mappings.length, 6);
  assert.ok(mappings.some((m) => m.name === 'Codex'));
});

test('loadToolsMapping ignora campos de comandos presentes em arquivo editado pelo usuario', async () => {
  const sandbox = path.join(dirTemp, 'sandbox');
  await fs.ensureDir(path.join(sandbox, 'utils'));
  await fs.ensureSymlink(
    path.join(RAIZ_PROJETO, 'node_modules'),
    path.join(sandbox, 'node_modules'),
    'dir'
  );
  await fs.copy(
    path.join(RAIZ_PROJETO, 'dist', 'utils', 'file-service.js'),
    path.join(sandbox, 'utils', 'file-service.js')
  );
  await fs.copy(
    path.join(RAIZ_PROJETO, 'dist', 'utils', 'path-resolver.js'),
    path.join(sandbox, 'utils', 'path-resolver.js')
  );
  await fs.writeFile(
    path.join(sandbox, 'package.json'),
    JSON.stringify({ type: 'module' }),
    'utf-8'
  );

  const mappings = JSON.parse(readFileSync(CAMINHO_MAPPING, 'utf-8'));
  mappings[0].commands = '.claude/commands/';
  mappings[0].legacyCommands = '.claude/commands-legacy/';
  mappings[0].global.commands = { base: 'home', path: '.claude/commands/' };
  await fs.writeFile(
    path.join(sandbox, 'tools-mapping.json'),
    JSON.stringify(mappings),
    'utf-8'
  );

  const modulo = await import(
    pathToFileURL(path.join(sandbox, 'utils', 'file-service.js')).href
  ) as { FileService: new () => FileService };
  const fileService = new modulo.FileService();
  const carregado = await fileService.loadToolsMapping();

  assert.equal(carregado.length, 6);
});

test('diretorio ~/.agents/skills/ compartilhado e deduplicado entre Gemini CLI, OpenCode e Codex', async () => {
  const fileService = new FileService();
  const mappings = await fileService.loadToolsMapping();
  const alvo = mappings.filter((m) => ['Gemini CLI', 'OpenCode', 'Codex'].includes(m.name));

  const targets = fileService.resolveTargets(alvo, 'global', false);

  const skills = targets.filter((t) => t.kind === 'skills');
  assert.equal(skills.length, 1, 'skills deveriam gerar um unico target deduplicado');
  assert.deepEqual(skills[0].tools, ['Gemini CLI', 'OpenCode', 'Codex']);
  assert.ok(
    targets.every((t) => t.kind === 'skills'),
    'a instalacao nao pode gerar target de comandos'
  );
});

test('templates so viram target quando a flag --templates esta ativa', async () => {
  const fileService = new FileService();
  const mappings = await fileService.loadToolsMapping();
  const claude = mappings.filter((m) => m.name === 'ClaudeCode');

  const semFlag = fileService.resolveTargets(claude, 'local', false);
  assert.equal(semFlag.filter((t) => t.kind === 'templates').length, 0);

  const comFlag = fileService.resolveTargets(claude, 'local', true);
  const templates = comFlag.filter((t) => t.kind === 'templates');
  assert.equal(templates.length, 1);
  assert.equal(templates[0].dir, path.join(dirTemp, 'specs/templates/'));
});
