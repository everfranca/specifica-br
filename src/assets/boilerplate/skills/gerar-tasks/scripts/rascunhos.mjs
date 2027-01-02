import { realpath, lstat, readFile, readdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename, join, sep } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { validarTasks } from './validar-tasks.mjs';
import { pasta, historico, registrar, mudouAlvo, diagnosticos, falhar, validarBloqueio } from '../../planejar-tasks/scripts/bloqueios.mjs';
import { exigir, fontes, hash, igual, ler, pendenciasDoPlano, validarPlano } from '../../planejar-tasks/scripts/validar-plano.mjs';

export { pasta, historico, registrar };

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

export async function nomes(dir) {
  return (await readdir(dir)).filter(n => /^task-\d+.*\.md$/i.test(n) || n === 'tasks.md').sort();
}

export async function conferir(dir, plano, local = pasta(dir), anterior) {
  const diretorio = await lstat(local).catch(erro => {
    if (erro.code !== 'ENOENT') {
      throw erro;
    }
  });
  if (!diretorio) {
    falhar(diagnosticos(['Diretório de rascunhos ausente'], 'gerar-tasks', plano.tasks));
  }
  exigir(diretorio.isDirectory(), 'Diretório inválido');
  const lista = await nomes(local);
  const erros = [];
  const verificar = (ok, mensagem) => {
    if (!ok) {
      erros.push(mensagem);
    }
  };
  const arquivos = {};
  const documentos = new Map();
  for (const nome of lista) {
    const caminho = join(local, nome);
    if (!(await lstat(caminho)).isFile()) {
      erros.push('Arquivo irregular ' + nome);
      continue;
    }
    const dados = await readFile(caminho);
    arquivos[nome] = hash(dados);
    documentos.set(nome, dados.toString());
  }
  const indice = documentos.get('tasks.md') ?? '';
  documentos.delete('tasks.md');
  const linhas = [...indice.matchAll(/^\s*-\s*\[([ xX])\]\s*(task-\d+\.md)\b/gm)];
  verificar(igual(lista, [...plano.ordem, 'tasks.md'].sort()), 'Arquivos incompatíveis com o plano');
  verificar(igual(linhas.map(m => m[2]), plano.ordem), 'Índice incompatível com a ordem aprovada');
  for (const nome of await nomes(dir)) {
    const original = await readFile(join(dir, nome));
    if (nome !== 'tasks.md' && /^\|\s*\*\*Status\*\*\s*\|\s*DONE/im.test(original.toString())) {
      verificar(arquivos[nome] === hash(original) && linhas.some(m => m[2] === nome && m[1] !== ' '), 'Preserve a task DONE ' + nome);
    }
  }
  const reutilizar = anterior?.regras === plano.regras && anterior.plano === plano.versao;
  if (!reutilizar || !igual(arquivos, anterior.arquivos)) {
    const afetadas = new Set();
    for (const t of plano.tasks) {
      if (!reutilizar || !arquivos[t.id] || arquivos[t.id] !== anterior.arquivos[t.id] || t.dependencias.some(id => afetadas.has(id))) {
        afetadas.add(t.id);
      }
    }
    for (const task of plano.tasks) {
      if (!afetadas.has(task.id)) {
        continue;
      }
      const conteudo = documentos.get(task.id) ?? '';
      const ids = conteudo.match(/\b(?:RF|RNF|CT|ENV|SEC|DIV)-\d+\b/g) ?? [];
      for (const id of [...task.requisitos, ...task.entradas, ...task.saidas, ...task.divergencias]) {
        verificar(ids.includes(id), 'Cobertura incompleta de ' + id + ' em ' + task.id);
      }
      for (const id of ids.filter(id => id.startsWith('DIV-'))) {
        verificar(plano.core.selecionadas.includes(id), 'Divergência fora da seleção ' + id + ' em ' + task.id);
      }
    }
    erros.push(...validarTasks(await ler(join(dir, 'techspec.md')), indice, documentos, plano, afetadas));
  }
  falhar(diagnosticos(erros, 'gerar-tasks', plano.tasks));
  return arquivos;
}

async function autoria([dir, registro, ...extras]) {
  const rodadas = await historico(dir);
  const abertas = await pendenciasDoPlano(dir, rodadas);
  if (registro === '--pendencias') {
    return { pendencias: [...abertas.values()].map(p => p.bloqueio) };
  }
  const anterior = rodadas.findLast(r => r.estado === 'AUTORIA');
  let plano;
  let arquivos;
  let base;
  try {
    plano = await validarPlano(dir);
    base = { revisao: plano.meta.revisao, plano: plano.versao, estrutura: plano.estrutura, alvos: plano.alvos, vinculos: plano.vinculos, regras: plano.regras,
      fontes: await fontes(dir, [...Object.keys(plano.refs), ...(registro === '--devolver' ? [] : extras)]) };
    exigir(Object.entries(plano.refs).every(([nome, valor]) => base.fontes[nome] === valor), 'Fontes alteradas durante a autoria');
    if (registro === '--devolver') {
      const { bloqueios } = JSON.parse(await ler(extras[0]));
      exigir(Array.isArray(bloqueios) && bloqueios.length && new Set(bloqueios.map(b => b.id)).size === bloqueios.length &&
        bloqueios.every(b => validarBloqueio(b, plano) && !abertas.has(b.id)), 'Bloqueios incompletos ou duplicados');
      base.arquivos = {};
      for (const nome of await nomes(pasta(dir)).catch(erro => {
        if (erro.code === 'ENOENT') {
          return [];
        }
        throw erro;
      })) {
        base.arquivos[nome] = hash(await readFile(join(pasta(dir), nome)));
      }
      return registrar(dir, { estado: 'DEVOLVIDO', base, bloqueios });
    }
    const reutilizavel = anterior && igual(anterior.fontes, base.fontes) ? anterior : undefined;
    arquivos = await conferir(dir, plano, pasta(dir), reutilizavel);
  } catch (erro) {
    if (erro.bloqueios) {
      await registrar(dir, { estado: 'DEVOLVIDO', base, bloqueios: erro.bloqueios });
    }
    throw erro;
  }
  const fechamentos = [];
  const impedimentos = [];
  for (const { bloqueio, base: original } of abertas.values()) {
    if (bloqueio.automatico) {
      fechamentos.push({ id: bloqueio.id, evidencia: 'Revalidação determinística ' + plano.regras + ' ' + hash(JSON.stringify([base, arquivos])) });
    } else if (bloqueio.classificacao === 'estrutural') {
      if (!mudouAlvo(bloqueio, original, base)) {
        impedimentos.push(bloqueio);
      }
    }
  }
  falhar(impedimentos);
  const fonte = await sessao(registro);
  const autores = [...new Set([...(anterior?.autores ?? []), fonte?.atual ? fonte.id : null])];
  return registrar(dir, { estado: 'AUTORIA', versao: (anterior?.versao ?? 0) + 1, autores, ...base, arquivos, fechamentos });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  autoria(process.argv.slice(2)).then(evento => console.log(JSON.stringify({ ...evento, autoria: hash(JSON.stringify(evento)) }))).catch(erro => {
    console.error(erro.message);
    process.exitCode = 1;
  });
}
