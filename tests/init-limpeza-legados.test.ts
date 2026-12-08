import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

import { executarLimpezaDeLegadosGlobais } from '../dist/commands/init.js';
import { FileService } from '../dist/utils/file-service.js';
import { GlobalConfigService } from '../dist/utils/global-config-service.js';

const PERGUNTA =
  'Remover os comandos legados do specifica-br dos diretórios globais?';
const MENSAGEM_CANCELAMENTO = 'Operação cancelada pelo usuário.';
const MENSAGEM_PERMISSAO = 'Erro: Sem permissão para remover os comandos legados.';
const TRECHO_AVISO = 'Aviso: não foi possível gravar o marcador';

const ehRoot = typeof process.getuid === 'function' && process.getuid() === 0;

let homeOriginal: string | undefined;
let xdgOriginal: string | undefined;
let tmpHome: string;
let logs: string[];
let logOriginal: (...args: unknown[]) => void;
let erroOriginal: (...args: unknown[]) => void;

beforeEach(async () => {
  homeOriginal = process.env.HOME;
  xdgOriginal = process.env.XDG_CONFIG_HOME;
  tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), 'init-limpeza-'));
  process.env.HOME = tmpHome;
  process.env.XDG_CONFIG_HOME = path.join(tmpHome, '.config');

  logs = [];
  logOriginal = console.log;
  erroOriginal = console.error;
  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
  console.error = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
});

afterEach(async () => {
  console.log = logOriginal;
  console.error = erroOriginal;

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
});

function dirClaude(): string {
  return path.join(tmpHome, '.claude', 'commands');
}

function dirConfig(): string {
  return path.join(tmpHome, '.specifica-br');
}

async function criarLegados(nomes: string[]): Promise<void> {
  await fs.ensureDir(dirClaude());

  for (const nome of nomes) {
    await fs.writeFile(path.join(dirClaude(), nome), 'conteudo antigo', 'utf-8');
  }
}

function criarConfirmar(resposta: boolean | undefined): {
  mensagens: string[];
  confirmar: (mensagem: string) => Promise<boolean | undefined>;
} {
  const mensagens: string[] = [];

  return {
    mensagens,
    confirmar: async (mensagem: string) => {
      mensagens.push(mensagem);
      return resposta;
    }
  };
}

function ocorrenciasAviso(): number {
  return logs.filter(linha => linha.includes(TRECHO_AVISO)).length;
}

test('com legados e marcador ausente faz exatamente 1 pergunta e remove ao confirmar', async () => {
  await criarLegados(['gerar-prd.md', 'executar-task.md']);

  const entrada = {
    fileService: new FileService(),
    configService: new GlobalConfigService()
  };
  const confirmacao = criarConfirmar(true);

  await executarLimpezaDeLegadosGlobais({ ...entrada, confirmar: confirmacao.confirmar });

  assert.strictEqual(confirmacao.mensagens.length, 1);
  assert.strictEqual(confirmacao.mensagens[0], PERGUNTA);

  const texto = logs.join('\n');
  assert.ok(texto.includes('~/.claude/commands'));
  assert.ok(texto.includes('(2 arquivo(s))'));
  assert.ok(texto.includes('gerar-prd.md'));
  assert.ok(texto.includes('executar-task.md'));

  assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), false);
  assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'executar-task.md')), false);
  assert.strictEqual(await fs.pathExists(dirClaude()), false);

  assert.strictEqual(await entrada.configService.getLimpezaComandosLegadosRespondida(), true);
});

test('resposta negativa nao remove nada, grava o marcador e nao emite mensagem adicional', async () => {
  await criarLegados(['gerar-prd.md']);

  const configService = new GlobalConfigService();
  const confirmacao = criarConfirmar(false);

  await executarLimpezaDeLegadosGlobais({
    fileService: new FileService(),
    configService,
    confirmar: confirmacao.confirmar
  });

  assert.strictEqual(confirmacao.mensagens.length, 1);
  assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), true);
  assert.ok(!logs.some(linha => linha.includes('Removido:')));
  assert.strictEqual(await configService.getLimpezaComandosLegadosRespondida(), true);
});

test('cancelamento lanca a mensagem nominal sem remover e sem gravar o marcador', async () => {
  await criarLegados(['gerar-prd.md']);

  const configService = new GlobalConfigService();
  const confirmacao = criarConfirmar(undefined);

  await assert.rejects(
    executarLimpezaDeLegadosGlobais({
      fileService: new FileService(),
      configService,
      confirmar: confirmacao.confirmar
    }),
    { message: MENSAGEM_CANCELAMENTO }
  );

  assert.strictEqual(confirmacao.mensagens.length, 1);
  assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), true);
  assert.strictEqual(await fs.pathExists(path.join(dirConfig(), 'config.json')), false);
});

test('marcador true nao varre os diretorios globais nem faz a pergunta', async () => {
  const configService = new GlobalConfigService();
  await configService.setLimpezaComandosLegadosRespondida();

  await fs.ensureDir(path.join(tmpHome, '.claude'));
  await fs.writeFile(dirClaude(), 'arquivo regular no lugar do diretorio', 'utf-8');

  const confirmacao = criarConfirmar(true);

  await executarLimpezaDeLegadosGlobais({
    fileService: new FileService(),
    configService,
    confirmar: confirmacao.confirmar
  });

  assert.strictEqual(confirmacao.mensagens.length, 0);
  assert.strictEqual(await configService.getLimpezaComandosLegadosRespondida(), true);
});

test('sem legados nao pergunta e nao grava o marcador', async () => {
  await criarLegados([]);

  const configService = new GlobalConfigService();
  const confirmacao = criarConfirmar(true);

  await executarLimpezaDeLegadosGlobais({
    fileService: new FileService(),
    configService,
    confirmar: confirmacao.confirmar
  });

  assert.strictEqual(confirmacao.mensagens.length, 0);
  assert.strictEqual(await fs.pathExists(path.join(dirConfig(), 'config.json')), false);
});

test('falha de gravacao do marcador emite o aviso unico e conclui', { skip: ehRoot }, async () => {
  await criarLegados(['gerar-prd.md']);

  const configService = new GlobalConfigService();
  await fs.ensureDir(dirConfig());
  await fs.chmod(dirConfig(), 0o500);

  try {
    const confirmacao = criarConfirmar(true);

    await executarLimpezaDeLegadosGlobais({
      fileService: new FileService(),
      configService,
      confirmar: confirmacao.confirmar
    });

    assert.strictEqual(confirmacao.mensagens.length, 1);
    assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), false);
    assert.strictEqual(ocorrenciasAviso(), 1);
  } finally {
    await fs.chmod(dirConfig(), 0o700);
  }
});

test('falha de leitura do marcador e tratada como nao respondido com aviso unico', async () => {
  await criarLegados(['gerar-prd.md']);

  const configService = new GlobalConfigService();
  await fs.ensureDir(dirConfig());
  await fs.writeFile(path.join(dirConfig(), 'config.json'), '{ json invalido', 'utf-8');

  const confirmacao = criarConfirmar(true);

  await executarLimpezaDeLegadosGlobais({
    fileService: new FileService(),
    configService,
    confirmar: confirmacao.confirmar
  });

  assert.strictEqual(confirmacao.mensagens.length, 1);
  assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), false);
  assert.strictEqual(ocorrenciasAviso(), 1);
});

test('erro de permissao na remocao propaga a mensagem nominal sem gravar o marcador', { skip: ehRoot }, async () => {
  await criarLegados(['gerar-prd.md']);
  await fs.chmod(dirClaude(), 0o500);

  try {
    const configService = new GlobalConfigService();
    const confirmacao = criarConfirmar(true);

    await assert.rejects(
      executarLimpezaDeLegadosGlobais({
        fileService: new FileService(),
        configService,
        confirmar: confirmacao.confirmar
      }),
      { message: MENSAGEM_PERMISSAO }
    );

    assert.strictEqual(await fs.pathExists(path.join(dirClaude(), 'gerar-prd.md')), true);
    assert.strictEqual(await fs.pathExists(path.join(dirConfig(), 'config.json')), false);
  } finally {
    await fs.chmod(dirClaude(), 0o700);
  }
});
