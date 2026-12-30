import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';

const SCHEMA = 1;
const PROTOCOLO = 1;
const ETAPAS = ['prd', 'techspec', 'planejar-tasks', 'tasks', 'certificar-tasks', 'execucao'];
const ESTADOS = ['PENDENTE', 'POSTERGADA', 'PLANEJADA', 'CORRIGIDA', 'DESCARTADA', 'REABERTA'];
const CABECALHO = '# Histórico de divergências CORE\n';
const hash = valor => createHash('sha256').update(valor).digest('hex');
const assinatura = valor => hash(JSON.stringify(valor));
const texto = valor => typeof valor === 'string' && valor.trim().length > 0;
const lista = valores => Array.isArray(valores) && valores.every(texto) && new Set(valores).size === valores.length;

function exigir(condicao, mensagem, codigo = 'ENTRADA_INVALIDA', proximaOperacao = '--help') {
  if (!condicao) {
    throw Object.assign(new Error(mensagem), { codigo, proximaOperacao });
  }
}

async function existe(arquivo) {
  try {
    const info = await lstat(arquivo);
    exigir(!info.isSymbolicLink(), 'Caminho simbólico não permitido.');
    return true;
  } catch (erro) {
    if (erro.code === 'ENOENT') {
      return false;
    }
    throw erro;
  }
}

async function salvar(arquivo, conteudo) {
  await mkdir(dirname(arquivo), { recursive: true });
  const temporario = arquivo + '.' + randomUUID();
  try {
    await writeFile(temporario, conteudo, { flag: 'wx' });
    await rename(temporario, arquivo);
  } finally {
    await rm(temporario, { force: true });
  }
}

function indexar(caminho, conteudo) {
  const secoes = [];
  const pilha = [];
  const ocorrencias = new Map();
  let bloco;
  let inicio = 0;
  let posicao = 0;

  function fechar() {
    const corpo = conteudo.slice(inicio, posicao);
    if (corpo || !conteudo) {
      const titulo = pilha.map(item => item.nome).join(' / ') || '(início)';
      const id = assinatura([caminho, pilha]).slice(0, 12);
      secoes.push({ id, titulo, hash: hash(corpo), corpo });
    }
    inicio = posicao;
  }

  for (const linha of conteudo.split(/(?<=\n)/)) {
    const valor = linha.trimEnd();
    const cerca = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(valor);
    if (bloco) {
      if (cerca && !cerca[2] && cerca[1].startsWith(bloco)) {
        bloco = undefined;
      }
    } else if (cerca) {
      bloco = cerca[1];
    } else {
      const titulo = /^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?$/.exec(valor);
      const negrito = /^ {0,3}(\*\*|__)(.+?)\1:?$/.exec(valor);
      if (titulo || negrito) {
        fechar();
        const nivel = titulo ? titulo[1].length : 7;
        while (pilha.length && pilha.at(-1).nivel >= nivel) {
          pilha.pop();
        }
        const nome = (titulo || negrito)[2].trim();
        const chave = JSON.stringify([pilha, nivel, nome]);
        const ordem = (ocorrencias.get(chave) || 0) + 1;
        ocorrencias.set(chave, ordem);
        pilha.push({ nivel, nome, ordem });
      }
    }
    posicao += linha.length;
  }
  fechar();
  return secoes;
}

async function inventariar(feature, etapa) {
  const documentos = {};
  const secoes = new Map();
  async function incluir(caminho) {
    const doc = documentos[caminho] = { estado: 'AUSENTE' };
    try {
      if (!await existe(caminho)) {
        return;
      }
      exigir((await lstat(caminho)).isFile(), 'Documento inválido.');
      const dados = await readFile(caminho);
      const conteudo = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(dados);
      doc.estado = 'ENCONTRADO';
      doc.hash = hash(dados);
      doc.secoes = indexar(caminho, conteudo).map(({ corpo, ...secao }) => {
        secoes.set(secao.id, { ...secao, caminho, corpo });
        return secao;
      });
    } catch {
      doc.estado = 'NAO_INSPECIONADO';
    }
  }
  for (const caminho of ['specs/core/product_vision.md', 'specs/core/architecture.md', 'README.md', 'AGENTS.md']) {
    await incluir(caminho);
  }
  if (documentos['AGENTS.md'].estado === 'AUSENTE') {
    delete documentos['AGENTS.md'];
    await incluir('CLAUDE.md');
  }
  await incluir(feature + '/prd.md');
  await incluir(feature + '/techspec.md');
  const ativos = [...secoes.values()].filter(s => etapa !== 'prd' || s.caminho !== feature + '/techspec.md');
  return { documentos, secoes, ativos };
}

function validarEvento(evento, anteriores) {
  const { id, categoria, tipo, etapa, estado, impacto, resolucao, destino, task, evidencias, data, base } = evento;
  const anterior = anteriores.get(id);
  exigir(id === (anterior?.id ?? proximoId(anteriores)), 'Identificador DIV fora da sequência.');
  exigir(['STACK', 'TECNICO', 'PRODUTO', 'INTERFACE'].includes(categoria) &&
    ['CONFLITO', 'EVOLUCAO'].includes(tipo) && ETAPAS.includes(etapa) && ESTADOS.includes(estado) &&
    texto(impacto) && texto(destino) && Number.isFinite(Date.parse(data)) && /^[a-f0-9]{64}$/.test(base),
  'Registro de divergência inválido.');
  exigir(Array.isArray(evidencias) && evidencias.length >= 2 &&
    evidencias.every(e => [e.ref, e.arquivo, e.secao, e.trecho].every(texto)) &&
    new Set(evidencias.map(e => JSON.stringify([e.ref, e.trecho]))).size >= 2, 'Evidências insuficientes.');
  exigir(['PENDENTE', 'REABERTA'].includes(estado) || texto(resolucao), 'Resolução obrigatória.');
  exigir(!task || /^task-[1-9]\d*\.md$/.test(task), 'Referência de task inválida.');
  if (estado === 'PLANEJADA') {
    const nova = anterior?.estado === 'POSTERGADA' && base === anterior.base;
    const reconfirmada = anterior?.estado === 'PLANEJADA' && task === anterior.task;
    exigir(['tasks', 'certificar-tasks'].includes(etapa) && task && (nova || reconfirmada) && resolucao === anterior.resolucao &&
      destino === anterior.destino, 'Somente uma postergação vigente pode ser planejada.');
  }
  exigir(!task || ['PLANEJADA', 'CORRIGIDA'].includes(estado), 'Task incompatível com o estado.');
  if (estado === 'REABERTA') {
    exigir(anterior && anterior.base !== base, 'Reabertura exige alteração nas evidências.');
  }
  if (anterior?.estado === 'DESCARTADA' && estado !== 'DESCARTADA') {
    exigir(estado === 'REABERTA', 'Descarte exige reabertura explícita.');
  }
}

function proximoId(eventos) {
  return 'DIV-' + String(eventos.size + 1).padStart(3, '0');
}

function formatar(evento) {
  return '\n## ' + evento.id + ' — ' + evento.estado + '\n\n```json\n' + JSON.stringify(evento, null, 2) + '\n```\n';
}

async function historico(arquivo) {
  const eventos = new Map();
  let conteudo = CABECALHO;
  if (await existe(arquivo)) {
    const original = (await readFile(arquivo, 'utf8')).replaceAll('\r\n', '\n');
    for (const trecho of original.matchAll(/^```json\n([\s\S]*?)\n```$/gm)) {
      const evento = JSON.parse(trecho[1]);
      validarEvento(evento, eventos);
      eventos.set(evento.id, evento);
      conteudo += formatar(evento);
    }
    exigir(original === conteudo, 'Histórico inconsistente. Preserve os registros e confira a formatação.');
  }
  return { eventos, conteudo };
}

async function recuperar(arquivo, feature, historicoAtual) {
  if (!await existe(arquivo)) {
    return { estado: 'AUSENTE' };
  }
  const conteudo = await readFile(arquivo, 'utf8');
  try {
    const { integridade, ...cache } = JSON.parse(conteudo);
    if (cache.schema !== SCHEMA || cache.protocolo !== PROTOCOLO || cache.feature !== feature ||
        cache.historico !== historicoAtual) {
      return { estado: 'INCOMPATIVEL' };
    }
    exigir(integridade === assinatura(cache), 'Cache inválido.');
    return { estado: 'VALIDO', ...cache };
  } catch {
    return { estado: 'CORROMPIDO' };
  }
}

function planejar(inventario, cache) {
  const { documentos, ativos, secoes } = inventario;
  const anteriores = Object.values(cache.documentos ?? {}).flatMap(doc => doc.secoes ?? []);
  const hashes = new Map(anteriores.map(s => [s.id, s.hash]));
  const analises = {};
  const invalidadas = Object.values(cache.revisar ?? {});
  for (const [id, analise] of Object.entries(cache.analises ?? {})) {
    if ([id, ...analise.dependencias].every(ref => secoes.has(ref) && secoes.get(ref).hash === hashes.get(ref))) {
      analises[id] = analise;
    } else {
      invalidadas.push({ id, ...analise });
    }
  }
  const pendentes = ativos.filter(s => !analises[s.id]).map(s => s.id);
  const alteradas = ativos.filter(s => hashes.get(s.id) !== s.hash).map(s => s.id);
  const removidas = Object.entries(cache.documentos ?? {}).flatMap(([caminho, doc]) =>
    (doc.secoes ?? []).filter(s => !secoes.has(s.id)).map(s => [s.id, caminho, s.titulo]));
  const estados = Object.fromEntries(Object.entries(documentos).map(([nome, doc]) => [nome, doc.estado]));
  return { estados, analises, invalidadas, pendentes, alteradas, removidas };
}

function baseAtual(evidencias, secoes) {
  return assinatura(evidencias.map(e => [e.ref, secoes.get(e.ref)?.hash]));
}

function registrarEvento(dados, eventos, secoes, etapa, data) {
  const { id, estado, categoria, impacto, destino, resolucao, task } = dados;
  const tipo = dados.tipo ?? eventos.get(id)?.tipo;
  const anterior = eventos.get(id);
  let evidencias = anterior?.evidencias;
  if (dados.evidencias) {
    evidencias = dados.evidencias.map(({ ref, trecho }) => {
      const secao = secoes.get(ref);
      exigir(secao && texto(trecho) && (secao.corpo.includes(trecho) ||
        (tipo === 'EVOLUCAO' && trecho === 'OMISSAO' && !secao.caminho.startsWith('specs/features/'))),
      'Trecho não encontrado na seção indicada.');
      return { ref, arquivo: secao.caminho, secao: secao.titulo, trecho };
    });
  }
  exigir(evidencias, 'Informe evidências para a nova divergência.');
  const arquivos = new Set(evidencias.map(e => e.arquivo));
  const origem = [...arquivos].some(nome => nome.endsWith('/techspec.md')) ? 'CORE_TECHSPEC' :
    [...arquivos].some(nome => nome.endsWith('/prd.md')) ? 'CORE_PRD' : arquivos.size === 1 ? 'INTERNA' : 'ENTRE_CORE';
  const evento = { ...anterior, origem, id, estado, etapa, data, evidencias,
    identificadaEm: anterior?.identificadaEm ?? etapa,
    categoria: categoria ?? anterior?.categoria, tipo: tipo ?? anterior?.tipo,
    impacto: impacto ?? anterior?.impacto, destino: destino ?? anterior?.destino,
    resolucao: resolucao ?? anterior?.resolucao, task: task ?? (estado === 'CORRIGIDA' ? anterior?.task : undefined),
    base: baseAtual(evidencias, secoes) };
  exigir(evidencias.some(e => !e.arquivo.startsWith('specs/features/')) &&
    (evento.tipo !== 'EVOLUCAO' || evidencias.some(e => e.arquivo.startsWith('specs/features/'))),
  'A comparação exige CORE e, para evolução, uma decisão da feature.');
  if (estado === 'CORRIGIDA') {
    exigir(anterior && evidencias.every(e => secoes.has(e.ref)), 'Confirme as seções corrigidas e atualize referências renomeadas.');
  }
  if (anterior && anterior.base !== evento.base && !dados.evidencias) {
    exigir(['CORRIGIDA', 'REABERTA'].includes(estado), 'Reconfirme as evidências alteradas.');
  }
  validarEvento(evento, eventos);
  eventos.set(id, evento);
  return formatar(evento);
}

const OPERACOES = ['planejar', 'inventariar', 'ler', 'resumir', 'registrar', 'validar'];
const USO = 'node consistencia-core.mjs <operação> specs/features/<feature> <etapa> [JSON ou -]';
const TAMANHO_LOTE = 12;
const LIMITE_BYTES = 12 * 1024;

function selecionarLote(pendentes, secoes) {
  const lote = [];
  let bytes = 0;
  for (const id of pendentes) {
    const { caminho, titulo, corpo } = secoes.get(id);
    bytes += Buffer.byteLength(corpo);
    if (lote.length && (lote.length >= TAMANHO_LOTE || caminho !== lote[0].caminho || bytes > LIMITE_BYTES)) {
      break;
    }
    lote.push({ id, caminho, titulo });
  }
  return lote;
}

function resolverReferencias(entrada, lote) {
  function resolver(ref) {
    exigir(texto(ref), 'Referência inválida.');
    if (!ref.startsWith('@')) {
      return ref;
    }
    const alvo = /^@[1-9]\d*$/.test(ref) && lote[Number(ref.slice(1)) - 1];
    exigir(alvo, 'Posição fora do lote atual.', 'POSICAO_INVALIDA', 'planejar');
    return alvo.id;
  }
  for (const analise of entrada.analises ?? []) {
    for (const campo of ['alvos', 'dependencias']) {
      if (Array.isArray(analise[campo])) {
        analise[campo] = analise[campo].map(resolver);
      }
    }
  }
  for (const evento of entrada.eventos ?? []) {
    for (const evidencia of evento.evidencias ?? []) {
      evidencia.ref = resolver(evidencia.ref);
    }
  }
}

function orientar(pendentes, secoes, resumo, removidas) {
  const porDocumento = {};
  const lote = selecionarLote(pendentes, secoes);
  for (const id of pendentes) {
    const { caminho } = secoes.get(id);
    porDocumento[caminho] = (porDocumento[caminho] ?? 0) + 1;
  }
  const abertas = resumo.decisoes.filter(d => ['PENDENTE', 'REABERTA'].includes(d.estado)).map(d => d.id);
  let acao = 'Validar a cobertura.';
  if (Object.values(resumo.estados).includes('NAO_INSPECIONADO')) {
    acao = 'Verificar documentos não inspecionados e replanejar.';
  } else if (removidas.length) {
    acao = 'Investigar remoções e registrar remocoesConfirmadas.';
  } else if (resumo.conferir.length) {
    acao = 'Reconferir evidências alteradas.';
  } else if (abertas.length) {
    acao = 'Apresentar divergências abertas para decisão humana.';
  } else if (lote.length) {
    acao = 'Analisar o lote, registrar a cobertura efetiva e replanejar.';
  }
  return { acao, abertas, pendentes: pendentes.length, porDocumento, arquivoLote: lote[0]?.caminho,
    lote: lote.map(({ id, titulo }) => ({ id, titulo })) };
}

async function executar(operacao, pasta, etapa, entrada) {
  exigir(OPERACOES.includes(operacao), 'Operação inválida. Consulte --help.');
  exigir(texto(pasta), 'Informe o diretório da feature.');
  exigir(ETAPAS.includes(etapa), 'Informe a etapa após a feature. Valores aceitos: ' + ETAPAS.join(', '));
  exigir(entrada && typeof entrada === 'object' && (!Array.isArray(entrada) || operacao === 'ler'), 'Entrada JSON inválida.');
  if (operacao === 'planejar') {
    exigir(Object.keys(entrada).every(chave => ['guiado', 'task', 'detalhes'].includes(chave)), 'Parâmetro de planejamento desconhecido.');
  }
  exigir(entrada.guiado === undefined || typeof entrada.guiado === 'boolean', 'guiado deve ser booleano.');
  const feature = relative(process.cwd(), resolve(pasta)).split(sep).join('/');
  exigir(/^specs\/features\/[^/]+$/.test(feature), 'Diretório inválido. Use specs/features/<feature>.');
  for (const caminho of ['specs', 'specs/features', feature, feature + '/.cache']) {
    await existe(caminho);
  }
  const arquivo = join(feature, '.cache/consistencia-core.json');
  const historicoArquivo = join(feature, 'divergencias-core.md');
  if (operacao !== 'registrar') {
    return processar(operacao, feature, etapa, entrada, arquivo, historicoArquivo);
  }
  await mkdir(dirname(arquivo), { recursive: true });
  const trava = arquivo + '.lock';
  await writeFile(trava, String(process.pid), { flag: 'wx' });
  try {
    return await processar(operacao, feature, etapa, entrada, arquivo, historicoArquivo);
  } finally {
    await rm(trava, { force: true });
  }
}

async function processar(operacao, feature, etapa, entrada, arquivo, historicoArquivo) {
  if (etapa === 'execucao' && !['ler', 'inventariar'].includes(operacao)) {
    exigir(/^task-[1-9]\d*\.md$/.test(entrada.task), 'Informe a task de sincronização.');
  }
  const inventario = await inventariar(feature, etapa);
  const { secoes, documentos, ativos } = inventario;
  const indice = s => [s.id, s.caminho, s.titulo];
  if (operacao === 'inventariar') {
    const selecionadas = entrada.ids ?? ativos.map(s => s.id);
    exigir(lista(selecionadas) && selecionadas.every(id => secoes.has(id)), 'Seleção de índice inválida.');
    const itens = selecionadas.map(id => indice(secoes.get(id)));
    return { estados: planejar(inventario, {}).estados, indice: itens,
      metricas: { secoes: itens.length, bytes: Buffer.byteLength(JSON.stringify(itens)) } };
  }
  function ler(entrada) {
    exigir(lista(entrada) && entrada.length, 'Informe uma lista de seções.');
    let bytes = 0;
    const trechos = entrada.map(id => {
      const s = secoes.get(id);
      exigir(s, 'Seção desconhecida. Atualize o índice.');
      bytes += Buffer.byteLength(s.corpo);
      return [...indice(s), s.corpo];
    });
    return { trechos, metricas: { bytes, secoes: entrada.length } };
  }

  if (operacao === 'ler' && !entrada?.lote) {
    return ler(entrada);
  }
  let historicoAtual;
  try {
    historicoAtual = await historico(historicoArquivo);
  } catch (erro) {
    if (erro.code) {
      throw erro;
    }
    exigir(false, 'Histórico inconsistente. Preserve os registros e confira a formatação.', 'HISTORICO_INVALIDO', null);
  }
  const { eventos } = historicoAtual;
  const cache = await recuperar(arquivo, feature, hash(historicoAtual.conteudo));
  const { estados, analises, invalidadas, pendentes, alteradas, removidas } = planejar(inventario, cache);
  const revisao = assinatura([PROTOCOLO, feature, etapa, etapa === 'execucao' ? entrada.task : null, documentos, cache, historicoAtual.conteudo]).slice(0, 16);
  const decisoes = [];
  const conferir = [];
  for (const evento of eventos.values()) {
    const { id, estado, destino, resolucao, task, evidencias } = evento;
    if (etapa === 'execucao' && entrada.task && task !== entrada.task) {
      continue;
    }
    const mudou = evento.base !== baseAtual(evidencias, secoes);
    if (mudou) {
      conferir.push(id);
    }
    if (mudou || entrada.detalhes?.includes(id) || etapa === 'execucao') {
      const { base, ...detalhes } = evento;
      decisoes.push(detalhes);
    } else if (estado !== 'DESCARTADA') {
      decisoes.push({ id, estado, destino, resolucao, task, refs: evidencias.map(e => e.ref) });
    }
  }
  const metricas = { reutilizadas: ativos.length - pendentes.length, invalidadas: invalidadas.length };
  const completo = !removidas.length && !pendentes.length && !conferir.length && !Object.values(estados).includes('NAO_INSPECIONADO') &&
    !decisoes.some(d => ['PENDENTE', 'REABERTA'].includes(d.estado));
  const descartadas = [...eventos.values()].filter(e => e.estado === 'DESCARTADA' && etapa !== 'execucao')
    .map(e => [e.id, ...e.evidencias.map(item => item.ref)]);
  const candidatas = ['planejar-tasks', 'tasks', 'certificar-tasks'].includes(etapa) ? decisoes.filter(d => d.estado === 'POSTERGADA' &&
    !conferir.includes(d.id)).map(d => d.id) : undefined;
  const resumo = { revisao, candidatas, descartadas, cache: cache.estado, estados, completo, proximo: proximoId(eventos), decisoes, conferir };
  if (operacao === 'ler') {
    exigir(entrada.lote === revisao, 'Revisão desatualizada. Planeje novamente.', 'REVISAO_DESATUALIZADA', 'planejar');
    const lote = selecionarLote(pendentes, secoes);
    exigir(lote.length, 'Não há lote pendente. Valide a cobertura.');
    return ler(lote.map(s => s.id));
  }
  if (operacao === 'validar') {
    return { ...resumo, pendentes: pendentes.length, metricas };
  }
  if (operacao === 'resumir' && etapa === 'execucao') {
    return { revisao, decisoes, conferir, metricas };
  }
  const guiado = entrada.guiado ?? (etapa === 'planejar-tasks');
  if (['planejar', 'resumir'].includes(operacao)) {
    const revisar = invalidadas.map(({ id, dependencias, decisoes, divergencias }) =>
      ({ id, dependencias, decisoes, divergencias }));
    if (operacao === 'planejar' && guiado) {
      const { proximo, ...contexto } = resumo;
      return { ...contexto, proximoIdDisponivel: proximo, ...orientar(pendentes, secoes, resumo, removidas),
        removidas, revisar, metricas };
    }
    return { ...resumo, pendentes, alteradas: cache.estado === 'VALIDO' ? alteradas : undefined, removidas, revisar, metricas };
  }

  exigir(operacao === 'registrar', 'Operação desconhecida.');
  exigir(entrada.revisao === revisao, 'Revisão desatualizada. Planeje novamente.', 'REVISAO_DESATUALIZADA', 'planejar');
  const { analises: lotes = [], eventos: novos = [], remocoesConfirmadas = [] } = entrada;
  exigir(!Object.values(estados).includes('NAO_INSPECIONADO'), 'Documento não inspecionado. Confira os caminhos do plano.',
    'DOCUMENTO_ILEGIVEL', 'planejar');
  exigir(lista(remocoesConfirmadas) && remocoesConfirmadas.length === removidas.length &&
    removidas.every(([id]) => remocoesConfirmadas.includes(id)), 'Confira as remoções e informe remocoesConfirmadas.',
    'REMOCOES_PENDENTES', 'planejar');
  exigir(Array.isArray(lotes) && Array.isArray(novos) && (lotes.length || novos.length || remocoesConfirmadas.length), 'Lote vazio ou inválido.');
  resolverReferencias(entrada, selecionarLote(pendentes, secoes));
  const data = new Date().toISOString();
  const quantidade = eventos.size;
  let conteudo = historicoAtual.conteudo;
  for (const evento of novos) {
    exigir(evento.estado !== 'PLANEJADA' || etapa === 'certificar-tasks', 'Somente a certificação pode registrar PLANEJADA.');
    const anterior = eventos.get(evento.id);
    if (etapa === 'execucao') {
      exigir(anterior?.estado === 'PLANEJADA' && anterior.task === entrada.task &&
        ['CORRIGIDA', 'REABERTA'].includes(evento.estado), 'Divergência fora da task aprovada.');
    }
    conteudo += registrarEvento(evento, eventos, secoes, etapa, data);
    const atual = eventos.get(evento.id);
    if (anterior?.resolucao !== atual.resolucao || anterior?.estado !== atual.estado && atual.estado !== 'PLANEJADA') {
      const refs = new Set(atual.evidencias.map(e => e.ref));
      for (const [id, analise] of Object.entries(analises)) {
        if (analise.divergencias.includes(atual.id) || [id, ...analise.dependencias].some(ref => refs.has(ref))) {
          invalidadas.push({ id, ...analise });
          delete analises[id];
        }
      }
    }
  }
  const planejadas = [...eventos.values()].filter(e => e.estado === 'PLANEJADA');
  exigir(new Set(planejadas.map(e => e.task)).size <= 1, 'Use uma única task de sincronização.');
  for (const lote of lotes) {
    const { alvos, dependencias = [], decisoes = [], divergencias = [], concluida } = lote;
    exigir(concluida === true && lista(alvos) && alvos.length && lista(dependencias) && lista(decisoes) &&
      lista(divergencias) && divergencias.every(id => eventos.has(id)) &&
      [...alvos, ...dependencias].every(ref => secoes.has(ref)), 'Análise incompleta ou referências inválidas.');
    for (const id of alvos) {
      analises[id] = { etapa, data, dependencias: dependencias.filter(ref => ref !== id), decisoes, divergencias,
        resultado: divergencias.length ? 'DIVERGENCIA' : 'SEM_DIVERGENCIA' };
    }
  }
  const revisar = Object.fromEntries(invalidadas.filter(item => secoes.has(item.id) && !analises[item.id])
    .map(item => [item.id, item]));
  const dados = { revisar, schema: SCHEMA, protocolo: PROTOCOLO, feature, documentos, analises, historico: hash(conteudo) };
  if (novos.length) {
    await salvar(historicoArquivo, conteudo);
  }
  await salvar(arquivo, JSON.stringify({ ...dados, integridade: assinatura(dados) }));
  const resultado = { registrado: true, metricas: { detectadas: eventos.size - quantidade,
    reapresentadas: novos.filter(e => e.estado === 'REABERTA').length } };
  if (guiado) {
    try {
      const plano = await processar('planejar', feature, etapa, { guiado, task: entrada.task }, arquivo, historicoArquivo);
      const { metricas: contadores, ...proximo } = plano;
      resultado.metricas = { ...resultado.metricas, ...contadores };
      for (const campo of ['estados', 'decisoes', 'candidatas', 'descartadas']) {
        if (JSON.stringify(proximo[campo]) === JSON.stringify(resumo[campo])) {
          delete proximo[campo];
        }
      }
      resultado.plano = proximo;
    } catch {
      resultado.aviso = 'Registro salvo. Replaneje antes de continuar.';
      resultado.proximaOperacao = 'planejar';
    }
  }
  return resultado;
}

try {
  const [operacao, pasta, etapa, argumento = '{}'] = process.argv.slice(2);
  if (['--help', '-h'].includes(operacao)) {
    console.log(JSON.stringify({ uso: USO, etapas: ETAPAS, operacoes: OPERACOES,
      exemplo: 'node consistencia-core.mjs inventariar specs/features/cadastro-de-livros planejar-tasks',
      padrao: 'planejar-tasks usa modo guiado. Para saída legada passe guiado false.',
      entradas: { planejar: { guiado: true }, inventariar: { ids: ['id1'] }, ler: [['id1'], { lote: 'revisão' }],
        resumir: { detalhes: ['DIV-001'] }, registrar: { revisao: 'revisão', analises: [{ alvos: ['@1'], concluida: true }], remocoesConfirmadas: [] }, validar: {} },
      execucao: 'Inclua task no objeto de entrada para planejar, resumir, registrar e validar.' }));
    process.exit(0);
  }
  exigir(process.argv.length <= 6, 'Argumentos excedentes. Passe o JSON como argumento único.');
  let dados = argumento;
  if (argumento === '-') {
    dados = '';
    process.stdin.setEncoding('utf8');
    for await (const trecho of process.stdin) {
      dados += trecho;
    }
  }
  let entrada;
  try {
    entrada = JSON.parse(dados);
  } catch {
    throw new Error('JSON de entrada inválido. Use aspas externas ou - para entrada padrão.');
  }
  console.log(JSON.stringify(await executar(operacao, pasta, etapa, entrada)));
} catch (erro) {
  const mensagem = erro.code === 'EEXIST' ? 'Gravação em andamento. Confira a trava antes de retomar.' :
    erro instanceof SyntaxError ? 'JSON inválido na entrada ou no histórico.' :
    erro.code || erro instanceof TypeError ? 'Não foi possível processar os arquivos ou argumentos.' : erro.message;
  const ocupado = erro.code === 'EEXIST';
  const fatal = (erro.code && !ocupado) || erro instanceof SyntaxError;
  const codigo = erro.codigo ?? (ocupado ? 'GRAVACAO_EM_ANDAMENTO' : fatal ? 'FALHA_ARQUIVO' : 'ENTRADA_INVALIDA');
  const proximaOperacao = erro.proximaOperacao ?? (ocupado ? 'planejar' : fatal ? null : '--help');
  console.log(JSON.stringify({ erro: mensagem, codigo, recuperavel: Boolean(proximaOperacao), proximaOperacao, uso: USO }));
  process.exitCode = 1;
}
