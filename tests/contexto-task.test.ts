import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { prepararContexto } from '../dist/utils/contexto-task.js';
import { validateOptions } from '../dist/utils/executar-tasks-validation.js';
import { lerExecutor } from '../dist/utils/telemetria/executor-reader.js';
import { compararContextos, formatarComparacao } from '../dist/utils/telemetria/comparar-contextos.js';

const TABELA = '\n## Rastreabilidade\n| Item | Título | Revisão | Status | Relação | Destino | Revisão do destino |\n| --- | --- | --- | --- | --- | --- | --- |\n';
const LITERAL = '~~~json\r\n{"enum":["A","B"],"pattern":"^\\\\d+$"}\r\n~~~\r\n| Erro | Código |\r\n| --- | --- |\r\n| Inválido | E400 |';

async function criar(t: TestContext) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'contexto-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const dir = path.join(raiz, 'specs/features/alfa');
  const task = path.join(dir, 'task-1.md');
  await mkdir(dir, { recursive: true });
  await mkdir(path.join(raiz, 'specs/features/beta'));
  await mkdir(path.join(raiz, 'specs/core'));
  await writeFile(path.join(raiz, 'specs/features/beta/prd.md'), '## RF-1\nOutra feature');
  await writeFile(path.join(dir, 'contexto-execucao.md'), 'PACOTE ANTIGO');
  await writeFile(task, '# Task: 1.0 - Testar\n### Contexto específico\nTexto autoral\n' + TABELA +
    '| task/task-1 | Testar | 1 | aprovado | implementa | contrato/CT-1 | 1 |\n');
  await writeFile(path.join(dir, 'prd.md'), '## RF-1\nRegra\n## CA-1\nAceite\n## RF-2\nFora do escopo\n' + TABELA +
    '| requisito/RF-1 | Regra | 1 | aprovado | | | |\n| criterio/CA-1 | Aceite | 1 | aprovado | verifica | requisito/RF-1 | 1 |');
  await writeFile(path.join(raiz, 'specs/core/architecture.md'), '## ARC-1\nArquitetura\n' + TABELA +
    '| arquitetura/ARC-1 | Arquitetura | 1 | aprovado | | | |');
  await writeFile(path.join(dir, 'techspec.md'), '## Invariantes compartilhadas\nComum\n## CT-1\nEntrada\n### Schema\n' + LITERAL +
    '\n## CT-2\nSaída\n' + TABELA +
    '| contrato/CT-1 | Entrada | 1 | aprovado | depende de | contrato/CT-2 | 1 |\n' +
    '| contrato/CT-2 | Saída | 1 | aprovado | depende de | contrato/CT-1 | 1 |\n' +
    '| contrato/CT-2 | Saída | 1 | aprovado | implementa | requisito/RF-1 | 1 |\n' +
    '| contrato/CT-2 | Saída | 1 | aprovado | depende de | core/architecture/arquitetura/ARC-1 | 1 |');
  return { raiz, dir, task };
}

test('cinco estratégias preservam isolamento, vínculos transitivos, ciclos e literais', async t => {
  const { raiz, task } = await criar(t);
  const base = { model: 'local', effort: 'medium' };
  assert.equal(validateOptions(base).contextStrategy, 'shared');
  assert.equal(validateOptions({ ...base, contextPack: false }).contextStrategy, 'directed');
  assert.throws(() => validateOptions({ ...base, contextPack: false, contextStrategy: 'selected' }));
  assert.throws(() => validateOptions({ ...base, contextStrategy: 'hybrid', packMaxTokens: 1 }));
  assert.throws(() => validateOptions({ ...base, contextStrategy: 'invalida' }));
  for (const modo of ['shared', 'directed', 'authored', 'selected', 'hybrid'] as const) {
    const c = await prepararContexto(modo, raiz, task);
    assert.deepEqual(c.lacunas, []);
    const texto = c.instrucao ?? '';
    assert.doesNotMatch(texto, /PACOTE ANTIGO|Outra feature|Fora do escopo/);
    assert.equal(texto.includes('Texto autoral'), modo === 'authored');
    assert.equal(texto.includes('Comum'), modo === 'hybrid');
    if (modo === 'selected' || modo === 'hybrid') {
      assert.equal(texto.split(LITERAL).length, 2);
      assert.match(texto, /techspec.md:\d+-\d+/);
      assert.match(texto, /Aceite/);
      assert.match(texto, /Arquitetura/);
      assert.deepEqual(c.ciclos, ['features/alfa/contrato/CT-1@1']);
    } else if (modo === 'directed') {
      assert.match(texto, /Não procure nem leia contexto-execucao.md/);
    } else if (modo === 'shared') {
      assert.equal(c.instrucao, undefined);
    }
  }
});

test('legado permite ID, caminho e seção parcial, amplia sem truncar e sinaliza ambiguidades', async t => {
  const { raiz, task, dir } = await criar(t);
  await writeFile(task, '# Task: 1.0 - Testar\nRF-1 [trecho](legado.md#entrada) [outra](legado.md#entrada)');
  const fonte = path.join(dir, 'legado.md');
  await writeFile(fonte, '## Entrada de dados\n### Schema\n' + LITERAL + '\n## Omitir\nOutra informação');
  const obter = () => prepararContexto('selected', raiz, task);
  const primeiro = await obter();
  assert.deepEqual(primeiro.lacunas, []);
  assert.equal(primeiro.instrucao?.split(LITERAL).length, 2);
  assert.doesNotMatch(primeiro.instrucao!, /Outra informação/);
  assert.match(primeiro.expansoes.join(), /subseções/);
  await writeFile(fonte, '## Entrada de dados\nUma\n## Entrada de texto\nOutra informação');
  const segundo = await obter();
  assert.notEqual(primeiro.assinatura, segundo.assinatura);
  assert.match(segundo.expansoes.join(), /documento integral/);
  assert.match(segundo.lacunas.join(), /ambígua/);
  assert.match(segundo.instrucao!, /Outra informação/);
  await writeFile(task, TABELA + '| task/task-1 | Testar | 1 | aprovado | implementa | contrato/CT-1 | 2 |\n' +
    '| task/task-1 | Testar | 1 | aprovado | verifica | criterio/CA-9 | 1 |');
  const falhas = (await obter()).lacunas.join();
  assert.match(falhas, /revisão incompatível/);
  assert.match(falhas, /ausente/);
});

test('comparação reconcilia construção e retomada uma vez e exclui simulações', () => {
  const inicio = { event: 'run_start', feature: 'alfa', context_strategy: 'shared', revisao_inicial: 'a'.repeat(64),
    model: 'modelo', tool: 'codex', effort: 'medium' };
  const eventos: unknown[] = [inicio];
  for (const id of ['pack', 'a', 'b', 'sim']) {
    if (id === 'sim') {
      eventos.push({ ...inicio, dry_run: true });
    }
    const dados = { task: id === 'pack' ? 'contexto-execucao.md' : 'task-1.md', attempt_id: id };
    eventos.push({ ...dados, event: id === 'pack' ? 'attempt_start' : 'start' },
      { ...dados, event: 'attempt_end', contexto: id === 'pack' ? 'context_pack' : 'task',
        contexto_preparado_bytes: 12, contexto_enviado_bytes: 10, metricas_telemetria: { entrada: 4, saida: 1, custoUsd: 2 } });
    if (id === 'b') {
      eventos.push({ ...dados, event: 'end', is_error: false, exit_code: 0, sem_certificacao: false, testes_aprovados: 7 });
    }
  }
  const { registros } = lerExecutor(eventos.map(e => JSON.stringify(e)).join('\n'), 'fonte');
  const relatorio = compararContextos([...registros, ...registros], 'alfa', 'a'.repeat(64));
  assert.equal(relatorio.grupos.length, 1);
  const [g] = relatorio.grupos;
  assert.equal(g.metricas.entrada.valor, 12);
  assert.equal(g.metricas.cacheCriacao.valor, null);
  assert.equal(g.construcoes, 1);
  assert.equal(g.tentativas, 2);
  assert.equal(g.retomadas, 1);
  assert.equal(g.preparadoBytes, 24);
  assert.equal(g.enviadoBytes, 20);
  assert.equal(g.qualidade.testesAprovadosDeclarados, 7);
  assert.equal(g.custoPorTaskCertificadaUsd, 6);
  assert.match(formatarComparacao(relatorio), /Certificadas 1\/1/);
  assert.equal(compararContextos(registros, 'alfa', 'b'.repeat(64)).grupos.length, 0);
});

test('simulação isolada permanece fora da reconciliação e das tentativas abertas', () => {
  const eventos = [
    { event: 'run_start', feature: 'alfa', context_strategy: 'directed', dry_run: true },
    { event: 'start', attempt_id: 'a', task: 'task-1.md' },
    { event: 'attempt_end', attempt_id: 'a', task: 'task-1.md', metricas_telemetria: { entrada: 100 } },
    { event: 'run_end', tokens_gastos_total: 0 },
  ];
  const leitura = lerExecutor(eventos.map(e => JSON.stringify(e)).join('\n'), 'fonte');
  const r = compararContextos(leitura.registros, 'alfa');
  assert.deepEqual(r.grupos, []);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.reconciliacoes, []);
  assert.equal(r.cobertura.simuladas, 1);
});

test('contrato legado recupera a dependência por ID no texto vigente', async t => {
  const { raiz, task, dir } = await criar(t);
  await writeFile(task, '# Task: 1.0 - Testar\nCT-8');
  await writeFile(path.join(dir, 'techspec.md'), '## CT-8\nDepende de CT-9\n## CT-9\nUsa RF-1');
  const c = await prepararContexto('selected', raiz, task);
  assert.deepEqual(c.lacunas, []);
  assert.match(c.instrucao!, /Usa RF-1/);
  assert.match(c.instrucao!, /Aceite/);
});
