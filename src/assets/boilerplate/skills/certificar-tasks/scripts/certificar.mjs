import { pendencias, mudouAlvo, validarBloqueio } from '../../planejar-tasks/scripts/bloqueios.mjs';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exigir, fontes, hash, igual, ler, pendenciasDoPlano, validarPlano } from '../../planejar-tasks/scripts/validar-plano.mjs';
import { conferir, historico, nomes, pasta, registrar, sessao } from '../../gerar-tasks/scripts/rascunhos.mjs';

const preenchido = valor => typeof valor === 'string' && valor.trim().length > 0;

function consistencia(dir, operacao, dados = {}) {
  const script = fileURLToPath(new URL('../../gerar-tasks/scripts/consistencia-core.mjs', import.meta.url));
  return JSON.parse(execFileSync(process.execPath, [script, operacao, dir, 'certificar-tasks', '-'], { input: JSON.stringify(dados) }));
}

async function verificar(dir, plano, autor, local) {
  exigir(autor?.regras === plano.regras && autor.plano === plano.versao && igual(autor.fontes, await fontes(dir, Object.keys(autor.fontes))), 'Plano ou fontes alterados');
  exigir(igual(autor.arquivos, await conferir(dir, plano, local, autor)), 'Rascunhos alterados. Repita a elaboração e a revisão integral');
}

async function publicar(dir, plano, autor) {
  const anteriores = await nomes(dir);
  const copia = await mkdtemp(join(pasta(dir), 'publicacao-'));
  const core = plano.core.selecionadas;
  const arquivos = [...anteriores];
  let lote;
  if (core.length) {
    const resumo = consistencia(dir, 'validar');
    exigir(resumo.completo, 'Análise CORE incompleta');
    lote = { revisao: resumo.revisao, eventos: core.map(id => {
      const item = resumo.decisoes.find(d => d.id === id);
      exigir(item?.estado === 'POSTERGADA' && resumo.candidatas.includes(id) ||
        item?.estado === 'PLANEJADA' && item.task === plano.ordem.at(-1), 'DIV incompatível ' + id);
      return { id, resolucao: item.resolucao, destino: item.destino, estado: 'PLANEJADA', task: plano.ordem.at(-1) };
    }) };
    arquivos.push('divergencias-core.md', '.cache/consistencia-core.json');
  }
  for (const nome of arquivos) {
    await copyFile(join(dir, nome), join(copia, nome.replace('/', '-')));
  }
  const novos = [...plano.ordem, 'tasks.md'];
  try {
    for (const nome of anteriores) {
      await rm(join(dir, nome));
    }
    for (const nome of novos) {
      await copyFile(join(pasta(dir), nome), join(dir, nome));
    }
    await verificar(dir, await validarPlano(dir), autor, dir);
    if (lote) {
      consistencia(dir, 'registrar', lote);
    }
  } catch (erro) {
    for (const nome of novos) {
      await rm(join(dir, nome), { force: true });
    }
    for (const nome of arquivos) {
      await copyFile(join(copia, nome.replace('/', '-')), join(dir, nome));
    }
    throw erro;
  }
  return copia;
}

function validarPareceres(plano, dados) {
  const { pareceres, bloqueios } = dados;
  exigir(Array.isArray(pareceres) && Array.isArray(bloqueios), 'Informe pareceres e bloqueios');
  const erros = [];
  if (!igual(pareceres.map(p => p?.task), plano.ordem)) {
    erros.push('Pareceres incompletos ou fora de ordem');
  }
  const ids = new Set();
  const impedidas = new Set();
  for (const b of bloqueios) {
    if (!validarBloqueio(b, plano) || ids.has(b.id)) {
      erros.push('Bloqueio inválido, duplicado ou encaminhado à origem errada ' + b?.id);
      continue;
    }
    ids.add(b.id);
    for (const id of b.tasks) {
      impedidas.add(id);
    }
  }
  for (const p of pareceres) {
    if (!p || ![p.fonte, p.evidencia, p.cenario, p.esperado].every(preenchido)) {
      erros.push('Parecer sem evidência ' + p?.task);
    }
    if (p?.resultado !== (impedidas.has(p?.task) ? 'BLOQUEADO' : 'APTO')) {
      erros.push('Parecer inconsistente ' + p?.task);
    }
  }
  exigir(!erros.length, erros.join('\n'));
}

function reconferir(abertas, autor, { bloqueios, fechamentos = [] }) {
  exigir(Array.isArray(fechamentos), 'Fechamentos devem ser uma lista');
  const ids = new Set();
  const erros = [];
  for (const f of fechamentos) {
    const anterior = abertas.get(f.id);
    if (!anterior || ids.has(f.id) || bloqueios.some(b => b.id === f.id) ||
        !preenchido(f.evidencia) || f.condicao !== anterior.bloqueio.condicao) {
      erros.push('Fechamento inválido ' + f.id);
      continue;
    }
    const { bloqueio, base } = anterior;
    const corrigido = bloqueio.classificacao === 'estrutural' ?
      mudouAlvo(bloqueio, base, autor) :
      (bloqueio.fonte.includes('tasks.md') ? [...bloqueio.tasks, 'tasks.md'] : bloqueio.tasks).some(nome => autor.arquivos[nome] !== base.arquivos[nome]);
    if (!corrigido) {
      erros.push('Sem alteração verificável para ' + f.id);
    }
    ids.add(f.id);
  }
  for (const [id, { bloqueio }] of abertas) {
    const mantido = bloqueios.find(b => b.id === id);
    if (!ids.has(id) && (!mantido || mantido.condicao !== bloqueio.condicao ||
        !igual(mantido.campos, bloqueio.campos) || mantido.classificacao !== bloqueio.classificacao || !igual(mantido.tasks, bloqueio.tasks))) {
      erros.push('Reconfira a pendência ' + id);
    }
  }
  exigir(!erros.length, erros.join('\n'));
  return fechamentos;
}

function independente(atual, autor) {
  return atual?.atual && autor.autores.length && !autor.autores.includes(null) && !autor.autores.includes(atual.id);
}

async function executar([op, dir, arquivo, registro, delegado]) {
  const eventos = await historico(dir);
  const autor = eventos.findLast(e => e.estado === 'AUTORIA');
  const ultima = eventos.at(-1);
  const plano = await validarPlano(dir).catch(async erro => {
    if (ultima?.estado === 'APTO') {
      await registrar(dir, { estado: 'INVALIDADO', rodada: ultima.rodada, motivo: erro.message });
    }
    throw erro;
  });
  if (op === 'publicar') {
    exigir(!pendencias(eventos).size && ultima?.estado === 'APTO' && ultima.autoria === hash(JSON.stringify(autor)) &&
      arquivo === hash(JSON.stringify(ultima)) && registro === 'DE ACORDO', 'Certificação ou aprovação inválida');
    try {
      await verificar(dir, plano, autor);
    } catch (erro) {
      await registrar(dir, { estado: 'INVALIDADO', rodada: ultima.rodada, motivo: erro.message });
      throw erro;
    }
    const copia = await publicar(dir, plano, autor);
    return registrar(dir, { estado: 'PUBLICADO', rodada: ultima.rodada, certificado: arquivo, copia });
  }
  if (op === 'conferir') {
    await verificar(dir, plano, autor);
    const atual = await sessao(arquivo);
    return { autoria: hash(JSON.stringify(autor)), versao: autor.versao,
      pendencias: [...pendencias(eventos).values()].map(p => p.bloqueio),
      estrategia: independente(atual, autor) ? 'direta' : 'delegada' };
  }
  exigir(op === 'revisar', 'Operação inválida');
  const rodada = eventos.filter(e => e.autoria).length + 1;
  const base = { rodada, autoria: autor ? hash(JSON.stringify(autor)) : 'ausente', versao: autor?.versao };
  try {
    await verificar(dir, plano, autor);
    const atual = await sessao(registro);
    const direto = independente(atual, autor);
    const revisor = direto ? atual : await sessao(delegado);
    exigir(direto || (revisor?.pai && !autor.autores.includes(revisor.id) &&
      (atual?.atual ? revisor.pai === atual.id : revisor.pai === hash('codex:' + process.env.CODEX_THREAD_ID))),
    'Exija revisor delegado independente com registro observável');
    exigir(!eventos.slice(eventos.lastIndexOf(autor) + 1).some(e => ['BLOQUEADO', 'INVALIDADO', 'DEVOLVIDO'].includes(e.estado)),
      'Correção pendente. Exija nova autoria antes da revisão');
    const dados = JSON.parse(await ler(arquivo));
    exigir(dados.autoria === base.autoria, 'Parecer de outra versão');
    validarPareceres(plano, dados);
    const fechamentos = reconferir(await pendenciasDoPlano(dir, eventos), autor, dados);
    const evento = await registrar(dir, { ...base, revisor: revisor.id, modo: direto ? 'direto' : 'delegado',
      fechamentos, pareceres: dados.pareceres, bloqueios: dados.bloqueios, estado: dados.bloqueios.length ? 'BLOQUEADO' : 'APTO' });
    return { estado: evento.estado, certificado: hash(JSON.stringify(evento)) };
  } catch (erro) {
    await registrar(dir, { ...base, estado: 'REVISÃO INCOMPLETA', motivo: erro.message, esperadas: plano.ordem });
    throw erro;
  }
}

executar(process.argv.slice(2)).then(resultado => console.log(JSON.stringify(resultado))).catch(erro => {
  console.error(erro.message);
  process.exitCode = 1;
});
