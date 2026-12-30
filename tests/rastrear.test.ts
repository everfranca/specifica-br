import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

test('rastrear isola revisões e preserva evidências entre features', async t => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'rastrear-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const consultar = (...args: string[]) => {
    const resultado = spawnSync(process.execPath, [path.resolve('dist/index.js'), 'rastrear', ...args, '--json'], { cwd, encoding: 'utf8' });
    return JSON.parse(resultado.stdout);
  };
  const criar = async (nome: string, linhas: string[]) => {
    const dir = path.join(cwd, 'specs/features', nome);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'prd.md'), [
      '## Rastreabilidade',
      '| Item | Título | Revisão | Status | Relação | Destino | Revisão do destino |',
      '|---|---|---|---|---|---|---|',
      ...linhas.map(l => '| ' + l + ' |')
    ].join('\n'));
  };
  await criar('controle-de-acesso', [
    'requisito/RF-001 | Isolado | 01 | aprovado | | |',
    'requisito/RF-012 | Cinco tentativas | 1 | aprovado | | |',
    'contrato/CT-004 | Bloqueio | 1 | aprovado | implementa | requisito/RF-012 |',
    'task/task-03 | Implementação | 1 | DONE | implementa | contrato/CT-004 |',
    'task/task-03 | Implementação | 1 | DONE | verifica | criterio/CA-012.1 |',
    'criterio/CA-012.1 | Limite | 1 | aprovado | | |',
    'requisito/RF-010 | Antigo | 1 | aprovado | alias de | requisito/RF-011 |',
    'requisito/RF-011 | Anterior | 1 | aprovado | alias de | requisito/RF-012 |'
  ]);
  await criar('politica-de-acesso', [
    'requisito/RF-001 | Outro | 1 | aprovado | depende de | requisito/RF-099 |',
    'requisito/RF-003 | Três tentativas | 1 | aprovado | altera | features/controle-de-acesso/requisito/RF-012 | 1',
    'task/T-1 | Proposta | 1 | rascunho | implementa | requisito/RF-003 |',
    'task/T-2 | A | 1 | aprovado | depende de | task/T-3 |',
    'task/T-3 | B | 1 | aprovado | depende de | task/T-2 |'
  ]);
  assert.match(consultar('RF-001').diagnosticos.join(), /ambígua/);
  assert.equal(consultar('RF-001', '--revisao', '01').impactos.length, 0);
  assert.equal(consultar('RF-010').item.original, 'requisito/RF-012');
  const resultado = consultar('RF-003');
  assert.deepEqual(resultado.impactos.map((r: { distancia: number }) => r.distancia), [1, 2, 3, 4]);
  assert.deepEqual(resultado.impactos[3].cadeia.map((v: { declarado: { linha: number } }) => v.declarado.linha), [5, 6, 7, 8]);
  assert.equal(resultado.impactos[3].cadeia[0].declarado.arquivo, 'specs/features/politica-de-acesso/prd.md');
  assert.equal(resultado.candidatos.length, 1);
  const ciclo = consultar('T-2');
  assert.equal(ciclo.impactos.length, 1);
  assert.equal(ciclo.ciclos.length, 1);
  assert.deepEqual(consultar('RF-001').candidatos, []);
  assert.deepEqual(consultar('inexistente').candidatos, []);
  assert.equal(consultar().candidatos.length, 1);
  assert.doesNotMatch(consultar().diagnosticos.join(), /RF-012@1 sem verificação/);
  await criar('historico', [
    'requisito/RF-100 | Original | A | aprovado | | |',
    'requisito/RF-100 | Atual | B | aprovado | | |',
    'contrato/CT-101 | Ambíguo | A | aprovado | implementa | requisito/RF-100 |',
    'contrato/CT-102 | Exato | A | aprovado | implementa | requisito/RF-100 | B',
    'contrato/CT-103 | Antigo | A | aprovado | alias de | contrato/CT-101 | A',
    'contrato/CT-103 | Antigo | A | aprovado | alias de | contrato/CT-102 | A',
    'contrato/CT-104 | Ciclo | A | aprovado | alias de | contrato/CT-104 | A'
  ]);
  assert.equal(consultar('RF-100', '--revisao', 'A').entradas.length, 0);
  assert.equal(consultar('RF-100', '--revisao', 'B').entradas.length, 1);
  assert.match(consultar().diagnosticos.join(), /Alias conflitante/);
  assert.match(consultar().diagnosticos.join(), /Ciclo de alias/);
  const avisos = consultar().diagnosticos.join();
  assert.match(avisos, /RF-099/);
  assert.match(avisos, /sem contrato/);
  assert.match(avisos, /sem verificação/);
  await writeFile(path.join(cwd, 'specs/features/controle-de-acesso/antigo.md'), '* **[RF-123] Legado:**');
  assert.equal(consultar('RF-123').cobertura, 'parcial');
  const misto = consultar().diagnosticos.join();
  assert.match(misto, /controle-de-acesso\/requisito\/RF-001@01 cobertura desconhecida de contrato/);
  assert.match(misto, /politica-de-acesso\/requisito\/RF-001@1 sem contrato/);

  const convergencia = [
    'requisito/A | Origem | 1 | aprovado | | |',
    'task/T | Tarefa | 1 | aprovado | implementa | requisito/A |',
    'contrato/C | Contrato | 1 | aprovado | implementa | requisito/A |',
    'task/T | Tarefa | 1 | aprovado | implementa | contrato/C |',
    'task/D | Dependente | 1 | aprovado | depende de | task/T |'
  ];
  for (const linhas of [convergencia, [...convergencia].reverse()]) {
    await criar('caminhos', linhas);
    const mapa = consultar('requisito/A');
    assert.deepEqual(mapa.ciclos, []);
    assert.equal(mapa.impactos.length, 3);
    const dependente = mapa.impactos[2];
    assert.equal(dependente.item.original, 'task/D');
    assert.equal(dependente.distancia, 2);
    assert.equal(dependente.alternativas.length, 1);
    assert.equal(dependente.alternativas[0].length, 3);
  }
  const texto = spawnSync(process.execPath, [path.resolve('dist/index.js'), 'rastrear', 'requisito/A'], { cwd, encoding: 'utf8' });
  assert.equal(texto.status, 0);
  assert.match(texto.stdout, /Caminho alternativo 3/);

  await criar('proposta', [
    'requisito/N | Novo | 1 | aprovado | | |',
    'requisito/Antigo | Anterior | 1 | rascunho | alias de | requisito/N |',
    'contrato/K | Contrato | 1 | aprovado | implementa | requisito/Antigo |'
  ]);
  const novo = consultar('N');
  assert.deepEqual(novo.impactos, []);
  assert.equal(novo.candidatos[0].item.original, 'requisito/Antigo');
  const antigo = consultar('Antigo');
  assert.equal(antigo.item.original, 'requisito/Antigo');
  assert.equal(antigo.saidas[0].relacao, 'alias de');
  assert.equal(antigo.candidatos.length, 2);
  assert.match(consultar().diagnosticos.join(), /requisito\/N@1 sem contrato/);

  await criar('cobertura', [
    'requisito/R | Primeiro | 1 | aprovado | | |',
    'requisito/R | Segundo | 2 | aprovado | | |',
    'requisito/S | Outro | 1 | aprovado | | |',
    'task/U | Testar | 1 | aprovado | implementa | requisito/R | 1',
    'task/U | Testar | 1 | aprovado | verifica | requisito/S | 1',
    'task/U | Testar | 1 | aprovado | verifica | requisito/R | 2',
    'task/U | Testar | 1 | aprovado | verifica | criterio/P |',
    'task/U | Testar | 1 | aprovado | verifica | criterio/F |',
    'criterio/F | Futuro | 1 | aprovado | contribui para | requisito/R | 3',
    'criterio/P | Proposta | 1 | rascunho | | |',
    'task/V | Compartilhada | 1 | aprovado | implementa | requisito/R | 1',
    'task/V | Compartilhada | 1 | aprovado | implementa | requisito/W |',
    'task/V | Compartilhada | 1 | aprovado | verifica | criterio/Q |',
    'criterio/Q | Escopo | 1 | aprovado | contribui para | requisito/W |',
    'requisito/W | Terceiro | 1 | aprovado | | |'
  ]);
  const cobertura = consultar().diagnosticos.join();
  assert.match(cobertura, /requisito\/R@1 sem verificação/);
  assert.doesNotMatch(cobertura, /requisito\/(R@2|S@1|W@1) sem verificação/);
});

test('rastrear distingue plano, rascunho e publicação sem indexar cópias anteriores', async t => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'rastrear-tasks-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const dir = path.join(cwd, 'specs/features/recibo');
  await mkdir(path.join(dir, '.rascunho-tasks/publicacao-antiga'), { recursive: true });
  await writeFile(path.join(dir, 'plano-tasks.md'), '# Plano');
  await writeFile(path.join(dir, 'task-1.md'), '# Task: 1 Emitir');
  await writeFile(path.join(dir, '.rascunho-tasks/task-1.md'), '# Task: 1 Rascunho');
  await writeFile(path.join(dir, '.rascunho-tasks/publicacao-antiga/task-1.md'), '# Task: 1 Antiga');
  const resultado = spawnSync(process.execPath, [path.resolve('dist/index.js'), 'rastrear', '--json'], { cwd, encoding: 'utf8' });
  const dados = JSON.parse(resultado.stdout);
  assert.deepEqual(dados.artefatosTasks.map((a: { estado: string }) => a.estado).sort(), ['planejado', 'publicado', 'rascunho']);
  assert.deepEqual(dados.legados, ['specs/features/recibo/task-1.md']);
});
