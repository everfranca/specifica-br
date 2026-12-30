import { validarExecucao } from './execucao-sem-interacao.mjs';
import { validarResolucao } from './resolucao-externa.mjs';
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const argumentos = process.argv.slice(2);
const usarPlano = argumentos[0] === '--plano';
if (usarPlano) {
  argumentos.shift();
}

if (argumentos.length < 2) {
  console.error('Uso: node scripts/validar-tasks.mjs <caminho-do-techspec.md> <caminho-do-tasks.md> [caminho-do-task-N.md ...]');
  process.exit(1);
}

const lerArquivo = caminho => {
  try {
    const texto = readFileSync(caminho, 'utf-8');
    validarRastreabilidade(texto);
    return texto;
  } catch (erro) {
    console.error(`Erro: não foi possível ler o arquivo ${caminho}`);
    process.exit(1);
  }
};

const PADRAO_ID = /\b(?:CT|ENV|SEC)-\d+\b/g;
const extrairIds = texto => new Set(texto.match(PADRAO_ID) || []);

const violacoes = [];

function validarRastreabilidade(conteudo) {
  const linhas = conteudo.split(/\r?\n/);
  const inicio = linhas.findIndex(linha => /^## Rastreabilidade\s*$/.test(linha));
  if (inicio < 0) {
    return;
  }
  const tabela = [];
  for (let i = inicio + 1; i < linhas.length && !/^##? /.test(linhas[i]); i++) {
    if (linhas[i].trim()) {
      tabela.push(linhas[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    }
  }
  const referencia = /^(?:(?:features|core)\/[^/\s]+\/)?[^/\s]+\/[^/\s]+$/;
  const relacoes = ['contribui para', 'implementa', 'verifica', 'depende de', 'altera', 'substitui', 'referencia', 'alias de'];
  if (tabela.length < 3 || !['Item|Título|Revisão|Status|Relação|Destino|Revisão do destino'].includes(tabela[0].join('|')) ||
    tabela[1].length !== 7 || !tabela[1].every(c => /^:?-+:?$/.test(c))) {
    violacoes.push('Tabela de Rastreabilidade incompleta ou inválida');
  }
  for (const campos of tabela.slice(2)) {
    if (campos.length !== 7 || !referencia.test(campos[0]) || campos.slice(1, 4).some(c => !c) ||
      (campos.slice(4).some(Boolean) && (!relacoes.includes(campos[4]) || !referencia.test(campos[5])))) {
      violacoes.push('Rastreabilidade inválida em ' + campos[0]);
    }
  }
}

const PADRAO_CAMINHO_PESSOAL = /(?:^|[\s`(\["'])(?:\/home\/|\/Users\/|[A-Za-z]:[\\\/]Users[\\\/])/;

let consumos = {};
if (usarPlano) {
  const { validarPlano } = await import('../../planejar-tasks/scripts/validar-plano.mjs');
  consumos = (await validarPlano(dirname(argumentos[0]))).consumos;
}
const techspec = lerArquivo(argumentos[0]);
const idsTechspec = extrairIds(techspec);

const conteudoTasks = lerArquivo(argumentos[1]);
const linhasTasks = conteudoTasks.split(/\r?\n/);

for (let i = 0; i < linhasTasks.length; i++) {
  const numero = i + 1;
  const linha = linhasTasks[i];
  if (PADRAO_CAMINHO_PESSOAL.test(linha)) {
    violacoes.push(`tasks.md L${numero}: caminho absoluto pessoal encontrado (remova do artefato caminhos com diretório do usuário, como o do validador da skill)`);
  }
  if (linha.includes('{{')) {
    violacoes.push(`tasks.md L${numero}: placeholder residual "{{" encontrado`);
  }
  const linhaTrim = linha.trim();
  if (linhaTrim.startsWith('<!--') && linhaTrim.includes('-->') && !/^<!--\s*Status:/i.test(linhaTrim)) {
    violacoes.push(`tasks.md L${numero}: comentário de autoria residual (remova os comentários do template)`);
  }
}

for (const secao of ['## Contratos', '## Tarefas']) {
  if (!linhasTasks.some(linha => linha.trim().startsWith(secao))) {
    violacoes.push(`tasks.md: seção obrigatória ausente: "${secao}"`);
  }
}

const tasksListadas = new Set();
for (const linha of linhasTasks) {
  const correspondencia = linha.match(/-\s*\[[ xX]\]\s*(task-\d+\.md)/);
  if (correspondencia) {
    tasksListadas.add(correspondencia[1]);
  }
}

const arquivosTasks = argumentos.slice(2);
const nomesArquivosTasks = new Set(arquivosTasks.map(arquivo => basename(arquivo)));

for (const taskListada of tasksListadas) {
  if (!nomesArquivosTasks.has(taskListada)) {
    violacoes.push(`tasks.md lista "${taskListada}" mas o arquivo não foi fornecido/não existe (task órfã no índice)`);
  }
}

for (const nomeArquivo of nomesArquivosTasks) {
  if (!tasksListadas.has(nomeArquivo)) {
    violacoes.push(`arquivo "${nomeArquivo}" existe mas não possui linha correspondente no índice tasks.md (task órfã)`);
  }
}

const mapaFronteira = new Map();
const linhasTechspec = techspec.split(/\r?\n/);
let idAtual = null;
for (let i = 0; i < linhasTechspec.length; i++) {
  const linha = linhasTechspec[i].trim();
  const idResumo = linha.match(/^\|\s*((?:CT|ENV|SEC)-\d+)\s*\|\s*([^|]+)\|/);
  if (idResumo && /^(?:CT)-\d+$/.test(idResumo[1])) {
    mapaFronteira.set(idResumo[1], idResumo[2].trim());
    idAtual = null;
    continue;
  }
  const idMetadata = linha.match(/^\|\s*\*\*ID\*\*\s*\|\s*((?:CT)-\d+)\s*\|/);
  if (idMetadata) {
    idAtual = idMetadata[1];
    continue;
  }
  const fronteiraMetadata = linha.match(/^\|\s*\*\*Fronteira\*\*\s*\|\s*([^|]+)\|/);
  if (fronteiraMetadata && idAtual && !mapaFronteira.has(idAtual)) {
    mapaFronteira.set(idAtual, fronteiraMetadata[1].trim());
    idAtual = null;
  }
}

const camadasPorFronteira = fronteira => {
  const valor = fronteira.toLowerCase();
  if (valor.includes('database')) {
    return ['Database'];
  }
  if (valor.includes('client')) {
    return ['Backend', 'Frontend'];
  }
  if (valor.includes('message') || valor.includes('broker') || valor.includes('cache') || valor.includes('external') || valor.includes('storage') || valor.includes('search')) {
    return ['Backend'];
  }
  if (valor.includes('environment') || valor.includes('env')) {
    return ['Backend', 'Frontend', 'Infraestrutura'];
  }
  return null;
};

const idsEncontrados = new Set(extrairIds(conteudoTasks));
const documentos = new Map();

for (const caminhoTask of arquivosTasks) {
  const nomeArquivo = basename(caminhoTask);
  const conteudoTask = lerArquivo(caminhoTask);
  documentos.set(nomeArquivo, conteudoTask);
  const linhasTask = conteudoTask.split(/\r?\n/);

  for (const id of extrairIds(conteudoTask)) {
    idsEncontrados.add(id);
  }

  for (let i = 0; i < linhasTask.length; i++) {
    const numero = i + 1;
    const linha = linhasTask[i];
    if (PADRAO_CAMINHO_PESSOAL.test(linha)) {
      violacoes.push(`${nomeArquivo} L${numero}: caminho absoluto pessoal encontrado (remova do artefato caminhos com diretório do usuário, como o do validador da skill)`);
    }
    if (linha.includes('{{')) {
      violacoes.push(`${nomeArquivo} L${numero}: placeholder residual "{{" encontrado`);
    }
    if (linha.toLowerCase().includes('[nome-da-funcionalidade]')) {
      violacoes.push(`${nomeArquivo} L${numero}: placeholder literal "[nome-da-funcionalidade]" encontrado`);
    }
    const linhaTrim = linha.trim();
    if (linhaTrim.startsWith('<!--') && linhaTrim.includes('-->') && !/^<!--\s*Status:/i.test(linhaTrim)) {
      violacoes.push(`${nomeArquivo} L${numero}: comentário de autoria residual (remova os comentários do template)`);
    }
  }

  for (let numero = 1; numero <= 9; numero++) {
    const secao = `## ${numero}.`;
    if (!linhasTask.some(linha => linha.trim().startsWith(secao))) {
      violacoes.push(`${nomeArquivo}: seção obrigatória ausente: "${secao}" (seções 1 a 9 do template)`);
    }
  }

  for (const erro of validarResolucao(conteudoTask, true)) {
    violacoes.push(`${nomeArquivo}: ${erro}`);
  }

  let camadasAtuais = null;
  for (const id of extrairIds(conteudoTask)) {
    if (!/^CT-/.test(id) || !mapaFronteira.has(id) || consumos[nomeArquivo]?.includes(id)) {
      continue;
    }
    const camadas = camadasPorFronteira(mapaFronteira.get(id));
    if (!camadas) {
      continue;
    }
    if (camadasAtuais === null) {
      camadasAtuais = new Set(camadas);
      continue;
    }
    const comum = camadas.filter(camada => camadasAtuais.has(camada));
    if (comum.length === 0) {
      violacoes.push(`${nomeArquivo}: task mistura camadas tecnológicas (contratos declarados apontam para camadas incompatíveis: ${[...camadasAtuais].join(', ')} + ${camadas.join(', ')})`);
      break;
    }
    camadasAtuais = new Set(comum);
  }
}

violacoes.push(...validarExecucao(techspec, [...tasksListadas], documentos));

for (const idTechspec of idsTechspec) {
  if (!idsEncontrados.has(idTechspec)) {
    violacoes.push(`${idTechspec} presente na techspec mas não mapeado em nenhuma task (tasks.md ou task-N.md)`);
  }
}

if (violacoes.length === 0) {
  console.log('OK: tasks válidas. Cobertura completa de CT/ENV/SEC-XXX, nenhuma task órfã, isolamento de camada preservado, seções 1 a 9 presentes, seção 9 de cada task com resolução completa ou ausência justificada e zero caminhos pessoais.');
  process.exit(0);
}

console.error('Tasks inválidas. Corrija cada violação abaixo e revalide:');
for (const violacao of violacoes) {
  console.error(`- ${violacao}`);
}
process.exit(1);
