import fs from 'fs-extra';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProcessRunner } from '../process-runner.js';
import type { IdentidadeTelemetria, Revisao, RegistroTelemetria } from '../../types/telemetria.js';
import { assinatura, identificador } from './comum.js';

export async function git(cwd: string, args: string[]): Promise<string | null> {
  const resultado = await new ProcessRunner().run('git', args, { cwd, timeoutMs: 5000 });
  return resultado.exitCode === 0 && !resultado.spawnFailed ? resultado.stdout.trim() : null;
}

export async function identidade(cwd: string): Promise<IdentidadeTelemetria> {
  const real = await fs.realpath(cwd);
  const raiz = await fs.realpath(await git(real, ['rev-parse', '--show-toplevel']) ?? real);
  const comum = await git(raiz, ['rev-parse', '--git-common-dir']);
  const projeto = comum ? await fs.realpath(path.resolve(raiz, comum)) : raiz;
  return { projeto: assinatura(projeto), copia: assinatura(raiz), raiz,
    nome: path.basename(raiz).replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 64) || 'projeto' };
}

export async function caminhoPermitido(arquivo: string): Promise<string> {
  const absoluto = path.resolve(arquivo);
  if (/(^|[/\\])specs[/\\]prompts([/\\]|$)/i.test(absoluto)) {
    throw new Error('Acesso a specs/prompts é proibido.');
  }
  const real = await fs.realpath(absoluto);
  if (/(^|[/\\])specs[/\\]prompts([/\\]|$)/i.test(real)) {
    throw new Error('Acesso a specs/prompts é proibido.');
  }
  return real;
}

export function featureRelativa(raiz: string, feature: string): string {
  const relativa = path.relative(raiz, path.resolve(raiz, feature));
  if (!relativa || relativa.startsWith('..') || path.isAbsolute(relativa) || /(^|[/\\])prompts([/\\]|$)/i.test(relativa)) {
    throw new Error('Feature deve ser um caminho dentro do projeto, fora de prompts.');
  }
  return relativa.split(path.sep).join('/');
}

export async function revisao(raiz: string, feature: string): Promise<Revisao> {
  const diretorio = path.join(raiz, featureRelativa(raiz, feature));
  const arquivos = ['prd.md', 'techspec.md', 'plano-tasks.md', 'tasks.md'];
  if (await fs.pathExists(diretorio)) {
    await caminhoPermitido(diretorio);
    const pasta = path.join(diretorio, '.rascunho-tasks');
    if (await fs.pathExists(pasta)) {
      const nomes = await fs.readdir(await caminhoPermitido(pasta));
      arquivos.push(...nomes.filter(n => /^(?:task-\d+.*\.md|tasks\.md|revisao\.md|parecer\.json)$/.test(n)).sort()
        .map(n => path.join('.rascunho-tasks', n)));
    }
    arquivos.push(...(await fs.readdir(diretorio)).filter((nome) => /^task-\d+.*\.md$/i.test(nome)).sort());
  }
  const core = path.join(raiz, 'specs', 'core');
  const normativos = (await fs.pathExists(core))
    ? (await fs.readdir(await caminhoPermitido(core))).filter(nome => nome.endsWith('.md')).sort().map(nome => path.join(core, nome))
    : [];
  const artefatos: Record<string, string | null> = {};
  for (const arquivo of [...normativos, ...arquivos.map((nome) => path.join(diretorio, nome)), path.join(raiz, 'AGENTS.md'), path.join(raiz, 'CLAUDE.md')]) {
    const chave = path.relative(raiz, arquivo).split(path.sep).join('/');
    try {
      artefatos[chave] = assinatura(await fs.readFile(await caminhoPermitido(arquivo)));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw erro;
      }
      artefatos[chave] = null;
    }
  }
  const commit = identificador(await git(raiz, ['rev-parse', 'HEAD']));
  return { commit, assinatura: assinatura(JSON.stringify({ commit, artefatos })), artefatos };
}

export async function skillsDistribuidas(): Promise<NonNullable<RegistroTelemetria['skills']>> {
  const resultado: NonNullable<RegistroTelemetria['skills']> = {};
  for (const nome of ['gerar-prd', 'gerar-techspec', 'planejar-tasks', 'gerar-tasks', 'certificar-tasks', 'executar-task']) {
    const arquivo = fileURLToPath(new URL(`../../boilerplate/skills/${nome}/SKILL.md`, import.meta.url));
    try {
      const conteudo = await fs.readFile(arquivo, 'utf8');
      resultado[nome] = { versao: conteudo.match(/\bversion:\s*([\d.]+)/)?.[1] ?? null, assinatura: assinatura(conteudo) };
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw erro;
      }
      resultado[nome] = { versao: null, assinatura: null };
    }
  }
  return resultado;
}
