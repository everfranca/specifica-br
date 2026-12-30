import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { nomeDaFeature, tituloSessao } from '../dist/utils/titulo-sessao.js';

test('nomeia a sessão com o PRD ou com o diretório da feature', async (t) => {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'specifica-titulo-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const prd = path.join(raiz, 'prd.md');
  const pasta = path.join(raiz, 'cadastro-de-livros');
  assert.equal(tituloSessao(Number('01'), await nomeDaFeature(pasta)), 'Task-1 Cadastro de Livros');
  await writeFile(prd, '| **Feature** | integracao_com_API |');
  assert.equal(await nomeDaFeature(raiz), 'Integracao com API');
  await writeFile(prd, '| Feature | Autenticação  do\tUsuário |');
  assert.equal(tituloSessao(12, await nomeDaFeature(raiz)), 'Task-12 Autenticação do Usuário');
  assert.equal(tituloSessao(1, ''), undefined);
});
