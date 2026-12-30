import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exigir, fontes, hash, igual, ler, validarPlano } from '../../planejar-tasks/scripts/validar-plano.mjs';
import { conferir, historico, nomes, pasta, registrar, sessao } from '../../gerar-tasks/scripts/rascunhos.mjs';

const preenchido = valor => typeof valor === 'string' && valor.trim().length > 0;

function consistencia(dir, operacao, dados = {}) {
  const script = fileURLToPath(new URL('../../gerar-tasks/scripts/consistencia-core.mjs', import.meta.url));
  return JSON.parse(execFileSync(process.execPath, [script, operacao, dir, 'certificar-tasks', '-'], { input: JSON.stringify(dados) }));
}

async function verificar(dir, plano, autor, local) {
  exigir(autor?.plano === plano.versao && igual(autor.fontes, await fontes(dir, Object.keys(autor.fontes))), 'Plano ou fontes alterados');
  exigir(igual(autor.arquivos, await conferir(dir, plano, local)), 'Rascunhos alterados. Repita a elaboração e a revisão integral');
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
  exigir(igual(pareceres.map(p => p.task), plano.ordem), 'Pareceres incompletos ou fora de ordem');
  for (const p of pareceres) {
    exigir([p.fonte, p.evidencia, p.cenario, p.esperado].every(preenchido), 'Parecer sem evidência');
    const impedida = bloqueios.some(b => b.tasks.includes(p.task));
    exigir(p.resultado === (impedida ? 'BLOQUEADO' : 'APTO'), 'Parecer inconsistente');
  }
  exigir(new Set(bloqueios.map(b => b.id)).size === bloqueios.length, 'Bloqueio duplicado');
  for (const b of bloqueios) {
    const origem = b.classificacao === 'estrutural' ? 'planejar-tasks' : 'gerar-tasks';
    exigir(['estrutural', 'elaboração'].includes(b.classificacao) && b.responsavel === origem &&
      [b.id, b.fonte, b.evidencia, b.problema, b.impacto, b.esperado, b.condicao, b.situacao].every(preenchido) &&
      b.tasks.length && b.tasks.every(id => plano.ordem.includes(id)), 'Bloqueio inválido ou encaminhado à origem errada');
  }
}

function independente(atual, autor) {
  return atual?.atual && autor.autores.length && !autor.autores.includes(null) && !autor.autores.includes(atual.id);
}

async function executar([op, dir, arquivo, registro, delegado]) {
  const eventos = await historico(dir);
  const autor = eventos.findLast(e => e.estado === 'AUTORIA');
  const ultima = eventos.at(-1);
  const plano = await validarPlano(dir);
  if (op === 'publicar') {
    exigir(ultima?.estado === 'APTO' && ultima.autoria === hash(JSON.stringify(autor)) &&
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
    exigir(!eventos.slice(eventos.lastIndexOf(autor) + 1).some(e => ['BLOQUEADO', 'INVALIDADO'].includes(e.estado)),
      'Correção pendente. Exija nova autoria antes da revisão');
    const dados = JSON.parse(await ler(arquivo));
    exigir(dados.autoria === base.autoria, 'Parecer de outra versão');
    validarPareceres(plano, dados);
    const evento = await registrar(dir, { ...base, revisor: revisor.id, modo: direto ? 'direto' : 'delegado',
      pareceres: dados.pareceres, bloqueios: dados.bloqueios, estado: dados.bloqueios.length ? 'BLOQUEADO' : 'APTO' });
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
