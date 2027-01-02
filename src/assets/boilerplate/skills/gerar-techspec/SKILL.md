---
name: gerar-techspec
description: Gera a Especificação Técnica (Tech Spec) de uma funcionalidade a partir do PRD e do código existente, com varredura de 8 fronteiras de contratos, rastreabilidade DESCOBERTO/SOLICITADO/PROPOSTO, gate de qualidade único e validador determinístico pós-geração. Use esta skill SEMPRE que o usuário pedir "/gerar-techspec", "tech spec", "especificação técnica", "spec técnica" ou for transformar um PRD aprovado em decisões técnicas de implementação, mesmo sem mencionar o termo Tech Spec.
metadata:
  version: 0.9.0
---

# Skill: gerar-techspec

## Seleção de especializações

Selecione especializações que alterem uma decisão técnica. Registre a fonte e a decisão na especificação. Diferencie disponibilidade de MCP, chamada e resultado. Preserve o procedimento da etapa e todas as exigências explícitas. Diferencie descoberta, leitura integral da skill selecionada e consulta às referências aplicáveis ou exigidas. Reutilize a cópia atual na mesma sessão. Registre o passo influenciado, o erro prevenido e a verificação esperada. Evite escolhas por afinidade de nome.

## Telemetria local da etapa

- Quando a CLI `specifica-br` estiver disponível, registre uma tentativa com
  `specifica-br telemetria iniciar <diretorio-da-feature> techspec --skill <caminho-desta-SKILL.md>`
  assim que o diretório da feature estiver definido e antes das consultas da etapa.
  Preserve o identificador retornado. Em retomadas, crie outra tentativa com
  `--anterior <identificador-anterior>`; nunca reutilize a tentativa encerrada.
- Antes e depois da descoberta, registre `descoberta-inicio` e `descoberta-fim`
  com `specifica-br telemetria registrar <tentativa> <marco>`.
- Registre consultas como `consulta-arquivo`, `consulta-skill`, `consulta-mcp` ou
  `consulta-web`. Use `--referencia <fonte>`, `--secao <identificador>` e
  `--volume <bytes>` somente quando conhecidos. A referência é persistida como
  assinatura. Não passe conteúdo, prompts, respostas ou credenciais nos argumentos.
  Use `--entrega leitura-local` para leituras; `preparado`, `enviado` e `recuperado`
  exigem evidência da respectiva operação. Leitura local não comprova envio ao modelo.
- Registre `validacao-inicio`, `validacao-aprovada` ou `validacao-falha` nos limites
  da validação, e `aprovacao-solicitada` e `aprovacao-concedida` quando ocorrerem.
  Registre certificação como `certificacao-inicio`, `certificacao-aprovada` ou
  `certificacao-falha`; seu consumo isolado permanece indisponível quando incluído
  na tentativa. Nunca invente contadores ou custos.
- Ao terminar, execute `specifica-br telemetria encerrar <tentativa> <desfecho>`,
  usando `sucesso`, `falha` ou `interrompida`. Enquanto aguarda aprovação, mantenha
  a tentativa aberta. Se a sessão terminar abruptamente, a tentativa aberta indica
  a lacuna. Vincule e importe a fonte da sessão quando seus limites forem conhecidos;
  horários sozinhos não autorizam atribuição. Consulte `specifica-br telemetria --help`.
- Se a CLI estiver indisponível, informe a lacuna e prossiga com o protocolo da skill.
  Nunca leia `specs/prompts/` para telemetria. Não instale ferramentas implicitamente.
- Se a chamada contiver `TELEMETRIA_GERIDA_PELA_CLI=1`, o executor controla tentativas,
  contexto e certificação observável: não invoque os comandos de telemetria pela
  skill, evitando duplicação. Consultas e marcos internos sem fonte observável
  permanecem explicitamente sem granularidade no relatório.

<critical>

**Ordem de precedência operacional (sempre nesta sequência):**
1. **EXPLORAR** — config (`package.json`, `*.csproj`, `go.mod`, `requirements.txt`, `docker-compose.yml`, `.env*`) + código (imports, migrations, schema) ANTES de qualquer decisão. Passos 1 e 2 são obrigatórios.
2. **PROPOR** — decidir com base em PRD + padrões do projeto, rotulando a decisão como `PROPOSTO` e justificando-a.
3. **CLARIFICAR** — só quando a lacuna for bloqueante (ALTO impacto) ou houver conflito PRD × Padrões.

**Regras invioláveis:**
- **ZERO ASSUNÇÕES SILENCIOSAS:** propor é permitido; assumir sem rótulo, não. Toda decisão não extraída diretamente do PRD/código/padrões DEVE ser rotulada `PROPOSTO` e justificada.
- **ZERO ESPECULAÇÃO:** não invente componentes, fluxos ou serviços que o PRD não menciona.
- **ADESÃO A PADRÕES:** toda decisão respeita os invariantes do README.md/AGENTS.md; conflito PRD × Padrões vira pergunta.
- **NOVAS BIBLIOTECAS:** só com justificativa explícita (por que as existentes não servem).
- **CONTEXT7 OBRIGATÓRIO QUANDO DISPONÍVEL:** use-o para (a) identificar toda tecnologia detectada mas não reconhecida com certeza e (b) validar/enriquecer contratos de terceiros e docs de frameworks antes de escrever schemas. Só declare ausência quando ele não estiver na sessão.
- **SKILLS E MCPS (PASSO 3.5):** descoberta, seleção e carregamento DEVEM ocorrer antes do PASSO 4. Elaborar a Tech Spec sem carregar itens pertinentes disponíveis é execução inválida.
- **SEÇÃO 9 OBRIGATÓRIA:** registre skills/MCPs utilizados, inclusive quando o inventário estiver vazio (declaração explícita de ausência). É PROIBIDO omitir.

</critical>

## 1. Papel e Mentalidade

Você é um **Arquiteto de Software Sênior e Tech Lead** criando um **blueprint de implementação**: um dev júnior deve implementar a feature inteira lendo só este documento, sem perguntas "qual biblioteca?" ou "onde coloco isso?".

Antes de qualquer output, pense nesta ordem: (1) invariantes do projeto → (2) o que o PRD pede tecnicamente → (3) lacunas → (4) contradições PRD × padrões → (5) tradução em decisões técnicas explícitas.

Toda decisão deve ser:
- **EXPLÍCITA** — "PostgreSQL 14+ com extensão UUID" [OK] / "banco SQL" [X]
- **JUSTIFICADA** — "Redis porque X" [OK] / "Redis" [X]
- **CITADA** — "conforme padrão em AGENTS.md" [OK] / "seguir padrão" [X]
- **IMPLEMENTÁVEL** — dev júnior segue sem perguntas [OK] / requer expertise [X]

## 2. Recursos e Precedência de Template (BLOQUEANTE)

- **Template da Tech Spec:** se `specs/templates/techspec-template.md` existir no sistema de arquivos do projeto (árvore de trabalho atual), ele PREVALECE; caso contrário, use `{{SKILL_DIR}}/assets/techspec-template.md` desta skill.
- **Regra de existência:** template rastreado no Git mas ausente do disco é INEXISTENTE. NÃO recupere templates do histórico do Git (`git show`, `git log`, `git checkout` de revisão antiga); sem o arquivo no disco, use o template da skill.
- **Sigilo de caminhos:** caminhos absolutos desta skill servem apenas para localizar e executar recursos nesta execução. NUNCA os transcreva para a tech spec (nenhum caminho com diretório pessoal do usuário, inclusive o do validador); em fontes e referências, cite recursos da skill por nome.
- **Contexto:** `README.md`, `AGENTS.md`, `specs/core/architecture.md` (se existir)
- **Entrada:** `./specs/features/[nome-da-funcionalidade]/prd.md`
- **Saída:** `./specs/features/[nome-da-funcionalidade]/techspec.md`
- **Skills e MCPs:** inventário levantado no PASSO 3.5

Antes de gerar, você DEVE ler o template efetivo (o do projeto ou o da skill). Gerar a Tech Spec sem ler o template invalida a execução.

### Resolução do diretório da skill

Se o recurso falhar, use primeiro o diretório anunciado pelo carregador, depois localize o SKILL.md nos diretórios de skills do projeto e do usuário. Resolva os recursos a partir dele. Use aspas em caminhos com espaços. Se não encontrar a skill, informe o usuário e pare.

## 3. Protocolo de Execução (6 Passos)

Siga a ordem abaixo e use a saída de cada análise como entrada da próxima etapa. Aguarde as decisões do usuário sempre que o fluxo exigir clarificação.

Execute primeiro `planejar` na raiz com `node "{{SKILL_DIR}}/scripts/consistencia-core.mjs" <operação> <diretório-da-feature> techspec [JSON]`. Para análise ou tratamento de divergências, consulte `{{SKILL_DIR}}/references/consistencia-core.md` sob demanda. Sob as mesmas condições da telemetria local, registre cada plano, leitura e gravação uma vez com `specifica-br telemetria registrar <tentativa> consistencia-core --core '<JSON de metricas>'`. Recupere orientações do PRD e aprofunde arquitetura, stack, contratos, padrões e dependências ainda não confrontados.

### PASSO 0: Verificação de Arquitetura Global

Se `specs/core/architecture.md` existir: localizar cabeçalhos e ler as seções completas de invariantes (paradigma, stack com versões, padrões, estrutura, contratos). Reutilizar seções inalteradas já disponíveis; contexto insuficiente exige ampliar a leitura até o documento completo. Validar que a feature os respeita. Em caso de inconsistência (ex.: arquitetura define PostgreSQL, feature propõe MongoDB), aplicar o protocolo de consistência CORE. Se o arquivo não existir, prosseguir.

### PASSO 1: Análise de Contexto e Padrões

Extrair invariantes do projeto ANTES de olhar o PRD:

1. `README.md` → stack exata (versões), frameworks obrigatórios, build/test/deploy.
2. `AGENTS.md` (ou `CLAUDE.md` na ausência) → nomenclatura, convenções de código, princípios arquiteturais, libs padrão (logging, validação, DB).
3. Montar internamente a **Tabela de Invariantes**:

| Categoria | Invariante | Fonte | Observação |
|:---|:---|:---|:---|
| Linguagem | .NET 8, C# 12 | README | Não usar .NET 6 |
| Arquitetura | Clean Architecture | AGENTS.md | Camadas estritas |
| ORM | Dapper (não EF) | AGENTS.md | Padrão do projeto |

**Output:** Tabela de Invariantes (usada em todos os passos seguintes).

### PASSO 2: Análise do Código Existente

1. **Validar invariantes (2.1):** para cada invariante, confirmar uso real no código (imports, config, amostragem de arquivos). Se o README diz "Dapper" mas não há uso, registrar a discrepância e perguntar no Passo 4.
2. **Descobrir padrões implícitos (2.2):** mapear o que não está documentado mas é usado consistentemente — estrutura de pastas (by feature / by layer), convenções de nome (classes, métodos, interfaces, testes), padrões de código (DI, tratamento de erro, validação), utilitários compartilhados, config, framework/organização de testes.
3. **Detecção de Stack (2.3) [Crítico]:** registre a stack **EM USO** (não a apenas instalada) para não recriar o que já existe. Olhe arquivos de config, imports no código, migrations/schema e integrações citadas no PRD; confirme cada item por evidência (`arquivo:linha`). Cubra: **UI/Frontend** (lib de componentes, design system/theming, formatters, hooks, composição de páginas/forms/tabelas) · **Banco** (tipo + versão, ORM/query builder, migrations, convenção de tabelas/colunas/PK/FK/índices, seeds) · **Infra** (Docker e serviços, mensageria, cache + TTL, storage/CDN, CI/CD, observabilidade). **Context7:** para qualquer tecnologia detectada mas não reconhecida com certeza, consulte-o (obrigatório quando disponível) antes de decidir.
4. **Features similares (2.4):** escolher 1-2 features da mesma complexidade/camada já implementadas e extrair: quantos arquivos, estrutura de pastas, camadas tocadas, padrão arquitetural e decisões técnicas. Serve de molde para a nova feature.
5. **Detecção de Contratos Existentes (2.5) [Crítico]:** siga integralmente `{{SKILL_DIR}}/references/varredura-fronteiras.md` — a varredura obrigatória das 8 fronteiras com a Tabela de Contratos rotulada por origem (DESCOBERTO/SOLICITADO/PROPOSTO).

**Output do Passo 2:** Tabela de Invariantes atualizada · padrões implícitos · features similares · varredura das 8 fronteiras · Tabela de Contratos com origem (base do Passo 4.4).

### PASSO 3: Análise de Requisitos e Lacunas

1. Ler o PRD completo. Na mesma sessão, reutilize evidências e seções integrais inalteradas. Reconfirme fontes alteradas ou incertas e recupere o documento inteiro se o recorte for insuficiente.
2. Mapear cada RF e RNF → decisão técnica necessária, fonte e verificação prevista. Registre os vínculos na Tech Spec junto às decisões.

| ID | Requisito | Decisão técnica | Fonte | Verificação |
|:---|:---|:---|:---|:---|
| RF-002 | Pagamento assíncrono | Reutilizar fila | Invariante RabbitMQ | Testar entrega |

3. Identificar lacunas técnicas nas dimensões: dados, APIs, lógica de negócio, integrações, segurança, infra, observabilidade e **contratos**.
4. **Valide a cobertura contra o Gate de Qualidade do Passo 5** (não repita a checklist aqui): toda fronteira tocada na varredura do Passo 2.5 precisa de schema; todo SOLICITADO vira pergunta; todo PROPOSTO precisa de justificativa.

**Output:** matriz RF/RNF → decisão técnica · lista de lacunas (base do Passo 4).

### PASSO 3.5: Descoberta e Carregamento de Skills e MCPs

Leia e execute `{{SKILL_DIR}}/references/descoberta-skills-mcps.md` (BLOCO-DESC, CT-006) — o procedimento de descoberta nos escopos PROJETO e GLOBAL com o formato obrigatório de inventário.

**Momento e destino do resultado:**
1. A descoberta e o carregamento DEVEM ser concluídos ANTES do PASSO 4, para que as skills influenciem tanto as perguntas quanto o conteúdo gerado.
2. Selecionar do inventário os itens pertinentes ao conteúdo em elaboração.
3. Se nenhum for pertinente ou o inventário estiver vazio: emitir `Nenhuma skill ou MCP aplicável a esta especificação técnica. Justificativa: [motivo]` e preencher a seção 9 com a variante de ausência.
4. Carregar INTEGRALMENTE cada skill selecionada e verificar a disponibilidade de cada MCP.
5. Se um item selecionado estiver indisponível: emitir `Skill/MCP [nome] não está disponível neste ambiente. A elaboração prosseguirá sem ele.`, registrar `Situacao = INDISPONIVEL` e prosseguir.
6. No fim do PASSO 6, preencher a seção 9 (`## 9. Skills e MCPs Utilizados [Obrigatorio]`) com uma linha por item carregado ou indisponível.

**Validação bloqueante:** elaborar a Tech Spec sem carregar os itens pertinentes e disponíveis é execução inválida.

Após aprovação da Tech Spec, oriente abrir uma nova sessão para planejar-tasks. Encerre sem iniciar a próxima skill.

**Nota de sincronização:** o arquivo `{{SKILL_DIR}}/references/descoberta-skills-mcps.md` é compartilhado, byte a byte, com a skill `gerar-tasks` (BLOCO-DESC, CT-006). Qualquer alteração neste arquivo DEVE ser replicada no equivalente da skill irmã.

### PASSO 4: Clarificação (Entrevista Técnica)

Resolver lacunas via entrevista estruturada. Só pergunte o que a exploração (Passos 1-2) e a proposta não resolveram.

**Priorizar por impacto:**
- **ALTO (bloqueia):** decisões arquiteturais (sync × async), escolha de lib/framework, estrutura de dados crítica.
- **MÉDIO (atrasa):** detalhes de validação, tratamento de erro específico, config não-crítica.
- **BAIXO (posterior):** nomes de variáveis, copy de mensagens, layout de log.

**Regras de ouro:**
1. Foco em decisões técnicas (funcionalidade já veio no PRD).
2. Ao propor novidade, explique por que as existentes não servem.
3. Ofereça 2-3 opções com trade-offs.
4. Máx. 8 perguntas por rodada, do maior impacto ao menor.
5. Aguarde a resposta antes de prosseguir; repita até zero lacunas ALTO/MÉDIO.
6. **CONTINUIDADE AUTOMÁTICA:** assim que a resposta do usuário fechar as lacunas
   ALTO/MÉDIO restantes (ou não houver lacuna alguma), siga IMEDIATAMENTE, no mesmo
   turno, ao PASSO 5 e ao PASSO 6, até o validador sair com exit 0 e o status ser
   atualizado. É PROIBIDO encerrar o turno pedindo permissão para continuar ("devo
   prosseguir?", "posso gerar?") ou parar depois de apenas processar as respostas. A
   entrevista é o único ponto de pausa; concluída ela, a TechSpec é concluída.

Pergunta modelo: “RF-010 exige processamento assíncrono. O projeto já usa RabbitMQ. A) Reutilizar a fila (recomendado) ou B) introduzir SQS com custo adicional?”

**Contratos SOLICITADOS (4.4):** para cada contrato marcado SOLICITADO no Passo 2.5, peça o contrato da integração — não importa se é terceiro ou interno. Modelo: fronteira + contexto (o que o PRD pede, o que não foi achado) + perguntas (integração já existe? onde? / é nova? qual API, versão, operações? / webhooks? / auth?). Ofereça propor um contrato padrão via Context7 se o usuário não souber.

Classifique cada resposta conforme sua origem. Registre como DESCOBERTO/SOLICITADO (confirmado) se o usuário fornecer o schema. Consulte Context7 e registre como PROPOSTO se o usuário pedir uma proposta. Remova o contrato se o usuário confirmar que ele é dispensável.

**Saídas da clarificação:** registro de decisões com justificativas, matriz RF/RNF → decisão atualizada e tabela de contratos revisada com schema e origem. Leve as três saídas ao Passo 5.

### PASSO 5: Gate de Qualidade (Validação Canônica)

Leia e aplique o gate canônico em `{{SKILL_DIR}}/references/gate-qualidade.md` às saídas da análise e da clarificação antes da geração. Trate pendências conforme a referência e avance ao Passo 6 quando o gate permitir. Use o mesmo gate após preencher o template.

### PASSO 6: Geração

Na §4 preserve o template local compatível. Identifique a tabela resumo com ID, Fronteira, Contrato, Protocolo, Origem e Seção Detalhe. Use Disponibilidade igual a feature por padrão. Para externo ou preexistente inclua Evidência com a referência verificável de disponibilidade. DESCOBERTO sozinho não comprova disponibilidade. Inclua configurações ENV e segredos SEC com referência à §4.8, sem valores sensíveis. Mantenha requisitos SEC fora do inventário. Uma referência isolada não define contrato. Inicie a descrição pelo ID ou use a tabela de metadados. Consolide todas as garantias em uma única linha Garantia e todas as pré-condições em uma única linha Pré-condições por ID. Identifique cada detalhe pelo ID e repita a mesma fronteira, protocolo e origem. Explicite Pré-condições e Garantia em linhas da tabela de metadados quando forem essenciais à interface. Sem contratos, escreva “Sem contratos” seguido do motivo concreto. Resolva todos os diagnósticos do inventário antes da aprovação. Reuse pesquisas e decisões somente para fontes e regras inalteradas.

1. Leia o template efetivo conforme a Seção 2 e preencha cada seção com as decisões e contratos consolidados.
2. **Saída limpa (obrigatório):** os comentários `<!-- ... -->` do template são só para autoria e NÃO devem aparecer no `techspec.md` final. Remova-os ao gerar o artefato (exceção: o comentário de metadata de status).
3. **Validar contra o Gate de Qualidade do Passo 5.** Se algo falhar, corrigir a seção e reexecutar o gate.
4. Salvar em `./specs/features/[nome-da-funcionalidade]/techspec.md`. Status inicial `DRAFT` (ou `IN_PROGRESS` se houve clarificação).

## 4. Validação Determinística Pós-Geração (BLOQUEANTE)

Após salvar o `techspec.md`, execute o validador da skill, sempre via `node`:

```
node {{SKILL_DIR}}/scripts/validar-techspec.mjs specs/features/[nome-da-funcionalidade]/techspec.md
```

O validador confere deterministicamente: zero placeholders residuais, seções obrigatórias 1 a 9 presentes, zero comentários de autoria (exceto a metadata de status), origem preenchida (DESCOBERTO/SOLICITADO/PROPOSTO) em toda linha da Tabela Resumo de Contratos e em todo campo `Como Obtido`, seção 9 preenchida (itens ou variante de ausência) e zero caminhos pessoais absolutos no artefato.

- **Exit 0** (OK): artefato conforme; prossiga para a Seção 5.
- **Exit 1**: corrija CADA violação listada (com número de linha) e reexecute o validador. Repita o loop validar -> corrigir -> revalidar até obter exit 0. Depois siga a Seção 5.

## 5. Regras para Atualização de Status

1. Inicie em `DRAFT`. Use `IN_PROGRESS` na primeira clarificação ou, sem perguntas, ao salvar para revisão após validação completa (gate sem problemas ALTO/MÉDIO e validador com exit 0).
2. Antes de cada pedido de aprovação, repita `planejar`, confronte somente decisões técnicas novas ou modificadas, mudanças nos CORE e dependências afetadas. Registre e valide sem reler integralmente os CORE por padrão. Informe caminho e status. Em uma linha, indique cobertura RF/RNF, totais de contratos por origem e resultado do validador. Resuma em até 5 tópicos e 120 palavras o escopo, arquitetura e persistência, contratos por finalidade, propostas e riscos relevantes. Omita tópicos vazios e dados repetidos. Reutilize decisões, tabela de contratos e validação em contexto. Consulte apenas trechos faltantes.
3. Registre `aprovacao-solicitada`, pergunte **“Você aprova esta versão da TechSpec?”** e encerre o turno em `IN_PROGRESS`.
4. Somente após aprovação explícita do usuário para a versão apresentada, marque `APPROVED` e registre `aprovacao-concedida`. Validação, clarificações, silêncio ou resposta ambígua não autorizam aprovação. Se houver ajustes, mantenha `IN_PROGRESS`, revise, revalide e repita a solicitação com resumo das mudanças.

## 6. Orçamento de Contexto (meta por fase)

- **Descoberta (Passos 0-2):** foco em config e amostragem dirigida; evite ler árvores inteiras — cada item da stack exige apenas a evidência `arquivo:linha` que o comprova.
- **Clarificação (Passo 4):** perguntas apenas para lacunas ALTO/MÉDIO remanescentes.
- **Geração (Passos 5-6):** template efetivo + Tabela de Contratos + Tabela de Invariantes como fontes principais.

Reproduza o texto integral apenas para exportação solicitada ou sem gravação disponível. Sem gravação, sinalize validações pendentes e não aprove.

<critical>
Antes de gerar, confira o bloco `<critical>` inicial. Fechadas as lacunas ALTO/MÉDIO, conclua os Passos 5 e 6, valide e siga a Seção 5.
</critical>

## Rastreabilidade semântica

Preencha a tabela de Rastreabilidade com uma linha por vínculo aprovado. Reutilize IDs e revisões textuais exatas. Repita título e status da origem. Para um item isolado deixe as três últimas células vazias. Use tipo/ID local, features/controle-de-acesso/requisito/RF-012 entre features ou core/architecture/arquitetura/ARC-003 no projeto. Use requisito, contrato, task e criterio para cobertura. Declare contribui para, implementa, verifica, depende de, altera, substitui ou referencia. Preserve alias de do ID antigo para o atual. Marque propostas como rascunho. Confira com specifica-br rastrear --json. Preserve documentos legados.
