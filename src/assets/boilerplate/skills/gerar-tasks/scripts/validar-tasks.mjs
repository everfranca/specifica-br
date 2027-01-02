import { validarExecucao } from './execucao-sem-interacao.mjs';
import { validarResolucao } from './resolucao-externa.mjs';
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { pathToFileURL } from 'node:url';
import { diagnosticos } from '../../gerar-techspec/scripts/diagnosticos.mjs';
import { inventariar, camadas, adaptadorDeSchema } from '../../gerar-techspec/scripts/contratos.mjs';
import { declaracoes, validarDeclaracoes, validarIndice } from './declaracoes.mjs';

const PADRAO_ID = /\b(?:CT|ENV|SEC)-\d+\b/g;
const extrairIds = texto => new Set(texto.match(PADRAO_ID) || []);

function validarRastreabilidade(conteudo, violacoes) {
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

export function validarTasks(techspec, conteudoTasks, documentos, plano, afetadas) {
  const inventario = plano?.inventario ?? inventariar(techspec);
  const violacoes = [...inventario.erros];
  const idsTechspec = inventario.ids;
  const locais = afetadas ? [...documentos].filter(([id]) => afetadas.has(id)) : [...documentos];
  for (const texto of [techspec, conteudoTasks, ...locais.map(([, texto]) => texto)]) {
    validarRastreabilidade(texto, violacoes);
  }
  const declaradas = new Map(locais.map(([id, texto]) => [id, declaracoes(texto)]));
  const tarefas = plano?.tasks ?? [...declaradas].map(([id, lista]) => ({
    id, entradas: lista.filter(d => d.direcao === 'entrada').map(d => d.id),
    saidas: lista.filter(d => d.direcao === 'saída').map(d => d.id)
  }));
  validarIndice(conteudoTasks, { inventario, tasks: tarefas }, violacoes);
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

  const nomesArquivosTasks = new Set(documentos.keys());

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

  const idsEncontrados = new Set(extrairIds(conteudoTasks));
  for (const [nomeArquivo, conteudoTask] of documentos) {
    const linhasTask = conteudoTask.split(/\r?\n/);

    for (const id of extrairIds(conteudoTask)) {
      idsEncontrados.add(id);
    }

    if (afetadas && !afetadas.has(nomeArquivo)) {
      continue;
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

    const task = tarefas.find(t => t.id === nomeArquivo);
    if (task) {
      validarDeclaracoes(conteudoTask, task, { inventario }, violacoes, declaradas.get(nomeArquivo));
    }
    if (plano) {
      continue;
    }
    let camadasAtuais = null;
    for (const { id, direcao } of declaradas.get(nomeArquivo)) {
      const item = inventario.itens[id];
      const matriz = item && camadas(item.fronteira);
      if (!matriz) {
        continue;
      }
      const adaptador = adaptadorDeSchema(item, task.entradas.includes(id), task.saidas.includes(id));
      const permitidas = adaptador ? ['Infraestrutura'] : direcao === 'entrada' ? matriz.consumidoras : matriz.produtoras;
      if (camadasAtuais === null) {
        camadasAtuais = new Set(permitidas);
        continue;
      }
      const comum = permitidas.filter(camada => camadasAtuais.has(camada));
      if (comum.length === 0) {
        violacoes.push(`${nomeArquivo}: task mistura camadas tecnológicas (contratos declarados apontam para camadas incompatíveis: ${[...camadasAtuais].join(', ')} + ${permitidas.join(', ')})`);
        break;
      }
      camadasAtuais = new Set(comum);
    }
  }

  if (!plano) {
    const ids = new Set([...declaradas.values()].flat().map(d => d.id));
    for (const id of Object.keys(inventario.itens)) {
      if (!ids.has(id)) {
        violacoes.push(id + ' sem declaração na §2.3');
      }
    }
  }
  violacoes.push(...validarExecucao(techspec, [...tasksListadas], documentos, plano?.interfaces));

  for (const idTechspec of idsTechspec) {
    if (!idsEncontrados.has(idTechspec)) {
      violacoes.push(`${idTechspec} presente na techspec mas não mapeado em nenhuma task (tasks.md ou task-N.md)`);
    }
  }
  return violacoes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
      return readFileSync(caminho, 'utf-8');
    } catch (erro) {
      console.error(`Erro: não foi possível ler o arquivo ${caminho}`);
      process.exit(1);
    }
  };

  let plano;
  if (usarPlano) {
    const { validarPlano } = await import('../../planejar-tasks/scripts/validar-plano.mjs');
    plano = await validarPlano(dirname(argumentos[0]));
  }
  const documentos = new Map(argumentos.slice(2).map(caminho => [basename(caminho), lerArquivo(caminho)]));
  const violacoes = validarTasks(lerArquivo(argumentos[0]), lerArquivo(argumentos[1]), documentos, plano);
  if (violacoes.length === 0) {
    console.log('OK: tasks válidas. Cobertura completa de CT/ENV/SEC-XXX, nenhuma task órfã, isolamento de camada preservado, seções 1 a 9 presentes, seção 9 de cada task com resolução completa ou ausência justificada e zero caminhos pessoais.');
    process.exit(0);
  }

  console.error(JSON.stringify({ bloqueios: diagnosticos(violacoes, 'gerar-tasks', plano?.tasks) }));
  process.exit(1);
}
