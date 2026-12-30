import { createHash } from 'node:crypto';
import { basename, join, resolve, relative, isAbsolute } from 'node:path';
import { readFile, realpath, writeFile, rename, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const hash = dado => createHash('sha256').update(dado).digest('hex');
export const ler = arquivo => readFile(arquivo, 'utf8');
export const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const unico = valores => [...new Set(valores)];
const texto = valor => typeof valor === 'string' && valor.trim().length > 0;
const lista = itens => Array.isArray(itens) && itens.every(texto) && unico(itens).length === itens.length;
const mesmos = (a, b) => lista(a) && lista(b) && igual([...a].sort(), [...b].sort());

export function exigir(condicao, erro) {
  if (!condicao) {
    throw new Error(erro);
  }
}

export async function fontes(dir, extras = []) {
  const raiz = await realpath('.');
  const core = 'specs/core';
  const locais = (await readdir('.')).filter(n => ['AGENTS.md', 'CLAUDE.md', 'README.md'].includes(n));
  const arquivos = await readdir(core).catch(erro => {
    if (erro.code !== 'ENOENT') {
      throw erro;
    }
    return [];
  });
  const nomes = ['prd.md', 'techspec.md', ...locais, ...arquivos.filter(n => n.endsWith('.md')).map(n => core + '/' + n), ...extras];
  const resultado = {};
  for (const nome of unico(nomes).sort()) {
    const alvo = ['prd.md', 'techspec.md'].includes(nome) ? join(dir, nome) : nome;
    const caminho = relative(raiz, await realpath(alvo));
    exigir(!isAbsolute(nome) && !isAbsolute(caminho) && !caminho.startsWith('..') &&
      !/(^|[/\\])prompts([/\\]|$)/i.test(caminho), 'Fonte externa ou proibida');
    resultado[nome] = hash(await readFile(alvo));
  }
  return resultado;
}

const titulos = ['Identificação', 'Objetivo e escopo', 'Fontes', 'Decisões técnicas', 'Decomposição',
  'Cobertura de requisitos', 'Cobertura de contratos', 'Dependências', 'Interfaces compartilhadas', 'Divergências CORE', 'Aprovação'];

export function interpretar(conteudo) {
  const blocos = conteudo.split(/^## /m).slice(1);
  exigir(blocos.length === titulos.length && !conteudo.includes('{{'), 'Plano incompleto');
  return blocos.map((bloco, i) => {
    const [titulo, ...linhas] = bloco.split(/\r?\n/);
    const corpo = linhas.join('\n').trim();
    exigir(titulo === (i + 1) + '. ' + titulos[i] && corpo, 'Seção inválida em ' + titulos[i]);
    if (i === 1) {
      return corpo;
    }
    const json = corpo.match(/^```json\s*([\s\S]+?)\s*```$/);
    exigir(json, 'Bloco JSON ausente em ' + titulo);
    return JSON.parse(json[1]);
  });
}

function cobertura(ids, mapa, tasks, campos) {
  exigir(mesmos(ids, Object.keys(mapa)), 'Cobertura divergente de ' + ids.join(', '));
  for (const t of tasks) {
    const relacionados = unico(campos.flatMap(c => t[c]));
    exigir(mesmos(relacionados, ids.filter(id => mapa[id].includes(t.id))), 'Cobertura incompatível em ' + t.id);
  }
  for (const id of ids) {
    exigir(lista(mapa[id]) && mapa[id].length && mapa[id].every(nome => tasks.some(t => t.id === nome)), id + ' sem responsável válido');
  }
}

export async function validarPlano(dir, proposta) {
  const conteudo = await ler(proposta ?? join(dir, 'plano-tasks.md'));
  const [meta, , refs, decisoes, tasks, requisitos, contratos, grafo, interfaces, core, aceite] = interpretar(conteudo);
  const assinatura = hash(conteudo.slice(0, conteudo.lastIndexOf('## 11.')));
  exigir(meta.feature === basename(resolve(dir)) && meta.template === '1.0.0' && Number.isSafeInteger(meta.revisao) && meta.revisao > 0, 'Identificação inválida');
  exigir(proposta ? aceite.status === 'PROPOSTO' : aceite.status === 'DE ACORDO' &&
    aceite.revisao === meta.revisao && aceite.assinatura === assinatura &&
    mesmos(aceite.selecionadas, core.selecionadas), 'Aprovação ausente ou desatualizada');
  const atuais = await fontes(dir, Object.keys(refs));
  exigir(mesmos(Object.keys(atuais), Object.keys(refs)) && Object.keys(atuais).every(n => atuais[n] === refs[n]), 'Fontes alteradas');
  exigir(Array.isArray(decisoes.bloqueios) && !decisoes.bloqueios.length && decisoes.decisoes.every(d =>
    [d.decisao, d.origem, d.justificativa].every(texto)), 'Decisão bloqueante ou incompleta');
  const ordem = tasks.map(t => t.id);
  exigir(ordem.length && lista(ordem) && ordem.every((id, i) => !i || parseInt(id.slice(5)) > parseInt(ordem[i - 1].slice(5))) && igual(ordem, grafo.ordem), 'IDs repetidos ou ordem incompatível');
  const ancestrais = new Map();
  for (const t of tasks) {
    exigir(/^task-[1-9]\d*\.md$/.test(t.id) && [t.titulo, t.objetivo, t.responsabilidades, t.limites, t.entregas, t.restricoes].every(texto) &&
      [t.requisitos, t.entradas, t.saidas, t.dependencias, t.divergencias].every(lista), 'Task incompleta ' + t.id);
    exigir(['Frontend', 'Backend', 'Database', 'Infraestrutura', 'CORE'].includes(t.camada), 'Camada inválida em ' + t.id);
    exigir(t.dependencias.every(id => ancestrais.has(id)), 'Dependência inexistente, fora de ordem ou ciclo em ' + t.id);
    ancestrais.set(t.id, new Set(t.dependencias.flatMap(id => [id, ...ancestrais.get(id)])));
  }
  exigir(Array.isArray(grafo.paralelas) && Array.isArray(interfaces), 'Grafo ou interfaces inválidos');
  for (const grupo of grafo.paralelas) {
    exigir(lista(grupo) && grupo.length > 1 && grupo.every(id => ancestrais.has(id) &&
      grupo.every(outro => !ancestrais.get(id).has(outro))), 'Paralelismo inválido');
  }
  for (const i of interfaces) {
    exigir(ancestrais.get(i.consumidora)?.has(i.produtora) && texto(i.assinatura) && texto(i.garantia), 'Interface sem dependência ou garantia');
  }
  const documentos = await ler(join(dir, 'prd.md')) + '\n' + await ler(join(dir, 'techspec.md'));
  cobertura(unico(documentos.match(/\b(?:RF|RNF)-\d+\b/g) ?? []), requisitos, tasks, ['requisitos']);
  cobertura(unico(documentos.match(/\b(?:CT|ENV|SEC)-\d+\b/g) ?? []), contratos, tasks, ['entradas', 'saidas']);
  const consumos = Object.fromEntries(tasks.map(t => [t.id, []]));
  for (const [, id, fronteira] of documentos.matchAll(/^\|\s*(CT-\d+)\s*\|\s*([^|]+)\|/gm)) {
    const camadas = /database/i.test(fronteira) ? ['Database'] : /client/i.test(fronteira) ? ['Frontend', 'Backend'] :
      /message|broker|cache|external|storage|search/i.test(fronteira) ? ['Backend'] : null;
    if (!camadas) {
      continue;
    }
    for (const t of tasks.filter(t => contratos[id].includes(t.id))) {
      const produtora = tasks.find(origem => ancestrais.get(t.id).has(origem.id) &&
        origem.saidas.includes(id) && camadas.includes(origem.camada));
      const consumo = t.entradas.includes(id) && produtora &&
        (!t.saidas.includes(id) || (produtora.camada === 'Database' && t.camada === 'Infraestrutura'));
      exigir(camadas.includes(t.camada) || consumo, 'Fronteira incompatível com a camada de ' + id);
      if (consumo) {
        consumos[t.id].push(id);
      }
    }
  }
  const ids = core.itens.map(d => d.id);
  exigir(lista(ids) && core.itens.every(d => /^DIV-\d+$/.test(d.id) && texto(d.evidencia) && texto(d.resolucao)) &&
    lista(core.selecionadas) && core.selecionadas.every(id => ids.includes(id)), 'Divergências inválidas');
  const finais = tasks.filter(t => t.camada === 'CORE');
  exigir(finais.length === Number(Boolean(core.selecionadas.length)) && (!finais.length || finais[0] === tasks.at(-1)) &&
    tasks.every(t => mesmos(t.divergencias, t.camada === 'CORE' ? core.selecionadas : [])), 'Sincronização CORE incompatível');
  return { assinatura, meta, refs, tasks, core, interfaces, ordem, consumos, versao: hash(conteudo) };
}

async function executar([op, dir, arquivo, chave, resposta, ...ids]) {
  if (op === 'fontes') {
    return fontes(dir, process.argv.slice(4));
  }
  exigir(['propor', 'aprovar', 'validar'].includes(op), 'Operação inválida');
  exigir(op === 'validar' || arquivo, 'Informe o arquivo da proposta');
  const plano = await validarPlano(dir, op === 'validar' ? undefined : arquivo);
  if (op === 'aprovar') {
    exigir(chave === plano.assinatura && resposta === 'DE ACORDO' && mesmos(ids, plano.core.selecionadas), 'Revisão ou seleção não aprovada');
    const aceite = { status: resposta, revisao: plano.meta.revisao, assinatura: chave, selecionadas: ids };
    const conteudo = await ler(arquivo);
    const corpo = conteudo.slice(0, conteudo.lastIndexOf('## 11.'));
    exigir(hash(corpo) === chave, 'Proposta alterada');
    const destino = join(dir, 'plano-tasks.md');
    await writeFile(destino + '.tmp', corpo + '## 11. Aprovação\n```json\n' + JSON.stringify(aceite) + '\n```\n', { flag: 'wx' });
    await rename(destino + '.tmp', destino);
  }
  return { revisao: plano.meta.revisao, assinatura: plano.assinatura, ordem: plano.ordem };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar(process.argv.slice(2)).then(resultado => console.log(JSON.stringify(resultado))).catch(erro => {
    console.error(erro.message);
    process.exitCode = 1;
  });
}
