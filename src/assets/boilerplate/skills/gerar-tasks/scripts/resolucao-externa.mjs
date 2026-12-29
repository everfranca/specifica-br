const CAMPOS = [
  'Tipo', 'Origem', 'Motivo', 'Passos de Aplicação', 'Pergunta',
  'Versão', 'Decisão', 'Contrato', 'Instrução', 'Verificação'
];

function incompleto(valor) {
  return !valor || /^[-?]+$/.test(valor) || /^(?:n\/a|pendente|a definir|a confirmar|todo|tbd|indisponível|sem resposta)\b|{{|^\[.*\]$|^https?:|^\[.*\]\(.*\)$/i.test(valor);
}

export function formatoAtual(texto) {
  return /^Resolução externa:|^\*\*Template Version:\*\* 0\.4\.0/m.test(texto);
}

export function validarResolucao(texto, exigirFormato = false) {
  const limpo = texto.replace(/<!--[\s\S]*?-->/g, '').replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '');
  if (!exigirFormato && !formatoAtual(texto)) {
    return [];
  }
  const erros = [];
  if (/^Resolução externa: PENDENTE/m.test(limpo)) {
    erros.push('resolução externa pendente: ' + (limpo.match(/- \*Pergunta:\* (.+)/)?.[1] ?? 'identifique a pergunta indispensável'));
  }
  const secoes = limpo.split(/^## 9\. [^\n]*$/m);
  const corpo = (secoes[1] ?? '').split(/^## |^---[ \t]*\r?$/m)[0].trim();
  const [estado, ...linhas] = corpo.split(/\r?\n/);
  if (secoes.length !== 2 || estado !== 'Resolução externa: COMPLETA') {
    erros.push('seção 9 exige Resolução externa: COMPLETA');
  }
  const itens = linhas.map(linha => linha.trim()).filter(Boolean);
  if (itens[0]?.startsWith('Nenhuma skill ou MCP')) {
    const motivo = itens[1]?.match(/^Justificativa: (.+)$/)?.[1]?.trim();
    if (!/^Nenhuma skill ou MCP aplic[aá]vel a esta task\.$/.test(itens[0]) || itens.length !== 2 || incompleto(motivo) || /pendente|sem resposta/i.test(motivo)) {
      erros.push('ausência exige justificativa e nenhuma pendência ou declaração adicional');
    }
    return erros;
  }
  const plano = limpo.split(/^## 3\. .+$/m)[1]?.split(/^## /m)[0] ?? '';
  const passos = new Set([...plano.matchAll(/^- \[[ xX]\] (?:\*\*)?Passo (\d+)\b/gm)].map(m => m[1]));
  let nome = '';
  let campos = new Map();
  function conferir() {
    if (!nome) {
      return;
    }
    for (const campo of CAMPOS) {
      if (incompleto(campos.get(campo))) {
        erros.push(`${nome}: informação pendente em ${campo} (${campos.get('Pergunta') || 'pergunta ausente'})`);
      }
    }
    if (!['SKILL', 'MCP'].includes(campos.get('Tipo')) || !['PROJETO', 'GLOBAL'].includes(campos.get('Origem'))) {
      erros.push(`${nome}: tipo ou origem inválida`);
    }
    for (const passo of (campos.get('Passos de Aplicação') ?? '').split(/,\s*/)) {
      if (!passos.has(/^Passo (\d+)$/.exec(passo)?.[1])) {
        erros.push(`${nome}: passo inválido na seção 3: ${passo}`);
      }
    }
  }
  for (const linha of itens) {
    const titulo = /^- (?:\[[ xX]\] )?\*\*(.+)\*\*$/.exec(linha);
    if (titulo) {
      conferir();
      nome = titulo[1].trim();
      campos = new Map();
      if (incompleto(nome)) {
        erros.push('nome da fonte pendente');
      }
      continue;
    }
    const campo = /^- \*([^:*]+):\*\s*(.*)$/.exec(linha);
    if (!nome || !campo || !CAMPOS.includes(campo[1]) || campos.has(campo[1])) {
      erros.push(`declaração inválida na seção 9: ${linha.split(':')[0]}`);
      continue;
    }
    campos.set(campo[1], campo[2].trim());
  }
  conferir();
  if (!nome) {
    erros.push('seção 9 sem fontes resolvidas ou ausência justificada');
  }
  return erros;
}
