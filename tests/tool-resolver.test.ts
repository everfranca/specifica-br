import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ToolResolver } from '../dist/utils/tool-resolver.js';
import type { ToolSlug } from '../dist/types/config.js';

function fakeConfig(registrada?: ToolSlug) {
  const setCalls: Array<[string, string]> = [];
  return {
    setCalls,
    async getProjectTool(): Promise<ToolSlug | undefined> {
      return registrada;
    },
    async setProjectTool(projeto: string, ferramenta: string): Promise<void> {
      setCalls.push([projeto, ferramenta]);
    },
  };
}

function entradaFake(escolha: ToolSlug | undefined) {
  const state = { chamadas: 0 };
  return {
    state,
    async selecionarFerramenta(): Promise<ToolSlug | undefined> {
      state.chamadas++;
      return escolha;
    },
  };
}

function novoResolver(
  cfg: ReturnType<typeof fakeConfig>,
  entrada: ReturnType<typeof entradaFake>,
  isTTY: boolean
): ToolResolver {
  return new ToolResolver(cfg as never, entrada as never, () => isTTY);
}

test('--tool vence o registro do projeto e e gravado', async () => {
  const cfg = fakeConfig('kiro');
  const entrada = entradaFake(undefined);

  const resolvida = await novoResolver(cfg, entrada, false).resolve('proj', 'cursor');

  assert.equal(resolvida, 'cursor');
  assert.deepEqual(cfg.setCalls, [['proj', 'cursor']]);
  assert.equal(entrada.state.chamadas, 0);
});

test('--tool normaliza o slug antes de gravar', async () => {
  const cfg = fakeConfig(undefined);
  const entrada = entradaFake(undefined);

  const resolvida = await novoResolver(cfg, entrada, false).resolve('proj', 'ClaudeCode');

  assert.equal(resolvida, 'claudecode');
  assert.deepEqual(cfg.setCalls, [['proj', 'claudecode']]);
});

test('o registro do projeto e usado quando --tool nao e informado', async () => {
  const cfg = fakeConfig('kiro');
  const entrada = entradaFake('cursor');

  const resolvida = await novoResolver(cfg, entrada, true).resolve('proj', undefined);

  assert.equal(resolvida, 'kiro');
  assert.deepEqual(cfg.setCalls, [['proj', 'kiro']]);
  assert.equal(entrada.state.chamadas, 0);
});

test('sem registro e sem TTY a resolucao e inconclusiva e nada e gravado', async () => {
  const cfg = fakeConfig(undefined);
  const entrada = entradaFake('cursor');

  await assert.rejects(novoResolver(cfg, entrada, false).resolve('proj', undefined), {
    message:
      'nenhuma ferramenta registrada para este projeto. Informe --tool ou registre com: specifica-br config ferramenta <slug>',
  });

  assert.deepEqual(cfg.setCalls, []);
  assert.equal(entrada.state.chamadas, 0);
});

test('--tool vazio e tratado como ausente e cai no registro', async () => {
  const cfg = fakeConfig('gemini-cli');
  const entrada = entradaFake(undefined);

  const resolvida = await novoResolver(cfg, entrada, false).resolve('proj', '');

  assert.equal(resolvida, 'gemini-cli');
  assert.deepEqual(cfg.setCalls, [['proj', 'gemini-cli']]);
});

test('sem registro em TTY apresenta a selecao interativa e grava a resposta', async () => {
  const cfg = fakeConfig(undefined);
  const entrada = entradaFake('cursor');

  const resolvida = await novoResolver(cfg, entrada, true).resolve('proj', undefined);

  assert.equal(resolvida, 'cursor');
  assert.equal(entrada.state.chamadas, 1);
  assert.deepEqual(cfg.setCalls, [['proj', 'cursor']]);
});

test('cancelamento da selecao interativa nao grava ferramenta nenhuma', async () => {
  const cfg = fakeConfig(undefined);
  const entrada = entradaFake(undefined);

  const resolvida = await novoResolver(cfg, entrada, true).resolve('proj', undefined);

  assert.equal(resolvida, null);
  assert.deepEqual(cfg.setCalls, []);
  assert.equal(entrada.state.chamadas, 1);
});

test('--tool invalido lanca erro de validacao e nada e gravado', async () => {
  const cfg = fakeConfig(undefined);
  const entrada = entradaFake(undefined);

  await assert.rejects(novoResolver(cfg, entrada, true).resolve('proj', 'vscode'));

  assert.deepEqual(cfg.setCalls, []);
  assert.equal(entrada.state.chamadas, 0);
});
