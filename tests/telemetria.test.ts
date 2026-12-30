import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { TelemetriaService } from '../dist/utils/telemetria/service.js';
import { lerCodex } from '../dist/utils/telemetria/codex-reader.js';
import { lerClaude } from '../dist/utils/telemetria/claude-reader.js';
import { lerOpenCode } from '../dist/utils/telemetria/opencode-reader.js';
import { gerarRelatorio, somar } from '../dist/utils/telemetria/relatorio.js';
import { assinatura, base, metricas } from '../dist/utils/telemetria/comum.js';
import { consumoDaTentativa } from '../dist/utils/telemetria/tentativa.js';
import { RunLoggerService } from '../dist/utils/run-logger.js';
import type { RegistroTelemetria } from '../dist/types/telemetria.js';
import type { TaskResult } from '../dist/types/tool-adapter.js';

const executar = promisify(execFile);
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'telemetria');
let temporario: string;
let projeto: string;
let logs: string;
let servico: TelemetriaService;

beforeEach(async () => {
  temporario = await fs.mkdtemp(path.join(os.tmpdir(), 'telemetria-'));
  projeto = path.join(temporario, 'projeto');
  logs = path.join(temporario, 'logs');
  await fs.ensureDir(path.join(projeto, 'specs', 'features', 'teste'));
  servico = await TelemetriaService.abrir(projeto, logs);
});

afterEach(async () => {
  await fs.remove(temporario);
});

async function fonte(nome: string): Promise<string> {
  const destino = path.join(temporario, nome);
  await fs.copy(path.join(fixtures, nome), destino);
  return destino;
}

const feature = 'specs/features/teste';

test('Codex separa cache e raciocínio, converte deltas e ignora repetição e truncamento', async () => {
  const leitura = lerCodex(await fs.readFile(path.join(fixtures, 'codex.jsonl'), 'utf8'), 'fonte');
  assert.equal(leitura.registros.length, 2);
  const total = somar(leitura.registros);
  assert.equal(total.metricas.entrada.valor, 100);
  assert.equal(total.metricas.cacheLeitura.valor, 60);
  assert.equal(total.metricas.saida.valor, 35);
  assert.equal(total.metricas.raciocinio.valor, 15);
  assert.equal(total.metricas.custoUsd.valor, null);
  assert.equal(total.metricas.cacheCriacao.valor, null);
  assert.ok(leitura.avisos.some((a) => a.includes('truncadas')));
  assert.equal(leitura.registros[0].ferramentaVersao, '0.90.0');
  assert.equal(leitura.registros[0].modelo, 'modelo-codex');
});

test('Codex não presume zero na primeira amostra cumulativa ou depois de reset', () => {
  const dados = [{ type: 'session_meta', payload: { id: 'sess' } }, ...[100, 120, 5].map((n) => ({
    type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: n, cached_input_tokens: 0, output_tokens: n, reasoning_output_tokens: 0 } } },
  }))].map((d) => JSON.stringify(d)).join('\n');
  const leitura = lerCodex(dados, 'fonte');
  assert.equal(leitura.registros[0].metricas.entrada.valor, null);
  assert.equal(leitura.registros[1].metricas.entrada.valor, 20);
  assert.equal(leitura.registros[2].metricas.entrada.valor, null);
  assert.equal(leitura.avisos.length, 2);
});

test('Claude deduplica blocos por mensagem e mantém o agregado fora do consumo', async () => {
  const leitura = lerClaude(await fs.readFile(path.join(fixtures, 'claude.jsonl'), 'utf8'), 'fonte');
  assert.equal(leitura.registros.length, 2);
  const consumo = leitura.registros.filter((r) => r.tipo === 'consumo');
  assert.equal(consumo.length, 1);
  assert.equal(consumo[0].metricas.saida.valor, 40);
  assert.equal(consumo[0].metricas.raciocinio.valor, null);
  assert.equal(consumo[0].metricas.custoUsd.valor, null);
  assert.equal(leitura.registros[1].tipo, 'reconciliacao');
  assert.equal(somar(consumo).metricas.entrada.valor, 10);
});

test('OpenCode lê exportação e JSONL sem somar mensagem e partes duas vezes', async () => {
  const leitura = lerOpenCode(await fs.readFile(path.join(fixtures, 'opencode.json'), 'utf8'), 'fonte');
  assert.equal(leitura.registros.length, 1);
  assert.equal(leitura.registros[0].metricas.raciocinio.valor, 10);
  assert.equal(leitura.registros[0].metricas.saida.valor, 20);
  assert.equal(leitura.registros[0].metricas.duracaoMs.valor, 400);
  const jsonl = lerOpenCode('{"type":"step_finish","sessionID":"s","part":{"id":"p","tokens":{"input":3}}}\n{', 'fonte');
  assert.equal(jsonl.registros[0].metricas.entrada.valor, 3);
  assert.equal(jsonl.registros[0].metricas.cacheLeitura.valor, null);
  assert.equal(jsonl.registros[0].metricas.custoUsd.valor, null);
  assert.equal(jsonl.avisos.length, 1);
});

test('importação é idempotente e não persiste conteúdo textual sensível', async () => {
  for (const nome of ['codex.jsonl', 'claude.jsonl', 'opencode.json']) {
    const arquivo = await fonte(nome);
    const primeira = await servico.importar(arquivo);
    assert.ok(primeira.importados > 0);
    assert.equal((await servico.importar(arquivo)).importados, 0);
  }
  const persistido = await fs.readFile(path.join(servico.diretorio, 'eventos-v1.jsonl'), 'utf8');
  assert.doesNotMatch(persistido, /SEGREDO|instructions|content|rawStdout|title/);
  assert.equal((await servico.relatorio()).cobertura.observadas, 0);
  assert.ok((await servico.relatorio()).cobertura.pendentes > 0);
});

test('sessão compartilhada aceita intervalos distintos; sobreposição deixa ambas as tentativas pendentes', async () => {
  const arquivo = await fonte('codex.jsonl');
  await servico.importar(arquivo);
  const a = await servico.iniciar(feature, 'prd');
  const b = await servico.iniciar(feature, 'techspec');
  await servico.vincular(a, 'codex', 'sess-codex', arquivo, 3, 3);
  await servico.vincular(b, 'codex', 'sess-codex', arquivo, 4, 4);
  let relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.cobertura.observadas, 2);
  assert.equal(relatorio.total.metricas.entrada.valor, 100);
  await servico.vincular(b, 'codex', 'sess-codex', arquivo, 3, 4);
  relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.cobertura.observadas, 0);
  assert.equal(relatorio.total.metricas.entrada.valor, null);
  assert.ok(relatorio.total.parcial);
});

test('ciclo de quatro etapas inclui interrupção, retomada, consultas e certificação sem granularidade', async () => {
  const arquivo = await fonte('codex.jsonl');
  await servico.importar(arquivo);
  const prd = await servico.iniciar(feature, 'prd');
  await servico.vincular(prd, 'codex', 'sess-codex', arquivo, 3, 3);
  await servico.registrar(prd, 'descoberta-inicio');
  await servico.registrar(prd, 'consulta-arquivo', { referencia: 'specs/core/architecture.md', secao: '2.1', volume: 300, entrega: 'leitura-local' });
  await servico.encerrar(prd, 'sucesso');
  const tech = await servico.iniciar(feature, 'techspec');
  await servico.encerrar(tech, 'interrompida');
  const retomada = await servico.iniciar(feature, 'techspec', { anterior: tech });
  await servico.vincular(retomada, 'codex', 'sess-codex', arquivo, 4, 4);
  await servico.encerrar(retomada, 'sucesso');
  const tasks = await servico.iniciar(feature, 'tasks');
  await servico.encerrar(tasks, 'sucesso');
  const execucao = await servico.iniciar(feature, 'execucao', { task: 'task-1.md' });
  await servico.registrar(execucao, 'certificacao-aprovada');
  await servico.encerrar(execucao, 'sucesso');
  const relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.etapas.length, 4);
  assert.equal(relatorio.tentativas.length, 5);
  assert.equal(relatorio.tentativas.find((t) => t.id === retomada)?.anterior, tech);
  assert.equal(relatorio.total.metricas.entrada.valor, 100);
  assert.equal(relatorio.total.metricas.custoUsd.valor, null);
  assert.equal(relatorio.certificacao[0].incluidoNaTentativa, true);
  assert.equal(relatorio.certificacao[0].metricas.entrada.valor, null);
  assert.equal(relatorio.consultas[0].entrega, 'leitura-local');
  assert.equal(relatorio.consultas[0].volume, 300);
  assert.equal(relatorio.consultas[0].metricas.entrada.valor, null);
  assert.equal(relatorio.total.parcial, true);
});

test('revisões distinguem alterações sem commit e permitem selecionar a entrada', async () => {
  const prd = path.join(projeto, feature, 'prd.md');
  await fs.writeFile(prd, 'primeira versão');
  const a = await servico.iniciar(feature, 'prd');
  await fs.writeFile(prd, 'versão modificada sem commit');
  const b = await servico.iniciar(feature, 'prd');
  const registros = await servico.ler();
  const primeira = registros.find((r) => r.tentativa === a)!.revisao!;
  const segunda = registros.find((r) => r.tentativa === b)!.revisao!;
  assert.notEqual(primeira.assinatura, segunda.assinatura);
  assert.equal(primeira.commit, segunda.commit);
  assert.equal((await servico.relatorio(feature, primeira.assinatura)).tentativas.length, 1);
});

test('projetos homônimos e cópias de trabalho têm identidades separadas', async () => {
  const outro = path.join(temporario, 'outro', 'projeto');
  await fs.ensureDir(outro);
  const homonimo = await TelemetriaService.abrir(outro, logs);
  assert.notEqual(servico.diretorio, homonimo.diretorio);
  await executar('git', ['init', '-q', projeto]);
  await fs.writeFile(path.join(projeto, 'base.txt'), 'base');
  await executar('git', ['-C', projeto, 'add', 'base.txt']);
  await executar('git', ['-C', projeto, '-c', 'user.name=Teste', '-c', 'user.email=teste@example.com', 'commit', '-qm', 'base']);
  const copia = path.join(temporario, 'copia');
  await executar('git', ['-C', projeto, 'worktree', 'add', '--detach', copia]);
  const original = await TelemetriaService.abrir(projeto, logs);
  const worktree = await TelemetriaService.abrir(copia, logs);
  assert.equal(original.identidade.projeto, worktree.identidade.projeto);
  assert.notEqual(original.identidade.copia, worktree.identidade.copia);
  const subdiretorio = await TelemetriaService.abrir(path.join(projeto, 'specs'), logs);
  assert.equal(original.diretorio, subdiretorio.diretorio);
});

test('bloqueia specs/prompts, inclusive aliases simbólicos, e valida entradas', async () => {
  const proibido = path.join(projeto, 'specs', 'prompts');
  await fs.ensureDir(proibido);
  const arquivo = path.join(proibido, 'rascunho.jsonl');
  await fs.writeFile(arquivo, 'não deve ser lido');
  const link = path.join(temporario, 'alias.jsonl');
  await fs.symlink(arquivo, link);
  await assert.rejects(servico.importar(arquivo), /proibido/);
  await assert.rejects(servico.importar(link), /proibido/);
  await assert.rejects(servico.iniciar('../fora', 'prd'), /dentro do projeto/);
  await assert.rejects(servico.iniciar(feature, 'invalida' as 'prd'), /Etapa inválida/);
  await assert.rejects(servico.iniciar(feature, 'prd', { anterior: 'ausente' }), /Retomada/);
  await assert.rejects(servico.excluir(), /Selecione/);
});

test('exclusão seletiva remove consumo atribuído e preserva fontes e outras tentativas', async () => {
  const arquivo = await fonte('codex.jsonl');
  const outraFeature = 'specs/features/outra';
  const a = await servico.iniciar(feature, 'prd');
  const b = await servico.iniciar(outraFeature, 'prd');
  await servico.importar(arquivo);
  await servico.vincular(a, 'codex', 'sess-codex', arquivo, 3, 3);
  await servico.vincular(b, 'codex', 'sess-codex', arquivo, 4, 4);
  assert.ok(await servico.excluir(feature));
  const registros = await servico.ler();
  assert.equal(registros.some((r) => r.feature === feature), false);
  assert.equal((await servico.relatorio(outraFeature)).total.metricas.entrada.valor, 40);
  assert.ok(await fs.pathExists(arquivo));
  assert.ok(await servico.excluir(undefined, undefined, arquivo));
  assert.ok((await servico.ler()).some((r) => r.tentativa === b));
});

test('observador do executor preserva parcial interrompido, contexto e totais sem duplicação', async () => {
  const logger = new RunLoggerService();
  const pasta = path.join(temporario, 'historico');
  await logger.open(pasta, 'teste');
  const arquivo = path.join(pasta, 'run_teste.jsonl');
  logger.observador = await servico.observadorExecutor(arquivo, feature);
  await logger.logEvent({ event: 'run_start', ts: '', feature, tool: 'codex', model: 'modelo', effort: 'high', dry_run: false } as never);
  for (const [id, task, interrompido] of [['ctx', 'contexto-execucao.md', false], ['a', 'task-1.md', true], ['b', 'task-1.md', false]] as const) {
    await logger.logEvent({ event: 'attempt_start', ts: '', attempt_id: id, task, tool: 'codex', model: 'modelo', effort: 'high', dry_run: false });
    await logger.logEvent({ event: 'attempt_end', ts: '', attempt_id: id, session_id: `sess-${id}`, task, contexto: id === 'ctx' ? 'context_pack' : 'task',
      consumo_contabilizado: !interrompido, is_error: interrompido, contabilidade_parcial: interrompido, metricas_telemetria: { entrada: 10, saida: 5, raciocinio: 3, cacheLeitura: 2, cacheCriacao: 0 }, dry_run: false } as never);
  }
  await logger.logEvent({ event: 'end', ts: '', task: 'task-1.md', sem_certificacao: false, custo_task_usd: '0' } as never);
  await logger.logEvent({ event: 'pack_reused', ts: '', arquivo: '/nao-persistir-caminho' });
  await logger.logEvent({ event: 'run_end', ts: '', tokens_gastos_total: 40, custo_total_usd: '0', tempo_em_espera_segundos: 3 } as never);
  await logger.close();
  let relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.total.metricas.entrada.valor, 30);
  assert.equal(relatorio.tentativas.find((t) => t.id === 'a')?.desfecho, 'interrompida');
  assert.equal(relatorio.tentativas.find((t) => t.id === 'b')?.anterior, 'a');
  assert.equal(relatorio.certificacao.length, 1);
  assert.equal(relatorio.total.metricas.custoUsd.valor, null);
  const quantidade = (await servico.ler()).length;
  await servico.importar(arquivo, 'executor');
  relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.total.metricas.entrada.valor, 30);
  assert.equal((await servico.ler()).length, quantidade);
  assert.ok(relatorio.tentativas.every((t) => t.revisao));
});

test('simulações e históricos sem tentativas não entram nos totais reais', async () => {
  const arquivo = path.join(temporario, 'legado.jsonl');
  await fs.writeFile(arquivo, [{ event: 'run_start', feature, dry_run: true },
    { event: 'attempt_end', attempt_id: 'a', task: 'task-1.md', input_tokens: 100, dry_run: true },
    { event: 'end', task: 'task-2.md', input_tokens: 200, output_tokens: 30 }].map((d) => JSON.stringify(d)).join('\n'));
  await servico.importar(arquivo, 'executor');
  const relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.total.metricas.entrada.valor, null);
  assert.equal(relatorio.cobertura.simuladas, 1);
  assert.ok(relatorio.avisos.some((a) => a?.includes('Histórico')));
});

test('consumo parcial do Claude é observado mesmo quando o adapter encerra com erro', () => {
  const resultado = { rawStdout: JSON.stringify({ is_error: true, usage: { input_tokens: 12, output_tokens: 4 } }) } as TaskResult;
  const consumo = consumoDaTentativa(resultado, 'claude-code');
  assert.equal(consumo.entrada, 12);
  assert.equal(consumo.saida, 4);
  assert.equal(consumo.custoUsd, null);
  assert.equal(consumo.cacheLeitura, null);
});

test('fontes de sessões já observadas pelo executor ficam pendentes para reconciliação', async () => {
  const arquivo = await fonte('codex.jsonl');
  await servico.importar(arquivo);
  const a = await servico.iniciar(feature, 'prd');
  await servico.vincular(a, 'codex', 'sess-codex', arquivo, 3, 4);
  const registros = await servico.ler();
  const consumo = { ...registros.find((r) => r.tipo === 'consumo')!, id: 'executor-a', harness: 'executor' as const, tentativa: 'exec-a', feature, etapa: 'execucao' as const };
  const relatorio = gerarRelatorio([...registros, consumo], feature);
  assert.equal(relatorio.cobertura.observadas, 1);
  assert.equal(relatorio.cobertura.pendentes, 2);
});

test('reimportar a mesma mensagem por fontes diferentes não duplica e conflitos de atribuição ficam pendentes', async () => {
  const primeira = await fonte('claude.jsonl');
  const segunda = path.join(temporario, 'outra-exportacao.jsonl');
  await fs.copy(primeira, segunda);
  await servico.importar(primeira);
  await servico.importar(segunda);
  const a = await servico.iniciar(feature, 'prd');
  const b = await servico.iniciar(feature, 'techspec');
  await servico.vincular(a, 'claude-code', 'sess-claude', primeira, 1, 2);
  let relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.total.metricas.saida.valor, 40);
  assert.equal(relatorio.cobertura.observadas, 1);
  await servico.vincular(b, 'claude-code', 'sess-claude', segunda, 1, 2);
  relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.total.metricas.saida.valor, null);
  assert.equal(relatorio.cobertura.pendentes, 1);
});

test('vínculos sobrepostos sem consumo observado continuam visíveis', async () => {
  const arquivo = await fonte('codex.jsonl');
  const a = await servico.iniciar(feature, 'prd');
  const b = await servico.iniciar(feature, 'techspec');
  await servico.vincular(a, 'codex', 'sess-codex', arquivo, 3, 4);
  await servico.vincular(b, 'codex', 'sess-codex', arquivo, 4, 5);
  const relatorio = await servico.relatorio(feature);
  assert.equal(relatorio.vinculosPendentes.length, 2);
  assert.ok(relatorio.vinculosPendentes.every((v) => v.motivo === 'intervalos-sobrepostos'));
});

test('gravações concorrentes não perdem eventos e truncamento local permanece visível', async () => {
  const ids = await Promise.all(Array.from({ length: 6 }, () => servico.iniciar(feature, 'prd')));
  assert.equal(new Set(ids).size, 6);
  assert.equal((await servico.relatorio(feature)).tentativas.length, 6);
  await fs.appendFile(path.join(servico.diretorio, 'eventos-v1.jsonl'), '{"versao":');
  const relatorio = await servico.relatorio(feature);
  assert.ok(relatorio.avisos.some((aviso) => aviso?.includes('truncados')));
  assert.ok(relatorio.total.parcial);
});

test('CLI funciona sem onboarding e oferece JSON, vínculos, retomada e exclusão seletiva', async () => {
  const cli = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  const env = { ...process.env, HOME: path.join(temporario, 'usuario'), XDG_CONFIG_HOME: path.join(temporario, 'config') };
  const rodar = async (...args: string[]) => (await executar(process.execPath, [cli, 'telemetria', ...args], { cwd: projeto, env })).stdout.trim();
  const id = await rodar('iniciar', feature, 'prd');
  assert.match(id, /^[a-f0-9-]{36}$/);
  const arquivo = await fonte('codex.jsonl');
  await rodar('importar', arquivo);
  await rodar('vincular', id, '--harness', 'codex', '--sessao', 'sess-codex', '--arquivo', arquivo, '--inicio', '3', '--fim', '4');
  await rodar('registrar', id, 'validacao-aprovada');
  await rodar('encerrar', id, 'interrompida');
  const retomada = await rodar('iniciar', feature, 'prd', '--anterior', id);
  await rodar('encerrar', retomada, 'sucesso');
  const relatorio = JSON.parse(await rodar('relatorio', '--feature', feature, '--json'));
  assert.equal(relatorio.total.metricas.entrada.valor, 100);
  assert.equal(relatorio.tentativas.length, 2);
  assert.match(await rodar('relatorio', '--feature', feature), /Total observado parcial/);
  assert.match(await rodar('excluir', '--feature', feature), /Registros removidos:/);
  assert.equal(JSON.parse(await rodar('relatorio', '--feature', feature, '--json')).tentativas.length, 0);
});

test('exclusão explícita total limpa fontes pendentes sem apagar originais', async () => {
  const arquivo = await fonte('codex.jsonl');
  await servico.importar(arquivo);
  assert.ok((await servico.ler()).length > 0);
  assert.ok(await servico.excluir(undefined, undefined, undefined, true));
  assert.equal((await servico.ler()).length, 0);
  assert.ok(await fs.pathExists(arquivo));
});

test('resultado JSON formatado do Claude prioriza modelUsage e mantém custo observado', () => {
  const leitura = lerClaude(JSON.stringify({ type: 'result', session_id: 'sess', total_cost_usd: 0.5,
    usage: { input_tokens: 9000 }, modelUsage: { modelo: { inputTokens: 20, outputTokens: 10, cacheReadInputTokens: 2, cacheCreationInputTokens: 3 } } }, null, 2), 'fonte');
  assert.equal(leitura.registros.length, 1);
  assert.equal(leitura.registros[0].metricas.entrada.valor, 20);
  assert.equal(leitura.registros[0].metricas.custoUsd.valor, 0.5);
  assert.equal(leitura.avisos.length, 0);
});


test('filtro de revisão não atribui espera agregada nem compara uma parcela com o total do lote', () => {
  const registros: RegistroTelemetria[] = ['r1', 'r2'].flatMap((assinatura, indice) => {
    const id = `a${indice}`;
    const inicio = { ...base('inicio', 'executor:fonte'), tentativa: id, feature, etapa: 'execucao' as const,
      revisao: { commit: null, assinatura, artefatos: {} } };
    const consumo = { ...base('consumo', 'executor:fonte'), tentativa: id, feature, etapa: 'execucao' as const,
      harness: 'executor' as const, run: 'fonte', contabilizadoNoOrcamento: true,
      metricas: metricas('executor:fonte', { entrada: 10, saida: 5, cacheCriacao: 0, cacheLeitura: 0, raciocinio: 0 }) };
    return [inicio, consumo];
  });
  registros.push({ ...base('reconciliacao', 'executor:fonte'), feature, run: 'fonte', marco: 'run_end',
    totalTokens: 30, metricas: metricas('executor:fonte', { esperaMs: 5000 }) });
  const relatorio = gerarRelatorio(registros, feature, 'r1');
  assert.equal(relatorio.total.tokensObservados, 15);
  assert.equal(relatorio.total.metricas.esperaMs.valor, null);
  assert.equal(relatorio.espera[0].incluidaNoTotal, false);
  assert.equal(relatorio.reconciliacoes[0].estado, 'reconciliado');
  assert.equal(relatorio.reconciliacoes[0].observado, 30);
});

test('ciclo completo conserva 7300 tokens e uma única espera após reimportação e cópias', async () => {
  const sessao = path.join(temporario, 'etapas.jsonl');
  const etapas = ['prd', 'techspec', 'techspec', 'tasks'] as const;
  const valores = [1000, 500, 1200, 800];
  await fs.writeFile(sessao, valores.map((input, i) => JSON.stringify({
    type: 'step_finish', sessionID: 'sdd', part: { id: 'parte-' + i, tokens: { input } },
  })).join('\n'));
  let anterior = '';
  for (const [i, etapa] of etapas.entries()) {
    const id = await servico.iniciar(feature, etapa, i === 2 ? { anterior } : {});
    await servico.vincular(id, 'opencode', 'sdd', sessao, i + 1, i + 1);
    await servico.encerrar(id, i === 1 ? 'interrompida' : 'sucesso');
    anterior = id;
  }
  const historico = path.join(temporario, 'lote.jsonl');
  const eventos: object[] = [{ event: 'run_start', ts: '2026-12-01T10:00:00Z', feature, total_tasks_feature: 2 },
    { event: 'preflight', erros: 0 }, { event: 'confirmacao_execucao', decisao: 'confirmado' }];
  for (const [i, entrada] of [300, 2000, 1500].entries()) {
    const task = i ? 'task-' + i + '.md' : 'contexto-execucao.md';
    const dados = { task, attempt_id: 'tentativa-' + i };
    eventos.push({ ...dados, event: i ? 'start' : 'attempt_start', tokens_disponiveis_antes: 5000 },
      { ...dados, event: 'attempt_end', contexto: i ? 'task' : 'context_pack', consumo_contabilizado: true,
        metricas_telemetria: { entrada, saida: 0, raciocinio: 0, cacheCriacao: 0, cacheLeitura: 0 } },
      { event: i ? 'end' : 'pack_build', task, sem_certificacao: false, is_error: false, exit_code: 0,
        tokens_disponiveis_depois: 5000 - entrada });
    if (i === 1) {
      eventos.push({ event: 'pack_reused' });
    }
  }
  eventos.push({ event: 'run_end', tokens_gastos_total: 3800, tempo_em_espera_segundos: 2 });
  await fs.writeFile(historico, eventos.map((e) => JSON.stringify(e)).join('\n'));
  for (const sufixo of ['', '', '.copia']) {
    for (const original of [sessao, historico]) {
      if (sufixo) {
        await fs.copy(original, original + sufixo);
      }
      await servico.importar(original + sufixo);
    }
    const r = await servico.relatorio(feature);
    assert.equal(r.total.tokensObservados, 7300);
    assert.deepEqual(r.etapas.map((e) => e.tokensObservados), [1000, 1700, 800, 3800]);
    assert.equal(r.total.metricas.esperaMs.valor, 2000);
    assert.equal(r.total.metricas.janela.valor, 3500);
    assert.equal(r.certificacao.filter((c) => c.marco === 'certificacao-aprovada').length, 2);
    assert.equal(r.reconciliacoes.length, 1);
    assert.equal(r.reconciliacoes[0].estado, 'reconciliado');
    assert.ok(r.marcos.some((m) => m.marco === 'validacao-aprovada'));
    assert.ok(r.marcos.some((m) => m.marco === 'aprovacao-concedida'));
  }
});

test('excluir qualquer cópia preserva a outra fonte e sua origem verificável', async () => {
  const original = await fonte('opencode.json');
  const copia = original + '.copia';
  await fs.copy(original, copia);
  const id = await servico.iniciar(feature, 'prd');
  for (const arquivo of [original, copia]) {
    await servico.importar(arquivo);
    await servico.vincular(id, 'opencode', 'sess-opencode', arquivo, 1, 1);
  }
  for (const arquivo of [copia, original]) {
    await servico.excluir(undefined, undefined, arquivo);
    const r = await servico.relatorio(feature);
    assert.equal(r.total.tokensObservados, 67);
    const consumo = r.parcelas[0].registro;
    assert.equal(consumo.fontes?.length, 1);
    assert.equal(consumo.metricas.entrada.origem, consumo.fontes?.[0].origem);
    await servico.importar(arquivo);
    await servico.vincular(id, 'opencode', 'sess-opencode', arquivo, 1, 1);
  }
});

test('separa lotes concatenados, erros, simulações, falhas MCP e cobertura por feature', async () => {
  const arquivo = path.join(temporario, 'lotes.jsonl');
  const outra = 'specs/features/outra';
  const eventos = [feature, outra].flatMap((nome, i) => [
    { event: 'run_start', feature: nome, dry_run: i === 1 },
    { event: 'start', attempt_id: 'id-' + i, task: 'task-1.md' },
    { event: 'attempt_end', attempt_id: 'id-' + i, task: 'task-1.md', input_tokens: 20, is_error: !i },
    { event: 'end', task: 'task-1.md', is_error: !i, exit_code: 0, sem_certificacao: false,
      chamadas_mcp: [{ servidor: 'srv', ferramenta: 'consulta', resultado: 'falha' }] },
    { event: 'run_end', tempo_em_espera_segundos: 1 },
  ]);
  await fs.writeFile(arquivo, eventos.map((e) => JSON.stringify(e)).join('\n'));
  await servico.importar(arquivo);
  const id = await servico.iniciar(outra, 'prd');
  await servico.vincular(id, 'codex', 's', arquivo, 2, 3);
  const r = await servico.relatorio(feature);
  assert.equal(r.certificacao[0].marco, 'certificacao-falha');
  assert.equal(r.consultas[0].entrega, undefined);
  assert.equal(r.reconciliacoes.length, 1);
  assert.equal(r.vinculosPendentes.length, 0);
  assert.deepEqual(r.cobertura, { observadas: 1, importadas: 1, pendentes: 0, simuladas: 0 });
  const simulado = await servico.relatorio(outra);
  assert.equal(simulado.certificacao.length, 0);
  assert.equal(simulado.cobertura.simuladas, 1);
  assert.equal(simulado.vinculosPendentes.length, 1);
});

test('commit distinto altera a revisão mesmo com os mesmos documentos', async () => {
  await executar('git', ['init', '-q', projeto]);
  for (const nome of ['primeiro', 'segundo']) {
    await executar('git', ['-C', projeto, '-c', 'user.name=Teste', '-c', 'user.email=teste@example.com', 'commit', '--allow-empty', '-qm', nome]);
    await servico.iniciar(feature, 'prd');
  }
  const r = await servico.relatorio(feature);
  assert.equal(r.revisoes.length, 2);
  assert.deepEqual(r.tentativas[0].revisao?.artefatos, r.tentativas[1].revisao?.artefatos);
});

test('Codex desconta escrita e leitura inclusivas e separa o consumo de janela', () => {
  const dados = [{ type: 'session_meta', payload: { id: 's' } },
    { type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: {
      input_tokens: 100, cached_input_tokens: 40, cache_creation_input_tokens: 20,
      output_tokens: 10, reasoning_output_tokens: 3, total_tokens: 110,
    } } } }];
  const leitura = lerCodex(dados.map((d) => JSON.stringify(d)).join('\n'), 'fonte');
  const total = somar(leitura.registros);
  assert.equal(total.metricas.cacheCriacao.valor, 20);
  assert.equal(total.metricas.entrada.valor, 40);
  assert.equal(total.metricas.janela.valor, 110);
  assert.equal(total.tokensObservados, 110);
});

test('impede credenciais em metadados de CLI e de arquivos importados', async () => {
  const segredo = 'sk-proj-exemplo-ficticio';
  await assert.rejects(servico.iniciar(feature, 'prd', { modelo: segredo }), /Identificador/);
  const id = await servico.iniciar(feature, 'prd');
  await assert.rejects(servico.registrar(id, 'consulta-arquivo', { secao: segredo }), /Identificador/);
  const arquivo = path.join(temporario, 'privado.jsonl');
  await fs.writeFile(arquivo, JSON.stringify({ type: 'assistant', sessionId: 's', message: { model: segredo, id: segredo, usage: { input_tokens: 5 } } }));
  await servico.importar(arquivo);
  assert.ok(!(await fs.readFile(path.join(servico.diretorio, 'eventos-v1.jsonl'), 'utf8')).includes(segredo));
});

test('recupera trava órfã e atualiza o índice após escrita e exclusão por outra instância', async () => {
  const trava = path.join(servico.diretorio, '.trava');
  await fs.ensureDir(trava);
  await fs.writeFile(path.join(trava, '2147483647-orfao'), '');
  await servico.iniciar(feature, 'prd');
  const segundo = await TelemetriaService.abrir(projeto, logs);
  await segundo.iniciar(feature, 'tasks');
  assert.equal((await servico.ler()).length, 2);
  await segundo.excluir(feature);
  assert.equal((await servico.ler()).length, 0);
});

test('marcos automáticos preservam as evidências de envio e distinguem leitura local', async () => {
  const arquivo = path.join(temporario, 'automacao.jsonl');
  const dados = { attempt_id: 'id-task', task: 'task-1.md' };
  const eventos = [
    { event: 'run_start', feature },
    { event: 'marco_sdd', marco: 'validacao-inicio' },
    { event: 'marco_sdd', marco: 'aprovacao-solicitada' },
    { event: 'start', ...dados, usou_contexto_execucao: true },
    { event: 'attempt_end', ...dados, contexto_enviado_bytes: 123, skills_enviadas: ['a'.repeat(64), 'texto-livre'] },
    { event: 'marco_sdd', ...dados, marco: 'certificacao-inicio' },
    { event: 'marco_sdd', ...dados, marco: 'consulta-arquivo', bytes: 321 },
    { event: 'end', task: dados.task, sem_certificacao: false, exit_code: 0, is_error: false },
  ];
  await fs.writeFile(arquivo, eventos.map((e) => JSON.stringify(e)).join('\n'));
  await servico.importar(arquivo);
  const r = await servico.relatorio(feature);
  assert.deepEqual(r.contexto.map((m) => m.entrega), ['preparado', 'enviado']);
  assert.equal(r.contexto[1].volume, 123);
  assert.deepEqual(r.consultas.map((m) => m.entrega), ['enviado', 'leitura-local']);
  assert.deepEqual(r.certificacao.map((m) => m.marco), ['certificacao-inicio', 'certificacao-aprovada']);
  assert.ok(r.certificacao.every((m) => m.metricas.entrada.valor === null));
  assert.ok(r.marcos.some((m) => m.marco === 'aprovacao-solicitada'));
  assert.ok(!JSON.stringify(r).includes('texto-livre'));
});

test('duas instâncias não encerram a mesma tentativa com desfechos conflitantes', async () => {
  const id = await servico.iniciar(feature, 'prd');
  const outra = await TelemetriaService.abrir(projeto, logs);
  const resultados = await Promise.allSettled([servico.encerrar(id, 'sucesso'), outra.encerrar(id, 'falha')]);
  assert.equal(resultados.filter((resultado) => resultado.status === 'fulfilled').length, 1);
  assert.equal((await outra.ler()).filter((r) => r.tipo === 'fim').length, 1);
});

test('contadores CORE aceitam apenas medidas documentais e mantêm os tokens indisponíveis', async () => {
  const id = await servico.iniciar(feature, 'prd');
  const core = { bytes: 24, secoes: 1, reutilizadas: 3, invalidadas: 2, detectadas: 1, reapresentadas: 0 };
  await servico.registrar(id, 'consistencia-core', { core: JSON.stringify(core) });
  for (const entrada of ['{}', '{"bytes":-1}', '{"conteudo":"trecho"}', 'null', '{']) {
    await assert.rejects(servico.registrar(id, 'consistencia-core', { core: entrada }), /CORE/);
  }
  const relatorio = await servico.relatorio(feature);
  assert.deepEqual(relatorio.consistenciaCore.map(m => m.core), [core]);
  assert.equal(relatorio.consistenciaCore[0].metricas.entrada.valor, null);
});

test('telemetria distingue planejamento, elaboração e certificações da mesma feature', async () => {
  const plano = await servico.iniciar(feature, 'planejar-tasks');
  await servico.registrar(plano, 'aprovacao-solicitada');
  await servico.encerrar(plano, 'sucesso');
  const autor = await servico.iniciar(feature, 'tasks');
  await fs.outputFile(path.join(projeto, feature, '.rascunho-tasks', 'revisao.md'), 'versão 1');
  await servico.encerrar(autor, 'sucesso');
  const parecer = await servico.iniciar(feature, 'certificar-tasks');
  await servico.registrar(parecer, 'certificacao-inicio');
  await servico.registrar(parecer, 'bloqueio-elaboracao');
  await servico.registrar(parecer, 'certificacao-falha');
  await servico.encerrar(parecer, 'falha');
  const resultado = await servico.relatorio(feature);
  assert.equal(resultado.etapas.length, 3);
  assert.equal(resultado.ciclosTasks.rodadas, 1);
  assert.equal(resultado.ciclosTasks.bloqueiosElaboracao, 1);
  assert.equal(resultado.ciclosTasks.taxaPrimeiraAprovacao, 0);
  assert.ok(resultado.ciclosTasks.tentativas.find(t => t.tentativa === plano)?.checkpointMs !== null);
  const tentativa = resultado.tentativas.find(t => t.id === autor);
  assert.notEqual(tentativa?.revisao?.assinatura, tentativa?.revisaoSaida?.assinatura);
});

test('sessão detalhada enriquece histórico v1 sem somar o consumo novamente', async () => {
  const historico = path.join(temporario, 'executor.jsonl');
  const sessao = path.join(temporario, 'sessao.jsonl');
  await fs.writeFile(historico, JSON.stringify({ event: 'attempt_end', attempt_id: 'historico', tool: 'codex',
    session_id: 's1', num_turns: 1, input_tokens: 42 }));
  await servico.importar(historico);
  assert.equal((await servico.relatorio()).total.metricas.interacoesModelo.valor, null);
  const resposta = { type: 'token_usage_record', payload: { thread_id: 's1', turn_id: 't1', response_id: 'resp-segredo' } };
  await fs.writeFile(sessao, [{ type: 'session_meta', payload: { id: 's1' } }, resposta, resposta,
    { ...resposta, payload: { ...resposta.payload, thread_id: 'outra' } },
    { type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 42, cached_input_tokens: 0 } } } },
  ].map(r => JSON.stringify(r)).join('\n'));
  await servico.importar(sessao);
  assert.equal((await servico.importar(sessao)).importados, 0);
  const relatorio = await servico.relatorio();
  assert.equal(relatorio.total.tokensObservados, 42);
  assert.equal(relatorio.total.metricas.interacoesModelo.valor, 1);
  assert.equal(relatorio.total.metricas.turnos.valor, 1);
  assert.doesNotMatch(JSON.stringify(await servico.ler()), /resp-segredo/);
});

test('somente identificadores distintos com consumo contam como interações', () => {
  const claude = (id: string, tokens: number) => JSON.stringify({ type: 'assistant', sessionId: 's',
    message: { id, usage: { output_tokens: tokens } } });
  const mensagens = lerClaude([claude('a', 1), claude('a', 2), claude('b', 0), claude('', 5)].join('\n'), 'fonte');
  assert.equal(somar(mensagens.registros).metricas.interacoesModelo.valor, 1);
  const passo = (id: string, tokens: number) => JSON.stringify({ type: 'step_finish', sessionID: 's',
    part: { id, tokens: { input: tokens } } });
  const passos = lerOpenCode([passo('a', 1), passo('a', 2), passo('b', 0), passo('', 5)].join('\n'), 'fonte');
  assert.equal(somar(passos.registros).metricas.interacoesModelo.valor, 1);
});

test('reimportação do Codex separa tentativas pelos turnos da mesma sessão', async () => {
  const historico = path.join(temporario, 'tentativas.jsonl');
  const sessao = path.join(temporario, 'detalhes.jsonl');
  await fs.writeFile(historico, ['a', 'b'].map(id => JSON.stringify({ event: 'attempt_end',
    attempt_id: id, tool: 'codex', session_id: 'sessao', num_turns: 1, turn_signatures: [assinatura(id)] })).join('\n'));
  await fs.writeFile(sessao, ['a', 'b', 'b', 'outro'].map((id, i) => JSON.stringify({
    type: 'token_usage_record', payload: { thread_id: 'sessao', turn_id: id, response_id: 'resposta' + i },
  })).join('\n'));
  await servico.importar(historico);
  await servico.importar(sessao);
  const relatorio = await servico.relatorio();
  assert.deepEqual(relatorio.tentativas.map(t => t.metricas.interacoesModelo.valor), [1, 2]);
  assert.equal(relatorio.total.metricas.interacoesModelo.valor, 3);
});

test('todas as operações CORE fornecem contadores aceitos pela telemetria', async () => {
  const id = await servico.iniciar(feature, 'planejar-tasks');
  await fs.writeFile(path.join(projeto, 'README.md'), '# Guia');
  const script = path.resolve('dist/boilerplate/skills/planejar-tasks/scripts/consistencia-core.mjs');
  async function rodar(operacao: string, entrada: object = {}) {
    const args = [script, operacao, feature, 'planejar-tasks', JSON.stringify(entrada)];
    const saida = JSON.parse((await executar(process.execPath, args, { cwd: projeto })).stdout);
    await servico.registrar(id, 'consistencia-core', { core: JSON.stringify(saida.metricas) });
    return saida;
  }
  const plano = await rodar('planejar');
  await rodar('inventariar');
  await rodar('ler', { lote: plano.revisao });
  await rodar('resumir');
  await rodar('registrar', { revisao: plano.revisao, analises: [{ alvos: ['@1'], concluida: true }] });
  assert.equal((await rodar('validar')).completo, true);
  await servico.encerrar(id, 'sucesso');
  assert.equal((await servico.relatorio(feature)).consistenciaCore.length, 6);
});
