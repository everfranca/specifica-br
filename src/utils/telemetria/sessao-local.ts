import { readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { caminhoPermitido } from './identidade.js';
import { objeto } from './comum.js';
import { mensagemClaude, respostaCodex } from './contagens.js';

async function contar(arquivo: string, extrair: (registro: Record<string, unknown>) => string | null): Promise<number | null> {
  const ids = new Set<string>();
  const conteudo = await readFile(await caminhoPermitido(arquivo), 'utf8');
  for (const linha of conteudo.split('\n')) {
    try {
      const id = extrair(objeto(JSON.parse(linha)));
      if (id) {
        ids.add(id);
      }
    } catch {
      continue;
    }
  }
  return ids.size || null;
}

export async function interacoesCodex(sessao: string, turnos: Set<string>, inicio: number, arquivo?: string): Promise<number | null> {
  if (!turnos.size || !/^[\w-]+$/.test(sessao)) {
    return null;
  }
  try {
    if (!arquivo) {
      const raiz = process.env.CODEX_HOME || path.join(homedir(), '.codex');
      const data = new Date(inicio);
      const pasta = path.join(raiz, 'sessions', String(data.getFullYear()), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0'));
      const nome = (await readdir(pasta)).find(n => n.endsWith('-' + sessao + '.jsonl'));
      if (!nome) {
        return null;
      }
      arquivo = path.join(pasta, nome);
    }
    return await contar(arquivo, dado => dado.type === 'token_usage_record'
      ? respostaCodex(objeto(dado.payload), sessao, turnos) : null);
  } catch {
    return null;
  }
}

export async function interacoesClaude(sessao: string, cwd: string): Promise<number | null> {
  if (!/^[\w-]+$/.test(sessao)) {
    return null;
  }
  try {
    const raiz = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude');
    const projeto = path.resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-');
    const arquivo = path.join(raiz, 'projects', projeto, sessao + '.jsonl');
    return await contar(arquivo, dado => (dado.sessionId ?? dado.session_id) === sessao ? mensagemClaude(dado) : null);
  } catch {
    return null;
  }
}
