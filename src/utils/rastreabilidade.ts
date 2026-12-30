import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

interface Local {
  arquivo: string;
  linha: number;
  original: string;
}

export interface Item extends Local {
  referencia: string;
  revisao: string;
  titulo: string;
  status: string;
}

interface Vinculo {
  origem: Item;
  relacao: string;
  destino: Item;
  declarado: Local;
  revisaoDestino: string;
}

const TIPOS: Record<string, string> = {
  RF: 'requisito', RNF: 'requisito', CA: 'criterio', CT: 'contrato',
  DT: 'decisao', ADR: 'decisao', US: 'historia', OBJ: 'objetivo', ARC: 'arquitetura', TASK: 'task'
};

async function localizarRaiz(dir: string): Promise<string> {
  while (!(await stat(path.join(dir, 'specs')).catch(() => undefined))?.isDirectory()) {
    const pai = path.dirname(dir);
    if (pai === dir) {
      throw new Error('Diretório specs ausente.');
    }
    dir = pai;
  }
  return dir;
}

async function arquivos(dir: string): Promise<string[]> {
  const lista: string[] = [];
  const entradas = await readdir(dir, { withFileTypes: true }).catch((erro: NodeJS.ErrnoException) => {
    if (erro.code === 'ENOENT') {
      return [];
    }
    throw erro;
  });
  for (const entrada of entradas) {
    const nome = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      lista.push(...await arquivos(nome));
    } else if (entrada.isFile() && nome.endsWith('.md')) {
      lista.push(nome);
    }
  }
  return lista.sort();
}

const REF = /^(?:(?:features|core)\/[^/\s]+\/)?[^/\s]+\/[^/\s]+$/;
const RELACOES = ['contribui para', 'implementa', 'verifica', 'depende de', 'altera', 'substitui', 'referencia', 'alias de'];

interface Impacto {
  item: Item;
  distancia: number;
  cadeia: Vinculo[];
  alternativas: Vinculo[][];
}

function rascunho(item: Item): boolean {
  return /rascunho|draft|propost|pendente/i.test(item.status);
}

function proposta(v: Vinculo): boolean {
  return rascunho(v.origem) || rascunho(v.destino);
}

function escopoDe(item: Item): string {
  return item.referencia.split('/').slice(0, 2).join('/');
}

function tipoDe(item: Item): string {
  return item.referencia.split('/')[2].toLowerCase();
}

function requisito(item: Item): boolean {
  return /^(requisito|rf|rnf)$/i.test(tipoDe(item));
}

function criterio(item: Item): boolean {
  return /^(criterio|critério|ca)$/i.test(tipoDe(item));
}

function analisarImpacto(item: Item | undefined, arestas: Vinculo[], global: boolean) {
  const impactos = new Map<Item, Impacto>();
  const candidatos: Impacto[] = [];
  const ciclos: Vinculo[][] = [];
  const vizinhos = new Map<Item, Vinculo[]>();
  for (const v of arestas) {
    if (global && (v.relacao === 'referencia' || proposta(v))) {
      candidatos.push({ item: v.origem, distancia: 1, cadeia: [v], alternativas: [] });
    }
    if (!item) {
      continue;
    }
    const mudanca = v.relacao === 'altera' || v.relacao === 'substitui';
    const bilateral = v.relacao === 'referencia' || v.relacao === 'alias de' ||
      (v.relacao === 'verifica' && criterio(v.destino));
    const inicios = bilateral ? [v.origem, v.destino] : [mudanca ? v.origem : v.destino];
    for (const inicio of new Set(inicios)) {
      const grupo = vizinhos.get(inicio) ?? [];
      grupo.push(v);
      vizinhos.set(inicio, grupo);
    }
  }

  const fila = item ? [{ item, cadeia: [] as Vinculo[], ancestrais: new Set([item]) }] : [];
  for (const passo of fila) {
    for (const v of vizinhos.get(passo.item) ?? []) {
      if (v === passo.cadeia[passo.cadeia.length - 1]) {
        continue;
      }
      const proximo = v.origem === passo.item ? v.destino : v.origem;
      const cadeia = [...passo.cadeia, v];
      const resultado = { item: proximo, distancia: cadeia.length, cadeia, alternativas: [] };
      if (v.relacao === 'referencia' || proposta(v)) {
        candidatos.push(resultado);
        continue;
      }
      if (passo.ancestrais.has(proximo)) {
        ciclos.push(cadeia);
        continue;
      }
      const anterior = impactos.get(proximo);
      if (anterior) {
        anterior.alternativas.push(cadeia);
      } else {
        impactos.set(proximo, resultado);
      }
      fila.push({ item: proximo, cadeia, ancestrais: new Set(passo.ancestrais).add(proximo) });
    }
  }
  return { impactos: [...impactos.values()], candidatos, ciclos };
}

function diagnosticarCobertura(
  itens: Item[],
  arestas: Vinculo[],
  escoposLegados: Set<string>,
  criteriosComAssociacao: Set<Item>
): string[] {
  const avisos: string[] = [];
  const vigentes = arestas.filter(v => !proposta(v));
  const implementacoes = vigentes.filter(v => v.relacao === 'implementa');
  const contratos = implementacoes.filter(v => tipoDe(v.origem) === 'contrato' && requisito(v.destino));
  const alvos = new Map<Item, Set<Item>>();
  for (const v of implementacoes) {
    if (tipoDe(v.origem) !== 'task') {
      continue;
    }
    const grupo = alvos.get(v.origem) ?? new Set<Item>();
    if (requisito(v.destino)) {
      grupo.add(v.destino);
    } else {
      for (const contrato of contratos) {
        if (contrato.origem === v.destino) {
          grupo.add(contrato.destino);
        }
      }
    }
    alvos.set(v.origem, grupo);
  }

  const verificados = new Set<Item>();
  for (const v of vigentes) {
    if (v.relacao !== 'verifica') {
      continue;
    }
    if (requisito(v.destino)) {
      verificados.add(v.destino);
      continue;
    }
    const grupo = alvos.get(v.origem);
    if (!grupo || !criterio(v.destino)) {
      continue;
    }
    const associacoes = arestas.filter(a => a.origem === v.destino && requisito(a.destino) &&
      (a.relacao === 'contribui para' || a.relacao === 'verifica'));
    for (const alvo of grupo) {
      const explicito = associacoes.some(a => a.destino === alvo && !proposta(a));
      const unicoLocal = !criteriosComAssociacao.has(v.destino) && grupo.size === 1 &&
        escopoDe(alvo) === escopoDe(v.destino);
      if (explicito || unicoLocal) {
        verificados.add(alvo);
      }
    }
  }

  for (const alvo of itens.filter(requisito)) {
    const vinculados = contratos.filter(v => v.destino === alvo);
    const legado = (i: Item): boolean => escoposLegados.has(escopoDe(i));
    const prefixo = alvo.referencia + '@' + alvo.revisao;
    const lacuna = (nome: string, incerta: boolean): void => {
      avisos.push(prefixo + (incerta ? ' cobertura desconhecida de ' : ' sem ') + nome);
    };
    if (!vinculados.length) {
      lacuna('contrato', legado(alvo));
    }
    if (!verificados.has(alvo)) {
      const indireto = vinculados.some(v => legado(v.origem)) ||
        [...alvos].some(([task, grupo]) => grupo.has(alvo) && legado(task));
      lacuna('verificação', legado(alvo) || indireto);
    }
  }
  return avisos;
}

export async function indexarMarkdown(raiz: string, featureDir?: string) {
  const artefatosTasks: Array<{ arquivo: string; estado: 'planejado' | 'rascunho' | 'publicado' }> = [];
  const fontes = new Map<string, string>();
  const itens = new Map<string, Item>();
  const conflitos = new Set<Item>();
  const pendentes: Array<{ origem: Item; relacao: string; declarado: Local; alvo: string; revisaoDestino: string }> = [];
  const diagnosticos: string[] = [];
  const legados: string[] = [];
  const escoposLegados = new Set<string>();
  const chave = (ref: string, rev: string): string => JSON.stringify([ref, rev]);

  for (const pasta of ['core', 'features']) {
    const diretorio = pasta === 'features' && featureDir ? featureDir : path.join(raiz, 'specs', pasta);
    for (const absoluto of await arquivos(diretorio)) {
      if (featureDir && path.basename(absoluto).toLowerCase() === 'contexto-execucao.md') {
        continue;
      }
      const arquivo = path.relative(raiz, absoluto).split(path.sep).join('/');
      if (arquivo.includes('/.rascunho-tasks/')) {
        if (/\/\.rascunho-tasks\/task(?:s|-\d+)\.md$/.test(arquivo)) {
          artefatosTasks.push({ arquivo, estado: 'rascunho' });
        }
        continue;
      }
      if (arquivo.endsWith('/plano-tasks.md') || arquivo.endsWith('/.plano-proposto.md')) {
        artefatosTasks.push({ arquivo, estado: arquivo.endsWith('/plano-tasks.md') ? 'planejado' : 'rascunho' });
        continue;
      }
      if (/\/task(?:s|-\d+.*)\.md$/i.test(arquivo)) {
        artefatosTasks.push({ arquivo, estado: 'publicado' });
      }
      const escopo = pasta === 'core' ? 'core/' + path.basename(arquivo, '.md') :
        featureDir ? 'features/' + path.basename(featureDir) : arquivo.split('/').slice(1, 3).join('/');
      const texto = await readFile(absoluto, 'utf8');
      if (featureDir) {
        fontes.set(arquivo, texto);
      }
      const linhas = texto.split(/\r?\n/);
      const inicio = linhas.findIndex(l => /^## Rastreabilidade\s*$/.test(l));
      if (inicio < 0) {
        legados.push(arquivo);
        escoposLegados.add(escopo);
      }
      let tabela = false;
      let bloco = false;
      let contador = 0;
      for (const [i, linha] of linhas.entries()) {
        if (/^\s*(?:\x60{3}|~~~)/.test(linha)) {
          bloco = !bloco;
          continue;
        }
        if (bloco) {
          continue;
        }
        if (inicio >= 0 && /^##? /.test(linha)) {
          tabela = i === inicio;
          continue;
        }
        let campos: string[];
        if (inicio < 0) {
          const marca = linha.match(/^(?:#{1,6}\s+(?:\d+(?:\.\d+)*\.?\s+)?(?:Task:?\s+)?|[-*]\s+(?:\*\*|\[[ xX]\]\s+)|\|\s*)[*[\x60]*(TASK-\d+|[A-Z]{2,5}-\d+(?:\.\d+)*)(?=\.md|[\]\s:*|\x60]|$)/i);
          const task = linha.match(/^# Task:\s+(\d+)(?:\.0)?\s/);
          if (task) {
            campos = ['task/task-' + task[1], linha.trim(), '', 'legado', '', '', ''];
          } else if (marca && TIPOS[marca[1].split('-')[0].toUpperCase()]) {
            const tipo = TIPOS[marca[1].split('-')[0].toUpperCase()];
            campos = [tipo + '/' + marca[1], linha.trim(), '', 'legado', '', '', ''];
          } else {
            continue;
          }
        } else {
          if (!tabela || !linha.trim()) {
            continue;
          }
          campos = linha.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
          contador++;
          if (contador === 1 && ['Item|Título|Revisão|Status|Relação|Destino|Revisão do destino'].includes(campos.join('|'))) {
            continue;
          }
          if (contador === 2 && campos.length === 7 && campos.every(c => /^:?-+:?$/.test(c))) {
            continue;
          }
          if (campos.length !== 7 || !REF.test(campos[0]) || campos.slice(1, 4).some(c => !c) ||
            (campos.slice(4).some(Boolean) && (!RELACOES.includes(campos[4]) || !REF.test(campos[5])))) {
            diagnosticos.push(`${arquivo}:${i + 1} declaração inválida`);
            continue;
          }
        }
        const [original, titulo, rev, status, relacao, destino, revisaoDestino] = campos;
        const qualificar = (ref: string): string => ref.split('/').length === 2 ? escopo + '/' + ref : ref;
        const referencia = qualificar(original);
        const item = { arquivo, linha: i + 1, original, titulo, revisao: rev, status, referencia };
        const id = chave(referencia, rev);
        const anterior = itens.get(id);
        if (anterior && inicio >= 0 && (anterior.titulo !== titulo || anterior.status !== status)) {
          conflitos.add(anterior);
          diagnosticos.push(`Declaração conflitante de ${referencia} em ${arquivo}:${i + 1} e ${anterior.arquivo}:${anterior.linha}`);
        } else if (!anterior) {
          itens.set(id, item);
        }
        if (relacao) {
          pendentes.push({ origem: item, relacao, declarado: { arquivo, linha: i + 1, original: destino }, alvo: qualificar(destino), revisaoDestino });
        }
      }
      if (inicio >= 0 && contador < 3) {
        diagnosticos.push(`${arquivo}:${inicio + 1} tabela incompleta`);
      }
    }
  }

  const lista = [...itens.values()];
  const indice = new Map<string, Item[]>();
  for (const item of lista) {
    const partes = item.referencia.split('/');
    for (const nome of [item.referencia, partes.slice(-2).join('/'), partes.slice(-1).join('/')]) {
      const grupo = indice.get(nome) ?? [];
      grupo.push(item);
      indice.set(nome, grupo);
    }
  }
  const vinculos: Vinculo[] = [];
  const aliases = new Map<Item, Item>();
  function resolver(ref: string, rev?: string, local = 'Consulta'): Item | undefined {
    const opcoes = (indice.get(ref) ?? []).filter(item =>
      (rev === undefined || item.revisao === rev));
    if (opcoes.length !== 1 || conflitos.has(opcoes[0])) {
      diagnosticos.push(`${local} referência ${opcoes.length ? 'ambígua' : 'ausente'}: ${ref} ${rev ?? ''} ${opcoes.map(o => o.referencia + '@' + o.revisao).join(', ')}`);
      return;
    }
    return opcoes[0];
  }

  for (const p of pendentes) {
    const origem = itens.get(chave(p.origem.referencia, p.origem.revisao))!;
    const destino = resolver(p.alvo, p.revisaoDestino || undefined, p.declarado.arquivo + ':' + p.declarado.linha);
    if (!destino || conflitos.has(origem)) {
      if (p.relacao === 'alias de' && !rascunho(origem)) {
        conflitos.add(origem);
      }
      continue;
    }
    if (p.relacao === 'alias de' && !rascunho(origem) && !rascunho(destino)) {
      if (aliases.has(origem) && aliases.get(origem) !== destino) {
        diagnosticos.push('Alias conflitante: ' + origem.referencia);
        conflitos.add(origem);
      }
      aliases.set(origem, destino);
    }
    vinculos.push({ ...p, origem: p.origem, destino });
  }

  function atual(item: Item): Item | undefined {
    const vistos = new Set<Item>();
    while (aliases.has(item)) {
      if (conflitos.has(item)) {
        return;
      }
      if (vistos.has(item)) {
        diagnosticos.push('Ciclo de aliases: ' + item.referencia);
        return;
      }
      vistos.add(item);
      item = aliases.get(item)!;
    }
    return conflitos.has(item) ? undefined : item;
  }

  const arestas: (Vinculo & { evidencia: Item })[] = [];
  for (const v of vinculos) {
    const origem = atual(itens.get(chave(v.origem.referencia, v.origem.revisao))!);
    const destino = atual(v.destino);
    if (origem && destino && (v.relacao !== 'alias de' || proposta(v))) {
      arestas.push({ ...v, origem, destino, evidencia: v.origem });
    }
  }
  const aliasesResolvidos = vinculos.filter(v => v.relacao === 'alias de' && !proposta(v));
  return { artefatosTasks, itens, chave, fontes, lista, pendentes, diagnosticos, legados, escoposLegados, conflitos, aliases,
    arestas, aliasesResolvidos, vinculos, resolver, atual };
}

export async function rastrear(consulta?: string, revisao?: string) {
  const raiz = await localizarRaiz(process.cwd());
  const { artefatosTasks, itens, chave, lista, pendentes, diagnosticos, legados, escoposLegados, conflitos, aliases,
    arestas, aliasesResolvidos, vinculos, resolver, atual } = await indexarMarkdown(raiz);
  const raizConsulta = consulta ? resolver(consulta, revisao) : undefined;
  const item = raizConsulta && atual(raizConsulta);
  const entradas = arestas.filter(v => v.destino === item);
  const saidas = arestas.filter(v => v.origem === item);
  const { impactos, candidatos, ciclos } = analisarImpacto(item, arestas, consulta === undefined);
  if (consulta === undefined) {
    const atuais = lista.filter(i => !aliases.has(i) && !conflitos.has(i) && !rascunho(i));
    const criteriosComAssociacao = new Set<Item>();
    for (const p of pendentes) {
      if (p.relacao !== 'contribui para' && p.relacao !== 'verifica') {
        continue;
      }
      const origem = atual(itens.get(chave(p.origem.referencia, p.origem.revisao))!);
      if (origem && criterio(origem)) {
        criteriosComAssociacao.add(origem);
      }
    }
    diagnosticos.push(...diagnosticarCobertura(atuais, arestas, escoposLegados, criteriosComAssociacao));
  }
  return { artefatosTasks, projeto: raiz, cobertura: legados.length ? 'parcial' : 'declarada', legados, diagnosticos,
    item, entradas, saidas, impactos, candidatos, ciclos, aliases: aliasesResolvidos, vinculos };
}
