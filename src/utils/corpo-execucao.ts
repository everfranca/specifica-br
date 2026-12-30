import fs from 'fs-extra';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MENSAGEM_CORPO_INDISPONIVEL = 'Corpo de Execucao Empacotado (boilerplate/skills/executar-task/SKILL.md) ausente, vazio ou ilegivel. Reinstale o pacote specifica-br.';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function removerFrontmatter(texto: string): string {
  const linhas: string[] = texto.split('\n');
  if (linhas.length === 0 || linhas[0].trim() !== '---') {
    return texto.trim();
  }
  let fechamento = -1;
  for (let i = 1; i < linhas.length; i++) {
    if (linhas[i].trim() === '---') {
      fechamento = i;
      break;
    }
  }
  if (fechamento === -1) {
    return texto.trim();
  }
  return linhas.slice(fechamento + 1).join('\n').trim();
}

export async function lerCorpoDeExecucao(pacotePath?: string): Promise<string> {
  const caminho: string = pacotePath ?? path.join(__dirname, '..', 'boilerplate', 'skills', 'executar-task', 'SKILL.md');

  let bruto: string;
  try {
    bruto = await fs.readFile(caminho, 'utf-8');
  } catch {
    throw new Error(MENSAGEM_CORPO_INDISPONIVEL);
  }

  const corpo: string = removerFrontmatter(bruto);

  if (corpo.trim().length === 0) {
    throw new Error(MENSAGEM_CORPO_INDISPONIVEL);
  }

  return corpo.split('{{SKILL_DIR}}').join(path.resolve(path.dirname(caminho)).split(path.sep).join('/'));
}
