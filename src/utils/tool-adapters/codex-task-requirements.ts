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

export function temEvidenciaCodex(conteudo: string, item: RequisitoCodex): boolean {
  const evidencia = /^#{3,}[ \t]+Evid[êe]ncia de Skills e MCPs[ \t]*\r?$/im.exec(secao(conteudo, 8));
  if (!evidencia) {
    return false;
  }
  const corpo = evidencia.input.slice(evidencia.index + evidencia[0].length).split(/^#{3,}[ \t]+/m, 1)[0];
  return corpo.split(/\r?\n/).filter((linha) => /^\s*\|.*\|\s*$/.test(linha)).some((linha) => {
    const [nome, tipo, origem, estado, passos] = celulas(linha);
    return nome === item.nome && tipo === item.tipo && origem === item.origem &&
      estado === 'CARREGADO E UTILIZADO' && Boolean(passos && !/^(?:N\/?A|[-–—]+|\[.*\])$/i.test(passos));
  });
}
