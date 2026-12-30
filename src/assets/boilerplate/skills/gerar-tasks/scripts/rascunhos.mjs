import { appendFile, realpath, lstat, readFile, readdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename, join, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { exigir, fontes, hash, igual, ler, validarPlano } from '../../planejar-tasks/scripts/validar-plano.mjs';

export const pasta = dir => join(dir, '.rascunho-tasks');
const relatorio = dir => join(pasta(dir), 'revisao.md');

export async function sessao(arquivo) {
  if (!arquivo || arquivo === '-') {
    return null;
  }
  const caminho = await realpath(arquivo);
  const codex = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions') + sep;
  const claude = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects') + sep;
  if (!caminho.startsWith(codex) && !caminho.startsWith(claude)) {
    return null;
  }
  const fluxo = createReadStream(caminho);
  try {
    for await (const linha of createInterface({ input: fluxo, crlfDelay: Infinity })) {
      const evento = JSON.parse(linha);
      if (caminho.startsWith(codex) && evento.type === 'session_meta' && evento.payload?.id &&
        basename(caminho).endsWith('-' + evento.payload.id + '.jsonl')) {
        const { id, source } = evento.payload;
        return { id: hash('codex:' + id), atual: id === process.env.CODEX_THREAD_ID,
          pai: source?.subagent?.thread_spawn?.parent_thread_id ? hash('codex:' + source.subagent.thread_spawn.parent_thread_id) : null };
      }
      if (caminho.startsWith(claude) && evento.sessionId && evento.uuid && evento.type === 'user' &&
        basename(caminho) === evento.sessionId + '.jsonl') {
        return { id: hash('claude:' + evento.sessionId), atual: evento.sessionId === process.env.CLAUDE_CODE_SESSION_ID };
      }
    }
    return null;
  } finally {
    fluxo.destroy();
  }
}

export async function historico(dir) {
  const conteudo = await ler(relatorio(dir)).catch(erro => {
    if (erro.code !== 'ENOENT') {
      throw erro;
    }
    return '';
  });
  return [...conteudo.matchAll(/^```json sdd\n(.+)\n```$/gm)].map(m => JSON.parse(m[1]));
}

export async function registrar(dir, registro) {
  await appendFile(relatorio(dir), '\n## ' + registro.estado + ' em ' + new Date().toISOString() +
    '\n\n```json sdd\n' + JSON.stringify(registro) + '\n```\n');
  return registro;
}

export async function nomes(dir) {
  return (await readdir(dir)).filter(n => /^task-\d+.*\.md$/i.test(n) || n === 'tasks.md').sort();
}

export async function conferir(dir, plano, local = pasta(dir)) {
  exigir((await lstat(local)).isDirectory(), 'Diretório inválido');
  const lista = await nomes(local);
  exigir(igual(lista, [...plano.ordem, 'tasks.md'].sort()), 'Arquivos incompatíveis com o plano');
  const arquivos = {};
  for (const nome of lista) {
    const caminho = join(local, nome);
    exigir((await lstat(caminho)).isFile(), 'Arquivo irregular ' + nome);
    arquivos[nome] = hash(await readFile(caminho));
  }
  const indice = await ler(join(local, 'tasks.md'));
  const linhas = [...indice.matchAll(/^\s*-\s*\[([ xX])\]\s*(task-\d+\.md)\b/gm)];
  exigir(igual(linhas.map(m => m[2]), plano.ordem), 'Índice incompatível com a ordem aprovada');
  for (const task of plano.tasks) {
    const conteudo = await ler(join(local, task.id));
    const ids = conteudo.match(/\b(?:RF|RNF|CT|ENV|SEC|DIV)-\d+\b/g) ?? [];
    exigir([...task.requisitos, ...task.entradas, ...task.saidas, ...task.divergencias].every(id => ids.includes(id)),
      'Cobertura incompleta em ' + task.id);
    for (const id of ids.filter(id => id.startsWith('DIV-'))) {
      exigir(plano.core.selecionadas.includes(id), 'Divergência fora da seleção ' + id);
    }
    if (task.camada === 'CORE') {
      exigir(ids.every(id => !id.startsWith('DIV-') || task.divergencias.includes(id)), 'DIV sem aprovação');
    }
  }
  for (const nome of await nomes(dir)) {
    const original = await readFile(join(dir, nome));
    if (nome !== 'tasks.md' && /^\|\s*\*\*Status\*\*\s*\|\s*DONE/im.test(original.toString())) {
      exigir(arquivos[nome] === hash(original) && linhas.some(m => m[2] === nome && m[1] !== ' '), 'Preserve a task DONE ' + nome);
    }
  }
  execFileSync(process.execPath, [fileURLToPath(new URL('./validar-tasks.mjs', import.meta.url)),
    '--plano', join(dir, 'techspec.md'), join(local, 'tasks.md'), ...plano.ordem.map(id => join(local, id))], { stdio: 'inherit' });
  return arquivos;
}

async function autoria([dir, registro, ...extras]) {
  const plano = await validarPlano(dir);
  const arquivos = await conferir(dir, plano);
  const fonte = await sessao(registro);
  const rodadas = await historico(dir);
  const anterior = rodadas.findLast(r => r.estado === 'AUTORIA');
  const estrutural = rodadas.slice(rodadas.lastIndexOf(anterior) + 1).some(r =>
    r.bloqueios?.some(b => b.responsavel === 'planejar-tasks'));
  exigir(!estrutural || plano.meta.revisao > anterior.revisao, 'Bloqueio estrutural exige nova aprovação do plano');
  const autores = [...new Set([...(anterior?.autores ?? []), fonte?.atual ? fonte.id : null])];
  return registrar(dir, { estado: 'AUTORIA', versao: (anterior?.versao ?? 0) + 1, autores,
    revisao: plano.meta.revisao, plano: plano.versao, arquivos, fontes: await fontes(dir, [...Object.keys(plano.refs), ...extras]) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  autoria(process.argv.slice(2)).then(evento => console.log(JSON.stringify({ ...evento, autoria: hash(JSON.stringify(evento)) }))).catch(erro => {
    console.error(erro.message);
    process.exitCode = 1;
  });
}
