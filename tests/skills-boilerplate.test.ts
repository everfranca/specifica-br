import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_PROJETO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRETORIO_SKILLS = path.join(RAIZ_PROJETO, 'src', 'assets', 'boilerplate', 'skills');

function extrairFrontmatter(conteudo: string): Record<string, string> {
  const linhas = conteudo.split(/\r?\n/);

  if (linhas[0] !== '---') {
    throw new Error('Arquivo sem bloco de frontmatter');
  }

  const campos: Record<string, string> = {};

  for (const linha of linhas.slice(1)) {
    if (linha === '---') {
      return campos;
    }

    const campo = linha.match(/^([a-zA-Z-]+):\s*(.*)$/);

    if (campo) {
      campos[campo[1]] = campo[2].trim();
    }
  }

  throw new Error('Frontmatter sem fechamento');
}

function executarValidador(script: string, ...alvos: string[]): { codigo: number; saida: string } {
  const resultado = spawnSync(process.execPath, [script, ...alvos], { encoding: 'utf8' });

  return {
    codigo: resultado.status ?? 1,
    saida: `${resultado.stdout}${resultado.stderr}`
  };
}

const PRD_CONFORME = [
  '# PRODUCT REQUIREMENTS DOCUMENT (PRD)',
  '',
  '| Metadata | Details |',
  '| :--- | :--- |',
  '| **Status** | Draft |',
  '| **Data** | 2026-09-10 |',
  '| **Feature** | recibo-digital |',
  '<!-- Status: DRAFT -> IN_PROGRESS -> IN_REVIEW -> APPROVED -->',
  '',
  '---',
  '',
  '## 1. Contexto e Problema',
  '',
  '**O Problema (Estado Atual):**',
  '* Lançamentos manuais geram 10% de erro.',
  '',
  '**Causa Raiz (Hipótese):**',
  '* Digitação manual sem validação.',
  '',
  '**O Objetivo (Estado Futuro):**',
  '* Reduzir erros de lançamento para menos de 1%.',
  '',
  '---',
  '',
  '## 2. Escopo',
  '',
  '### 2.1. O que Faremos (In-Scope)',
  '* [ ] Emissão de recibo digital',
  '',
  '### 2.2. O que NÃO Faremos (Out-of-Scope)',
  '* [ ] Integração com contabilidade',
  '',
  '### 2.3. Dependências de Sistema',
  '',
  '| ID | Dependência | Tipo (Interna/Externa) | Crítico? | Observações |',
  '|:---|:---|:---|:---|:---|',
  '| DEP-001 | Módulo Usuários | Interna | Não | Versão >= 2.0 |',
  '',
  '---',
  '',
  '## 3. Personas e User Stories',
  '',
  '| ID | Persona | Ação (Quero...) | Benefício (Para...) |',
  '|:---|:---|:---|:---|',
  '| US-001 | Contador | Lançar recibo automatizado | Reduzir erros manuais em 80% |',
  '| US-002 | Gerente | Aprovar recibos em lote | Agilizar fechamento mensal |',
  '',
  '---',
  '',
  '## 4. Requisitos Funcionais e Regras de Negócio',
  '',
  '### 4.1. Regras Principais (Happy Path)',
  '* **[RF-001] Lançamento automatizado:**',
  '    * **Comportamento:** Lança recibo a partir do upload.',
  '    * **Critério de Sucesso:** Recibo lançado em até 2s.',
  '    * **Fonte:** [US-001]',
  '    * **Cenário de Teste (Gherkin):**',
  '        - DADO que o upload foi concluído',
  '        - QUANDO o sistema processa o arquivo',
  '        - ENTÃO o recibo é lançado',
  '',
  '* **[RF-002] Aprovação em lote:**',
  '    * **Comportamento:** Aprova os recibos selecionados.',
  '    * **Critério de Sucesso:** Lote aprovado em uma única ação.',
  '    * **Fonte:** [US-002]',
  '',
  '---',
  '',
  '## 5. Fluxos de Exceção e Tratamento de Erros (Unhappy Path)',
  '',
  '| Cenário de Erro | Severidade | Comportamento do Sistema | Mensagem |',
  '| :--- | :--- | :--- | :--- |',
  '| **Upload inválido** | Bloqueante | Bloquear submissão | O arquivo deve ser PDF |',
  '',
  '---',
  '',
  '## 6. Requisitos Não-Funcionais (Qualidade)',
  '',
  '* **[RNF-001] Performance:** Carregamento não deve exceder 2s para 95% das requisições.',
  '',
  '---',
  '',
  '## 7. Itens em Aberto e Dúvidas (TBD)',
  '',
  '| ID | Questão / Dúvida | Quem deve responder? | Impacto | Ação Decisória |',
  '| :--- | :--- | :--- | :--- | :--- |',
  '| **[TBD-001]** | Texto final do e-mail de confirmação | Marketing | Baixo | Definir até Q3 |',
  '',
  '---',
  '',
  '## 8. Critérios de Aceite (Definition of Done)',
  '',
  '1. [ ] Cumprir todos os Requisitos Funcionais listados (seção 4).',
  '2. [ ] Tratar graciosamente todos os Fluxos de Exceção listados (seção 5).',
  ''
].join('\n');

const PRD_COM_VIOLACOES = [
  '# PRODUCT REQUIREMENTS DOCUMENT (PRD)',
  '',
  '| Metadata | Details |',
  '| :--- | :--- |',
  '| **Status** | Draft |',
  '| **Data** | {{DATA_ATUAL}} |',
  '| **Feature** | [nome-da-funcionalidade] |',
  '<!-- Status: DRAFT -> IN_PROGRESS -> IN_REVIEW -> APPROVED -->',
  '<!-- Formato: "Como [persona], quero [ação], para [benefício]". -->',
  '',
  '---',
  '',
  '## 1. Contexto e Problema',
  '',
  '**O Problema (Estado Atual):**',
  '* Lançamentos manuais geram 10% de erro.',
  '',
  '---',
  '',
  '## 2. Escopo',
  '',
  '### 2.1. O que Faremos (In-Scope)',
  '* [ ] Emissão de recibo digital',
  '',
  '---',
  '',
  '## 3. Personas e User Stories',
  '',
  '| ID | Persona | Ação (Quero...) | Benefício (Para...) |',
  '|:---|:---|:---|:---|',
  '| US-001 | Contador | Lançar recibo automatizado | Reduzir erros manuais |',
  '| US-002 | Gerente | Aprovar recibos em lote | Agilizar fechamento |',
  '| US-003 | Auditor | Auditar recibos | Garantir conformidade |',
  '',
  '---',
  '',
  '## 4. Requisitos Funcionais e Regras de Negócio',
  '',
  '* **[RF-001] Lançamento automatizado:**',
  '    * **Comportamento:** Lança recibo a partir do upload.',
  '    * **Critério de Sucesso:** Recibo lançado em até 2s.',
  '    * **Fonte:** [US-001, US-999]',
  '',
  '* **[RF-002] Aprovação em lote:**',
  '    * **Comportamento:** Aprova os recibos selecionados.',
  '    * **Critério de Sucesso:** Lote aprovado em uma única ação.',
  '',
  '---',
  '',
  '## 6. Requisitos Não-Funcionais (Qualidade)',
  '',
  '* **[RNF-001] Performance:** Carregamento não deve exceder 2s.',
  '',
  '---',
  '',
  '## 7. Itens em Aberto e Dúvidas (TBD)',
  '',
  'Sem itens em aberto.',
  '',
  '---',
  '',
  '## 8. Critérios de Aceite (Definition of Done)',
  '',
  '1. [ ] Cumprir todos os Requisitos Funcionais listados (seção 4).',
  ''
].join('\n');

const CODEREVIEW_CONFORME = [
  '# Code Review - recibo-digital',
  '',
  '## Metadados',
  '- **Escopo**: branch feature/recibo-digital',
  '- **Data**: 2026-09-10',
  '- **Contexto**: Projeto TypeScript',
  '- **Especificações**: specs/features/recibo-digital/prd.md',
  '',
  '## Resumo',
  '| Severidade | Quantidade |',
  '|:---|---:|',
  '| CRITICAL | 0 |',
  '| HIGH | 1 |',
  '| MEDIUM | 0 |',
  '| LOW | 0 |',
  '| **Total** | **1** |',
  '',
  '## Findings Críticos (BLOCKER)',
  '',
  '*Nenhum finding crítico encontrado.*',
  '',
  '## Findings Alta Prioridade',
  '',
  '### [F-001] Concatenação de query SQL',
  '`src/db/users.ts:12` | **HIGH** | Segurança',
  '',
  '**Problema**: Concatena input do usuário em consulta SQL, permitindo injeção.',
  '',
  '**Código atual**:',
  '```typescript',
  'const query = `SELECT * FROM users WHERE name LIKE \'${name}\'`;',
  '```',
  '',
  '**Correção recomendada**:',
  '```typescript',
  'const query = \'SELECT * FROM users WHERE name LIKE $1\';',
  'return db.query(query, [name]);',
  '```',
  '*Por que*: Parametrização previne injeção independente do input.',
  '',
  '## Demais Findings',
  '',
  '### Média Prioridade',
  '*Nenhum finding de média prioridade encontrado.*',
  '',
  '### Baixa Prioridade (Sugestões)',
  '*Nenhum finding de baixa prioridade encontrado.*',
  '',
  '## Pontos Positivos',
  '- Cobertura de testes ampla nos handlers.',
  '',
  '## Veredito',
  '',
  '**Status**: APROVADO COM RESSALVAS',
  '',
  '**Justificativa**: ',
  'Zero findings críticos; F-001 requer correção antes do merge. Código bem estruturado e aderente aos padrões do projeto.',
  '',
  '**Pré-condições para merge**:',
  '- [ ] **Obrigatório**: Corrigir F-001 (injeção de SQL) - bloqueador de segurança',
  '',
  '**Recomendações gerais**:',
  'Manter parametrização de queries em todo o acesso a dados.',
  '',
  '---',
  '',
  '## Formato de Finding (Referência)',
  '',
  'Use este formato para cada finding:',
  ''
].join('\n');

const CODEREVIEW_COM_VIOLACOES = [
  '# Code Review - {{FEATURE_NAME}}',
  '',
  '## Metadados',
  '- **Escopo**: branch feature/recibo-digital',
  '- **Data**: 2026-09-10',
  '- **Contexto**: Projeto TypeScript',
  '- **Especificações**: specs/features/recibo-digital/prd.md',
  '',
  '## Resumo',
  '| Severidade | Quantidade |',
  '|:---|---:|',
  '| CRITICAL | 0 |',
  '| HIGH | 1 |',
  '| MEDIUM | 0 |',
  '| LOW | 0 |',
  '| **Total** | **1** |',
  '',
  '## Findings Críticos (BLOCKER)',
  '',
  '*Nenhum finding crítico encontrado.*',
  '',
  '## Findings Alta Prioridade',
  '',
  '### [F-002] Tratamento de erro ausente',
  '',
  '**Problema**: Falha silenciosa quando o serviço externo retorna erro.',
  '',
  '## Demais Findings',
  '',
  '### Média Prioridade',
  '*Nenhum finding de média prioridade encontrado.*',
  '',
  '### Baixa Prioridade (Sugestões)',
  '*Nenhum finding de baixa prioridade encontrado.*',
  '',
  '## Veredito',
  '',
  '**Status**: {{VEREDICTO_STATUS}}',
  '',
  '**Recomendações gerais**:',
  'Melhorar tratamento de erros.',
  '',
  '---',
  '',
  '## Formato de Finding (Referência)',
  '',
  'Use este formato para cada finding:',
  ''
].join('\n');

test('toda skill do boilerplate tem frontmatter com name igual ao diretorio e description nao vazia', () => {
  const skills = readdirSync(DIRETORIO_SKILLS, { withFileTypes: true })
    .filter(entrada => entrada.isDirectory());

  assert.ok(skills.length > 0, 'nenhuma skill encontrada no boilerplate');

  for (const skill of skills) {
    const conteudo = readFileSync(path.join(DIRETORIO_SKILLS, skill.name, 'SKILL.md'), 'utf-8');
    const frontmatter = extrairFrontmatter(conteudo);

    assert.match(skill.name, /^[a-z0-9-]+$/, `diretorio ${skill.name} fora do padrao minusculas/hifens`);
    assert.equal(frontmatter.name, skill.name, `skill ${skill.name}: name do frontmatter difere do diretorio`);
    assert.ok(
      frontmatter.description && frontmatter.description.length > 0,
      `skill ${skill.name}: description vazia`
    );
  }
});

test('skill executar-task tem frontmatter com name, description e metadata.version, corpo nao vazio e menos de 500 linhas', () => {
  const diretorio = path.join(DIRETORIO_SKILLS, 'executar-task');
  const conteudo = readFileSync(path.join(diretorio, 'SKILL.md'), 'utf-8');
  const frontmatter = extrairFrontmatter(conteudo);

  assert.equal(path.basename(diretorio), 'executar-task', 'nome do diretorio fora do esperado');
  assert.equal(frontmatter.name, 'executar-task', 'name do frontmatter difere do nome do diretorio');
  assert.ok(
    frontmatter.description && frontmatter.description.length > 0,
    'skill executar-task: description vazia'
  );
  assert.ok(
    frontmatter.description.includes('Use esta skill SEMPRE'),
    'skill executar-task: description sem gatilhos de uso'
  );
  assert.match(
    conteudo,
    /^metadata:\n {2}version: 1\.3\.0$/m,
    'skill executar-task: metadata.version ausente ou diferente de 1.3.0'
  );

  const corpo = conteudo.replace(/^---\n[\s\S]*?\n---\n/, '');
  assert.ok(corpo.trim().length > 0, 'skill executar-task: corpo vazio apos remocao do frontmatter');
  assert.ok(corpo.length > 1000, 'skill executar-task: corpo perdeu o conteudo integral da conversao');

  const totalLinhas = conteudo.split(/\r?\n/).length;
  assert.ok(totalLinhas < 500, `skill executar-task: SKILL.md com ${totalLinhas} linhas (limite 500)`);
});

test('skill executar-task preserva os cinco marcadores do corpo literalmente', () => {
  const conteudo = readFileSync(path.join(DIRETORIO_SKILLS, 'executar-task', 'SKILL.md'), 'utf-8');
  const marcadores = [
    '{{content_of_task_XX_md}}',
    '{{user_input_context}}',
    '{{[Link PRD]}}',
    '{{[Link TECHSPEC]}}',
    '{{content_of_agents_md}}'
  ];
  for (const marcador of marcadores) {
    assert.ok(conteudo.includes(marcador), `skill executar-task: marcador ${marcador} ausente no corpo`);
  }
});

test('as cinco skills distribuem recursos CORE idênticos e usam o diretório instalado', () => {
  for (const recurso of ['references/consistencia-core.md', 'scripts/consistencia-core.mjs']) {
    const esperado = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-prd', recurso));
    for (const skill of ['gerar-prd', 'gerar-techspec', 'planejar-tasks', 'gerar-tasks', 'executar-task']) {
      const diretorio = path.join(DIRETORIO_SKILLS, skill);
      assert.deepEqual(readFileSync(path.join(diretorio, recurso)), esperado);
      assert.ok(readFileSync(path.join(diretorio, 'SKILL.md'), 'utf8').includes('{{SKILL_DIR}}/' + recurso));
    }
  }
});

test('skill executar-task cobre a essencia do comando convertido', () => {
  const conteudo = readFileSync(path.join(DIRETORIO_SKILLS, 'executar-task', 'SKILL.md'), 'utf-8');
  const corpo = conteudo.replace(/^---\n[\s\S]*?\n---\n/, '');

  // (1) Contrato de Execucao declarado antes da implementacao, com aborto
  assert.ok(corpo.includes('CONTRATO DE EXECUÇÃO (OBRIGATÓRIO)'), 'contrato de execucao ausente');
  assert.ok(corpo.includes('ABORTE'), 'aborto diante de criterio inatendivel ausente');
  assert.ok(
    corpo.indexOf('CONTRATO DE EXECUÇÃO') < corpo.indexOf('# PASSO 3: IMPLEMENTAÇÃO'),
    'contrato de execucao deveria preceder a implementacao'
  );
  // (2) Certificacao de Conclusao com compilacao, arquivos, codigo completo e suite
  assert.ok(corpo.includes('CERTIFICACAO DE CONCLUSAO'), 'certificacao de conclusao ausente');
  assert.ok(corpo.includes('a aplicacao compila sem erros'), 'criterio de compilacao ausente');
  assert.ok(corpo.includes('completa passa (PASSO 4.1)'), 'criterio de suite completa ausente');
  // (3) Leitura dirigida das fontes, jamais importacao integral
  assert.ok(corpo.includes('LEITURA DIRIGIDA'), 'leitura dirigida ausente');
  assert.ok(corpo.includes('PROIBIDO importar o arquivo inteiro'), 'proibicao de importacao integral ausente');
  assert.ok(corpo.includes('PASSO 1.1: DECISÕES INCORPORADAS À TASK'));
  assert.ok(corpo.includes('sem carregar skills externas, consultar MCPs'));
  assert.ok(corpo.indexOf('PASSO 1.1: DECISÕES') < corpo.indexOf('PASSO 2.1: CONTRATO DE EXECUÇÃO'));
  // (5) Evidencias obrigatorias antes da conclusao, com atualizacao pontual
  assert.ok(corpo.includes('Evidencia de Skills e MCPs'), 'evidencia de skills e MCPs ausente');
  assert.ok(corpo.includes('Evidencia de Contexto de Execucao'), 'evidencia de contexto de execucao ausente');
  assert.ok(corpo.includes('EDICAO PONTUAL'), 'atualizacao pontual da task ausente');
  // bloco critical permanece no rodape
  assert.ok(corpo.trimEnd().endsWith('</critical>'), 'bloco critical deveria encerrar o corpo');
});

test('validador do gerar-prd aprova PRD conforme', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-prd-ok-'));

  try {
    const alvo = path.join(diretorio, 'prd.md');
    writeFileSync(alvo, PRD_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-prd', 'scripts', 'validar-prd.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-prd rejeita PRD com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-prd-erro-'));

  try {
    const alvo = path.join(diretorio, 'prd.md');
    writeFileSync(alvo, PRD_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-prd', 'scripts', 'validar-prd.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 1, 'PRD com violacoes deveria ser rejeitado');

    const esperados = [
      '{{',
      '[nome-da-funcionalidade]',
      '## 5.',
      'comentário de autoria',
      'US-003',
      'US-999',
      'RF-002'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do realizar-codereview aprova relatorio conforme', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-review-ok-'));

  try {
    const alvo = path.join(diretorio, 'code-review.md');
    writeFileSync(alvo, CODEREVIEW_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'realizar-codereview', 'scripts', 'validar-codereview.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do realizar-codereview rejeita relatorio com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-review-erro-'));

  try {
    const alvo = path.join(diretorio, 'code-review.md');
    writeFileSync(alvo, CODEREVIEW_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'realizar-codereview', 'scripts', 'validar-codereview.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 1, 'relatorio com violacoes deveria ser rejeitado');

    const esperados = [
      '{{',
      'Pontos Positivos',
      'F-002',
      'status de veredito inválido',
      'Justificativa',
      'Pré-condições'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

const TECHSPEC_CONFORME = [
  '# Technical Specification: recibo-digital',
  '',
  '| Metadata | Details |',
  '| :--- | :--- |',
  '| **Status** | Draft |',
  '| **Data** | 2026-09-10 |',
  '| **Referência PRD** | [Link PRD](./prd.md) |',
  '<!-- Status: DRAFT -> IN_PROGRESS -> APPROVED -->',
  '',
  '---',
  '',
  '## 1. Introdução e contexto',
  'Contexto da feature de recibo digital.',
  '',
  '## 2. High-Level Architecture [Obrigatório]',
  'Componente único de aplicação.',
  '',
  '## 3. Design e Persistência de Dados [Se aplicável]',
  'Tabela recibos.',
  '',
  '## 4. Contratos de Integracao (Boundaries) [Obrigatorio]',
  '',
  '### Tabela Resumo de Contratos',
  '',
  '| ID | Fronteira | Contrato | Protocolo | Origem | Secao Detalhe |',
  '|:---|:---|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | HTTP | PROPOSTO | 4.1 |',
  '| CT-002 | Backend-Database | INSERT recibos | SQL | DESCOBERTO (schema.sql:12) | 4.2 |',
  '| ENV-001 | Application-Environment | RECIBO_API_KEY | env | SOLICITADO | 4.8 |',
  '',
  '### 4.1 Contrato Client-Backend [Se aplicavel]',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **ID** | CT-001 |',
  '| **Como Obtido** | PROPOSTO |',
  '',
  '### 4.2 Contrato Backend-Database',
  'CT-002 insere o recibo.',
  '',
  '### 4.8 Contrato Application-Environment [Obrigatorio]',
  'Variável RECIBO_API_KEY obrigatória.',
  '',
  '## 5. Lógica de negócio e algoritmos principais [Obrigatório]',
  'Fluxo principal passo a passo.',
  '',
  '## 6. Observability & Operational Readiness [Se aplicável]',
  'Logging com correlationId.',
  '',
  '## 7. Segurança & Compliance [Se aplicável]',
  'Inputs sanitizados.',
  '',
  '## 8. Plano de Implementação [Obrigatório]',
  'Passo 1 e Passo 2 independentes.',
  '',
  '## 9. Skills e MCPs Utilizados [Obrigatorio]',
  '',
  '| Nome | Tipo | Origem | Situacao | Secoes/Decisoes Embasadas |',
  '|:---|:---|:---|:---|:---|',
  '| context7 | MCP | GLOBAL | UTILIZADO | Secao 4: contratos de terceiros |'
].join('\n');

const TECHSPEC_COM_VIOLACOES = [
  '# Technical Specification: {{FEATURE_NAME}}',
  '',
  '| Metadata | Details |',
  '| :--- | :--- |',
  '| **Status** | Draft |',
  '| **Data** | {{DATA_ATUAL}} |',
  '<!-- Status: DRAFT -> IN_PROGRESS -> APPROVED -->',
  '<!-- Formato: instruções de autoria que não devem permanecer no artefato. -->',
  '',
  '## 1. Introdução e contexto',
  'Contexto.',
  '',
  '## 2. High-Level Architecture [Obrigatório]',
  'Componente.',
  '',
  '## 3. Design e Persistência de Dados [Se aplicável]',
  'Tabela.',
  '',
  '## 4. Contratos de Integracao (Boundaries) [Obrigatorio]',
  '',
  '### Tabela Resumo de Contratos',
  '',
  '| ID | Fronteira | Contrato | Protocolo | Origem | Secao Detalhe |',
  '|:---|:---|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | HTTP | {{ORIGEM}} | 4.1 |',
  '',
  '### 4.1 Contrato Client-Backend [Se aplicavel]',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Como Obtido** | [DESCOBERTO / SOLICITADO / PROPOSTO] |',
  '',
  '## 5. Lógica de negócio e algoritmos principais [Obrigatório]',
  'Fluxo.',
  '',
  '## 6. Observability & Operational Readiness [Se aplicável]',
  'Logs.',
  '',
  '## 7. Segurança & Compliance [Se aplicável]',
  'Segurança.',
  '',
  '## 8. Plano de Implementação [Obrigatório]',
  'Passos.'
].join('\n');

const TECHSPEC_PARA_TASKS = [
  '# Technical Specification: recibo-digital',
  '',
  '## 4. Contratos de Integracao (Boundaries) [Obrigatorio]',
  '',
  '### Tabela Resumo de Contratos',
  '',
  '| ID | Fronteira | Contrato | Protocolo | Origem | Secao Detalhe |',
  '|:---|:---|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | HTTP | PROPOSTO | 4.1 |',
  '| CT-002 | Backend-Database | INSERT recibos | SQL | DESCOBERTO (schema.sql:12) | 4.2 |',
  '| ENV-001 | Application-Environment | RECIBO_API_KEY | env | SOLICITADO | 4.8 |',
  '',
  '### 4.1 Contrato Client-Backend',
  'CT-001 emite recibos',
  '### 4.2 Contrato Backend-Database',
  'CT-002 persiste recibos',
  '### 4.8 Configuração',
  '| ENV-001 | RECIBO_API_KEY | string |',
  '## 7. Segurança & Compliance [Se aplicável]',
  'Requisito SEC-001 exige sanitização de entrada.'
].join('\n');

const TECHSPEC_PARA_TASKS_VIOLACAO = [
  '# Technical Specification: recibo-digital',
  '',
  '## 4. Contratos de Integracao (Boundaries) [Obrigatorio]',
  '',
  '### Tabela Resumo de Contratos',
  '',
  '| ID | Fronteira | Contrato | Protocolo | Origem | Secao Detalhe |',
  '|:---|:---|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | HTTP | PROPOSTO | 4.1 |',
  '| CT-002 | Backend-Database | INSERT recibos | SQL | DESCOBERTO (schema.sql:12) | 4.2 |',
  '| CT-003 | Backend-External | Stripe Payment Intent | HTTP | SOLICITADO | 4.5 |',
  '',
  '## 7. Segurança & Compliance [Se aplicável]',
  'Requisito SEC-001 exige sanitização de entrada.'
].join('\n');

const TASKS_MD_CONFORME = [
  '# Lista de tarefas da funcionalidade recibo-digital',
  '',
  '## Contratos (Resumo da Techspec Seção 4)',
  '',
  '| ID | Fronteira | Contrato | Seção Techspec |',
  '|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | 4.1 |',
  '| CT-002 | Backend-Database | INSERT recibos | 4.2 |',
  '| ENV-001 | Application-Environment | RECIBO_API_KEY | 4.8 |',
  '',
  '## Tarefas',
  '- [ ] task-1.md - Implementar endpoint de recibos (CT-001)',
  '- [ ] task-2.md - Criar migration de recibos (CT-002, ENV-001)'
].join('\n');

const TASKS_MD_COM_VIOLACOES = [
  '# Lista de tarefas da funcionalidade recibo-digital',
  '',
  '## Contratos (Resumo da Techspec Seção 4)',
  '',
  '| ID | Fronteira | Contrato | Seção Techspec |',
  '|:---|:---|:---|:---|',
  '| CT-001 | Client-Backend | POST /api/v1/recibos | 4.1 |',
  '| CT-002 | Backend-Database | INSERT recibos | 4.2 |',
  '',
  '## Tarefas',
  '- [ ] task-1.md - Implementar endpoint e migration (CT-001, CT-002)',
  '- [ ] task-3.md - Sincronizar documentos CORE'
].join('\n');

function montarTaskConforme(id: string, titulo: string, corpoContratos: string[], secaoNove: string[]): string {
  return [
    `# Task: ${id} - ${titulo}`,
    '',
    '| Metadata | Details |',
    '| :--- | :--- |',
    '| **Status** | TODO |',
    '| **Data** | 2026-09-10 |',
    '<!-- Status: TODO -> IN_PROGRESS -> DONE -->',
    '',
    '## 1. Contexto e Objetivo',
    `${titulo}.`,
    '',
    '## 2. Requisitos da Tarefa',
    '### 2.1 Funcionais (Comportamento)',
    '- [ ] (RF-001) Emitir recibo digital',
    '',
    '### 2.3 Contratos (Boundaries)',
    ...corpoContratos,
    '',
    '## 3. Plano de Execução (Sub-tarefas)',
    '- [ ] **Passo 1: Estruturas de Dados e Contratos**',
    '    - *Arquivos Alvo:* `src/porta.ts`',
    '- [ ] **Passo 2: Implementação da Lógica de Negócio**',
    '    - *Arquivos Alvo:* `src/porta.ts`',
    '',
    '## 4. Detalhes de Implementacao & Contratos',
    '',
    'Schemas conforme techspec.md seção 4.',
    '',
    '### Execução sem interação',
    '- Regras locais ausentes: projeto sem guia local.',
    '- Sem interfaces entre tasks: alteração isolada.',
    '',
    '## 5. Contexto de Arquivos (File Context)',
    '### 5.1 Arquivos de Leitura',
    '- `./specs/features/recibo-digital/prd.md`',
    '',
    '### 5.2 Arquivos Permitidos para Escrita',
    '- `src/porta.ts`',
    '',
    '## 6. Criterios de Aceite (Definition of Done)',
    '- [ ] O código compila sem erros.',
    '',
    '## 7. Arquivos Relevantes (Obrigatório)',
    'Nenhum adicional.',
    '',
    '## 8. Notas de Execução (Scratchpad)',
    'Atende SEC-001 com sanitização de entrada.',
    '',
    '## 9. Skills e MCPs',
    ...secaoNove
  ].join('\n');
}

const TASK_1_CONFORME = montarTaskConforme(
  '1',
  'Implementar endpoint de recibos',
  ['#### Contratos de Saída', '- [ ] (CT-001) POST /api/v1/recibos - Seção 4.1 do techspec.md - origem: PROPOSTO'],
  [
    'Resolução externa: COMPLETA',
    '- **context7**',
    '    - *Tipo:* MCP',
    '    - *Origem:* GLOBAL',
    '    - *Motivo:* Passo 2 valida o schema do CT-001',
    '    - *Passos de Aplicação:* Passo 2',
    '    - *Pergunta:* Qual resposta para recibo inválido?',
    '    - *Versão:* API v1',
    '    - *Decisão:* Rejeitar valor negativo antes de gravar.',
    '    - *Contrato:* POST /api/v1/recibos com valor negativo retorna 400.',
    '    - *Instrução:* Validar valor antes de chamar o repositório.',
    '    - *Verificação:* npm test deve confirmar HTTP 400 e zero gravações.'
  ]
);

const TASK_2_CONFORME = montarTaskConforme(
  '2',
  'Criar migration de recibos',
  [
    '#### Contratos de Saída',
    '- [ ] (CT-002) INSERT recibos - Seção 4.2 do techspec.md - origem: DESCOBERTO',
    '#### Contratos de Configuração',
    '- [ ] (ENV-001) RECIBO_API_KEY - Seção 4.8 do techspec.md - origem: SOLICITADO - direção: saída - obrigatória: sim'
  ],
  [
    'Resolução externa: COMPLETA',
    'Nenhuma skill ou MCP aplicavel a esta task.',
    'Justificativa: task de migration sem itens pertinentes no inventario.'
  ]
);

const TASK_1_COM_VIOLACOES = [
  '# Task: 1 - Implementar endpoint e migration',
  '',
  '| Metadata | Details |',
  '| :--- | :--- |',
  '| **Status** | TODO |',
  '| **Data** | {{DATA_ATUAL}} |',
  '<!-- Status: TODO -> IN_PROGRESS -> DONE -->',
  '<!-- Comentário de autoria que não deve permanecer. -->',
  '',
  '## 1. Contexto e Objetivo',
  'Task mista proposital para o teste.',
  '',
  '## 2. Requisitos da Tarefa',
  '### 2.3 Contratos (Boundaries)',
  '- [ ] (CT-001) POST /api/v1/recibos - Seção 4.1 do techspec.md',
  '- [ ] (CT-002) INSERT recibos - Seção 4.2 do techspec.md',
  '',
  '## 3. Plano de Execução (Sub-tarefas)',
  '- [ ] **Passo 1: Estruturas de Dados e Contratos**',
  '',
  '## 4. Detalhes de Implementacao & Contratos',
  'Schemas.',
  '',
  '## 5. Contexto de Arquivos (File Context)',
  '### 5.1 Arquivos de Leitura',
  '- `./specs/features/recibo-digital/prd.md`',
  '',
  '## 6. Criterios de Aceite (Definition of Done)',
  '- [ ] Compila sem erros.',
  '',
  '## 7. Arquivos Relevantes (Obrigatório)',
  'Nenhum.',
  '',
  '## 8. Notas de Execução (Scratchpad)',
  'Notas.',
  '',
  '## 9. Skills e MCPs',
  '- **context7**',
  '    - *Tipo:* MCP'
].join('\n');

const PRODUCT_VISION_CONFORME = [
  '# PRODUCT VISION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | APPROVED |',
  '| **Data** | 2026-09-10 |',
  '| **Projeto** | Agenda de Clínicas |',
  '<!-- Status: DRAFT to IN_PROGRESS to APPROVED -->',
  '',
  '## 1. Declaração do Problema',
  '**Problema Central:**',
  '* Clínicas perdem 10% dos agendamentos por conflito de agenda.',
  '',
  '## 2. Personas e Público-Alvo',
  '| Persona | Descrição | Principais Necessidades | Dores Atuais |',
  '|:---|:---|:---|:---|',
  '| **Recepcionista** | Opera a agenda diária | Agendar sem conflito | Ligações manuais |',
  '',
  '## 3. Proposta de Valor',
  '**Promessa Central:**',
  '* Agendamento sem conflito de agenda.',
  '',
  '## 4. Métricas de Sucesso',
  '| Métrica | Como Medir | Meta Inicial | Meta Futura |',
  '|:---|:---|:---|:---|',
  '| **Retenção** | % de retornos em 30 dias | 40% | 60% |',
  '',
  '## 5. Fronteiras do Produto (Scope)',
  '### 5.1. Escopo Includente (IN-SCOPE)',
  '* [ ] **Agendamento:** gestão completa da agenda da clínica',
  '',
  '## 6. Jornada do Usuário',
  '### 6.1. Primeiro Contato',
  '* Indicação de outras clínicas.',
  '',
  '## 7. Riscos e Suposições',
  '| Suposição | Plano de Validação | Risco se Falso |',
  '|:---|:---|:---|',
  '| Clínicas adotam autoatendimento | Entrevistas | Baixa adoção |',
  '',
  '## 8. Visão de Futuro',
  '**Evolução Planejada:**',
  '* **Curto Prazo (6 meses):** validar a proposta de valor.',
  '',
  '## 9. Stakeholders',
  '| Stakeholder | Interesse | Poder de Influência | Estratégia de Engajamento |',
  '|:---|:---|:---:|:---|'
].join('\n');

const ARCHITECTURE_CONFORME = [
  '# ARCHITECTURE DEFINITION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | APPROVED |',
  '| **Data** | 2026-09-10 |',
  '| **Nível de Profundidade** | HIGH_LEVEL |',
  '<!-- Status: DRAFT to IN_PROGRESS to APPROVED -->',
  '',
  '## 1. Paradigma Arquitetural',
  '**Padrão Arquitetural Principal:**',
  '* Clean Architecture em monolito modular.',
  '',
  '## 2. Stack Tecnológico',
  '### 2.1. Backend',
  '| Categoria | Tecnologia | Versão Específica | Justificativa |',
  '|:---|:---|:---|:---|',
  '| **Linguagem** | C# | C# 12 | Produtividade do time |',
  '',
  '### 2.3. Banco de Dados',
  '| Categoria | Tecnologia | Versão Específica | Justificativa |',
  '|:---|:---|:---|:---|',
  '| **Tipo** | PostgreSQL | 15.x | Dados relacionais |',
  '',
  '## 3. Padrões de Design e Convenções',
  '### 3.1. Convenções de Nomenclatura',
  '| Tipo | Convenção | Exemplo |',
  '|:---|:---|:---|',
  '| **Classes** | PascalCase | UserRepository |'
].join('\n');

const PRODUCT_VISION_COM_VIOLACOES = [
  '# PRODUCT VISION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | DRAFT |',
  '| **Data** | {{DATA_ATUAL}} |',
  '<!-- Status: DRAFT to IN_PROGRESS to APPROVED -->',
  '<!-- Instruções de preenchimento que não devem permanecer. -->',
  '',
  '## 1. Declaração do Problema',
  '* Clínicas perdem agendamentos por conflito de agenda.',
  '',
  '## 2. Personas e Público-Alvo',
  '| Persona | Descrição |',
  '|:---|:---|',
  '| **Recepcionista** | Opera a agenda |',
  '',
  '## 3. Proposta de Valor',
  '* Interface construída em React para agilizar o agendamento.',
  '',
  '## 4. Métricas de Sucesso',
  '| Métrica | Como Medir | Meta |',
  '|:---|:---|:---|',
  '| **Retenção** | % retornos | 40% |',
  '',
  '## 5. Fronteiras do Produto (Scope)',
  '* [ ] **Agendamento:** gestão da agenda',
  '',
  '## 6. Jornada do Usuário',
  '* Indicação de outras clínicas.',
  '',
  '## 7. Riscos e Suposições',
  '| Suposição | Plano | Risco |',
  '|:---|:---|:---|',
  '| Adoção do autoatendimento | Entrevistas | Baixa adoção |',
  '',
  '## 8. Visão de Futuro',
  '* **Curto Prazo:** validar a proposta.'
].join('\n');

const ARCHITECTURE_COM_VIOLACOES = [
  '# ARCHITECTURE DEFINITION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | DRAFT |',
  '| **Data** | 2026-09-10 |',
  '| **Nível de Profundidade** | COMPREHENSIVE |',
  '',
  '## 1. Paradigma Arquitetural',
  '* Clean Architecture.',
  '',
  '## 2. Stack Tecnológico',
  '### 2.1. Backend',
  '| Categoria | Tecnologia | Versão |',
  '|:---|:---|:---|',
  '| **Linguagem** | C# | C# 12 |',
  '',
  '## 3. Padrões de Design e Convenções',
  '* Persona de operação não é tema deste documento, mas citada aqui para o teste de contaminação.'
].join('\n');

const ARCHITECTURE_CONTEXTO_CONFORME = [
  '# ARCHITECTURE DEFINITION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | APPROVED |',
  '| **Data** | 2026-09-10 |',
  '| **Nível de Profundidade** | COMPREHENSIVE |',
  '<!-- Status: DRAFT to IN_PROGRESS to APPROVED -->',
  '',
  '## 1. Paradigma Arquitetural',
  '* Clean Architecture com violações locais documentadas como debt técnico.',
  '',
  '## 2. Stack Tecnológico',
  '| Tecnologia | Confiança | Justificativa |',
  '|:---|:---:|:---|',
  '| **.NET 8** | 100% | .csproj com TargetFramework net8.0 |',
  '| **PostgreSQL 15** | 75% | connection string sem versão explícita |',
  '',
  '## 12. Integrações Externas',
  '| Serviço | Tipo | Versão |',
  '|:---|:---|:---|',
  '| **Stripe** | Payment | v14.2 |',
  '',
  '## 13. Maturidade de Testes',
  '| Framework | Jest v29.7 |',
  '|:---|:---|',
  '| **Nível** | INTERMEDIÁRIO |',
  '',
  '## 14. Domínio Inferido (DDD)',
  '| Contexto | Confiança |',
  '|:---|:---:|',
  '| **Users** | 85% |'
].join('\n');

const PRODUCT_VISION_CONTEXTO_CONFORME = [
  '# PRODUCT VISION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | DRAFT |',
  '| **Data** | 2026-09-10 |',
  '| **Projeto** | Plataforma de Pedidos |',
  '<!-- Status: DRAFT to IN_PROGRESS to APPROVED -->',
  '',
  '## 1. Declaração do Problema',
  '* Pedidos telefônicos geram erro de anotação.',
  '',
  '## 2. Personas e Público-Alvo',
  '| Persona | Descrição |',
  '|:---|:---|',
  '| **Consumidor** | Faz pedidos pelo canal digital |',
  '',
  '## 3. Proposta de Valor',
  '* Pedido sem erro de anotação.',
  '',
  '## 4. Métricas de Sucesso',
  '| Métrica | Como Medir | Meta |',
  '|:---|:---|:---|',
  '| **Retenção** | % de recompra | 40% |',
  '',
  '## 5. Fronteiras do Produto (Scope)',
  '* [ ] **Pedidos:** ciclo completo do pedido',
  '',
  '## 6. Jornada do Usuário',
  '* Descoberta por busca orgânica.',
  '',
  '## 7. Riscos e Suposições',
  '| Suposição | Plano | Risco |',
  '|:---|:---|:---|',
  '| Adoção do canal digital | Dados de venda | Baixa conversão |',
  '',
  '## 8. Visão de Futuro',
  '* **Curto Prazo:** validar o canal digital.',
  '',
  '## 9. Stakeholders',
  '| Stakeholder | Interesse |',
  '|:---|:---|',
  '| **Operação** | Redução de retrabalho |',
  '',
  '## 10. Inferências do Código Legado',
  '| Inferência de Negócio | Fonte Técnica | Confiança |',
  '|:---|:---|:---:|',
  '| **Pagamentos assíncronos** | Stripe webhooks, background jobs | 95% |',
  '| **Sistema em escala** | Rate limiting (Redis), load balancer | 78% |'
].join('\n');

const ARCHITECTURE_CONTEXTO_COM_VIOLACOES = [
  '# ARCHITECTURE DEFINITION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | DRAFT |',
  '| **Data** | 2026-09-10 |',
  '',
  '## 1. Paradigma Arquitetural',
  '* Clean Architecture [REVISAR] com violações detectadas.',
  '',
  '## 2. Stack Tecnológico',
  '* Stack detectada com níveis de confiança.',
  '',
  '## 12. Integrações Externas',
  '| Serviço | Tipo |',
  '|:---|:---|',
  '| **Stripe** | Payment |',
  '',
  '## 13. Maturidade de Testes',
  '* Nível INTERMEDIÁRIO. A persona de operação não é tema aqui, citada para o teste.'
].join('\n');

const PRODUCT_VISION_CONTEXTO_COM_VIOLACOES = [
  '# PRODUCT VISION',
  '',
  '| Metadata | Details |',
  '|:---|:---|',
  '| **Status** | DRAFT |',
  '| **Data** | {{DATA_ATUAL}} |',
  '| **Projeto** | Plataforma de Pedidos |',
  '',
  '## 1. Declaração do Problema',
  '* Pedidos armazenados em PostgreSQL geram lentidão na anotação.',
  '',
  '## 2. Personas e Público-Alvo',
  '| Persona | Descrição |',
  '|:---|:---|',
  '| **Consumidor** | Faz pedidos |',
  '',
  '## 3. Proposta de Valor',
  '* Pedido sem erro.',
  '',
  '## 4. Métricas de Sucesso',
  '| Métrica | Meta |',
  '|:---|:---|',
  '| **Retenção** | 40% |',
  '',
  '## 5. Fronteiras do Produto (Scope)',
  '* [ ] **Pedidos:** ciclo completo',
  '',
  '## 6. Jornada do Usuário',
  '* Busca orgânica.',
  '',
  '## 7. Riscos e Suposições',
  '| Suposição | Risco |',
  '|:---|:---|',
  '| Adoção digital | Baixa conversão |',
  '',
  '## 8. Visão de Futuro',
  '* Validar o canal.',
  '',
  '## 9. Stakeholders',
  '| Stakeholder | Interesse |',
  '|:---|:---|',
  '| **Operação** | Menos retrabalho |'
].join('\n');

test('gerar-techspec aguarda aprovação explícita após resumir a versão validada', () => {
  const conteudo = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'SKILL.md'), 'utf-8');
  const regras = conteudo.slice(conteudo.indexOf('## 5. Regras'), conteudo.indexOf('## 6. Orçamento'));

  assert.match(regras, /até 5 tópicos e 120 palavras/);
  assert.match(regras, /Você aprova esta versão da TechSpec\?.*encerre o turno em `IN_PROGRESS`/);
  assert.match(regras, /Somente após aprovação explícita do usuário para a versão apresentada, marque `APPROVED`/);
  assert.doesNotMatch(conteudo, /status no mesmo turno/i);
});

test('bloco de descoberta (BLOCO-DESC CT-006) identico byte a byte entre gerar-techspec e gerar-tasks', () => {
  const caminhoTechspec = path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'references', 'descoberta-skills-mcps.md');
  const caminhoTasks = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'references', 'descoberta-skills-mcps.md');
  const conteudoTechspec = readFileSync(caminhoTechspec);
  const conteudoTasks = readFileSync(caminhoTasks);

  assert.ok(conteudoTechspec.equals(conteudoTasks), 'references/descoberta-skills-mcps.md difere entre gerar-techspec e gerar-tasks');

  const texto = conteudoTechspec.toString('utf-8');
  assert.ok(texto.includes('<!-- INICIO BLOCO-DESC (CT-006)'), 'marcador de inicio do BLOCO-DESC ausente');
  assert.ok(texto.includes('<!-- FIM BLOCO-DESC (CT-006) -->'), 'marcador de fim do BLOCO-DESC ausente');
});

test('templates compartilhados identicos entre gerar-visao e gerar-contexto e sincronizados com o boilerplate', () => {
  const pares = ['product_vision-template.md', 'architecture-template.md'];
  const diretorioTemplates = path.join(RAIZ_PROJETO, 'src', 'assets', 'boilerplate', 'templates');

  for (const nome of pares) {
    const visao = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-visao', 'assets', nome));
    const contexto = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-contexto', 'assets', nome));
    const canonicos = readFileSync(path.join(diretorioTemplates, nome));

    assert.ok(visao.equals(contexto), `assets/${nome} difere entre gerar-visao e gerar-contexto`);
    assert.ok(visao.equals(canonicos), `assets/${nome} da skill difere do template canonico do boilerplate`);
  }

  const techspecAsset = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'assets', 'techspec-template.md'));
  const techspecCanonico = readFileSync(path.join(diretorioTemplates, 'techspec-template.md'));
  assert.ok(techspecAsset.equals(techspecCanonico), 'assets/techspec-template.md difere do template canonico');

  for (const nome of ['task-template.md', 'tasks-template.md']) {
    const asset = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'assets', nome));
    const canonico = readFileSync(path.join(diretorioTemplates, nome));
    assert.ok(asset.equals(canonico), `assets/${nome} difere do template canonico`);
  }
});

test('SKILL.md das skills convertidas tem menos de 500 linhas e padrao critical no topo e rodape', () => {
  const skillsConvertidas = ['gerar-techspec', 'gerar-tasks', 'gerar-visao', 'gerar-contexto'];

  for (const skill of skillsConvertidas) {
    const conteudo = readFileSync(path.join(DIRETORIO_SKILLS, skill, 'SKILL.md'), 'utf-8');
    const totalLinhas = conteudo.split(/\r?\n/).length;

    assert.ok(totalLinhas < 500, `skill ${skill}: SKILL.md com ${totalLinhas} linhas (limite 500)`);
    assert.equal(
      conteudo.split('</critical>').length - 1,
      2,
      `skill ${skill}: SKILL.md deveria ter bloco critical no topo e no rodape`
    );
  }
});

test('referencias com mais de 100 linhas possuem sumario', () => {
  const skillsConvertidas = ['gerar-techspec', 'gerar-tasks', 'gerar-visao', 'gerar-contexto'];

  for (const skill of skillsConvertidas) {
    const diretorioReferences = path.join(DIRETORIO_SKILLS, skill, 'references');

    for (const nome of readdirSync(diretorioReferences)) {
      const conteudo = readFileSync(path.join(diretorioReferences, nome), 'utf-8');
      const totalLinhas = conteudo.split(/\r?\n/).length;

      if (totalLinhas > 100) {
        assert.ok(
          conteudo.includes('## Sumário') || conteudo.includes('## Sumario'),
          `skill ${skill}: references/${nome} com ${totalLinhas} linhas deveria ter sumario`
        );
      }
    }
  }
});

test('validador do gerar-techspec aprova techspec conforme', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-techspec-ok-'));

  try {
    const alvo = path.join(diretorio, 'techspec.md');
    writeFileSync(alvo, TECHSPEC_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'scripts', 'validar-techspec.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-techspec rejeita techspec com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-techspec-erro-'));

  try {
    const alvo = path.join(diretorio, 'techspec.md');
    writeFileSync(alvo, TECHSPEC_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'scripts', 'validar-techspec.mjs');
    const resultado = executarValidador(script, alvo);

    assert.equal(resultado.codigo, 1, 'techspec com violacoes deveria ser rejeitado');

    const esperados = [
      '{{',
      '## 9.',
      'comentário de autoria',
      'origem válida',
      'Como Obtido'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('rascunho ambíguo passa na estrutura e fica fora da descoberta do executor', async () => {
  const { TaskDiscoveryService } = await import('../dist/utils/task-discovery.js');
  const feature = mkdtempSync(path.join(tmpdir(), 'recibos-'));
  try {
    const pasta = path.join(feature, '.rascunho-tasks');
    mkdirSync(pasta);
    const spec = path.join(feature, 'techspec.md');
    const indice = path.join(pasta, 'tasks.md');
    const primeira = path.join(pasta, 'task-1.md');
    const segunda = path.join(pasta, 'task-2.md');
    writeFileSync(spec, TECHSPEC_PARA_TASKS);
    writeFileSync(indice, TASKS_MD_CONFORME);
    writeFileSync(segunda, TASK_2_CONFORME);
    const script = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'scripts', 'validar-tasks.mjs');
    const executor = new TaskDiscoveryService();
    writeFileSync(primeira, TASK_1_CONFORME.replace('O código compila sem erros.', 'Para zero, aplicar a política de emissão.'));
    assert.equal(executarValidador(script, spec, indice, primeira, segunda).codigo, 0);
    writeFileSync(path.join(pasta, 'revisao.md'), 'Q1 task-1: zero gera recibo ou erro?');
    assert.deepEqual(await executor.discover(feature), []);
    assert.equal((await executor.isTasksMdWritable(feature)).existe, false);
    assert.equal(executarValidador(script, spec, indice, primeira).codigo, 1);
    writeFileSync(primeira, TASK_1_CONFORME.replace('O código compila sem erros.', 'Zero retorna 400 sem gravação.'));
    assert.equal(executarValidador(script, spec, indice, primeira, segunda).codigo, 0);
    assert.deepEqual(await executor.discover(feature), []);
  } finally {
    rmSync(feature, { recursive: true, force: true });
  }
});

test('as três sessões separam planejamento, autoria e certificação', () => {
  const ler = (nome: string): string => readFileSync(path.join(DIRETORIO_SKILLS, nome, 'SKILL.md'), 'utf8');
  assert.match(ler('planejar-tasks'), /Nunca crie índice/);
  assert.match(ler('gerar-tasks'), /Nunca certifique, peça aceite final, publique/);
  assert.doesNotMatch(ler('gerar-tasks'), /certificar.mjs|aguarde o "DE ACORDO"/);
  const skill = ler('certificar-tasks');
  assert.match(skill, /agente distinto do autor.*revisão independente de cada task/);
  assert.match(skill, /redescobrir as regras locais/);
  assert.match(skill, /invariantes de cada consumidor/);
  assert.match(skill, /REVISÃO INCOMPLETA.*IDs sem parecer/);
  assert.match(skill, /repita a revisão independente do conjunto inteiro/);
  assert.match(skill, /Ausência ou erro externo não impede o aceite/);
});

test('gerar-tasks bloqueia alvos incompletos, referências inexistentes e interfaces incompatíveis', () => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'tarefas-catalogo-'));
  try {
    const script = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'scripts', 'validar-tasks.mjs');
    const spec = path.join(pasta, 'techspec.md');
    const indice = path.join(pasta, 'tasks.md');
    const primeira = path.join(pasta, 'task-1.md');
    const segunda = path.join(pasta, 'task-2.md');
    writeFileSync(spec, TECHSPEC_PARA_TASKS);
    writeFileSync(indice, TASKS_MD_CONFORME);
    const interfaceAusente = '- Sem interfaces entre tasks: alteração isolada.';
    const contrato = '`src/porta.ts` `listar(offset, limite) retorna itens e total na mesma conexão`';
    const produtora = TASK_1_CONFORME.replace(interfaceAusente, '- Entrega para task-2.md: ' + contrato);
    const consumidora = TASK_2_CONFORME
      .split('src/porta.ts').join('src/repositorio.ts')
      .replace(interfaceAusente, '- Consome de task-1.md: ' + contrato)
      .replace('- Regras locais ausentes: projeto sem guia local.', '- Regra local: `.regras/sql-commands.md` R01 separar SQL -> `Queries/List.sql`')
      .replace('### 5.1 Arquivos de Leitura', '### 5.1 Arquivos de Leitura\n- `.regras/sql-commands.md`\n- `src/porta.ts`')
      .replace('### 5.2 Arquivos Permitidos para Escrita', '### 5.2 Arquivos Permitidos para Escrita\n- `Queries/List.sql`')
      .replace('Alvo:* `src/repositorio.ts`', 'Alvo:* `src/repositorio.ts`, `Queries/List.sql`');
    writeFileSync(primeira, produtora);
    writeFileSync(segunda, consumidora);
    const validar = () => executarValidador(script, spec, indice, segunda, primeira);
    const valido = validar();
    assert.equal(valido.codigo, 0, valido.saida);
    writeFileSync(primeira, produtora.replace('listar(offset, limite) retorna itens e total na mesma conexão', 'listar() e contar() independentes'));
    writeFileSync(segunda, consumidora
      .replace('- `Queries/List.sql`', '')
      .replace('- `.regras/sql-commands.md`', '')
      .replace('Schemas conforme techspec.md seção 4.', 'Ver seções 4, 4.2 e 8.4 da techspec.md.'));
    const invalido = validar();
    assert.equal(invalido.codigo, 1);
    assert.match(invalido.saida, /R01 separar SQL exige Queries\/List.sql na §5.2/);
    assert.match(invalido.saida, /sem permissão de escrita/);
    assert.match(invalido.saida, /sql-commands.md ausente na §5.1/);
    assert.match(invalido.saida, /Interface sem entrega e consumo idênticos/);
    assert.match(invalido.saida, /seção 8.4 inexistente/);
    writeFileSync(primeira, produtora);
    writeFileSync(segunda, consumidora.replace(', `Queries/List.sql`', ''));
    assert.match(validar().saida, /autorizado na §5.2 sem passo/);
    writeFileSync(indice, TASKS_MD_CONFORME.replace('task-1.md', 'task-X.md').replace('task-2.md', 'task-1.md').replace('task-X.md', 'task-2.md'));
    assert.match(validar().saida, /fora de ordem/);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('validador do gerar-tasks aprova conjunto de tasks conforme', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-tasks-ok-'));

  try {
    const techspec = path.join(diretorio, 'techspec.md');
    const tasksMd = path.join(diretorio, 'tasks.md');
    const task1 = path.join(diretorio, 'task-1.md');
    const task2 = path.join(diretorio, 'task-2.md');
    writeFileSync(techspec, TECHSPEC_PARA_TASKS);
    writeFileSync(tasksMd, TASKS_MD_CONFORME);
    writeFileSync(task1, TASK_1_CONFORME);
    writeFileSync(task2, TASK_2_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'scripts', 'validar-tasks.mjs');
    const resultado = executarValidador(script, techspec, tasksMd, task1, task2);

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
    for (const alteracao of ['PENDENTE', '', 'https://exemplo.com']) {
      writeFileSync(task1, TASK_1_CONFORME.replace('Rejeitar valor negativo antes de gravar.', alteracao));
      const rejeitado = executarValidador(script, techspec, tasksMd, task1, task2);
      assert.equal(rejeitado.codigo, 1);
      assert.match(rejeitado.saida, /context7: informação pendente em Decisão .*Qual resposta/);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-tasks rejeita conjunto com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-tasks-erro-'));

  try {
    const techspec = path.join(diretorio, 'techspec.md');
    const tasksMd = path.join(diretorio, 'tasks.md');
    const task1 = path.join(diretorio, 'task-1.md');
    writeFileSync(techspec, TECHSPEC_PARA_TASKS_VIOLACAO);
    writeFileSync(tasksMd, TASKS_MD_COM_VIOLACOES);
    writeFileSync(task1, TASK_1_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'scripts', 'validar-tasks.mjs');
    const resultado = executarValidador(script, techspec, tasksMd, task1);

    assert.equal(resultado.codigo, 1, 'conjunto com violacoes deveria ser rejeitado');

    const esperados = [
      'CT-003',
      'task-3.md',
      'mistura camadas',
      'Resolução externa: COMPLETA',
      '{{',
      'comentário de autoria'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-visao aprova artefatos conformes', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-visao-ok-'));

  try {
    const visao = path.join(diretorio, 'product_vision.md');
    const arquitetura = path.join(diretorio, 'architecture.md');
    writeFileSync(visao, PRODUCT_VISION_CONFORME);
    writeFileSync(arquitetura, ARCHITECTURE_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-visao', 'scripts', 'validar-visao.mjs');
    const resultado = executarValidador(script, visao, arquitetura, 'HIGH');

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-visao rejeita artefatos com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-visao-erro-'));

  try {
    const visao = path.join(diretorio, 'product_vision.md');
    const arquitetura = path.join(diretorio, 'architecture.md');
    writeFileSync(visao, PRODUCT_VISION_COM_VIOLACOES);
    writeFileSync(arquitetura, ARCHITECTURE_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-visao', 'scripts', 'validar-visao.mjs');
    const resultado = executarValidador(script, visao, arquitetura, 'COMPREHENSIVE');

    assert.equal(resultado.codigo, 1, 'artefatos com violacoes deveriam ser rejeitados');

    const esperados = [
      '{{',
      '## 9.',
      'react',
      'comentário de autoria',
      'persona',
      '## 4.'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-contexto aprova artefatos conformes', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-contexto-ok-'));

  try {
    const arquitetura = path.join(diretorio, 'architecture.md');
    const visao = path.join(diretorio, 'product_vision.md');
    writeFileSync(arquitetura, ARCHITECTURE_CONTEXTO_CONFORME);
    writeFileSync(visao, PRODUCT_VISION_CONTEXTO_CONFORME);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-contexto', 'scripts', 'validar-contexto.mjs');
    const resultado = executarValidador(script, arquitetura, visao);

    assert.equal(resultado.codigo, 0, `saida: ${resultado.saida}`);
    assert.ok(resultado.saida.includes('OK'), 'resumo de sucesso deveria conter OK');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-contexto rejeita artefatos com violacoes conhecidas', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-contexto-erro-'));

  try {
    const arquitetura = path.join(diretorio, 'architecture.md');
    const visao = path.join(diretorio, 'product_vision.md');
    writeFileSync(arquitetura, ARCHITECTURE_CONTEXTO_COM_VIOLACOES);
    writeFileSync(visao, PRODUCT_VISION_CONTEXTO_COM_VIOLACOES);

    const script = path.join(DIRETORIO_SKILLS, 'gerar-contexto', 'scripts', 'validar-contexto.mjs');
    const resultado = executarValidador(script, arquitetura, visao);

    assert.equal(resultado.codigo, 1, 'artefatos com violacoes deveriam ser rejeitados');

    const esperados = [
      'Domínio Inferido',
      '[REVISAR]',
      'persona',
      'postgresql',
      '## 10',
      '{{'
    ];

    for (const esperado of esperados) {
      assert.ok(resultado.saida.includes(esperado), `saida deveria mencionar: ${esperado}`);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('validador do gerar-prd rejeita PRD com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-prd-path-'));

  try {
    const alvo = path.join(diretorio, 'prd.md');
    const conteudo = PRD_CONFORME + [
      '',
      '* Fonte consultada: node /home/usuario/.agents/skills/gerar-prd/scripts/validar-prd.mjs',
      '* Execução local: node C:\\Users\\Joao\\.claude\\skills\\gerar-prd\\scripts\\validar-prd.mjs'
    ].join('\n');
    writeFileSync(alvo, conteudo);
    const script = path.join(DIRETORIO_SKILLS, 'gerar-prd', 'scripts', 'validar-prd.mjs');
    const resultado = executarValidador(script, alvo);
    assert.equal(resultado.codigo, 1, 'PRD com caminho pessoal deveria ser rejeitado');
    const ocorrencias = resultado.saida.split('caminho absoluto pessoal').length - 1;
    assert.equal(ocorrencias, 2, 'as duas variantes de caminho pessoal deveriam ser apontadas');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validador do gerar-techspec rejeita techspec com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-techspec-path-'));

  try {
    const alvo = path.join(diretorio, 'techspec.md');
    writeFileSync(alvo, TECHSPEC_CONFORME + '\nValidador executado: node /home/usuario/.agents/skills/gerar-techspec/scripts/validar-techspec.mjs');
    const script = path.join(DIRETORIO_SKILLS, 'gerar-techspec', 'scripts', 'validar-techspec.mjs');
    const resultado = executarValidador(script, alvo);
    assert.equal(resultado.codigo, 1, 'techspec com caminho pessoal deveria ser rejeitada');
    assert.ok(resultado.saida.includes('caminho absoluto pessoal'), 'saida deveria mencionar o vazamento de caminho');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validador do gerar-tasks rejeita task com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-tasks-path-'));

  try {
    const techspec = path.join(diretorio, 'techspec.md');
    const tasksMd = path.join(diretorio, 'tasks.md');
    const task1 = path.join(diretorio, 'task-1.md');
    writeFileSync(techspec, TECHSPEC_PARA_TASKS);
    writeFileSync(tasksMd, TASKS_MD_CONFORME);
    writeFileSync(task1, TASK_1_CONFORME + '\nValidador: node /home/usuario/.agents/skills/gerar-tasks/scripts/validar-tasks.mjs');
    const script = path.join(DIRETORIO_SKILLS, 'gerar-tasks', 'scripts', 'validar-tasks.mjs');
    const resultado = executarValidador(script, techspec, tasksMd, task1);
    assert.equal(resultado.codigo, 1, 'task com caminho pessoal deveria ser rejeitada');
    assert.ok(resultado.saida.includes('caminho absoluto pessoal'), 'saida deveria mencionar o vazamento de caminho');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validador do gerar-visao rejeita arquitetura com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-visao-path-'));

  try {
    const visao = path.join(diretorio, 'product_vision.md');
    const arquitetura = path.join(diretorio, 'architecture.md');
    writeFileSync(visao, PRODUCT_VISION_CONFORME);
    writeFileSync(arquitetura, ARCHITECTURE_CONFORME + '\nArtefato validado com node /home/usuario/.agents/skills/gerar-visao/scripts/validar-visao.mjs');
    const script = path.join(DIRETORIO_SKILLS, 'gerar-visao', 'scripts', 'validar-visao.mjs');
    const resultado = executarValidador(script, visao, arquitetura, 'HIGH');
    assert.equal(resultado.codigo, 1, 'arquitetura com caminho pessoal deveria ser rejeitada');
    assert.ok(resultado.saida.includes('caminho absoluto pessoal'), 'saida deveria mencionar o vazamento de caminho');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validador do gerar-contexto rejeita arquitetura com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-contexto-path-'));

  try {
    const arquitetura = path.join(diretorio, 'architecture.md');
    const visao = path.join(diretorio, 'product_vision.md');
    writeFileSync(arquitetura, ARCHITECTURE_CONTEXTO_CONFORME + '\nArtefato validado com node /home/usuario/.agents/skills/gerar-contexto/scripts/validar-contexto.mjs');
    writeFileSync(visao, PRODUCT_VISION_CONTEXTO_CONFORME);
    const script = path.join(DIRETORIO_SKILLS, 'gerar-contexto', 'scripts', 'validar-contexto.mjs');
    const resultado = executarValidador(script, arquitetura, visao);
    assert.equal(resultado.codigo, 1, 'arquitetura com caminho pessoal deveria ser rejeitada');
    assert.ok(resultado.saida.includes('caminho absoluto pessoal'), 'saida deveria mencionar o vazamento de caminho');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validador do realizar-codereview rejeita relatorio com caminho pessoal absoluto', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-review-path-'));

  try {
    const alvo = path.join(diretorio, 'code-review.md');
    writeFileSync(alvo, CODEREVIEW_CONFORME + '\nValidador executado: node /home/usuario/.agents/skills/realizar-codereview/scripts/validar-codereview.mjs');
    const script = path.join(DIRETORIO_SKILLS, 'realizar-codereview', 'scripts', 'validar-codereview.mjs');
    const resultado = executarValidador(script, alvo);
    assert.equal(resultado.codigo, 1, 'relatorio com caminho pessoal deveria ser rejeitado');
    assert.ok(resultado.saida.includes('caminho absoluto pessoal'), 'saida deveria mencionar o vazamento de caminho');
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
test('validadores nao geram falso positivo para URL com segmento home', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'validar-url-home-'));

  try {
    const alvo = path.join(diretorio, 'prd.md');
    const conteudo = PRD_CONFORME + '\n* Documentação: https://exemplo.com/home/contato';
    writeFileSync(alvo, conteudo);
    const script = path.join(DIRETORIO_SKILLS, 'gerar-prd', 'scripts', 'validar-prd.mjs');
    const resultado = executarValidador(script, alvo);
    assert.equal(resultado.codigo, 0, `URL com segmento /home/ nao deveria ser rejeitada; saida: ${resultado.saida}`);
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});


test('SDD preserva exportacao textual, fallback integral e validacoes com injecao', () => {
  const tasks = readFileSync(path.join(DIRETORIO_SKILLS, 'certificar-tasks', 'SKILL.md'), 'utf8');
  const executar = readFileSync(path.join(DIRETORIO_SKILLS, 'executar-task', 'SKILL.md'), 'utf8');
  assert.match(tasks, /Não reimprima arquivos gravados/);
  assert.match(tasks, /FILE_PATH: caminho/);
  assert.match(tasks, /conteúdo Markdown integral/);
  assert.match(executar, /independentemente\s+do tamanho/);
  assert.match(executar, /Nunca omita\s+requisitos ou validações/);
  assert.match(executar, /use-o diretamente e não releia/);
});


test('amostra SDD conserva requisitos, decisoes, tasks e verificacoes nos tres validadores', () => {
  const diretorio = mkdtempSync(path.join(tmpdir(), 'sdd-rastreabilidade-'));
  try {
    const vinculos = [
      ['RF-001', 'CT-001', 'task-1.md', 'verificar-emissao'],
      ['RF-002', 'CT-002', 'task-2.md', 'verificar-aprovacao'],
      ['RNF-001', 'ENV-001', 'task-2.md', 'verificar-latencia'],
    ];
    const linhas = vinculos.map(v => `| ${v.join(' | ')} |`).join('\n');
    const matriz = `\n### Rastreabilidade\n| Requisito | Decisao | Task | Verificacao |\n| --- | --- | --- | --- |\n${linhas}\n`;
    const artefatos: Record<string, string> = {
      'prd.md': PRD_CONFORME,
      'techspec.md': TECHSPEC_CONFORME + matriz,
      'tasks.md': TASKS_MD_CONFORME,
      'task-1.md': TASK_1_CONFORME + '\n\n---\n' + vinculos.filter(v => v[2] === 'task-1.md').map(v => `| ${v.join(' | ')} |`).join('\n'),
      'task-2.md': TASK_2_CONFORME + '\n\n---\n' + vinculos.filter(v => v[2] === 'task-2.md').map(v => `| ${v.join(' | ')} |`).join('\n'),
    };
    for (const [nome, texto] of Object.entries(artefatos)) {
      writeFileSync(path.join(diretorio, nome), texto);
    }
    const requisitos = [...new Set([...PRD_CONFORME.matchAll(/\*\*\[(R[N]?F-\d+)\]/g)].map(m => m[1]))];
    assert.deepEqual(requisitos.sort(), vinculos.map(v => v[0]).sort());
    for (const [requisito, contrato, task, verificacao] of vinculos) {
      const linha = `| ${requisito} | ${contrato} | ${task} | ${verificacao} |`;
      const cobre = (dados: Record<string, string>): boolean =>
        dados['techspec.md'].includes(linha) && dados['tasks.md'].includes(task) &&
        dados[task]?.includes(linha) && dados[task].replace(linha, '').includes(contrato);
      assert.ok(cobre(artefatos));
      for (const arquivo of ['techspec.md', task]) {
        for (const campo of [requisito, contrato, task, verificacao]) {
          const incompleto = artefatos[arquivo].replace(linha, linha.replace(campo, ''));
          assert.equal(cobre({ ...artefatos, [arquivo]: incompleto }), false);
        }
      }
    }
    for (const [skill, nomes] of [
      ['gerar-prd', ['prd.md']],
      ['gerar-techspec', ['techspec.md']],
      ['gerar-tasks', ['techspec.md', 'tasks.md', 'task-1.md', 'task-2.md']],
    ] as const) {
      const resultado = executarValidador(path.join(DIRETORIO_SKILLS, skill, 'scripts', `validar-${skill.replace('gerar-', '')}.mjs`), ...nomes.map(nome => path.join(diretorio, nome)));
      assert.equal(resultado.codigo, 0, resultado.saida);
    }
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('SDD preserva aprovação, recuperação de fontes e campos dos contratos compactos', () => {
  const ler = (skill: string): string => readFileSync(path.join(DIRETORIO_SKILLS, skill, 'SKILL.md'), 'utf8');
  const prd = ler('gerar-prd');
  assert.match(prd, /documento integral se faltar contexto/);
  assert.match(prd, /Você aprova esta versão/);
  for (const texto of [prd, ler('gerar-techspec')]) {
    assert.match(texto, /exportação solicitada/);
    assert.match(texto, /validações pendentes/);
  }
  assert.match(ler('gerar-techspec'), /Ler o PRD completo/);
  assert.match(ler('gerar-tasks'), /DE ACORDO/);
  assert.match(ler('gerar-tasks'), /descoberta independente/);
  const template = readFileSync(path.join(DIRETORIO_SKILLS, 'gerar-tasks/assets/task-template.md'), 'utf8');
  for (const campo of ['INPUT_EXAMPLE', 'OUTPUT_EXAMPLE', 'ERROR_EXAMPLE', 'HEADERS_EXAMPLE', 'ENV_VAR_A']) {
    assert.ok(template.includes(`{{${campo}}}`));
  }
  assert.match(ler('executar-task'), /refaça as validações/);
});

test('medidor SDD separa prompts, leituras, tentativas e construções sem duplicar cache', () => {
  const script = path.join(RAIZ_PROJETO, 'scripts', 'medir-contexto-sdd.mjs');
  const resultado = spawnSync(process.execPath, [script, RAIZ_PROJETO], { encoding: 'utf8' });
  assert.equal(resultado.status, 0, resultado.stderr);
  const { cenariosEstimados: casos, construcoesSinteticas: packs } = JSON.parse(resultado.stdout);
  assert.equal(casos.normal.tentativas, 10);
  assert.equal(casos.retomada.tentativas, 11);
  assert.equal(casos.normal.total, casos.toque.total);
  assert.equal(casos.normal.total, casos.ausente.total);
  assert.equal(casos.sem_contexto.etapas.construcao, 0);
  assert.equal(casos.incompleto.leituras, casos.sem_contexto.leituras);
  assert.equal(casos.falha.leituras, casos.sem_contexto.leituras);
  assert.equal(packs.falha.chamadas, 1);
  assert.equal(packs.retomada.chamadas, 1);
  assert.equal(packs.retomada_alterada.chamadas, 2);
  assert.equal(packs.desatualizado.tokensFicticios, 300);
  for (const modo of ['opencodePrompt', 'opencodeInstructions', 'claudecode', 'codex']) {
    assert.ok(casos.normal.prompts[modo] > casos.sem_contexto.prompts[modo]);
    assert.ok(casos.retomada.prompts[modo] > casos.normal.prompts[modo]);
  }
  const { prd, techspec, tasks, construcao, execucao } = casos.normal.etapas;
  assert.equal(execucao, casos.normal.prompts.opencodePrompt + casos.normal.leituras);
  assert.equal(casos.normal.total, prd + techspec + tasks + construcao + execucao +
    casos.normal.etapas['planejar-tasks'] + casos.normal.etapas['certificar-tasks']);
});

test('plano, revisão independente, correção e publicação exigem a mesma versão', () => {
  const raiz = mkdtempSync(path.join(tmpdir(), 'sdd-sessoes-'));
  const dir = 'recibo';
  const pasta = 'recibo/.rascunho-tasks';
  const escrever = (arquivo: string, conteudo: string): void => writeFileSync(path.join(raiz, arquivo), conteudo);
  const ler = (arquivo: string): string => readFileSync(path.join(raiz, arquivo), 'utf8');
  const plano = 'planejar-tasks/scripts/validar-plano.mjs';
  const gerar = 'gerar-tasks/scripts/rascunhos.mjs';
  const certificar = 'certificar-tasks/scripts/certificar.mjs';
  let sessao = 'autor';
  const rodar = (ok: boolean, script: string, ...args: string[]): string => {
    const r = spawnSync(process.execPath, [path.join(DIRETORIO_SKILLS, script), ...args],
      { cwd: raiz, encoding: 'utf8', env: { ...process.env, CODEX_THREAD_ID: sessao, CODEX_HOME: raiz } });
    assert.equal(r.status, ok ? 0 : 1, r.stdout + r.stderr);
    return r.stdout.trim().split('\n').pop()!;
  };
  try {
    mkdirSync(path.join(raiz, pasta), { recursive: true });
    escrever('recibo/prd.md', 'RF-001 RNF-001');
    escrever('recibo/techspec.md', TECHSPEC_PARA_TASKS);
    rodar(false, gerar, dir);
    const fontes = JSON.parse(rodar(true, plano, 'fontes', dir));
    const tasks = ['Backend', 'Database', 'Frontend', 'Infraestrutura'].map((camada, i) => ({
      id: 'task-' + (i + 1) + '.md', titulo: camada, objetivo: 'recibo', camada, responsabilidades: 'gravar',
      limites: 'recibos', requisitos: [['RF-001'], ['RNF-001'], [], []][i], entradas: i === 3 ? ['CT-002'] : [] as string[],
      saidas: [['CT-001', 'SEC-001'], ['CT-002', 'ENV-001'], [], []][i], dependencias: i > 1 ? ['task-1.md'] : [],
      entregas: 'recibo', restricoes: 'autorização', divergencias: [],
    }));
    const template = readFileSync(path.join(DIRETORIO_SKILLS, 'planejar-tasks/assets/plano-tasks-template.md'), 'utf8');
    let revisao = 1;
    const interfaceSchema = { produtora: 'task-2.md', consumidora: 'task-4.md', contrato: 'CT-002',
      assinatura: 'recibos(id)', garantia: 'id único' };
    let escopo = 'Recibos';
    const propor = (ok: boolean): string => {
      const blocos = [{ feature: dir, template: '1.0.0', revisao }, fontes, { decisoes: [], bloqueios: [] }, tasks,
        { 'RF-001': ['task-1.md'], 'RNF-001': ['task-2.md'] },
        { 'CT-001': ['task-1.md'], 'SEC-001': ['task-1.md'],
          'CT-002': tasks.length > 2 ? ['task-2.md', 'task-4.md'] : ['task-2.md'], 'ENV-001': ['task-2.md'] },
        { ordem: tasks.map(t => t.id), paralelas: [['task-1.md', 'task-2.md']] }, tasks.length > 2 ? [interfaceSchema] : [],
        { itens: [], selecionadas: [] }, { status: 'PROPOSTO' }];
      escrever('proposta.md', template.replace(/\{\{Síntese.*$/m, escopo).replace(/^```json\n.*$/gm,
        () => '```json\n' + JSON.stringify(blocos.shift())));
      return rodar(ok, plano, 'propor', dir, 'proposta.md');
    };
    propor(false);
    tasks[3].dependencias.push('task-2.md');
    tasks[3].saidas.push('CT-002');
    interfaceSchema.garantia = '';
    propor(false);
    interfaceSchema.garantia = 'id único';
    tasks[0].camada = 'Frontend';
    propor(false);
    tasks[0].camada = 'Backend';
    tasks[2].dependencias.push('task-2.md');
    tasks[3].dependencias = ['task-3.md'];
    propor(true);
    tasks.splice(2);
    tasks[0].dependencias = ['task-2.md'];
    tasks[1].dependencias = ['task-1.md'];
    propor(false);
    tasks[1].dependencias = [];
    tasks[0].dependencias = ['task-99.md'];
    propor(false);
    tasks[0].dependencias = [];
    tasks[0].requisitos = [];
    propor(false);
    tasks[0].requisitos = ['RF-001'];
    tasks[0].saidas.pop();
    propor(false);
    tasks[0].saidas.push('SEC-001');
    const chave = JSON.parse(propor(true)).assinatura;
    escrever('invalida.md', ler('proposta.md').replace(JSON.stringify(fontes), 'null').replace('"camada":"Backend"', '"camada":"Outra"'));
    const resultado = spawnSync(process.execPath, [path.join(DIRETORIO_SKILLS, plano), 'propor', dir, 'invalida.md'],
      { cwd: raiz, encoding: 'utf8' });
    assert.equal(resultado.status, 1);
    assert.match(resultado.stderr, /inválido em refs/);
    assert.match(resultado.stderr, /Camada inválida em task-1/);
    rodar(false, plano, 'aprovar', dir, 'proposta.md', chave, 'não');
    rodar(true, plano, 'aprovar', dir, 'proposta.md', chave, 'DE ACORDO');
    escrever('recibo/prd.md', 'RF-001 RNF-001 editado');
    rodar(false, plano, 'validar', dir);
    escrever('recibo/prd.md', 'RF-001 RNF-001');
    escrever('recibo/tasks.md', 'publicação anterior');
    escrever(pasta + '/tasks.md', TASKS_MD_CONFORME);
    escrever(pasta + '/task-1.md', TASK_1_CONFORME.replace('## 3.', 'RF-001 SEC-001\n## 3.'));
    escrever(pasta + '/task-2.md', TASK_2_CONFORME.replace('## 3.', 'RNF-001\n## 3.'));
    mkdirSync(path.join(raiz, 'sessions'));
    const registro = (id: string): string => 'sessions/rollout-' + id + '.jsonl';
    for (const id of ['autor', 'revisor', 'delegado']) {
      const source = id === 'delegado' ? { subagent: { thread_spawn: { parent_thread_id: 'autor' } } } : 'cli';
      escrever(registro(id), JSON.stringify({ type: 'session_meta', payload: { id, source } }));
    }
    const primeira = ler(pasta + '/task-1.md');
    escrever('recibo/task-1.md', primeira.replace('TODO |', 'DONE |'));
    rodar(false, gerar, dir, registro('autor'));
    assert.match(ler(pasta + '/revisao.md'), /Preserve a task DONE/);
    rmSync(path.join(raiz, 'recibo/task-1.md'));
    escrever(pasta + '/task-1.md', primeira.replace('de Saída', 'de Entrada').replace('origem: PROPOSTO', 'origem: SOLICITADO'));
    rodar(false, gerar, dir, registro('autor'));
    const pendentes = JSON.parse(rodar(true, gerar, dir, '--pendencias')).pendencias;
    assert.ok(pendentes.length >= 2);
    escrever(pasta + '/task-1.md', primeira);
    let autoria = JSON.parse(rodar(true, gerar, dir, registro('autor'))).autoria;
    assert.equal(JSON.parse(rodar(true, certificar, 'conferir', dir, '-')).estrategia, 'delegada');
    assert.equal(ler('recibo/tasks.md'), 'publicação anterior');
    const pareceres = tasks.map(t => ({ task: t.id, fonte: 'Tech Spec §4', evidencia: t.saidas[0],
      cenario: 'valor negativo', esperado: 'sem gravação', resultado: 'APTO' }));
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [] }));
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('autor'));
    rodar(true, certificar, 'revisar', dir, 'parecer', registro('autor'), registro('delegado'));
    sessao = 'revisor';
    const revisar = (): string => rodar(true, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    const bloqueio = { id: 'B-1', regra: 'validar valores negativos', classificacao: 'elaboração', responsavel: 'gerar-tasks', tasks: ['task-1.md'],
      fonte: 'Tech Spec §4', evidencia: 'CT-001', problema: 'teste ausente', impacto: 'regressão',
      esperado: 'rejeitar', condicao: 'teste de valor negativo', situacao: 'aberto' };
    pareceres[0].resultado = 'BLOQUEADO';
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [{ ...bloqueio, responsavel: 'planejar-tasks' }] }));
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [bloqueio] }));
    assert.equal(JSON.parse(revisar()).estado, 'BLOQUEADO');
    sessao = 'autor';
    autoria = JSON.parse(rodar(true, gerar, dir, registro('autor'))).autoria;
    sessao = 'revisor';
    pareceres[0].resultado = 'APTO';
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [] }));
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    const fechamentos = [{ id: 'B-1', condicao: bloqueio.condicao, evidencia: 'task-1.md §6 testa valor negativo' }];
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [], fechamentos }));
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    sessao = 'autor';
    const corrigida = primeira.replace('O código compila sem erros.', 'Teste de valor negativo rejeita sem gravar.');
    escrever(pasta + '/task-1.md', corrigida);
    autoria = JSON.parse(rodar(true, gerar, dir, registro('autor'))).autoria;
    sessao = 'revisor';
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [], fechamentos }));
    const aprovado = revisar();
    assert.match(aprovado, /APTO/);
    let certificado = aprovado.match(/[a-f0-9]{64}/)![0];
    const publicar = (ok: boolean): string => rodar(ok, certificar, 'publicar', dir, certificado, 'DE ACORDO');
    escrever(pasta + '/task-1.md', TASK_1_CONFORME.replace('## 3.', 'RF-001 SEC-001 alterado\n## 3.'));
    publicar(false);
    assert.equal(ler('recibo/tasks.md'), 'publicação anterior');
    escrever(pasta + '/task-1.md', corrigida);
    publicar(false);
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    sessao = 'autor';
    autoria = JSON.parse(rodar(true, gerar, dir, registro('autor'))).autoria;
    sessao = 'revisor';
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [] }));
    certificado = JSON.parse(revisar()).certificado;
    publicar(true);
    assert.equal(ler('recibo/tasks.md'), TASKS_MD_CONFORME);
    assert.match(ler(pasta + '/revisao.md'), /REVISÃO INCOMPLETA/);
    assert.match(ler(pasta + '/revisao.md'), /PUBLICADO/);
    escrever('retorno', JSON.stringify({ bloqueios: [{ ...bloqueio, id: 'B-2', classificacao: 'estrutural', responsavel: 'planejar-tasks' }] }));
    rodar(true, gerar, dir, '--devolver', 'retorno');
    revisao++;
    propor(false);
    escopo += '.';
    propor(false);
    tasks[1].restricoes += ' adicional';
    propor(false);
    tasks[0].restricoes += '.';
    propor(false);
    tasks[0].restricoes = 'rejeitar valor negativo antes da gravação';
    const nova = JSON.parse(propor(true)).assinatura;
    rodar(true, plano, 'aprovar', dir, 'proposta.md', nova, 'DE ACORDO');
    sessao = 'autor';
    autoria = JSON.parse(rodar(true, gerar, dir, registro('autor'))).autoria;
    sessao = 'revisor';
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [] }));
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
    escrever('parecer', JSON.stringify({ autoria, pareceres, bloqueios: [], fechamentos: [{ ...fechamentos[0], id: 'B-2' }] }));
    assert.match(revisar(), /APTO/);
    assert.ok(ler('recibo/plano-tasks-v1.md').includes(chave));
    escrever('recibo/prd.md', 'RF-001 RNF-001 novo');
    rodar(false, certificar, 'conferir', dir, registro('revisor'));
    escrever('recibo/prd.md', 'RF-001 RNF-001');
    rodar(false, certificar, 'revisar', dir, 'parecer', registro('revisor'));
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('inventário distribuído aceita colunas locais, separa SEC e preserva a fronteira do resumo', async () => {
  const { inventariar } = await import(path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/gerar-techspec/scripts/contratos.mjs'));
  const local = [
    '## 4. Contratos',
    '### Inventário',
    '| ID | Nome | Fronteira | Origem | Protocolo | Seção | Disponibilidade | Evidência |',
    '|---|---|---|---|---|---|---|---|',
    '| CT-001 | Consultar | Client-Backend | DESCOBERTO | HTTP | §4.1 | preexistente | api.yaml:12 |',
    '| CT-002 | Consultar | Backend-External | SOLICITADO | HTTP | 4.5 | externo | manual §2 |',
    '| SEC-002 | CHAVE | Application-Environment | SOLICITADO | env | 4.8 | feature | |',
    '### 4.1 Consulta',
    '| **ID** | CT-001 |',
    '| **Fronteira** | Client -> Backend |',
    '| **Protocolo** | HTTP |',
    '### 4.5 Terceiro',
    'CT-002 consulta serviço externo',
    '### 4.8 Configuração',
    '| SEC-002 | CHAVE | string |',
    '### Exemplos',
    '| CT-001 | Backend-Database |',
    '## 7. Segurança',
    'SEC-001 exige sanitização',
    '## Rastreabilidade',
    '| CT-001 | Backend-Cache |'
  ].join('\n');
  const resultado = inventariar(local);
  assert.deepEqual(resultado.erros, []);
  assert.equal(resultado.itens['CT-001'].fronteira, 'Client-Backend');
  assert.equal(resultado.itens['SEC-001'], undefined);
  assert.ok(resultado.ids.includes('SEC-001'));
  assert.equal(inventariar(local), resultado);
  const divergente = inventariar(local.replace('api.yaml:12', '').replace('Client -> Backend', 'Backend-Cache')
    .replace('4.5 | externo', '4.9 | externo').replace('SEC-002 | CHAVE | string', 'SEC-002 | OUTRA | string'));
  assert.notEqual(divergente.chave, resultado.chave);
  assert.ok(divergente.erros.length >= 4);
  assert.match(inventariar(local.replace('CT-002 | Consultar', 'CT-001 | Consultar')).erros.join(), /duplicado/);
  assert.deepEqual(inventariar('## 4. Contratos\nSem contratos por ser uma revisão editorial.').erros, []);
  assert.ok(inventariar('## 4. Contratos\nNenhum contrato').erros.length);
});

test('vínculos distinguem disponibilidade, produção, consumo e garantias explícitas', async () => {
  const { validarVinculos } = await import(path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/planejar-tasks/scripts/vinculos.mjs'));
  const item = { id: 'CT-001', tipo: 'feature', fronteira: 'Client-Backend', garantia: 'cancelamento sem gravação', precondicoes: 'autenticado' };
  const produtora = { id: 'task-1.md', camada: 'Backend', entradas: [], saidas: [item.id] };
  const consumidora = { id: 'task-2.md', camada: 'Frontend', entradas: [item.id], saidas: [] };
  const interfaceHttp = { produtora: produtora.id, consumidora: consumidora.id, contrato: item.id,
    assinatura: 'emitir()', garantia: item.garantia, precondicoes: item.precondicoes };
  const verificar = (tipo: string, produz: boolean, depende: boolean, interfaces: object[]): string[] => {
    const erros: string[] = [];
    validarVinculos({ [item.id]: { ...item, tipo } }, produz ? [produtora, consumidora] : [consumidora],
      new Map([[consumidora.id, new Set(depende ? [produtora.id] : [])]]), interfaces,
      (ok: boolean, mensagem: string) => {
        if (!ok) {
          erros.push(mensagem);
        }
      });
    return erros;
  };
  for (const tipo of ['externo', 'preexistente']) {
    assert.deepEqual(verificar(tipo, false, false, []), []);
    assert.ok(verificar(tipo, true, true, [interfaceHttp]).length);
  }
  assert.deepEqual(verificar('feature', true, true, [interfaceHttp]), []);
  assert.match(verificar('feature', false, false, []).join(), /sem produtora/);
  assert.match(verificar('feature', true, false, [interfaceHttp]).join(), /dependência/);
  assert.match(verificar('feature', true, true, []).join(), /sem interface/);
  assert.equal(verificar('feature', true, true, [{ ...interfaceHttp, garantia: 'sucesso', precondicoes: undefined }]).length, 2);
});

test('índice e declarações conferem configurações e ignoram menções contextuais', async () => {
  const raiz = path.join(RAIZ_PROJETO, 'dist/boilerplate/skills');
  const { inventariar } = await import(path.join(raiz, 'gerar-techspec/scripts/contratos.mjs'));
  const { validarDeclaracoes, validarIndice } = await import(path.join(raiz, 'gerar-tasks/scripts/declaracoes.mjs'));
  const tasks = [{ id: 'task-1.md', entradas: [], saidas: ['CT-001'] },
    { id: 'task-2.md', entradas: [], saidas: ['CT-002', 'ENV-001'] }];
  const plano = { tasks, inventario: inventariar(TECHSPEC_PARA_TASKS) };
  const erros: string[] = [];
  validarDeclaracoes(TASK_1_CONFORME + '\nConsultar CT-002.', tasks[0], plano, erros);
  validarIndice(TASKS_MD_CONFORME, plano, erros);
  assert.deepEqual(erros, []);
  validarDeclaracoes(TASK_2_CONFORME.replace('4.8 do', '4.1 do').replace('direção: saída', 'direção: entrada'), tasks[1], plano, erros);
  validarIndice(TASKS_MD_CONFORME.replace('CT-002, ENV-001', 'CT-002').replace('Client-Backend', 'Backend-Cache'), plano, erros);
  assert.equal(erros.length, 4);
});

test('interface interna preserva a assinatura e a garantia do plano mesmo quando os rascunhos concordam entre si', async () => {
  const { validarExecucao } = await import(path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/gerar-tasks/scripts/execucao-sem-interacao.mjs'));
  const interfaceInterna = { produtora: 'task-1.md', consumidora: 'task-2.md', assinatura: 'listar()', garantia: 'leitura atômica' };
  const ausencia = '- Sem interfaces entre tasks: alteração isolada.';
  const contrato = '`src/porta.ts` `listar() | leitura atômica`';
  const documentos = new Map([
    ['task-1.md', TASK_1_CONFORME.replace(ausencia, '- Entrega para task-2.md: ' + contrato)],
    ['task-2.md', TASK_2_CONFORME.replace(ausencia, '- Consome de task-1.md: ' + contrato)
      .replace('### 5.1 Arquivos de Leitura', '### 5.1 Arquivos de Leitura\n- `src/porta.ts`')]
  ]);
  const validar = (): string[] => validarExecucao(TECHSPEC_PARA_TASKS, [...documentos.keys()], documentos, [interfaceInterna]);
  assert.deepEqual(validar(), []);
  interfaceInterna.garantia = 'leitura atômica e cancelável';
  assert.match(validar().join(), /Interface aprovada ausente/);
});

test('detalhes exigem definição, operação coerente e garantias sem sobrescrita', async () => {
  const raiz = path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/gerar-techspec/scripts');
  const { inventariar } = await import(path.join(raiz, 'contratos.mjs'));
  const { diagnosticos } = await import(path.join(raiz, 'diagnosticos.mjs'));
  const validar = (detalhe: string): string[] => inventariar(TECHSPEC_PARA_TASKS.replace('CT-001 emite recibos', detalhe)).erros;
  assert.match(validar('Consulte CT-001 em outro documento.').join(), /CT-001 ausente/);
  assert.match(validar('| ID | CT-001 |').join(), /CT-001 ausente/);
  const operacao = '| ID | CT-001 |\n| Operação | POST /api/v1/recibos |';
  assert.deepEqual(validar(operacao), []);
  assert.match(validar(operacao.replace('POST', 'DELETE')).join(), /divergência em Operação/);
  assert.match(validar(operacao + '\n| Garantia | atômica |\n| Garantias | cancelável |').join(), /garantia/);
  assert.match(validar(operacao + '\n| Pré-condições | |').join(), /precondicoes/);
  const id = (campo: string, valor: string): string =>
    diagnosticos(validar(operacao + '\n| ' + campo + ' | ' + valor + ' |'), 'gerar-techspec')[0].id;
  assert.equal(id('Protocolo', 'SQL'), id('Protocolo', 'gRPC'));
  assert.notEqual(id('Protocolo', 'SQL'), id('Origem', 'SQL'));
});

test('declarações validam nomes e a validação avulsa admite schema e adaptador', async () => {
  const { validarTasks } = await import(path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/gerar-tasks/scripts/validar-tasks.mjs'));
  const validar = (a: string, b: string): string[] => validarTasks(TECHSPEC_PARA_TASKS, TASKS_MD_CONFORME,
    new Map([['task-1.md', a], ['task-2.md', b]]));
  const erros = validar(TASK_1_CONFORME.replace('(CT-001) POST', '(CT-001) DELETE'),
    TASK_2_CONFORME.replace('(ENV-001) RECIBO_API_KEY', '(ENV-001) OUTRA'));
  assert.match(erros.join(), /CT-001 esperado POST/);
  assert.match(erros.join(), /ENV-001 esperado RECIBO_API_KEY/);
  const entrada = '#### Contratos de Entrada\n- [ ] (CT-002) INSERT recibos - Seção 4.2 do techspec.md - origem: DESCOBERTO';
  assert.deepEqual(validar(TASK_1_CONFORME, TASK_2_CONFORME.replace('#### Contratos de Saída', entrada + '\n#### Contratos de Saída')), []);
});

test('pendências respeitam APTO legado da autoria correta e mantêm ciclos abertos', async () => {
  const raiz = path.join(RAIZ_PROJETO, 'dist/boilerplate/skills');
  const { hash } = await import(path.join(raiz, 'gerar-techspec/scripts/contratos.mjs'));
  const { pendencias, alvosEstruturais, mudouAlvo } = await import(path.join(raiz, 'planejar-tasks/scripts/bloqueios.mjs'));
  const autor = { estado: 'AUTORIA', versao: 2 };
  const eventos = [{ estado: 'AUTORIA', versao: 1 }, { estado: 'BLOQUEADO', bloqueios: [{ id: 'B-1' }] }, autor];
  const apto = { estado: 'APTO', autoria: hash(JSON.stringify(autor)), versao: 2, bloqueios: [] };
  assert.ok(pendencias(eventos).has('B-1'));
  assert.ok(pendencias([...eventos, { ...apto, autoria: 'outra' }]).has('B-1'));
  assert.ok(pendencias([...eventos, { ...apto, fechamentos: [] }]).has('B-1'));
  assert.equal(pendencias([...eventos, apto, { estado: 'PUBLICADO' }]).size, 0);
  const alvo = (revisao: number, restricoes: string) => ({ revisao,
    alvos: alvosEstruturais([{ id: 'task-1.md', restricoes, limites: String(revisao) }], []) });
  const bloqueio = { tasks: ['task-1.md'], campos: ['restricoes'] };
  assert.equal(mudouAlvo(bloqueio, alvo(1, 'único'), alvo(2, 'único.')), false);
  assert.equal(mudouAlvo(bloqueio, alvo(1, 'único'), alvo(2, 'atômico')), true);
});

test('retomada revalida vínculos afetados, fontes alteradas e ancestralidade', async () => {
  const { validarVinculos } = await import(path.join(RAIZ_PROJETO, 'dist/boilerplate/skills/planejar-tasks/scripts/vinculos.mjs'));
  const ids = ['CT-001', 'CT-002'];
  const itens = Object.fromEntries(ids.map(id => [id, { id, fronteira: 'Client-Backend', tipo: 'feature' }]));
  const tasks = ids.map((id, i) => ({ id: 'task-' + (i + 1) + '.md', camada: 'Backend', entradas: [], saidas: [id] }));
  const verificadas: string[] = [];
  const ancestrais = new Map<string, Set<string>>();
  const conferir = (cache: object, fonte: string) => validarVinculos(itens, tasks, ancestrais, [],
    (ok: boolean, mensagem: string) => {
      assert.ok(ok, mensagem);
      verificadas.push(mensagem);
    }, cache, { prd: fonte });
  const cache = conferir({}, 'v1');
  verificadas.length = 0;
  conferir(cache, 'v1');
  assert.equal(verificadas.length, 0);
  ancestrais.set('task-2.md', new Set(['task-1.md']));
  conferir(cache, 'v1');
  assert.match(verificadas.join(), /CT-002/);
  assert.doesNotMatch(verificadas.join(), /CT-001/);
  conferir(cache, 'v2');
  assert.match(verificadas.join(), /CT-001/);
});
