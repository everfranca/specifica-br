import { campos, identificadores, markdown, normalizar, origem } from '../../gerar-techspec/scripts/contratos.mjs';

const comparar = (esperados, encontrados, local, erros) => {
  if (JSON.stringify([...esperados].sort()) !== JSON.stringify([...encontrados].sort())) {
    erros.push(local + ' esperados [' + esperados.join(', ') + '] encontrados [' + encontrados.join(', ') + ']');
  }
};

export function validarIndice(texto, plano, erros) {
  const itens = plano.inventario.itens;
  const encontrados = [];
  let resumo = false;
  const tarefas = new Map();
  for (const linha of markdown(texto)) {
    if (/^## /.test(linha)) {
      resumo = /^## Contratos\b/.test(linha);
    }
    if (resumo && linha.startsWith('|')) {
      const [id, fronteira, nome, secao, fonte] = campos(linha);
      if (/^(CT|ENV|SEC)-/.test(id)) {
        encontrados.push(id);
        const item = itens[id];
        if (!item || normalizar(fronteira ?? '') !== normalizar(item.fronteira) || nome !== item.nome ||
            secao?.replace(/^§\s*/, '') !== item.secao || fonte !== undefined && origem(fonte) !== item.origem) {
          erros.push('tasks.md ' + id + ' divergente da §4, esperado ' + JSON.stringify(item));
        }
      }
    }
    const task = linha.match(/^-\s*\[[ xX]\]\s*(task-\d+\.md)\b/);
    if (task) {
      tarefas.set(task[1], identificadores(linha.match(/\(([^()]*)\)\s*$/)?.[1] ?? ''));
    }
  }
  comparar(Object.keys(itens), encontrados, 'tasks.md contratos', erros);
  for (const t of plano.tasks) {
    const ids = [...new Set([...t.entradas, ...t.saidas])].filter(id => itens[id]);
    comparar(ids, tarefas.get(t.id) ?? [], 'tasks.md ' + t.id, erros);
  }
}

export function declaracoes(texto) {
  const lista = [];
  let dentro = false;
  let direcao;
  for (const linha of markdown(texto)) {
    if (/^#{1,3} /.test(linha)) {
      dentro = /^### 2\.3\b/.test(linha);
      direcao = undefined;
    }
    if (!dentro) {
      continue;
    }
    if (/^#### /.test(linha)) {
      direcao = /entrada/i.test(linha) ? 'entrada' : /sa[ií]da/i.test(linha) ? 'saída' : /configura/i.test(linha) ? 'configuração' : undefined;
    }
    const id = linha.match(/^[-*]\s+(?:\[[ xX]\]\s*)?\(?((?:CT|ENV|SEC)-\d+)\b/)?.[1];
    if (id) {
      const sentido = linha.match(/direção:\s*(entrada|saída)/i)?.[1].toLowerCase();
      lista.push({ id, linha, direcao: direcao === 'configuração' ? sentido : direcao });
    }
  }
  return lista;
}

export function validarDeclaracoes(texto, task, plano, erros, lista = declaracoes(texto)) {
  const itens = plano.inventario.itens;
  const esperados = [];
  const encontrados = [];
  for (const [tipo, ids] of [['entrada', task.entradas], ['saída', task.saidas]]) {
    esperados.push(...ids.filter(id => itens[id]).map(id => tipo + ' ' + id));
  }
  for (const { id, linha, direcao } of lista) {
    const item = itens[id];
    encontrados.push((direcao ?? 'sem direção') + ' ' + id);
    const secao = linha.match(/(?:seção|§)\s*(4(?:\.\d+)+)\s+(?:do|da)\s+`?techspec\.md/i)?.[1] ??
      linha.match(/techspec\.md`?\s*(?:seção|§)\s*(4(?:\.\d+)+)/i)?.[1];
    const nome = linha.slice(linha.indexOf(id) + id.length).replace(/^\)?\s*/, '')
      .split(/\s+[-–]\s+(?=(?:seção|§|`?techspec\.md))/i)[0].replace(/`/g, '').trim();
    const fonte = linha.match(/origem:\s*(\w+)\b/i)?.[1];
    if (!item) {
      erros.push(task.id + ' §2.3 contrato fora da tabela resumo ' + id);
    } else if (nome !== item.nome || secao !== item.secao || origem(fonte) !== item.origem) {
      erros.push(task.id + ' §2.3 ' + id + ' esperado ' + item.nome + ' techspec.md §' + item.secao + ' ' + item.origem + ', encontrado ' + linha);
    }
  }
  comparar(esperados, encontrados, task.id + ' §2.3', erros);
}
