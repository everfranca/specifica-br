import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

import { FileService, COMANDOS_HISTORICOS } from '../dist/utils/file-service.js';

const MENSAGEM_PERMISSAO = 'Erro: Sem permissão para remover os comandos legados.';

let homeOriginal: string | undefined;
let xdgOriginal: string | undefined;
let tmpHome: string;
let tmpConfig: string;

const ehRoot = typeof process.getuid === 'function' && process.getuid() === 0;

beforeEach(async () => {
  homeOriginal = process.env.HOME;
  xdgOriginal = process.env.XDG_CONFIG_HOME;
  tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), 'fsl-home-'));
  tmpConfig = await fs.mkdtemp(path.join(os.tmpdir(), 'fsl-config-'));
  process.env.HOME = tmpHome;
  process.env.XDG_CONFIG_HOME = tmpConfig;
});

afterEach(async () => {
  if (homeOriginal === undefined) {
    delete process.env.HOME;
  } else {
    process.env.HOME = homeOriginal;
  }

  if (xdgOriginal === undefined) {
    delete process.env.XDG_CONFIG_HOME;
  } else {
    process.env.XDG_CONFIG_HOME = xdgOriginal;
  }

  await fs.remove(tmpHome);
  await fs.remove(tmpConfig);
});

function novoServico(): FileService {
  return new FileService();
}

function dirClaude(): string {
  return path.join(tmpHome, '.claude', 'commands');
}

function dirCursor(): string {
  return path.join(tmpHome, '.cursor', 'commands');
}

function dirOpenCode(): string {
  return path.join(tmpConfig, 'opencode', 'command');
}

async function criarArquivos(dir: string, nomes: string[]): Promise<void> {
  await fs.ensureDir(dir);

  for (const nome of nomes) {
    await fs.writeFile(path.join(dir, nome), 'conteudo antigo', 'utf-8');
  }
}

function capturarLogs(): { logs: string[]; restaurar: () => void } {
  const logs: string[] = [];
  const original = console.log;

  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };

  return {
    logs,
    restaurar: () => {
      console.log = original;
    }
  };
}

test('varredura detecta apenas os 7 nomes historicos e ignora terceiros', async () => {
  await criarArquivos(dirClaude(), [...COMANDOS_HISTORICOS, 'comando-terceiro.md', 'outro.md']);

  const legados = await novoServico().scanGlobalLegacyCommands();

  assert.strictEqual(legados.length, 1);
  assert.strictEqual(legados[0]?.dir, dirClaude());
  assert.deepStrictEqual([...(legados[0]?.arquivos ?? [])].sort(), [...COMANDOS_HISTORICOS].sort());
});

test('varredura devolve lista vazia quando nao ha legados', async () => {
  await criarArquivos(dirClaude(), ['comando-terceiro.md']);

  const legados = await novoServico().scanGlobalLegacyCommands();

  assert.deepStrictEqual(legados, []);
});

test('varredura inspeciona o diretorio do OpenCode via XDG_CONFIG_HOME', async () => {
  await criarArquivos(dirOpenCode(), ['executar-task.md']);

  const legados = await novoServico().scanGlobalLegacyCommands();

  assert.strictEqual(legados.length, 1);
  assert.strictEqual(legados[0]?.dir, dirOpenCode());
  assert.deepStrictEqual(legados[0]?.arquivos, ['executar-task.md']);
});

test('varredura pula diretorio ilegivel em silencio', { skip: ehRoot }, async () => {
  await criarArquivos(dirCursor(), ['gerar-prd.md']);

  const servico = novoServico();
  await fs.chmod(dirCursor(), 0o000);

  try {
    const legados = await servico.scanGlobalLegacyCommands();
    assert.deepStrictEqual(legados, []);
  } finally {
    await fs.chmod(dirCursor(), 0o700);
  }
});

test('remocao apaga apenas os legados e preserva o diretorio com terceiros', async () => {
  const servico = novoServico();
  await criarArquivos(dirClaude(), [...COMANDOS_HISTORICOS, 'comando-terceiro.md']);

  const legados = await servico.scanGlobalLegacyCommands();
  const removidos = await servico.removeGlobalLegacyCommands(legados);

  assert.deepStrictEqual(
    removidos.sort(),
    COMANDOS_HISTORICOS.map(nome => path.join(dirClaude(), nome)).sort()
  );
  assert.deepStrictEqual(await fs.readdir(dirClaude()), ['comando-terceiro.md']);
});

test('remocao apaga o diretorio que fica vazio', async () => {
  const servico = novoServico();
  await criarArquivos(dirClaude(), ['gerar-prd.md', 'executar-task.md']);

  const legados = await servico.scanGlobalLegacyCommands();
  const removidos = await servico.removeGlobalLegacyCommands(legados);

  assert.strictEqual(removidos.length, 2);
  assert.strictEqual(await fs.pathExists(dirClaude()), false);
});

test('remocao ignora nomes fora da lista historica', async () => {
  const servico = novoServico();
  await criarArquivos(dirClaude(), ['comando-terceiro.md']);

  const removidos = await servico.removeGlobalLegacyCommands([
    { dir: dirClaude(), arquivos: ['comando-terceiro.md'] }
  ]);

  assert.deepStrictEqual(removidos, []);
  assert.deepStrictEqual(await fs.readdir(dirClaude()), ['comando-terceiro.md']);
});

test('remocao imprime confirmacao com o home abreviado', async () => {
  const servico = novoServico();
  await criarArquivos(dirClaude(), ['gerar-prd.md']);
  const legados = await servico.scanGlobalLegacyCommands();

  const captura = capturarLogs();

  try {
    await servico.removeGlobalLegacyCommands(legados);
  } finally {
    captura.restaurar();
  }

  assert.deepStrictEqual(captura.logs, ['Removido: ~/.claude/commands/gerar-prd.md']);
});

test('remocao sem permissao aborta com a mensagem nominal', { skip: ehRoot }, async () => {
  const servico = novoServico();
  await criarArquivos(dirClaude(), ['gerar-prd.md']);
  const legados = await servico.scanGlobalLegacyCommands();

  await fs.chmod(dirClaude(), 0o500);

  try {
    await assert.rejects(servico.removeGlobalLegacyCommands(legados), { message: MENSAGEM_PERMISSAO });
  } finally {
    await fs.chmod(dirClaude(), 0o700);
  }
});
