import path from 'node:path';
import { readFile } from 'node:fs/promises';
import type { ContextStrategy } from '../types/executar-tasks.js';
import { indexarMarkdown, type Item } from './rastreabilidade.js';
import { assinatura } from './telemetria/comum.js';
import { caminhoPermitido } from './telemetria/identidade.js';

interface Secao {
  inicio: number;
  fim: number;
  nivel: number;
  titulo: string;
}

interface Trecho {
  arquivo: string;
  inicio: number;
  fim: number;
  referencia: string;
}

const IDS = /\b(?:RF|RNF|CA|CT|C|ENV|SEC|DT|ADR|ARC|TASK)-\d+(?:\.\d+)*\b/gi;

function normalizar(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function analisar(texto: string) {
  const linhas = texto.split('\n');
  const secoes: Secao[] = [];
  let bloco = '';
  for (const [inicio, linha] of linhas.entries()) {
    const cerca = linha.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (cerca) {
      bloco = bloco && cerca.startsWith(bloco) ? '' : bloco || cerca;
      continue;
    }
    const marca = !bloco && linha.match(/^(#{1,6})\s+(.+)/);
    if (marca) {
      const nivel = marca[1].length;
      for (const anterior of secoes) {
        if (anterior.fim === linhas.length && anterior.nivel >= nivel) {
          anterior.fim = inicio;
        }
      }
      secoes.push({ inicio, fim: linhas.length, nivel, titulo: normalizar(marca[2]) });
    }
  }
  return { linhas, secoes, texto };
}

function contemId(linha: string, id: string): boolean {
  return (linha.match(IDS) ?? []).some(valor => valor.toLowerCase() === id.toLowerCase());
}

export async function prepararContexto(estrategia: ContextStrategy, raiz: string, tarefa: string) {
  const inicio = Date.now();
  const arquivoTask = path.relative(raiz, tarefa).split(path.sep).join('/');
  const referencias = new Set<string>();
  const lacunas = new Set<string>();
  const expansoes = new Set<string>();
  const ciclos = new Set<string>();
  const trechos: Trecho[] = [];
  const documentos = new Map<string, ReturnType<typeof analisar>>();
  const parcial = estrategia === 'selected' || estrategia === 'hybrid';
  const indice = parcial ? await indexarMarkdown(raiz, path.dirname(await caminhoPermitido(tarefa))) : undefined;
  if (indice) {
    for (const [arquivo, texto] of indice.fontes) {
      documentos.set(arquivo, analisar(texto));
    }
  }
  const task = documentos.get(arquivoTask) ?? analisar(await readFile(await caminhoPermitido(tarefa), 'utf8'));
  documentos.set(arquivoTask, task);
  const corpo = task.texto.split(/^## Rastreabilidade\s*$/m)[0];
  const origem = (arquivo: string, referencia: string, secao?: Secao): void => {
    const doc = documentos.get(arquivo);
    if (!doc) {
      lacunas.add('Fonte ausente: ' + arquivo);
      return;
    }
    trechos.push({ arquivo, referencia, inicio: secao?.inicio ?? 0, fim: secao?.fim ?? doc.linhas.length });
  };

  function localizar(arquivo: string, referencia: string, id: string, titulo = '', linha?: number): void {
    const doc = documentos.get(arquivo);
    if (!doc) {
      lacunas.add('Fonte ausente: ' + arquivo);
      return;
    }
    const chave = normalizar(id);
    const exatas = doc.secoes.filter(s => s.titulo === chave || s.titulo === normalizar(titulo) ||
      contemId(doc.linhas[s.inicio], id));
    const aproximadas = exatas.length || contemId(id, id) ? exatas :
      doc.secoes.filter(s => chave && (' ' + s.titulo + ' ').includes(' ' + chave + ' '));
    if (aproximadas.length === 1) {
      const secao = aproximadas[0];
      if (!exatas.length || doc.secoes.some(s => s.inicio > secao.inicio && s.inicio < secao.fim)) {
        expansoes.add(referencia + ' → seção e subseções por título parcial ou conteúdo aninhado');
      }
      if (doc.linhas.slice(secao.inicio + 1, secao.fim).join('').trim()) {
        origem(arquivo, referencia, secao);
        return;
      }
    }
    const ocorrencias = doc.linhas.flatMap((l, i) => contemId(l, id) &&
      l.replace(/^\s*(?:[-*]|\||\d+\.)?\s*[*_`\[]*/, '').toLowerCase().startsWith(id.toLowerCase()) ? [i] : []);
    const posicao = linha ?? (ocorrencias.length === 1 ? ocorrencias[0] : undefined);
    if (!aproximadas.length && posicao !== undefined) {
      const pai = doc.secoes.filter(s => s.inicio <= posicao && posicao < s.fim).pop();
      if (pai) {
        expansoes.add(referencia + ' → seção por definição em lista ou tabela');
        origem(arquivo, referencia, pai);
        return;
      }
    }
    const motivo = aproximadas.length > 1 || ocorrencias.length > 1 ? 'ambígua' : 'ausente ou incompleta';
    expansoes.add(referencia + ' → documento integral por seção ' + motivo);
    origem(arquivo, referencia);
    if (motivo === 'ambígua' || posicao === undefined) {
      lacunas.add('Referência ' + motivo + ': ' + referencia);
    }
  }

  if (estrategia === 'authored') {
    const especificas = task.secoes.filter(s => /^(?:\d+ )*contexto especifico(?: da task)?$/.test(s.titulo));
    if (especificas.length === 1 && task.linhas.slice(especificas[0].inicio + 1, especificas[0].fim).join('').trim()) {
      origem(arquivoTask, 'Contexto específico', especificas[0]);
      referencias.add('Contexto específico');
    } else {
      lacunas.add('Contexto específico ausente, vazio ou ambíguo');
    }
  } else if (indice) {
    const mapa = indice;
    const vistos = new Set<Item>();
    const ativos = new Set<Item>();
    const raizes = indice.lista.filter(i => i.arquivo === arquivoTask && i.referencia.includes('/task/'));
    const nomeTask = path.basename(tarefa, '.md').toLowerCase();
    if (!raizes.length) {
      raizes.push(...indice.lista.filter(i => i.referencia.toLowerCase().endsWith('/task/' + nomeTask) && i.revisao));
    }
    function visitar(item: Item, anterior?: Item, inverso = false): void {
      const ref = item.referencia + (item.revisao ? '@' + item.revisao : '');
      if (ativos.has(item)) {
        ciclos.add(ref);
        return;
      }
      if (vistos.has(item)) {
        return;
      }
      vistos.add(item);
      ativos.add(item);
      referencias.add(ref);
      if (/rascunho|draft|propost|pendente|obsoleto|substituído/i.test(item.status) || mapa.conflitos.has(item)) {
        lacunas.add('Vigência ou declaração conflitante: ' + ref);
      }
      const id = item.referencia.split('/').pop()!;
      if (item.arquivo !== arquivoTask && !raizes.includes(item) && !mapa.aliases.has(item)) {
        if (item.referencia.includes('/task/')) {
          origem(item.arquivo, ref);
        } else {
          localizar(item.arquivo, ref, id, item.titulo, item.status === 'legado' ? item.linha - 1 : undefined);
        }
      }
      for (const p of mapa.pendentes.filter(p => p.origem.referencia === item.referencia && p.origem.revisao === item.revisao)) {
        const destino = mapa.resolver(p.alvo, p.revisaoDestino || undefined);
        if (destino && !mapa.atual(destino)) {
          lacunas.add('Alias cíclico ou conflitante: ' + p.alvo);
          continue;
        }
        if (!destino) {
          const existentes = mapa.lista.filter(i => i.referencia === p.alvo);
          const motivo = !existentes.length ? 'ausente' : p.revisaoDestino && !existentes.some(i => i.revisao === p.revisaoDestino)
            ? 'com revisão incompatível' : 'ambígua';
          lacunas.add('Referência ' + motivo + ': ' + p.alvo + '@' + p.revisaoDestino);
          for (const candidato of existentes) {
            origem(candidato.arquivo, p.alvo);
            expansoes.add(p.alvo + ' → documento integral por referência ' + motivo);
          }
        } else if (!inverso || destino !== anterior) {
          visitar(destino, item);
        }
      }
      for (const v of mapa.arestas) {
        if (v.destino === item && v.origem !== anterior && /\/(criterio|critério|ca)\//i.test(v.origem.referencia) &&
            ['verifica', 'contribui para'].includes(v.relacao)) {
          visitar(v.origem, item, true);
        }
      }
      ativos.delete(item);
    }
    if (raizes.length > 1) {
      lacunas.add('Task com múltiplas declarações ou revisões: ' + arquivoTask);
    }
    for (const item of raizes) {
      visitar(item);
    }
    for (const erro of indice.diagnosticos) {
      if ([arquivoTask, ...Array.from(vistos, i => i.arquivo)].some(a => erro.startsWith(a + ':') &&
          /declaração inválida|tabela incompleta/.test(erro))) {
        lacunas.add(erro);
      }
    }
    if (!raizes.some(i => i.revisao && indice.pendentes.some(p => p.origem.referencia === i.referencia))) {
      const identificadores = new Set(corpo.match(IDS) ?? []);
      for (const id of identificadores) {
        if (id.toLowerCase() === path.basename(tarefa, '.md').toLowerCase()) {
          continue;
        }
        referencias.add(id);
        const opcoes = indice.lista.filter(i => i.arquivo !== arquivoTask &&
          i.referencia.toLowerCase().endsWith('/' + id.toLowerCase()) &&
          (i.referencia.startsWith('features/') || /^ARC-/i.test(id)));
        if (opcoes.length === 1) {
          const item = opcoes[0];
          visitar(item);
          if (item.status === 'legado') {
            const doc = documentos.get(item.arquivo)!;
            const trecho = trechos.find(t => t.arquivo === item.arquivo && t.referencia === item.referencia);
            if (trecho) {
              const texto = doc.linhas.slice(trecho.inicio, trecho.fim).join('\n');
              for (const dependencia of texto.match(IDS) ?? []) {
                identificadores.add(dependencia);
              }
            }
          }
        } else if (opcoes.length > 1) {
          lacunas.add('Referência ambígua: ' + id);
        } else {
          const candidatos = [...documentos].filter(([a, d]) => a !== arquivoTask && d.secoes.some(s => contemId(d.linhas[s.inicio], id)));
          if (candidatos.length === 1) {
            localizar(candidatos[0][0], id, id);
          } else {
            lacunas.add('Referência ' + (candidatos.length ? 'ambígua' : 'ausente') + ': ' + id);
          }
        }
      }
      for (const [, caminho, titulo] of corpo.matchAll(/(?:\]\(|`)([^\s()`#]+\.md)(?:#([^)`]+))?[)`]/gi)) {
        const absoluto = path.resolve(/^(?:\.\/)?specs\//.test(caminho) ? raiz : path.dirname(tarefa), caminho);
        const arquivo = path.relative(raiz, absoluto).split(path.sep).join('/');
        if (arquivo === arquivoTask || /(?:^|\/)(?:tasks|contexto-execucao)\.md$/i.test(arquivo)) {
          continue;
        }
        if (titulo) {
          referencias.add(arquivo + '#' + titulo);
          let cabecalho: string;
          try {
            cabecalho = decodeURIComponent(titulo);
          } catch {
            lacunas.add('Cabeçalho inválido: ' + titulo);
            continue;
          }
          localizar(arquivo, arquivo + '#' + titulo, cabecalho);
        } else if (!trechos.some(t => t.arquivo === arquivo)) {
          referencias.add(arquivo);
          origem(arquivo, arquivo);
          expansoes.add(arquivo + ' → documento integral por caminho sem seção');
        }
      }
    }
    if (estrategia === 'hybrid') {
      for (const [arquivo, doc] of documentos) {
        if (/^(prd|techspec|architecture|arquitetura)\.md$/i.test(path.basename(arquivo))) {
          for (const s of doc.secoes.filter(s => /^(?:\d+ )*invariantes(?: compartilhadas| globais)?$/.test(s.titulo))) {
            referencias.add(arquivo + '#' + s.titulo);
            origem(arquivo, s.titulo, s);
          }
        }
      }
    }
    if (!trechos.some(t => t.arquivo !== arquivoTask && !t.referencia.startsWith('invariantes'))) {
      lacunas.add('Sem fontes resolvidas para a task');
    }
  } else {
    for (const id of corpo.match(IDS) ?? []) {
      referencias.add(id);
    }
  }
  const literais = new Map<string, Set<string>>();
  const assinaturas = new Map([[arquivoTask, assinatura(task.texto)]]);
  for (const trecho of trechos) {
    const { arquivo, inicio, fim } = trecho;
    const doc = documentos.get(arquivo)!;
    assinaturas.set(arquivo, assinatura(doc.texto));
    const maior = trechos.find(t => t.arquivo === arquivo && t.inicio <= inicio && t.fim >= fim && (t.inicio < inicio || t.fim > fim));
    const texto = doc.linhas.slice(maior?.inicio ?? inicio, maior?.fim ?? fim).join('\n');
    const fontes = literais.get(texto) ?? new Set<string>();
    fontes.add(arquivo + ':' + (inicio + 1) + '-' + fim + ' ' + trecho.referencia);
    literais.set(texto, fontes);
  }
  const conteudo = [...literais].map(([texto, fontes]) => [...fontes].join(' | ') + '\n' + texto).join('\n\n');
  const instrucao = estrategia === 'shared' ? undefined : [
    'CONTEXTO ' + (estrategia === 'directed' ? 'DIRIGIDO' : 'PARCIAL') + ' (' + estrategia + '). Não procure nem leia contexto-execucao.md, mesmo se existir.',
    'Leia a task e as regras obrigatórias. Para lacunas, consulte o trecho, depois a seção com subseções e por fim o documento. Registre fonte, nível e motivo na §8. Diante de ambiguidade normativa, peça decisão humana antes de DONE.',
    ...lacunas, ...expansoes, conteudo
  ].filter(Boolean).join('\n\n');
  return { instrucao, referencias: [...referencias], lacunas: [...lacunas], expansoes: [...expansoes], ciclos: [...ciclos],
    assinatura: assinatura(JSON.stringify([[...assinaturas], instrucao])), bytes: Buffer.byteLength(conteudo), preparoMs: Date.now() - inicio };
}
