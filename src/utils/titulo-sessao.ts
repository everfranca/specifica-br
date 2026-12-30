import { readFile } from 'node:fs/promises';
import path from 'node:path';

const CONECTIVOS = new Set('a o as os e de da do das dos em na no nas nos por pelo pela pelos pelas com para ao aos'.split(' '));

function limpar(valor: string): string {
  return valor.replace(/[\p{Cc}\s]+/gu, ' ').trim();
}

export async function nomeDaFeature(diretorio: string): Promise<string> {
  const prd = await readFile(path.join(diretorio, 'prd.md'), 'utf8').catch(() => '');
  const campo = /^\s*\|\s*(?:\*\*)?Feature(?:\*\*)?\s*\|([^|\r\n]*)\|/im.exec(prd)?.[1];
  const nome = limpar(campo ?? '');
  const valor = nome && !/^(\[.*\]|\{\{.*\}\})$/.test(nome) ? nome : limpar(path.basename(diretorio));
  if (valor.includes(' ')) {
    return valor;
  }
  return valor.split(/[-_]+/).filter(Boolean).map((palavra, indice) => {
    if (indice > 0 && CONECTIVOS.has(palavra)) {
      return palavra;
    }
    return palavra.charAt(0).toUpperCase() + palavra.slice(1);
  }).join(' ');
}

export function tituloSessao(numero: number, feature: string): string | undefined {
  return feature ? 'Task-' + numero + ' ' + feature : undefined;
}
