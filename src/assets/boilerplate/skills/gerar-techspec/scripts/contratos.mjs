import { createHash } from 'node:crypto';

export const regras = 'contratos-2.1.0';
export const hash = dado => createHash('sha256').update(dado).digest('hex');
export const normalizar = valor => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const campos = linha => linha.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim().replace(/\*\*|`/g, ''));
export const origem = valor => valor?.match(/^(DESCOBERTO|SOLICITADO|PROPOSTO)(?:\s*\(.+\))?$/i)?.[1].toUpperCase();
export const identificadores = texto => [...new Set(texto.match(/\b(?:CT|ENV|SEC)-\d+\b/g) ?? [])];

const aplicacao = ['Backend', 'Infraestrutura'];
const matriz = [
  [/environment|ambiente|^env$/, ['Backend', 'Frontend', 'Infraestrutura', 'Database'], ['Backend', 'Frontend', 'Infraestrutura', 'Database']],
  [/database|bancodedados/, ['Database'], aplicacao],
  [/client|frontend/, ['Backend'], ['Frontend', 'Backend']],
  [/message|broker|cache|external|extern|storage|search|fila|evento/, ['Backend'], aplicacao],
  [/security|seguranca/, ['Backend', 'Frontend', 'Infraestrutura'], ['Backend', 'Frontend', 'Infraestrutura']]
];

export function camadas(fronteira) {
  const linha = matriz.find(([padrao]) => padrao.test(normalizar(fronteira)));
  return linha && { produtoras: linha[1], consumidoras: linha[2] };
}

export function markdown(texto) {
  let cerca;
  return texto.replace(/<!--[^]*?-->/g, '').split(/\r?\n/).map(linha => {
    const marca = linha.trim().match(/^(`{3,}|~{3,})/)?.[1];
    if (marca && !cerca) {
      cerca = marca;
    } else if (marca?.startsWith(cerca)) {
      cerca = undefined;
    }
    return cerca || marca ? '' : linha.trim();
  });
}

export function adaptadorDeSchema(item, entrada, saida) {
  return entrada && saida && camadas(item.fronteira)?.produtoras[0] === 'Database';
}

function operacaoCompativel(nome, valor) {
  if (!valor) {
    return false;
  }
  const metodo = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\//i;
  if (metodo.test(nome) || metodo.test(valor)) {
    return !metodo.test(nome) || nome === valor;
  }
  return nome === valor || nome.startsWith(valor + ' ');
}

function conferirDetalhes(linhas, itens, erros) {
  const secoes = new Map();
  let bloco;
  for (const linha of linhas) {
    const numero = linha.match(/^#{3,6}\s+(4(?:\.\d+)+)\b/)?.[1];
    if (numero) {
      if (secoes.has(numero)) {
        erros.push('Seção de detalhe duplicada §' + numero);
      }
      bloco = [];
      secoes.set(numero, bloco);
    } else if (/^### /.test(linha)) {
      bloco = undefined;
    }
    if (!numero) {
      bloco?.push(linha);
    }
  }
  for (const item of Object.values(itens)) {
    const { id, secao } = item;
    const detalhe = secoes.get(secao);
    if (!detalhe?.some(Boolean)) {
      erros.push(id + ' sem detalhe na §' + secao);
      continue;
    }
    const grupo = Object.values(itens).filter(i => i.secao === secao);
    let atual = grupo.length === 1 ? id : null;
    let encontrado = false;
    let registros = 0;
    let titulos = 0;
    let titulo;
    for (const linha of detalhe) {
      const [campo, valor = ''] = campos(linha);
      const chave = normalizar(campo);
      const cabecalho = linha.match(/^#{3,6}\s+\[?((?:CT|ENV|SEC)-\d+)\b/)?.[1];
      const registro = chave === 'id' && /^(CT|ENV|SEC)-\d+$/.test(valor) ? valor : null;
      if (cabecalho) {
        titulo = cabecalho;
        if (titulo === id) {
          titulos++;
        }
      }
      if (registro === id && titulo && titulo !== id) {
        erros.push(id + ' diverge do título ' + titulo);
      }
      if (cabecalho || registro) {
        atual = cabecalho || registro;
        if (itens[atual]?.secao !== secao && item === grupo[0]) {
          erros.push(atual + ' incompatível com §' + secao);
        }
      }
      const configuracao = /^(ENV|SEC)-/.test(id) && campo === id && linha.startsWith('|');
      if (configuracao && valor !== item.nome) {
        erros.push(id + ' configuração divergente de ' + item.nome);
      }
      if (registro === id || configuracao) {
        registros++;
      }
      const descricao = linha.replace(/^\s*[-*]\s+/, '').replace(/\*\*|\x60/g, '');
      const prefixo = descricao.match(/^((?:CT|ENV|SEC)-\d+)\b[\s:–-]+(\S.*)$/);
      if (prefixo) {
        atual = prefixo[1];
      }
      const prosa = prefixo?.[1] === id && !/^(?:ver|vide|consulte|conforme|referência)\b/i.test(prefixo[2]);
      const variavel = /^(ENV|SEC)-/.test(id) && descricao.startsWith('Variável ' + item.nome + ' ');
      const metadado = atual === id && linha.startsWith('|') && valor &&
        ['fronteira', 'protocolo', 'comoobtido', 'origem', 'operacao', 'nome'].includes(chave);
      if (configuracao || variavel || prosa || metadado && (registros || titulos)) {
        encontrado = true;
      }
      if (atual !== id || !linha.startsWith('|')) {
        continue;
      }
      if (chave === 'operacao' && !operacaoCompativel(item.nome, valor) ||
          chave === 'nome' && valor !== item.nome ||
          chave === 'fronteira' && normalizar(valor) !== normalizar(item.fronteira) ||
          chave === 'protocolo' && normalizar(valor) !== normalizar(item.protocolo) ||
          ['comoobtido', 'origem'].includes(chave) && origem(valor) !== item.origem) {
        erros.push(id + ' §' + secao + ' divergência em ' + campo + ' (' + valor + ')');
      }
      if (['garantia', 'garantias', 'precondicoes'].includes(chave)) {
        const destino = chave === 'precondicoes' ? chave : 'garantia';
        if (!valor || Object.hasOwn(item, destino)) {
          erros.push(id + ' §' + secao + ' exige valor único e preenchido em ' + destino);
        } else {
          item[destino] = valor;
        }
      }
    }
    if (!encontrado || registros > 1 || titulos > 1) {
      erros.push(id + ' ausente ou duplicado nos detalhes da §' + secao);
    }
  }
}

let anterior;

export function inventariar(texto) {
  const chave = hash(regras + texto);
  if (anterior?.chave === chave) {
    return anterior;
  }
  const linhas = markdown(texto);
  const inicio = linhas.findIndex(l => /^##\s+4\b/.test(l));
  const secao = [];
  for (const linha of linhas.slice(inicio + 1)) {
    if (/^#{1,2}\s/.test(linha)) {
      break;
    }
    secao.push(linha);
  }
  const erros = [];
  const itens = {};
  for (const linha of secao) {
    const [campo, valor] = campos(linha);
    if (linha.startsWith('|') && normalizar(campo) === 'comoobtido' && !origem(valor)) {
      erros.push('Campo "Como Obtido" sem origem válida');
    }
  }
  let colunas;
  let resumo = true;
  for (const linha of secao) {
    if (/^#{3,6} /.test(linha)) {
      resumo = !/^#{3,6} 4\./.test(linha) && /resumo|inventario|^contratos$/.test(normalizar(linha));
    }
    if (!linha.startsWith('|')) {
      colunas = undefined;
      continue;
    }
    const valores = campos(linha);
    const nomes = valores.map(normalizar);
    if (nomes.includes('id') && nomes.includes('fronteira') && resumo) {
      colunas = nomes;
      continue;
    }
    if (!colunas || /^:?-+/.test(valores[0])) {
      continue;
    }
    const obter = padrao => valores[colunas.findIndex(c => padrao.test(c))] ?? '';
    const id = obter(/^id$/);
    const fronteira = obter(/^fronteira$/);
    const nome = obter(/^(contrato|nome|operacao)/);
    const protocolo = obter(/^protocolo$/);
    const fonte = obter(/^origem$/);
    const destino = obter(/^(secao|detalhe|referencia)/).replace(/^§\s*/, '');
    const tipo = normalizar(obter(/^(disponibilidade|implementacao)$/) || 'feature');
    const evidencia = obter(/^evidencia/);
    if (!/^(CT|ENV|SEC)-\d+$/.test(id)) {
      erros.push('ID inválido na tabela resumo ' + id);
      continue;
    }
    if (itens[id]) {
      erros.push('ID duplicado ' + id);
      continue;
    }
    if (!origem(fonte)) {
      erros.push(id + ' sem origem válida');
    }
    if (!nome || !protocolo || valores.some(v => v.includes('{{')) || !camadas(fronteira) || !/^4(?:\.\d+)+$/.test(destino)) {
      erros.push(id + ' exige contrato, protocolo, fronteira reconhecida e seção 4.n');
    }
    if (!['feature', 'externo', 'preexistente'].includes(tipo) || tipo !== 'feature' && !/\w{2}/.test(evidencia)) {
      erros.push(id + ' exige disponibilidade válida e evidência para externo ou preexistente');
    }
    itens[id] = { id, fronteira, nome, protocolo, origem: origem(fonte), secao: destino, tipo, evidencia };
  }
  const ids = identificadores(linhas.join('\n').split(/^## Rastreabilidade\s*$/im)[0]);
  const configuracoes = new Set(secao.filter(l => /^\|\s*(?:\*\*)?SEC-|^#{3,6} .*SEC-|^\|.*\bID\b.*\|\s*SEC-/.test(l)).flatMap(identificadores));
  for (const id of ids) {
    if (!itens[id] && (!id.startsWith('SEC-') || configuracoes.has(id))) {
      erros.push(id + ' ausente da tabela resumo da §4');
    }
  }
  if (linhas.filter(l => /^##\s+4\b/.test(l)).length > 1) {
    erros.push('Seção 4 duplicada');
  }
  if (inicio < 0 || !Object.keys(itens).length && !secao.some(l => /^(sem contratos|nenhum contrato|não (?:há contratos|se aplica)|não aplicável)\b.{5,}/i.test(l))) {
    erros.push('§4 exige tabela resumo com ID, Fronteira, Contrato, Protocolo, Origem e Seção Detalhe ou ausência justificada');
  }
  conferirDetalhes(secao, itens, erros);
  for (const item of Object.values(itens)) {
    Object.freeze(item);
  }
  anterior = Object.freeze({ chave, regras, itens: Object.freeze(itens), ids: Object.freeze(ids), erros: Object.freeze(erros) });
  return anterior;
}
