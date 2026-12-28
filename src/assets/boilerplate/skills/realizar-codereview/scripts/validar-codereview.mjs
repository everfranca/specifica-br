import { readFileSync } from 'node:fs';

const caminhoArquivo = process.argv[2];

if (!caminhoArquivo) {
  console.error('Uso: node scripts/validar-codereview.mjs <caminho-do-relatorio>');
  process.exit(1);
}

let conteudo;
try {
  conteudo = readFileSync(caminhoArquivo, 'utf-8');
} catch (erro) {
  console.error(`Erro: não foi possível ler o arquivo ${caminhoArquivo}`);
  process.exit(1);
}

const linhas = conteudo.split(/\r?\n/);
const violacoes = [];
validarRastreabilidade(conteudo);

function validarRastreabilidade(conteudo) {
  const linhas = conteudo.split(/\r?\n/);
  const inicio = linhas.findIndex(linha => /^## Rastreabilidade\s*$/.test(linha));
  if (inicio < 0) {
    return;
  }
  const tabela = [];
  for (let i = inicio + 1; i < linhas.length && !/^##? /.test(linhas[i]); i++) {
    if (linhas[i].trim()) {
      tabela.push(linhas[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    }
  }
  const referencia = /^(?:(?:features|core)\/[^/\s]+\/)?[^/\s]+\/[^/\s]+$/;
  const relacoes = ['contribui para', 'implementa', 'verifica', 'depende de', 'altera', 'substitui', 'referencia', 'alias de'];
  if (tabela.length < 3 || !['Item|Título|Revisão|Status|Relação|Destino|Revisão do destino'].includes(tabela[0].join('|')) ||
    tabela[1].length !== 7 || !tabela[1].every(c => /^:?-+:?$/.test(c))) {
    violacoes.push('Tabela de Rastreabilidade incompleta ou inválida');
  }
  for (const campos of tabela.slice(2)) {
    if (campos.length !== 7 || !referencia.test(campos[0]) || campos.slice(1, 4).some(c => !c) ||
      (campos.slice(4).some(Boolean) && (!relacoes.includes(campos[4]) || !referencia.test(campos[5])))) {
      violacoes.push('Rastreabilidade inválida em ' + campos[0]);
    }
  }
}

const PADRAO_CAMINHO_PESSOAL = /(?:^|[\s`(\["'])(?:\/home\/|\/Users\/|[A-Za-z]:[\\\/]Users[\\\/])/;

for (let i = 0; i < linhas.length; i++) {
  const numero = i + 1;
  const linha = linhas[i];

  if (PADRAO_CAMINHO_PESSOAL.test(linha)) {
    violacoes.push(`L${numero}: caminho absoluto pessoal encontrado (remova do artefato caminhos com diretório do usuário, como o do validador da skill)`);
  }

  if (linha.includes('{{')) {
    violacoes.push(`L${numero}: placeholder residual "{{" encontrado`);
  }

  if (linha.includes('}}')) {
    violacoes.push(`L${numero}: placeholder residual "}}" encontrado`);
  }
}

const secoesObrigatorias = [
  '## Metadados',
  '## Resumo',
  '## Findings Críticos (BLOCKER)',
  '## Findings Alta Prioridade',
  '## Demais Findings',
  '## Pontos Positivos',
  '## Veredito',
  '## Formato de Finding (Referência)'
];

for (const secao of secoesObrigatorias) {
  const presente = linhas.some(linha => linha.startsWith(secao));
  if (!presente) {
    violacoes.push(`Seção obrigatória ausente: "${secao}"`);
  }
}

const severidades = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const findings = [];
let findingAtual = null;

for (let i = 0; i < linhas.length; i++) {
  const linha = linhas[i];
  const cabecalho = linha.match(/^###\s*\[(F-\d+)\]/);

  if (cabecalho) {
    findingAtual = { id: cabecalho[1], linha: i + 1, corpo: [] };
    findings.push(findingAtual);
    continue;
  }

  if (findingAtual && /^#{1,3}\s/.test(linha)) {
    findingAtual = null;
    continue;
  }

  if (findingAtual) {
    findingAtual.corpo.push(linha);
  }
}

for (const finding of findings) {
  const temSeveridade = finding.corpo.some(linha =>
    severidades.some(severidade => linha.includes(severidade))
  );

  if (!temSeveridade) {
    violacoes.push(`L${finding.linha}: ${finding.id} sem severidade rotulada (CRITICAL, HIGH, MEDIUM ou LOW)`);
  }

  const temLocalizacao = finding.corpo.some(linha => /`[^`\s]+:\d+[^`]*`/.test(linha));

  if (!temLocalizacao) {
    violacoes.push(`L${finding.linha}: ${finding.id} sem localização precisa no formato arquivo:linha`);
  }
}

const indiceStatus = linhas.findIndex(linha => /^\*\*Status\*\*:/.test(linha));

if (indiceStatus === -1) {
  violacoes.push('Veredito incompleto: linha "**Status**:" não encontrada');
} else {
  const status = linhas[indiceStatus].replace(/^\*\*Status\*\*:\s*/, '').trim().toUpperCase();
  const statusValido = ['APROVADO', 'APROVADO COM RESSALVAS', 'REPROVADO'].some(valido => status.startsWith(valido));

  if (!statusValido) {
    violacoes.push(`L${indiceStatus + 1}: status de veredito inválido "${status}" (use APROVADO, APROVADO COM RESSALVAS ou REPROVADO)`);
  }
}

if (!linhas.some(linha => /^\*\*Justificativa\*\*/.test(linha))) {
  violacoes.push('Veredito incompleto: "**Justificativa**" não encontrada');
}

if (!linhas.some(linha => /\*\*Pré-condições para merge\*\*/.test(linha))) {
  violacoes.push('Veredito incompleto: "**Pré-condições para merge**" não encontradas');
}

if (violacoes.length === 0) {
  console.log('OK: relatório válido. Zero placeholders residuais, seções do template presentes, findings com localização e severidade, veredito completo e zero caminhos pessoais.');
  process.exit(0);
}

console.error('Relatório inválido. Corrija cada violação abaixo e revalide:');
for (const violacao of violacoes) {
  console.error(`- ${violacao}`);
}
process.exit(1);
