import { hash, inventariar, identificadores, regras } from '../../gerar-techspec/scripts/contratos.mjs';
import { validarVinculos } from './vinculos.mjs';
import { diagnosticos, falhar, historico, pendencias, alvosEstruturais, mudouAlvo } from './bloqueios.mjs';
import { basename, join, resolve, relative, isAbsolute } from 'node:path';
import { readFile, realpath, writeFile, rename, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export { hash };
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

export function interpretar(conteudo, acumulados) {
  const erros = acumulados ?? [];
  const blocos = conteudo.split(/^## /m).slice(1);
  if (blocos.length !== titulos.length || conteudo.includes('{{')) {
    erros.push('Plano incompleto');
  }
  const resultado = titulos.map((nome, i) => {
    const bloco = blocos.find(b => b.startsWith((i + 1) + '. ' + nome)) ?? '';
    const [titulo, ...linhas] = bloco.split(/\r?\n/);
    const corpo = linhas.join('\n').trim();
    if (titulo !== (i + 1) + '. ' + nome || !corpo || bloco !== blocos[i]) {
      erros.push('Seção inválida em ' + nome);
    }
    if (i === 1) {
      return corpo;
    }
    const json = corpo.match(/^```json\s*([\s\S]+?)\s*```$/);
    if (!json) {
      erros.push('Bloco JSON ausente em ' + nome);
      return null;
    }
    try {
      return JSON.parse(json[1]);
    } catch {
      erros.push('JSON inválido em ' + nome);
      return null;
    }
  });
  if (!acumulados) {
    falhar(diagnosticos(erros, 'planejar-tasks'));
  }
  return resultado;
}

function cobertura(ids, mapa, tasks, campos, verificar) {
  verificar(mesmos(ids, Object.keys(mapa)), 'Cobertura divergente de ' + ids.join(', '));
  for (const t of tasks) {
    const relacionados = unico(campos.flatMap(c => t[c]));
    verificar(mesmos(relacionados, ids.filter(id => Array.isArray(mapa[id]) && mapa[id].includes(t.id))), 'Cobertura incompatível em ' + t.id);
  }
  for (const id of ids) {
    verificar(lista(mapa[id]) && mapa[id].length && mapa[id].every(nome => tasks.some(t => t.id === nome)), id + ' sem responsável válido');
  }
}

export async function pendenciasDoPlano(dir, eventos) {
  const abertas = pendencias(eventos);
  const anteriores = new Map();
  for (const pendencia of abertas.values()) {
    const { bloqueio, base } = pendencia;
    if (bloqueio.automatico || bloqueio.classificacao !== 'estrutural' || base?.alvos || !Number.isSafeInteger(base?.revisao)) {
      continue;
    }
    if (!anteriores.has(base.plano)) {
      for (const nome of ['plano-tasks.md', 'plano-tasks-v' + base.revisao + '.md']) {
        const conteudo = await ler(join(dir, nome)).catch(erro => {
          if (erro.code !== 'ENOENT') {
            throw erro;
          }
        });
        if (conteudo && hash(conteudo) === base.plano) {
          const blocos = interpretar(conteudo);
          anteriores.set(base.plano, alvosEstruturais(blocos[4], blocos[8]));
          break;
        }
      }
    }
    pendencia.base = { ...base, alvos: anteriores.get(base.plano) };
  }
  return abertas;
}

export async function validarPlano(dir, proposta) {
  const erros = [];
  const lerFonte = async caminho => ler(caminho).catch(erro => {
    if (erro.code !== 'ENOENT') {
      throw erro;
    }
    erros.push('Fonte ausente ' + basename(caminho));
    return '';
  });
  const conteudo = await lerFonte(proposta ?? join(dir, 'plano-tasks.md'));
  const blocos = interpretar(conteudo, erros);
  const objeto = valor => valor && typeof valor === 'object' && !Array.isArray(valor);
  for (const [indice, nome] of ['meta', null, 'refs', 'decisoes', null, 'requisitos', 'contratos', 'grafo', null, 'core', 'aceite'].entries()) {
    if (nome && !objeto(blocos[indice])) {
      erros.push('Objeto ausente ou inválido em ' + nome);
      blocos[indice] = {};
    }
  }
  const [meta, escopo, refs, decisoes, decomposicao, requisitos, contratos, grafo, compartilhadas, core, aceite] = blocos;
  const verificar = (ok, mensagem) => {
    if (!ok) {
      erros.push(mensagem);
    }
  };
  verificar(Array.isArray(decomposicao), 'Decomposição deve ser uma lista');
  const tarefasValidas = ['requisitos', 'entradas', 'saidas', 'dependencias', 'divergencias'];
  const tasks = (Array.isArray(decomposicao) ? decomposicao : []).filter((t, indice) => {
    if (objeto(t)) {
      verificar(['Frontend', 'Backend', 'Database', 'Infraestrutura', 'CORE'].includes(t.camada), 'Camada inválida em ' + t.id);
    }
    const valida = objeto(t) && /^task-[1-9]\d*\.md$/.test(t.id) && tarefasValidas.every(c => lista(t[c]));
    verificar(valida, 'Task incompleta ' + (t?.id ?? indice + 1));
    return valida;
  });
  const interfaces = Array.isArray(compartilhadas) ? compartilhadas.filter(objeto) : [];
  verificar(interfaces.length === compartilhadas?.length && Array.isArray(compartilhadas), 'Interfaces inválidas');
  verificar(Array.isArray(grafo.paralelas), 'Paralelismo inválido');
  verificar(Array.isArray(core.itens) && core.itens.every(objeto) && lista(core.selecionadas), 'Seleção CORE inválida');
  const assinatura = hash(conteudo.slice(0, conteudo.lastIndexOf('## 11.')));
  verificar(meta.feature === basename(resolve(dir)) && meta.template === '1.0.0' && Number.isSafeInteger(meta.revisao) && meta.revisao > 0, 'Identificação inválida');
  verificar(proposta ? aceite.status === 'PROPOSTO' : aceite.status === 'DE ACORDO' &&
    aceite.revisao === meta.revisao && aceite.assinatura === assinatura &&
    mesmos(aceite.selecionadas, core.selecionadas), 'Aprovação ausente ou desatualizada');
  const atuais = await fontes(dir, Object.keys(refs)).catch(erro => {
    erros.push(erro.code === 'ENOENT' ? 'Fonte ausente ' + basename(erro.path) : 'Fonte inválida ou inacessível');
    return {};
  });
  verificar(mesmos(Object.keys(atuais), Object.keys(refs)) && Object.keys(atuais).every(n => atuais[n] === refs[n]), 'Fontes alteradas');
  verificar(Array.isArray(decisoes.bloqueios) && !decisoes.bloqueios.length && Array.isArray(decisoes.decisoes),
    'Decisão bloqueante ou incompleta');
  for (const d of Array.isArray(decisoes.decisoes) ? decisoes.decisoes : []) {
    verificar(objeto(d) && [d.decisao, d.origem, d.justificativa, d.revisao].every(texto) &&
      /(?:§|seção|:)\s*\d+/i.test(d.origem), 'Decisão sem revisão semântica e seção de origem ' + d?.decisao);
  }
  const ordem = tasks.map(t => t.id);
  verificar(ordem.length && lista(ordem) && ordem.every((id, i) => !i || parseInt(id.slice(5)) > parseInt(ordem[i - 1].slice(5))) && igual(ordem, grafo.ordem), 'IDs repetidos ou ordem incompatível');
  const ancestrais = new Map();
  for (const t of tasks) {
    verificar([t.titulo, t.objetivo, t.responsabilidades, t.limites, t.entregas, t.restricoes].every(texto),
      'Task incompleta ' + t.id);
    verificar(t.dependencias.every(id => ancestrais.has(id)), 'Dependência inexistente, fora de ordem ou ciclo em ' + t.id);
    ancestrais.set(t.id, new Set(t.dependencias.flatMap(id => [id, ...(ancestrais.get(id) ?? [])])));
  }
  for (const grupo of Array.isArray(grafo.paralelas) ? grafo.paralelas : []) {
    verificar(lista(grupo) && grupo.length > 1 && grupo.every(id => ancestrais.has(id) &&
      grupo.every(outro => !ancestrais.get(id).has(outro))), 'Paralelismo inválido');
  }
  const techspec = await lerFonte(join(dir, 'techspec.md'));
  const prd = await lerFonte(join(dir, 'prd.md'));
  const inventario = inventariar(techspec);
  const documentos = prd + '\n' + techspec;
  cobertura(unico(documentos.match(/\b(?:RF|RNF)-\d+\b/g) ?? []), requisitos, tasks, ['requisitos'], verificar);
  const idsContratos = unico([...inventario.ids, ...identificadores(prd)]);
  for (const id of idsContratos) {
    verificar(id.startsWith('SEC-') || inventario.itens[id], id + ' sem definição na §4 da Tech Spec');
  }
  cobertura(idsContratos, contratos, tasks, ['entradas', 'saidas'], verificar);
  const eventos = await historico(dir);
  const anterior = eventos.findLast(e => e.estado === 'AUTORIA' && e.regras === regras);
  const vinculos = validarVinculos(inventario.itens, tasks, ancestrais, interfaces, verificar, anterior?.vinculos, atuais);
  const itensCore = Array.isArray(core.itens) ? core.itens.filter(objeto) : [];
  const ids = itensCore.map(d => d.id);
  verificar(lista(ids) && itensCore.every(d => /^DIV-\d+$/.test(d.id) && texto(d.evidencia) && texto(d.resolucao)) &&
    lista(core.selecionadas) && core.selecionadas.every(id => ids.includes(id)), 'Divergências inválidas');
  const finais = tasks.filter(t => t.camada === 'CORE');
  verificar(lista(core.selecionadas) && finais.length === Number(Boolean(core.selecionadas.length)) && (!finais.length || finais[0] === tasks.at(-1)) &&
    tasks.every(t => mesmos(t.divergencias, t.camada === 'CORE' ? core.selecionadas : [])), 'Sincronização CORE incompatível');
  const estrutura = hash(JSON.stringify([escopo, decisoes, tasks, requisitos, contratos, grafo, interfaces, core]));
  const alvos = alvosEstruturais(tasks, interfaces);
  if (proposta) {
    for (const { bloqueio, base } of (await pendenciasDoPlano(dir, eventos)).values()) {
      if (!bloqueio.automatico && bloqueio.classificacao === 'estrutural') {
        verificar(mudouAlvo(bloqueio, base, { revisao: meta.revisao, alvos }), bloqueio.id + ' exige alteração estrutural nas tasks afetadas');
      }
    }
  }
  falhar([...diagnosticos(inventario.erros, 'gerar-techspec', tasks), ...diagnosticos(erros, 'planejar-tasks', tasks)]);
  return { assinatura, meta, refs, tasks, core, interfaces, ordem, inventario, regras, estrutura, alvos, vinculos, versao: hash(conteudo) };
}

async function executar([op, dir, arquivo, chave, resposta, ...ids]) {
  if (op === 'inventario') {
    const inventario = inventariar(await ler(join(dir, 'techspec.md')));
    falhar(diagnosticos(inventario.erros, 'gerar-techspec'));
    return inventario;
  }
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
    const anterior = await ler(destino).catch(erro => {
      if (erro.code !== 'ENOENT') {
        throw erro;
      }
    });
    if (anterior) {
      const [meta] = interpretar(anterior);
      exigir(Number.isSafeInteger(meta.revisao) && plano.meta.revisao > meta.revisao, 'Incremente a revisão do plano');
      await writeFile(join(dir, 'plano-tasks-v' + meta.revisao + '.md'), anterior, { flag: 'wx' });
    }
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
