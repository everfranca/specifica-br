import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const executar = promisify(execFile);
const FEATURE = 'specs/features/cadastro-de-livros';
const ARQUITETURA = 'specs/core/architecture.md';
const CACHE = FEATURE + '/.cache/consistencia-core.json';
const HISTORICO = FEATURE + '/divergencias-core.md';
const ORIGINAL = '# Camadas\nContratos em Domain\n## Contratos de repositório\nContratos em Application\n## Outros\nSQL\n';
let raiz: string;

async function gravar(nome: string, conteudo: string): Promise<void> {
  await writeFile(join(raiz, nome), conteudo);
}

async function chamar(operacao: string, entrada: unknown = {}, etapa = 'prd') {
  const skill = etapa === 'execucao' ? 'executar-task' : etapa.endsWith('-tasks') ? 'planejar-tasks' : 'gerar-' + etapa;
  const script = resolve('dist/boilerplate/skills', skill, 'scripts/consistencia-core.mjs');
  const { stdout } = await executar(process.execPath, [script, operacao, FEATURE, etapa, JSON.stringify(entrada)], { cwd: raiz });
  return JSON.parse(stdout);
}

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'consistencia-core-'));
  await mkdir(join(raiz, 'specs/core'), { recursive: true });
  await gravar(ARQUITETURA, ORIGINAL);
});

afterEach(async () => {
  await rm(raiz, { recursive: true, force: true });
});

test('inventário distingue ausência, falha e precedência e preserva hierarquia e blocos', async () => {
  await gravar('CLAUDE.md', 'legado');
  await mkdir(join(raiz, 'README.md'));
  await gravar(ARQUITETURA, 'Antes\n# Pai\n**Filha**\n~~~js\n# Código\n~~~\n**Filha**\n```\n## Falso\n```\n');
  const { indice, estados } = await chamar('inventariar');
  assert.equal(estados['CLAUDE.md'], 'ENCONTRADO');
  assert.equal(estados['README.md'], 'NAO_INSPECIONADO');
  assert.equal(estados['specs/core/product_vision.md'], 'AUSENTE');
  assert.deepEqual(indice.slice(0, 4).map((s: string[]) => s[2]), ['(início)', 'Pai', 'Pai / Filha', 'Pai / Filha']);
  assert.notEqual(indice[2][0], indice[3][0]);
  assert.equal(indice.length, 5);
  const leitura = await chamar('ler', [indice[2][0]]);
  assert.equal(leitura.metricas.bytes, Buffer.byteLength(leitura.trechos[0][3]));
  assert.match(leitura.trechos[0][3], /# Código/);
  assert.doesNotMatch(JSON.stringify(indice), /Código|Falso/);
  await gravar('AGENTS.md', 'principal');
  const plano = await chamar('planejar');
  assert.equal(plano.estados['AGENTS.md'], 'ENCONTRADO');
  assert.equal(plano.estados['CLAUDE.md'], undefined);
  await assert.rejects(chamar('registrar', { revisao: plano.revisao, analises: [{ alvos: plano.pendentes, concluida: true }] }), erroCore('DOCUMENTO_ILEGIVEL'));
  assert.equal((await chamar('validar')).completo, false);
  await assert.rejects(chamar('ler', ['../../arquivo']));
  await assert.rejects(readFile(join(raiz, HISTORICO)));
});

test('a alteração invalida apenas dependentes e a nova decisão técnica independe do hash dos CORE', async () => {
  const { revisao, pendentes: [a, b, c] } = await chamar('planejar');
  await assert.rejects(chamar('registrar', { revisao, analises: [{ alvos: [a] }] }));
  await chamar('registrar', { revisao, analises: [
    { alvos: [a], dependencias: [b], decisoes: ['RF-001'], concluida: true },
    { alvos: [b, c], concluida: true }
  ] });
  const anterior = await chamar('planejar');
  assert.equal(anterior.completo, true);
  assert.equal(anterior.metricas.reutilizadas, 3);
  await gravar(ARQUITETURA, ORIGINAL.replace('Application', 'Domain'));
  await assert.rejects(chamar('registrar', { revisao: anterior.revisao, analises: [{ alvos: [b], concluida: true }] }));
  const novo = await chamar('planejar');
  assert.deepEqual(novo.pendentes, [a, b]);
  assert.deepEqual(novo.alteradas, [b]);
  assert.deepEqual(novo.revisar[0].decisoes, ['RF-001']);
  await gravar(ARQUITETURA, ORIGINAL);
  await gravar(FEATURE + '/techspec.md', '# CT-002\nPersistência');
  assert.equal((await chamar('planejar', {}, 'techspec')).pendentes.length, 1);
  await gravar(ARQUITETURA, ORIGINAL.replace('## Contratos', '# Contratos'));
  const alteracao = await chamar('planejar');
  assert.ok(alteracao.removidas.some(([id]: string[]) => id === b));
  assert.ok(alteracao.pendentes.includes(a));
  await rm(join(raiz, ARQUITETURA));
  assert.equal((await chamar('planejar')).metricas.invalidadas, 3);
});

async function registrarConflito(estado = 'POSTERGADA'): Promise<void> {
  const { revisao, pendentes: [a, b] } = await chamar('planejar');
  const evento = { id: 'DIV-001', categoria: 'TECNICO', tipo: 'CONFLITO', estado,
    evidencias: [{ ref: a, trecho: 'Contratos em Domain' }, { ref: b, trecho: 'Contratos em Application' }],
    impacto: 'Local de ICatalogRepository', destino: ARQUITETURA, resolucao: 'Manter em Domain' };
  await chamar('registrar', { revisao, eventos: [evento] });
}

test('a postergação sobrevive a sessões, protocolo incompatível e cache perdido ou corrompido', async () => {
  await registrarConflito();
  const original = await readFile(join(raiz, HISTORICO), 'utf8');
  assert.equal(await readFile(join(raiz, ARQUITETURA), 'utf8'), ORIGINAL);
  const cache = JSON.parse(await readFile(join(raiz, CACHE), 'utf8'));
  assert.doesNotMatch(JSON.stringify(cache), /Manter em Domain|Contratos em Application/);
  await gravar(CACHE, JSON.stringify({ ...cache, protocolo: 0 }));
  assert.equal((await chamar('planejar')).cache, 'INCOMPATIVEL');
  await gravar(CACHE, '{');
  const plano = await chamar('resumir', {}, 'techspec');
  assert.equal(plano.cache, 'CORROMPIDO');
  assert.equal(plano.decisoes[0].resolucao, 'Manter em Domain');
  assert.equal(plano.proximo, 'DIV-002');
  await chamar('registrar', { revisao: plano.revisao, analises: [{ alvos: plano.pendentes, concluida: true, divergencias: ['DIV-001'] }] }, 'techspec');
  assert.equal((await chamar('validar')).completo, true);
  await rm(join(raiz, CACHE));
  assert.equal((await chamar('resumir')).decisoes[0].estado, 'POSTERGADA');
  assert.equal(await readFile(join(raiz, HISTORICO), 'utf8'), original);
});

test('sincronização filtra a task e reconfirma a base após correção', async () => {
  await registrarConflito();
  const { revisao } = await chamar('planejar', {}, 'certificar-tasks');
  const task = 'task-4.md';
  await chamar('registrar', { revisao, eventos: [{ id: 'DIV-001', estado: 'PLANEJADA', task }] }, 'certificar-tasks');
  assert.deepEqual((await chamar('resumir', { task: 'task-2.md' }, 'execucao')).decisoes, []);
  assert.equal((await chamar('resumir', { task }, 'execucao')).decisoes[0].evidencias.length, 2);
  await gravar(ARQUITETURA, ORIGINAL.replace('Application', 'Domain'));
  const plano = await chamar('resumir', { task }, 'execucao');
  assert.deepEqual(plano.conferir, ['DIV-001']);
  await chamar('registrar', { task, revisao: plano.revisao, eventos: [{ id: 'DIV-001', estado: 'CORRIGIDA' }] }, 'execucao');
  const final = await chamar('resumir');
  assert.deepEqual(final.conferir, []);
  assert.equal(final.decisoes[0].estado, 'CORRIGIDA');
  await gravar(ARQUITETURA, ORIGINAL);
  assert.deepEqual((await chamar('planejar')).conferir, ['DIV-001']);
});

test('descarte só permite reabertura após alteração da evidência', async () => {
  await registrarConflito('DESCARTADA');
  const plano = await chamar('planejar');
  assert.deepEqual(plano.decisoes, []);
  const eventos = [{ id: 'DIV-001', estado: 'REABERTA' }];
  await assert.rejects(chamar('registrar', { revisao: plano.revisao, eventos }));
  await gravar(ARQUITETURA, ORIGINAL.replace('Application', 'API'));
  const atual = await chamar('planejar');
  await chamar('registrar', { revisao: atual.revisao, eventos });
  assert.equal((await chamar('resumir')).decisoes[0].estado, 'REABERTA');
});

test('várias postergações exigem uma única task e preservam IDs omitidos', async () => {
  await registrarConflito();
  const plano = await chamar('planejar', {}, 'tasks');
  assert.deepEqual(plano.candidatas, ['DIV-001']);
  await gravar('AGENTS.md', 'Contratos em Domain');
  const { indice } = await chamar('inventariar');
  const evidencias = [
    { ref: indice[1][0], trecho: 'Contratos em Application' },
    { ref: indice[3][0], trecho: 'Contratos em Domain' }
  ];
  const revisao = (await chamar('planejar', {}, 'tasks')).revisao;
  const evento = { id: 'DIV-002', estado: 'POSTERGADA', categoria: 'TECNICO', tipo: 'CONFLITO',
    impacto: 'Regras do guia', destino: ARQUITETURA, resolucao: 'Manter em Domain', evidencias };
  await chamar('registrar', { revisao, eventos: [evento] }, 'tasks');
  const atual = await chamar('planejar', {}, 'certificar-tasks');
  assert.deepEqual(atual.candidatas, ['DIV-001', 'DIV-002']);
  const eventos = atual.candidatas.map((id: string, i: number) => ({ id, estado: 'PLANEJADA', task: 'task-' + (i + 1) + '.md' }));
  await assert.rejects(chamar('registrar', { revisao: atual.revisao, eventos }, 'certificar-tasks'));
  await chamar('registrar', { revisao: atual.revisao, eventos: [eventos[0]] }, 'certificar-tasks');
  assert.deepEqual((await chamar('planejar', {}, 'tasks')).candidatas, ['DIV-002']);
});

test('o pacote npm inclui script e referência nas skills do fluxo', async () => {
  const npm = process.env.npm_execpath;
  const args = ['pack', '--dry-run', '--json', '--ignore-scripts'];
  const { stdout } = npm ? await executar(process.execPath, [npm, ...args]) : await executar('npm', args);
  const arquivos = new Set(JSON.parse(stdout)[0].files.map((arquivo: { path: string }) => arquivo.path));
  for (const recurso of ['planejar-tasks/SKILL.md', 'planejar-tasks/scripts/validar-plano.mjs',
    'gerar-techspec/scripts/contratos.mjs', 'gerar-techspec/scripts/diagnosticos.mjs', 'planejar-tasks/scripts/vinculos.mjs',
    'planejar-tasks/scripts/bloqueios.mjs', 'gerar-tasks/scripts/declaracoes.mjs',
    'planejar-tasks/assets/plano-tasks-template.md', 'certificar-tasks/SKILL.md',
    'certificar-tasks/scripts/certificar.mjs', 'gerar-tasks/scripts/rascunhos.mjs']) {
    assert.ok(arquivos.has('dist/boilerplate/skills/' + recurso));
  }
  for (const skill of ['gerar-prd', 'gerar-techspec', 'planejar-tasks', 'gerar-tasks', 'executar-task']) {
    for (const recurso of ['references/consistencia-core.md', 'scripts/consistencia-core.mjs']) {
      assert.ok(arquivos.has('dist/boilerplate/skills/' + skill + '/' + recurso));
    }
  }
});

test('planejamento guiado separa seções de divergências e retoma lotes pela revisão', async () => {
  const etapa = 'planejar-tasks';
  const planejar = () => chamar('planejar', { guiado: true }, etapa);
  await gravar(ARQUITETURA, Array.from({ length: 13 }, (_, i) => '# Título ' + i + '\nTexto\n').join(''));
  await gravar('README.md', '# Guia');
  const inicio = await planejar();
  assert.equal(inicio.pendentes, 14);
  assert.deepEqual(inicio.porDocumento, { [ARQUITETURA]: 13, 'README.md': 1 });
  assert.deepEqual(inicio.abertas, []);
  assert.equal(inicio.proximoIdDisponivel, 'DIV-001');
  assert.equal(inicio.lote.length, 12);
  const leitura = await chamar('ler', { lote: inicio.revisao }, etapa);
  assert.equal(leitura.trechos.length, 12);
  assert.equal(leitura.trechos[0][2], inicio.lote[0].titulo);
  for (const restantes of [14, 2, 1]) {
    const plano = await planejar();
    assert.equal(plano.pendentes, restantes);
    const alvos = plano.lote.map((s: { id: string }) => s.id);
    await chamar('registrar', { revisao: plano.revisao, analises: [{ alvos, concluida: true }] }, etapa);
  }
  await assert.rejects(chamar('ler', { lote: inicio.revisao }, etapa));
  const fim = await planejar();
  assert.equal(fim.completo, true);
  assert.deepEqual(fim.lote, []);
  assert.match(fim.acao, /Validar/);
  assert.equal((await chamar('validar', {}, etapa)).pendentes, 0);
});

test('ajuda explica a etapa omitida no inventário e permite corrigir a chamada', async () => {
  const script = resolve('dist/boilerplate/skills/planejar-tasks/scripts/consistencia-core.mjs');
  const rodar = (...args: string[]) => executar(process.execPath, [script, ...args], { cwd: raiz });
  await assert.rejects(rodar('inventariar', FEATURE), (erro: { stdout: string }) => {
    assert.match(JSON.parse(erro.stdout).erro, /etapa.*planejar-tasks/);
    return true;
  });
  const ajuda = JSON.parse((await rodar('--help')).stdout);
  assert.match(ajuda.exemplo, /inventariar .* planejar-tasks/);
  assert.equal((await chamar('inventariar', {}, 'planejar-tasks')).indice.length, 3);
});

const ETAPA = 'planejar-tasks';

function erroCore(codigo: string) {
  return (erro: { stdout: string }): boolean => {
    const saida = JSON.parse(erro.stdout);
    assert.equal(saida.codigo, codigo);
    assert.equal(saida.recuperavel, true);
    assert.ok(saida.proximaOperacao);
    return true;
  };
}

test('modo guiado padrão rejeita parâmetros ambíguos e mantém saída legada explícita', async () => {
  const plano = await chamar('planejar', {}, ETAPA);
  assert.equal(plano.pendentes, 3);
  assert.equal(plano.arquivoLote, ARQUITETURA);
  assert.equal(plano.abertas.length, 0);
  assert.equal((await chamar('planejar', { guiado: false }, ETAPA)).pendentes.length, 3);
  for (const entrada of [{ guiado: 'true' }, { guiada: true }, null]) {
    await assert.rejects(chamar('planejar', entrada, ETAPA), erroCore('ENTRADA_INVALIDA'));
  }
});

test('remoção bloqueia validação e gravação até confirmação exata na revisão vigente', async () => {
  const inicio = await chamar('planejar', {}, ETAPA);
  await chamar('registrar', { revisao: inicio.revisao, analises: [{ alvos: ['@1', '@2', '@3'], concluida: true }] }, ETAPA);
  await gravar(ARQUITETURA, ORIGINAL.split('## Outros')[0]);
  const plano = await chamar('planejar', {}, ETAPA);
  assert.equal(plano.pendentes, 0);
  assert.equal(plano.completo, false);
  assert.match(plano.acao, /remoções/);
  assert.equal((await chamar('validar', {}, ETAPA)).completo, false);
  for (const remocoesConfirmadas of [[], ['inexistente']]) {
    await assert.rejects(chamar('registrar', { revisao: plano.revisao, remocoesConfirmadas }, ETAPA), erroCore('REMOCOES_PENDENTES'));
  }
  const fim = await chamar('registrar', { revisao: plano.revisao, remocoesConfirmadas: [inicio.lote[2].id] }, ETAPA);
  assert.equal(fim.plano.completo, true);
  assert.equal((await chamar('validar', {}, ETAPA)).completo, true);
});

test('retomada parcial preserva dependências, rejeita posições vencidas e exige reanálise', async () => {
  const inicio = await chamar('planejar', {}, ETAPA);
  const registro = { revisao: inicio.revisao, analises: [{ alvos: ['@1'], dependencias: ['@2'], concluida: true }] };
  const { plano } = await chamar('registrar', registro, ETAPA);
  assert.equal(plano.pendentes, 2);
  assert.equal(plano.lote[0].id, inicio.lote[1].id);
  assert.equal((await chamar('planejar', {}, ETAPA)).revisao, plano.revisao);
  await assert.rejects(chamar('registrar', registro, ETAPA), erroCore('REVISAO_DESATUALIZADA'));
  await assert.rejects(chamar('registrar', { revisao: plano.revisao, analises: [{ alvos: ['@3'], concluida: true }] }, ETAPA), erroCore('POSICAO_INVALIDA'));
  await gravar(ARQUITETURA, ORIGINAL.replace('Application', 'Domain'));
  const atual = await chamar('planejar', {}, ETAPA);
  assert.equal(atual.pendentes, 3);
  assert.deepEqual(atual.revisar[0].dependencias, [inicio.lote[1].id]);
});

test('seção acima do orçamento permanece inteira e isolada', async () => {
  await gravar(ARQUITETURA, '# A\n' + 'á'.repeat(7000) + '\n# B\ntexto');
  const plano = await chamar('planejar', {}, ETAPA);
  assert.equal(plano.lote.length, 1);
  const leitura = await chamar('ler', { lote: plano.revisao }, ETAPA);
  assert.ok(leitura.metricas.bytes > 14000);
  const proximo = await chamar('registrar', { revisao: plano.revisao, analises: [{ alvos: ['@1'], concluida: true }] }, ETAPA);
  assert.equal(proximo.plano.lote[0].titulo, 'B');
});

test('divergência aberta com evidências locais orienta decisão humana antes do próximo lote', async () => {
  const inicio = await chamar('planejar', {}, ETAPA);
  const evento = { id: 'DIV-001', categoria: 'TECNICO', tipo: 'CONFLITO', estado: 'PENDENTE',
    evidencias: [{ ref: '@1', trecho: 'Contratos em Domain' }, { ref: '@2', trecho: 'Contratos em Application' }],
    impacto: 'Local dos contratos', destino: ARQUITETURA };
  const { plano } = await chamar('registrar', { revisao: inicio.revisao, eventos: [evento] }, ETAPA);
  assert.deepEqual(plano.abertas, ['DIV-001']);
  assert.match(plano.acao, /decisão humana/);
  assert.equal(plano.decisoes[0].refs[0], inicio.lote[0].id);
  assert.equal(plano.completo, false);
});
