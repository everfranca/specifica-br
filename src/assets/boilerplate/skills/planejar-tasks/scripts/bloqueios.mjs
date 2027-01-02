import { hash } from '../../gerar-techspec/scripts/contratos.mjs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
export { diagnosticos, falhar } from '../../gerar-techspec/scripts/diagnosticos.mjs';

export const pasta = dir => join(dir, '.rascunho-tasks');
const relatorio = dir => join(pasta(dir), 'revisao.md');

export async function historico(dir) {
  const conteudo = await readFile(relatorio(dir), 'utf8').catch(erro => {
    if (erro.code !== 'ENOENT') {
      throw erro;
    }
    return '';
  });
  return [...conteudo.matchAll(/^```json sdd\r?\n(.+)\r?\n```\r?$/gm)].map(m => JSON.parse(m[1]));
}

export async function registrar(dir, registro) {
  await mkdir(pasta(dir), { recursive: true });
  await appendFile(relatorio(dir), '\n## ' + registro.estado + ' em ' + new Date().toISOString() +
    '\n\n```json sdd\n' + JSON.stringify(registro) + '\n```\n');
  return registro;
}

export function pendencias(eventos) {
  const abertas = new Map();
  let autoria;
  for (const evento of eventos) {
    if (evento.estado === 'AUTORIA') {
      autoria = evento;
    }
    if (evento.estado === 'APTO' && autoria && !autoria.regras && !Object.hasOwn(evento, 'fechamentos') &&
        evento.autoria === hash(JSON.stringify(autoria)) && evento.versao === autoria.versao &&
        Array.isArray(evento.bloqueios) && !evento.bloqueios.length) {
      abertas.clear();
    }
    for (const b of evento.bloqueios ?? []) {
      abertas.set(b.id, { bloqueio: b, base: evento.base ?? autoria });
    }
    for (const f of evento.fechamentos ?? []) {
      abertas.delete(f.id);
    }
  }
  return abertas;
}

function canonico(valor) {
  if (Array.isArray(valor)) {
    return valor.map(canonico);
  }
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.keys(valor).sort().map(k => [k, canonico(valor[k])]));
  }
  return typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').replace(/[.,;]+$/, '') : valor;
}

export function alvosEstruturais(tasks, interfaces) {
  return Object.fromEntries(tasks.map(t => {
    const campos = {};
    for (const nome of ['camada', 'responsabilidades', 'limites', 'requisitos', 'entradas', 'saidas',
      'dependencias', 'entregas', 'restricoes', 'divergencias', 'papeis', 'interfaces']) {
      const valor = nome === 'interfaces' ? interfaces.filter(i => i.produtora === t.id || i.consumidora === t.id) : t[nome];
      const normalizado = canonico(valor ?? null);
      campos[nome] = hash(JSON.stringify(Array.isArray(normalizado) ? normalizado.map(v => JSON.stringify(v)).sort() : normalizado));
    }
    return [t.id, campos];
  }));
}

export function mudouAlvo(bloqueio, base, atual) {
  return atual.revisao > base.revisao && bloqueio.tasks.some(id => {
    const antes = base.alvos?.[id];
    const depois = atual.alvos?.[id];
    if (!antes || !depois) {
      return Boolean(antes && !depois);
    }
    return (bloqueio.campos ?? Object.keys(antes)).some(c => antes[c] !== depois[c]);
  });
}

export function validarBloqueio(b, plano) {
  if (!b || typeof b !== 'object') {
    return false;
  }
  const origem = b.classificacao === 'estrutural' ? 'planejar-tasks' : 'gerar-tasks';
  return !b.automatico && ['estrutural', 'elaboração'].includes(b.classificacao) && b.responsavel === origem &&
    [b.id, b.regra, b.fonte, b.evidencia, b.problema, b.impacto, b.esperado, b.condicao, b.situacao].every(
      valor => typeof valor === 'string' && valor.trim()) && !b.id.startsWith('VAL-') &&
    Array.isArray(b.tasks) && b.tasks.length && b.tasks.every(id => plano.ordem.includes(id)) &&
    (b.campos === undefined || Array.isArray(b.campos) && b.campos.length &&
      b.campos.every(c => typeof c === 'string' && Object.hasOwn(plano.alvos[b.tasks[0]], c)));
}
