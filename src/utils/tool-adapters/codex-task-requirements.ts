export interface RequisitoCodex {
  nome: string;
  tipo: 'SKILL' | 'MCP';
  origem: 'PROJETO' | 'GLOBAL';
  ferramenta?: string;
}

function secao(conteudo: string, numero: number): string {
  const limpo = conteudo.replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```[ \t]*$/gm, '');
  const inicio = new RegExp(`^##[ \\t]+${numero}\\.?[ \\t]+[^\\r\\n]*`, 'm').exec(limpo);
  return inicio ? limpo.slice(inicio.index + inicio[0].length).split(/^#{1,2}[ \t]+/m, 1)[0] : '';
}

function celulas(linha: string): string[] {
  return linha.trim().slice(1, -1).split('|').map((valor) => valor.replace(/[*`]/g, '').trim());
}

function requisito(nome: string, tipo: string, origem: string, ferramenta?: string): RequisitoCodex {
  if (!nome || (tipo !== 'SKILL' && tipo !== 'MCP') || (origem !== 'PROJETO' && origem !== 'GLOBAL')) {
    throw new Error(`Declaração inválida na seção 9: ${nome || 'item sem nome'}`);
  }
  return { nome, tipo, origem, ferramenta: ferramenta || undefined };
}

export function lerRequisitosCodex(conteudo: string): RequisitoCodex[] {
  const declaracoes = secao(conteudo, 9);
  const requisitos: RequisitoCodex[] = [];
  const linhas = declaracoes.split(/\r?\n/);
  let colunaFerramenta = -1;
  for (const linha of linhas) {
    if (!/^\s*\|.*\|\s*$/.test(linha)) {
      continue;
    }
    const campos = celulas(linha);
    if (/^(nome|item)$/i.test(campos[0])) {
      colunaFerramenta = campos.findIndex((campo) => /^ferramenta$/i.test(campo));
    }
    if (/^(SKILL|MCP)$/i.test(campos[1])) {
      requisitos.push(requisito(campos[0], campos[1].toUpperCase(), campos[2]?.toUpperCase(), campos[colunaFerramenta]));
    }
  }
  const itens = declaracoes.split(/^[ \t]*-[ \t]+\[[ xX]\][ \t]+\*\*([^*]+)\*\*/m);
  for (let i = 1; i < itens.length; i += 2) {
    const campos = itens[i + 1].replace(/[*`]/g, '');
    const tipo = /^[ \t]*-[ \t]*Tipo:[ \t]*(\w+)/im.exec(campos)?.[1]?.toUpperCase() ?? '';
    const origem = /^[ \t]*-[ \t]*Origem:[ \t]*(\w+)/im.exec(campos)?.[1]?.toUpperCase() ?? '';
    const ferramenta = /^[ \t]*-[ \t]*Ferramenta:[ \t]*(\S+)/im.exec(campos)?.[1];
    requisitos.push(requisito(itens[i].trim(), tipo, origem, ferramenta));
  }
  return requisitos;
}

function evidenciasCodex(conteudo: string): string[][] {
  const linhas = secao(conteudo, 8).split(/\r?\n/);
  let naEvidencia = false;
  const evidencias: string[][] = [];
  for (const linha of linhas) {
    if (/^#{3,}[ \t]+/.test(linha)) {
      naEvidencia = /^#{3,}[ \t]+Evid[êe]ncia de Skills e MCPs[ \t]*$/i.test(linha);
    } else if (naEvidencia && /^\s*\|.*\|\s*$/.test(linha)) {
      evidencias.push(celulas(linha));
    }
  }
  return evidencias;
}

export function temEvidenciaCodex(conteudo: string, item: RequisitoCodex): boolean {
  const evidencia = evidenciasCodex(conteudo).reverse().find(([nome, tipo, origem]) =>
    nome === item.nome && tipo === item.tipo && origem === item.origem);
  const [, , , estado, passos] = evidencia ?? [];
  return estado === 'CARREGADO E UTILIZADO' && Boolean(passos && !/^(?:N\/?A|[-–—]+|\[.*\])$/i.test(passos));
}

export function impedimentosCodex(antes: string, depois: string, requisitos: RequisitoCodex[]): string[] {
  const anteriores = new Map<string, number>();
  for (const linha of evidenciasCodex(antes)) {
    const chave = JSON.stringify(linha);
    anteriores.set(chave, (anteriores.get(chave) ?? 0) + 1);
  }
  return evidenciasCodex(depois).flatMap((linha) => {
    const chave = JSON.stringify(linha);
    const ocorrencias = anteriores.get(chave) ?? 0;
    if (ocorrencias > 0) {
      anteriores.set(chave, ocorrencias - 1);
      return [];
    }
    const [nome, tipo, origem, estado, , motivo] = linha;
    if (!motivo ||
        !requisitos.some((item) => item.nome === nome && item.tipo === tipo && item.origem === origem)) {
      return [];
    }
    const situacao = estado.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    const impedido = situacao === 'INDISPONIVEL' ||
      (situacao === 'CARREGADO E NAO UTILIZADO' && /\b(ausente|indisponível|não (foi )?encontrad[ao])\b/i.test(motivo));
    return impedido ? [`${nome}: ${motivo}`] : [];
  });
}

export function lerDependenciasDeSkill(conteudo: string): { nome: string; alternativa?: string }[] {
  const texto = conteudo.replace(/^---\r?\n[\s\S]*?^---[ \t]*\r?$/m, '')
    .replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```[ \t]*$/gm, '');
  return [...texto.matchAll(/^[ \t]*Apply[ \t]+the[ \t]+(?:\*\*|`)([a-z0-9][a-z0-9_-]*)(?:\*\*|`)[ \t]+(principle[ \t]+)?skill[ \t]+first\b/gim)]
    .map(([, nome, principio]) => ({
      nome, alternativa: principio && !nome.startsWith('principle-') ? `principle-${nome}` : undefined,
    }));
}
