import { readFile, mkdtemp, mkdir, writeFile, utimes, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(process.argv[2] ?? '.');
const nomes = ['gerar-prd', 'gerar-techspec', 'gerar-tasks', 'executar-task'];
const recursos = {
  'gerar-prd': ['SKILL.md', 'assets/prd-template.md'],
  'gerar-techspec': ['SKILL.md', 'assets/techspec-template.md', 'references/descoberta-skills-mcps.md', 'references/gate-qualidade.md', 'references/varredura-fronteiras.md'],
  'gerar-tasks': ['SKILL.md', 'assets/task-template.md', 'assets/tasks-template.md', 'references/cruzamento-core.md', 'references/descoberta-skills-mcps.md'],
  'executar-task': ['SKILL.md'],
};
const textos = {};
const estaticos = {};
for (const nome of nomes) {
  textos[nome] = await Promise.all(recursos[nome].map(recurso => readFile(path.join(raiz, 'src/assets/boilerplate/skills', nome, recurso), 'utf8')));
  estaticos[nome] = textos[nome].reduce((soma, texto) => soma + [...texto].length, 0) / 4;
}
const compacta = textos['gerar-tasks'][0].includes('Não reimprima arquivos gravados');
const evitaReleitura = textos['executar-task'][0].includes('use-o diretamente e não releia');
let aviso = '';
try {
  ({ AVISO_CONTEXTO_INJETADO: aviso } = await import(pathToFileURL(path.join(raiz, 'dist/utils/contexto-injetado.js'))));
} catch (erro) {
  if (erro.code !== 'ERR_MODULE_NOT_FOUND') {
    throw erro;
  }
}
const cenariosEstimados = {};
for (const [cenario, tentativas, contexto] of [['normal', 10, true], ['sem_contexto', 10, false], ['desatualizado', 10, true], ['retomada', 11, true]]) {
  const etapas = {
    prd: estaticos['gerar-prd'],
    techspec: estaticos['gerar-techspec'],
    tasks: estaticos['gerar-tasks'] + (10 * 6000 + 500) / 4 + (compacta ? 0 : 10 * 6000 / 4),
    execucao: (estaticos['executar-task'] + 6000 / 4) * tentativas + (contexto ? tentativas * (8000 + [...aviso].length + (evitaReleitura ? 0 : 8000)) / 4 : 0),
  };
  cenariosEstimados[cenario] = { etapas, total: Object.values(etapas).reduce((a, b) => a + b, 0) };
}
const { ContextPackService } = await import(pathToFileURL(path.join(raiz, 'dist/utils/context-pack-service.js')));
const { AccountingService } = await import(pathToFileURL(path.join(raiz, 'dist/utils/accounting.js')));
const raizSintetica = await mkdtemp(path.join(tmpdir(), 'sdd-medicao-'));
const construcoes = {};
try {
  for (const cenario of ['normal', 'ausente', 'toque', 'desatualizado', 'retomada']) {
    const featureDir = path.join(raizSintetica, cenario);
    await mkdir(featureDir);
    const prd = path.join(featureDir, 'prd.md');
    await writeFile(prd, '# PRD\nRF-001: aceitar dados válidos.');
    const accounting = new AccountingService();
    let chamadas = 0;
    let instante = 1700000000000;
    await utimes(prd, new Date(instante), new Date(instante));
    const adapter = {
      slug: 'simulador-local',
      capacidades: { relatoDeModeloEfetivo: false },
      detectRateLimit: () => false,
      runPack: async () => {
        chamadas++;
        instante += 1000;
        await writeFile(path.join(featureDir, 'contexto-execucao.md'), '# Contexto\nRF-001: aceitar dados válidos.');
        await utimes(path.join(featureDir, 'contexto-execucao.md'), new Date(instante), new Date(instante));
        return { exitCode: 0, isError: false, inputTokens: 100, outputTokens: 20, cacheCreationInputTokens: 0, cacheReadInputTokens: 30, reasoningTokens: null, costUsd: 0, modelosReportados: 'fixture-v1', numTurns: 1, durationMs: 0, durationApiMs: 0, contabilidadeParcial: false, rawStdout: '', rawStderr: '' };
      },
    };
    const logger = { logEvent: async () => {}, appendStderr: () => {} };
    const contexto = { featureDir, projectRoot: raizSintetica, cwd: raizSintetica, opcoes: { contextPack: true, model: 'fixture-v1', effort: 'low', cacheTuning: false, packMaxTokens: 8000, packTimeoutSegundos: 0 } };
    let svc = new ContextPackService(adapter, accounting, logger);
    if (cenario !== 'ausente') {
      await svc.ensure(contexto);
    }
    for (let task = 0; task < 10; task++) {
      if (task === 5) {
        if (cenario === 'toque') {
          const futuro = new Date(instante + 500);
          await utimes(prd, futuro, futuro);
        }
        if (cenario === 'desatualizado') {
          await writeFile(prd, '# PRD\nRF-001: aceitar apenas dados válidos.');
          const futuro = new Date(instante + 500);
          await utimes(prd, futuro, futuro);
        }
        if (cenario === 'retomada') {
          svc = new ContextPackService(adapter, accounting, logger);
        }
      }
      if ((await svc.precisaReconstruir(featureDir, raizSintetica)).reconstruir) {
        await svc.ensure(contexto);
      }
    }
    construcoes[cenario] = { chamadas, tokensFicticios: accounting.total.tokensGastosAcumulado };
  }
} finally {
  await rm(raizSintetica, { recursive: true, force: true });
}
console.log(JSON.stringify({ unidadeEstimada: 'caracteres Unicode / 4 (T4)', hipoteses: '10 tasks de 6000 caracteres; contexto de 8000 caracteres; uma releitura evitável por tentativa; sem modelo remoto; sem simular cache do provedor; inclui aviso de injeção e resposta/índice fixos de 500 caracteres; exclui fontes dinâmicas, mensagens de sistema, código, testes e histórico incremental', estaticos, cenariosEstimados, construcoesSinteticas: construcoes }, null, 2));
