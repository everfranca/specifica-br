import { createHash } from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { CONTEXT_PACK_PROMPT, CONTEXT_PACK_TEMPLATE } from './context-pack-prompt.js';

export async function fingerprintDoContexto(featureDir: string, projectRoot: string): Promise<Record<string, string | null>> {
  const fontes = [
    path.join(featureDir, 'techspec.md'),
    path.join(featureDir, 'prd.md'),
    path.join(projectRoot, 'specs', 'core', 'architecture.md'),
    path.join(projectRoot, 'AGENTS.md'),
    path.join(projectRoot, 'CLAUDE.md'),
  ];
  const resultado: Record<string, string | null> = {
    gerador: createHash('sha256').update(CONTEXT_PACK_PROMPT).update(CONTEXT_PACK_TEMPLATE).digest('hex'),
  };
  for (const fonte of fontes) {
    try {
      resultado[fonte] = createHash('sha256').update(await fs.readFile(fonte)).digest('hex');
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw erro;
      }
      resultado[fonte] = null;
    }
  }
  return resultado;
}

export async function salvarFingerprintDoContexto(featureDir: string, fontes: Record<string, string | null>): Promise<void> {
  const arquivo = path.join(featureDir, 'contexto-execucao.md');
  const conteudo = createHash('sha256').update(await fs.readFile(arquivo)).digest('hex');
  await fs.writeJson(`${arquivo}.fingerprint.json`, { versao: 1, fontes, conteudo });
}

export async function lerFingerprintDoContexto(featureDir: string): Promise<unknown> {
  return fs.readJson(path.join(featureDir, 'contexto-execucao.md.fingerprint.json'));
}

export async function contextoConfere(featureDir: string, fontes: Record<string, string | null>): Promise<boolean> {
  const salvo: unknown = await lerFingerprintDoContexto(featureDir);
  if (typeof salvo !== 'object' || salvo === null) {
    return false;
  }
  const registro = salvo as Record<string, unknown>;
  const conteudo = createHash('sha256').update(await fs.readFile(path.join(featureDir, 'contexto-execucao.md'))).digest('hex');
  return registro.versao === 1 && registro.conteudo === conteudo && JSON.stringify(registro.fontes) === JSON.stringify(fontes);
}
