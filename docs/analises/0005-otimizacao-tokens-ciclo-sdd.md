# Consumo de tokens e gestão de contexto no ciclo SDD do Specifica-br

Análise de 28/12/2026. Este documento consolida o diagnóstico, os experimentos de volume documental, as propostas de evolução e as observações posteriores à análise. As propostas descrevem um desenho para avaliação. O comportamento vigente está indicado em cada etapa.

**Ir ao [roteiro aprovado](#10-roteiro-aprovado)** · [Telemetria do ciclo SDD](#101-telemetria-do-ciclo-sdd) · [Rastreabilidade semântica](#102-rastreabilidade-semântica) · [Gerenciamento de contexto](#103-gerenciamento-de-contexto) · [Banco de conhecimento local](#104-banco-de-conhecimento-local)

## Síntese e decisões

A recomendação central é produzir uma task com contexto próprio, rastreável e suficiente para iniciar a implementação. O PRD define o negócio, a TechSpec define a solução e a task orienta a execução. A CLI pode localizar e entregar trechos literais das fontes conforme as dependências identificadas na geração da task.

| Tema | Situação após a discussão |
|---|---|
| PRD | Houve concordância em preservar a profundidade do documento e otimizar a descoberta. |
| TechSpec | Houve concordância com a otimização. A arquitetura já documenta a maior parte do conhecimento técnico. A criação de outro diretório de conhecimento permanece em aberto. |
| Geração de tasks | Houve concordância com a seleção de contexto durante a decomposição e a recuperação precisa das fontes. |
| Ciclo proposto e medição | Houve concordância com o fluxo da seção 8 e a avaliação da seção 9. |
| Skills e MCPs | Aprovada a seleção de skills por contribuição concreta à etapa ou ao passo de execução. As obrigações vigentes continuam válidas até a atualização dos procedimentos e validadores. |
| Roteiro | Aprovada a sequência das quatro iniciativas da seção 10. |
| SQLite | Aprovada a comparação com o índice em memória. A adoção depende dos resultados e da revisão da arquitetura vigente. |
| Agentes | A seção 6 compara alternativas. A escolha de um runtime permanece em aberto. |

O objetivo é reduzir o custo total por feature certificada, preservando as regras de negócio, os contratos, a qualidade da implementação e a capacidade de auditoria.

## 1. Diagnóstico quantitativo

### 1.1. Artefatos do ciclo

Foram examinadas 15 features com PRD, TechSpec e tasks numeradas, totalizando 117 tasks. A medição usou o tokenizador `o200k_base` de `js-tiktoken` 1.0.21. Os números servem para comparar os textos locais. Outros modelos podem contabilizá-los de forma diferente.

| Artefato | Tokens acumulados | Média |
|---|---:|---:|
| PRD | 93.572 | 6.238 por feature |
| TechSpec | 150.896 | 10.060 por feature |
| Índice tasks.md | 17.344 | 1.156 por feature |
| Tasks individuais | 531.766 | 4.545 por task |
| **Total** | **793.578** | |

As tasks individuais representam 67% do volume desses quatro grupos. Os arquivos refletem o estado em disco, incluindo evidências de execução, revisões e versões antigas dos templates. O volume atual de uma task concluída pode superar bastante o texto disponível na primeira tentativa.

| Feature | PRD | TechSpec | Tasks individuais | Contexto de execução |
|---|---:|---:|---:|---:|
| comando-executar-tasks-global | 11.766 | 17.579 | 131.763 | 9.640 |
| executar-tasks-opencode | 9.970 | 22.032 | 49.978 | 10.691 |
| roteamento-execucao-por-task | 9.588 | 16.959 | 45.867 | 9.502 |
| melhorias-visuais-executar-tasks | 14.727 | 21.479 | 84.583 | Ausente |
| executar-tasks-opencode-v2 | 9.056 | 17.856 | 38.144 | Ausente |

Em todos os cinco casos da tabela, PRD e TechSpec juntos ultrapassam 25 mil tokens. Esse volume só entra no contexto do modelo se os textos forem efetivamente entregues.

### 1.2. Skills, templates e referências

A contagem considera um exemplar de cada arquivo Markdown distribuído na pasta da skill na árvore de desenvolvimento. Os validadores executados localmente ficam fora da soma.

| Skill | Instruções | Templates | Referências | Total disponível |
|---|---:|---:|---:|---:|
| gerar-prd | 3.356 | 1.565 | 0 | 4.921 |
| gerar-techspec | 4.257 | 3.728 | 3.032 | 11.017 |
| gerar-tasks | 3.650 | 2.437 | 4.085 | 10.172 |
| executar-task | 3.071 | 0 | 0 | 3.071 |
| **Total** | **14.334** | **7.730** | **7.117** | **29.181** |

Os templates do projeto têm precedência quando existem. Referências podem ser carregadas seletivamente. O corpo de execução sem o cabeçalho de metadados soma aproximadamente 2.972 tokens. Uma exposição inicial por task em um lote de 15 tasks representa cerca de 45 mil tokens de instruções antes de código, documentos, ferramentas e histórico.

Foram encontradas diferenças entre as skills em desenvolvimento, as cópias do build e as instaladas globalmente. Para avaliar uma mudança, registrar a versão e a assinatura do conteúdo efetivamente utilizado. A árvore local já incorpora reduções de instruções e orientações de reúso que podem estar ausentes na cópia executada.

### 1.3. Telemetria histórica

O [estudo de contexto e telemetria](../analises/0004-contexto-e-telemetria-sdd.md) apresenta a reconciliação detalhada. A conferência dos principais totais abrangeu 133 arquivos JSONL locais, de 03/09 a 24/12/2026 UTC, excluindo simulações nas métricas reais.

| Indicador | Resultado |
|---|---:|
| Lotes reais encerrados | 121 |
| Tentativas iniciadas | 296 |
| Execuções de task encerradas | 173 |
| Construções de contexto | 16 |
| Reaproveitamentos de contexto | 67 |
| Tokens contabilizados nos lotes encerrados | 390.378.024 |
| Tokens nos encerramentos de task | 343.433.485 |
| Tokens registrados na construção dos contextos | 7.323.064 |
| Tokens recuperados por diferença em intervalos com limites | 39.621.475 |

Nos 173 encerramentos de task, 326.876.661 tokens, cerca de 95,2%, correspondem a leituras de cache. Os totais representam tráfego contabilizado pela CLI. Preço, consumo da janela do plano, texto inédito e leituras de cache precisam de métricas distintas. As definições de turno e a contabilização de raciocínio também variam entre ferramentas.

É preciso separar entrada inédita, leitura e criação de cache, saída, raciocínio, turnos, duração, custo financeiro e consumo de janela quando disponível. A série histórica não identifica quais seções documentais chegaram ao modelo. Também faltam medições equivalentes para as três etapas de geração. Portanto, o custo do ciclo completo ainda é desconhecido.

## 2. Sobreposição de responsabilidades

Uma regra pode reaparecer na história de usuário, requisito funcional, aceite, decisão técnica, contrato, contexto compartilhado, requisitos da task, detalhes de implementação, critérios de conclusão e evidências. Parte dessa repetição preserva rastreabilidade. A cópia integral de conteúdo normativo eleva o custo de atualização e o risco de divergência.

```mermaid
flowchart TD
    U[Desejo do usuário] --> P[PRD]
    P --> T[TechSpec]
    P --> G[Geração de tasks]
    T --> G
    G --> A[Task 1]
    G --> B[Task 2]
    G --> C[Task N]
    P --> X[Contexto de execução opcional]
    T --> X
    R[Arquitetura e regras] --> X
    X --> E1[Execução 1]
    X --> E2[Execução 2]
    X --> E3[Execução N]
    A --> E1
    B --> E2
    C --> E3
    P -. Consulta .-> E1
    T -. Consulta .-> E1
    P -. Consulta .-> E2
    T -. Consulta .-> E2
    P -. Consulta .-> E3
    T -. Consulta .-> E3
```

| Responsabilidade | Fonte principal | Informação necessária na execução |
|---|---|---|
| Definição do negócio | PRD | Regras e critérios aplicáveis |
| Definição da solução | TechSpec | Contratos, decisões e restrições aplicáveis |
| Convenções do projeto | Arquitetura e regras do repositório | Invariantes globais e convenções da camada |
| Instrução de implementação | Task | Objetivo, passos, escopo, referências e certificação |

A proposta mantém relações explícitas entre esses artefatos. Uma referência deve identificar a fonte e a seção com precisão suficiente para recuperar o conteúdo vigente.

## 3. Análise das etapas de geração

### 3.1. Gerar PRD

A [skill gerar-prd](../../src/assets/boilerplate/skills/gerar-prd/SKILL.md) realiza descoberta, consulta à visão de produto e a features relacionadas, entrevista, confirmação do entendimento, leitura do template, geração, validação semântica e validação determinística.

Essa etapa tem menor frequência de repetição que a execução. Um requisito mal compreendido pode gerar retrabalho na TechSpec e em várias tasks. A recomendação é preservar a profundidade do PRD.

| Ponto | Oportunidade |
|---|---|
| Features anteriores | Localizar funcionalidades e requisitos por domínio e identificador. |
| Visão de produto | Recuperar seções pertinentes e ampliar a leitura diante de dúvida ou conflito. |
| Entrevista | Perguntar somente sobre lacunas reais após a descoberta. |
| Confirmação | Apresentar decisões, premissas e pendências suficientes para aprovação. |
| Template | Separar orientação de autoria e estrutura obrigatória. |
| Validação | Delegar verificações estruturais à CLI e manter revisão semântica. |

Parte dessas orientações já existe na skill local. O ganho adicional depende da qualidade das referências e da recuperação das seções.

Exemplo de identificação estável para um requisito e seus critérios de aceite.

```markdown
### RF-012 — Bloqueio após tentativas inválidas

O sistema deve bloquear temporariamente o acesso
após cinco tentativas consecutivas inválidas.

Critérios de aceite

- CA-012.1 — Bloquear após a quinta tentativa.
- CA-012.2 — Manter o bloqueio durante 15 minutos.
- CA-012.3 — Reiniciar a contagem após sucesso.
```

A referência precisa incluir a feature de origem. A seção 13 mostra por que o identificador isolado é ambíguo. Prioridade de otimização média.

### 3.2. Gerar TechSpec

A [skill gerar-techspec](../../src/assets/boilerplate/skills/gerar-techspec/SKILL.md) exige PRD completo, README, arquitetura, regras, configuração, dependências, código, identificação da stack, varredura de oito fronteiras, consulta à documentação, descoberta de skills e MCPs, carregamento das skills selecionadas, entrevista técnica e validação antes e depois da geração.

O PRD completo é apropriado para transformar necessidades de negócio em decisões técnicas sem omitir requisitos. O custo evitável aparece na redescoberta de informações estáveis. Em um projeto com .NET, PostgreSQL, Entity Framework, Redis, xUnit e arquitetura em camadas, a identificação repetida de versões e convenções pode consumir vários turnos a cada feature.

#### Reaproveitamento da arquitetura

A proposta inicial considerou cinco arquivos auxiliares.

```text
.specifica/
├── project-index.json
├── architecture-index.json
├── conventions.json
├── contracts-index.json
└── capabilities.json
```

A observação posterior sobre o [architecture.md](../../specs/core/architecture.md) muda a recomendação. As seções 1 a 5 já cobrem paradigma, stack, convenções, estrutura e contratos. As seções 6 a 10, 12 e 13 cobrem pipeline, observabilidade, testes, segurança, governança, integrações e maturidade dos testes.

A primeira opção a testar é localizar essas seções diretamente, cruzar com os arquivos atuais quando houver risco de desatualização e devolver somente as evidências relevantes. O diretório acima permanece como registro da hipótese inicial. Não há necessidade demonstrada de criar cinco arquivos ou manter uma segunda descrição da arquitetura.

Um índice derivado pode guardar localização de seções, símbolos, caminhos, assinaturas de origem e vínculos entre requisitos e contratos. A disponibilidade de ferramentas é dinâmica e deve ser verificada no ambiente da execução. Divergências entre arquitetura aprovada e código exigem análise explícita.

#### Investigação proporcional ao escopo

| Mudança | Investigação prioritária |
|---|---|
| Nova API | Contratos, autenticação, persistência e testes |
| Alteração visual | Componentes, design system e acessibilidade |
| CLI | Argumentos, mensagens, compatibilidade e testes |
| Refatoração interna | Dependências, fronteiras e regressões |
| Documentação | Convenções e documentos relacionados |

Preservar a verificação inicial das oito fronteiras e aprofundar as aplicáveis. As instruções, templates e referências técnicas somam cerca de 11 mil tokens disponíveis antes do PRD e do código. Prioridade alta.

### 3.3. Gerar tasks

A [skill gerar-tasks](../../src/assets/boilerplate/skills/gerar-tasks/SKILL.md), o [template individual](../../src/assets/boilerplate/skills/gerar-tasks/assets/task-template.md) e o [validador](../../src/assets/boilerplate/skills/gerar-tasks/scripts/validar-tasks.mjs) já relacionam boa parte dos elementos necessários para selecionar o contexto.

O planejamento lê os documentos reais por seções, exige a seção 4 técnica completa, prioriza o plano da seção 8, pesquisa por task, faz descoberta independente de ferramentas, cruza os documentos CORE e apresenta o plano antes da gravação. O planejador já conhece requisitos, contratos, decisões, camada, arquivos, exemplos, passos, aceite, dependências e ferramentas. Esse é o melhor momento para declarar o que a execução precisará recuperar.

#### Distribuição observada

Nas três features com contexto compartilhado, as 33 tasks somam 227.608 tokens. A tokenização independente das seções produz pequenas diferenças de contagem nas fronteiras do texto.

| Seção | Tokens aproximados |
|---|---:|
| Metadados e título | 4.644 |
| 1. Contexto e objetivo | 11.120 |
| 2. Requisitos | 42.759 |
| 3. Plano de execução | 61.005 |
| 4. Detalhes de implementação | 25.786 |
| 5. Contexto de arquivos | 8.887 |
| 6. Critérios de aceite | 14.947 |
| 7. Arquivos relevantes | 7.298 |
| 8. Notas e evidências | 39.553 |
| 9. Skills e MCPs | 11.609 |

As seções 2, 3 e 4 concentram aproximadamente 57% do conteúdo. A seção 8 reflete o trabalho já realizado. Cada seção deve acrescentar uma informação útil. A comparação entre requisitos, plano e detalhes deve procurar redundância antes de qualquer corte.

#### Exemplo conceitual de task

```markdown
# Task 03 — Implementar bloqueio de acesso

## 1. Objetivo

Implementar o bloqueio temporário de acesso após
tentativas consecutivas inválidas.

## 2. Escopo

- Requisito RF-012
- Critérios CA-012.1, CA-012.2, CA-012.3
- Contrato CT-004
- Dependência task-02

## 3. Invariantes aplicáveis

- Limite de cinco tentativas.
- Bloqueio durante 15 minutos.
- Reiniciar contagem após sucesso.

## 4. Referências técnicas

- techspec.md — CT-004
- techspec.md — Decisão DT-007
- architecture.md — Persistência

## 5. Arquivos

Leitura
- src/services/session-service.ts

Escrita
- src/services/access-service.ts
- tests/access-service.test.ts

## 6. Implementação

- [ ] Registrar tentativas inválidas.
- [ ] Aplicar bloqueio.
- [ ] Reiniciar contador após sucesso.
- [ ] Implementar testes de regressão.

## 7. Certificação

- [ ] Build concluído.
- [ ] Testes aprovados.
- [ ] Critérios de aceite comprovados.
```

O exemplo simplifica o formato para demonstrar responsabilidades. A adoção exigiria compatibilidade com metadados, evidências, seção de ferramentas, validadores, adaptadores e tasks antigas.

A task deve permitir iniciar o trabalho, localizar a definição normativa e recuperar um contrato complexo sem reproduzi-lo em vários arquivos. Um contrato de 2 mil tokens compartilhado por cinco tasks pode ter uma única definição e cinco referências.

#### Tamanho e atomicidade

Cada nova task exige inicialização do harness, instruções, regras, ferramentas, contexto, localização de código, build, testes e certificação. Dez tasks muito pequenas podem custar mais que três unidades coesas. O critério de divisão proposto é a possibilidade de implementar, validar e entregar uma responsabilidade independente, preservando isolamento de camadas e recuperação de falhas. Prioridade muito alta.

## 4. Executar task e decidir quando gerar contexto

O contexto compartilhado resolve um problema legítimo quando várias tasks precisam das mesmas informações. A proposta é condicionar a construção à economia esperada e comparar essa estratégia com leitura dirigida e seleção por task.

Exemplo ilustrativo com PRD de 10 mil tokens, TechSpec de 22 mil, contexto compartilhado de 10 mil e dez tasks.

| Estratégia | Exposição documental acumulada |
|---|---:|
| PRD e TechSpec integrais em todas as tasks | 320.000 |
| Contexto compartilhado integral em todas as tasks | 100.000 |
| Contexto específico hipotético de 2 mil tokens por task | 20.000 |

O exemplo considera uma entrega por task. Geração, consultas adicionais, cache e turnos ficam fora da conta. O primeiro cenário é uma referência hipotética.

### 4.1. Comportamento observado

A [skill executar-task](../../src/assets/boilerplate/skills/executar-task/SKILL.md) orienta a leitura integral da task e do contexto disponível, o uso das invariantes, a consulta aos assuntos pertinentes do mapa e a investigação de todas as lacunas. PRD e TechSpec são consultados pelas referências de requisitos, contratos e seções. Referência insuficiente exige ampliar a consulta, inclusive até o documento completo, registrando a justificativa.

O executor deve verificar o estado anterior, carregar as ferramentas declaradas conforme o procedimento vigente, apresentar o contrato de execução, editar os arquivos permitidos, certificar o resultado e atualizar a task e o índice. A implementação atual orienta busca de símbolos, leitura por recortes, edição pontual e reúso de conteúdo inalterado.

| Harness | Entrega prevista pelo adaptador |
|---|---|
| [Claude Code](../../src/utils/tool-adapters/claude-code-adapter.ts) | Caminho de arquivo adicional no prompt de sistema |
| [OpenCode](../../src/utils/tool-adapters/opencode-adapter.ts) | Conteúdo no prompt ou caminho no arquivo de instruções |
| [Codex](../../src/utils/tool-adapters/codex-adapter.ts) | Conteúdo em `developerInstructions` |

Os adaptadores examinados não concatenam automaticamente PRD e TechSpec inteiros em todas as chamadas. Um caminho entregue à ferramenta, um arquivo lido localmente pela CLI e um trecho efetivamente recebido pelo modelo são eventos distintos.

O [serviço de contexto](../../src/utils/context-pack-service.ts) controla construção, reaproveitamento e falhas. A [assinatura](../../src/utils/context-pack-fingerprint.ts) cobre PRD, TechSpec, arquitetura, AGENTS, CLAUDE, gerador e conteúdo produzido. A integridade do arquivo por si só não comprova a completude das invariantes. O gerador de contexto de execução do lote é diferente da skill gerar-contexto, que trabalha nos documentos CORE.

Dois pontos afetam a confiabilidade dos experimentos.

1. `--no-context-pack` desativa construção e injeção pelo executor. A skill ainda orienta procurar um arquivo existente. Um ensaio sem contexto precisa controlar também a leitura autônoma.
2. `--pack-max-tokens` emite aviso de excesso. O conteúdo pode continuar sendo entregue acima do limite. Um limite efetivo deve preservar requisitos, com expansão explícita quando necessária.

### 4.2. Consultas adicionais

Na feature roteamento-execucao-por-task, oito das dez tasks registraram consultas adicionais ao PRD ou à TechSpec mesmo declarando uso do contexto. Os motivos incluíram algoritmos, critérios de aceite, contratos, decisões de arquitetura, comportamentos esperados e casos de teste.

As evidências da seção 8 foram escritas pelos agentes. Elas não medem o número de tokens devolvidos por cada consulta. Consultar uma fonte pode ser a ação correta diante de uma lacuna. O objetivo é reduzir buscas redundantes e preservar consultas necessárias.

### 4.3. Simulação de seleção por contrato

Foram usados os três contextos presentes nas features e suas 33 tasks. O experimento estático seguiu o procedimento abaixo.

1. Retirar a seção 8 de evidências da task antes de capturar referências.
2. Localizar identificadores CT, ENV e SEC numerados no texto restante.
3. Dividir o contexto por cabeçalhos Markdown de níveis 1 a 4 e identificar os blocos de nível 4 iniciados por esses IDs.
4. Selecionar os contratos citados e expandir recursivamente os IDs encontrados nos blocos selecionados.
5. Preservar os demais blocos, incluindo regras, stack, códigos de erro, mapa e lacunas.
6. Manter o contexto completo nas duas tasks sem correspondência identificável.
7. Tokenizar o conteúdo reunido por task e comparar com uma entrega integral para cada uma.

| Feature | Tasks | Integral | Apenas IDs diretos | Com dependências | Redução com dependências |
|---|---:|---:|---:|---:|---:|
| roteamento-execucao-por-task | 10 | 95.020 | 75.560 | 77.072 | 18,9% |
| executar-tasks-opencode | 11 | 117.601 | 79.074 | 85.370 | 27,4% |
| comando-executar-tasks-global | 12 | 115.680 | 80.146 | 80.720 | 30,2% |
| **Total** | **33** | **328.301** | **234.780** | **243.162** | **25,9%** |

A seleção direta reduziu o volume em 28,5%. A expansão das referências entre contratos devolveu 8.382 tokens ao conjunto e preservou uma redução de 85.139 tokens. A seleção por cabeçalhos não detecta toda dependência semântica. Regras gerais, códigos de erro e mapas continuam inteiros.

A redução de 25,9% se aplica ao componente documental simulado. Ainda faltam execução com modelos reais, inspeção da cobertura semântica, aferição de consultas adicionais e comparação de custo total.

### 4.4. Ponto de equilíbrio

Considere G como custo de geração e atualização, C como custo médio por task com o contexto, D como custo médio da leitura dirigida e N como número de tasks restantes. C deve incluir a entrega do contexto e as consultas que persistirem. Usar a mesma unidade para os três custos.

```text
G + N × C < N × D
N > G / (D − C), quando D > C
```

Se uma task recupera 3 mil tokens diretamente e recebe 10 mil tokens no contexto compartilhado, esse contexto começa em desvantagem na comparação de volume. Quando C é maior ou igual a D e G é positivo, ampliar o lote não compensa a construção nessa métrica. Para um contexto válido já construído, considerar apenas o custo futuro de atualização e entrega.

A quantidade de tasks, isoladamente, não define um limite universal. O cálculo precisa considerar cache, estabilidade das fontes, repetições e qualidade dos resultados.

## 5. Arquitetura proposta para gestão de contexto

```mermaid
flowchart TD
    U[Usuário] --> P[PRD]
    P --> T[TechSpec]
    P --> I[Índice de requisitos e contratos]
    T --> I
    A[Arquitetura] --> I
    R[Regras do projeto] --> I
    I --> G[Geração de tasks]
    G --> T1[Task 1]
    G --> T2[Task 2]
    G --> TN[Task N]
    T1 --> S[Seletor de contexto]
    T2 --> S
    TN --> S
    I --> S
    S --> C[Contexto específico da task]
    C --> E[Executor]
    E -. Consulta adicional .-> I
    E --> V[Validação determinística e semântica]
    V --> D[Task certificada]
```

### 5.1. Camadas de contexto

| Camada | Conteúdo | Carregamento |
|---|---|---|
| Projeto | Regras e convenções globais | Regras obrigatórias sempre, demais por aplicabilidade |
| Feature | Decisões e invariantes compartilhadas | Por referência |
| Task | Objetivo, requisitos, contratos e aceite | Sempre no escopo necessário |
| Implementação | Código, símbolos e exemplos | Sob demanda |
| Execução | Estado, erros e evidências | Incremental |

### 5.2. Manifesto por task

O planejador pode declarar dependências estruturadas nos metadados da task. Um arquivo auxiliar gerado automaticamente é outra alternativa. A preferência inicial é preservar o Markdown como artefato editável. O exemplo abaixo usa IDs locais à feature, com a referência de arquitetura resolvida no escopo do projeto.

```json
{
  "feature": "controle-de-acesso",
  "task": "task-03",
  "requirements": ["RF-012"],
  "acceptanceCriteria": ["CA-012.1", "CA-012.2", "CA-012.3"],
  "contracts": ["CT-004"],
  "decisions": ["DT-007"],
  "architecture": ["ARC-003"],
  "dependencies": ["task-02"],
  "skills": [],
  "mcps": []
}
```

As convenções de IDs de decisões e arquitetura são ilustrativas. Para documentos existentes, aceitar referências por caminho e cabeçalho completo. Referência ambígua ou inexistente precisa ser reportada e investigada.

### 5.3. Divisão do trabalho

| Atividade | Responsável proposto |
|---|---|
| Interpretar requisitos e dependências semânticas | IA |
| Relacionar requisitos, contratos e verificações | IA com validação estrutural da CLI |
| Localizar seções e extrair texto literal | CLI |
| Validar referências e remover duplicações exatas | CLI |
| Verificar alterações nas fontes | CLI |
| Medir e montar o contexto inicial | CLI |
| Implementar, interpretar falhas e resolver ambiguidades | IA, com decisão do usuário quando necessária |

### 5.4. Prevenção de divergência

Uma alteração de contrato pode tornar obsoletas oito cópias em oito tasks. Manter a definição normativa na origem, registrar IDs e instruções específicas na task, recuperar o conteúdo vigente e verificar as assinaturas antes de executar. Ao detectar mudança relevante, sinalizar as tasks afetadas para reavaliação.

Preservar literalmente schemas, regex, limites, enums e códigos de erro. Uma mudança na fonte não autoriza alterar silenciosamente um requisito aprovado ou reabrir uma task concluída. A decisão de revisão deve ser rastreável.

## 6. Agentes especializados e independência do harness

### 6.1. Skills especializadas

O modelo atual delega ao harness o ambiente de execução, ferramentas e parte do gerenciamento da conversa. Favorece implantação simples, compatibilidade e aproveitamento do ambiente do usuário. O controle de contexto, turnos e telemetria varia entre ferramentas.

### 6.2. Orquestração própria com harnesses existentes

A CLI pode gerenciar fluxo SDD, contexto, estado, validações e perfis especializados, preservando os adaptadores de Claude Code, OpenCode e Codex. O [TaskRunner](../../src/utils/task-runner.ts), o [serviço de contexto](../../src/utils/context-pack-service.ts), os [adaptadores](../../src/utils/tool-adapters) e a [contabilidade](../../src/utils/accounting.ts) já fornecem parte da infraestrutura.

Essa é a evolução recomendada para avaliação inicial. O Specifica-br controla a preparação da execução e conhece os artefatos. O harness ainda controla parte da conversa interna e das chamadas de ferramenta.

### 6.3. Runtime próprio

Um runtime independente poderia controlar diretamente mensagens, histórico, ferramentas, turnos, compactação, recuperação de informações, escolha de modelos, limites e telemetria por operação. Também precisaria assumir autenticação, compatibilidade com provedores, permissões, execução segura, interrupções, streaming, integração MCP, recuperação de sessões, custos e credenciais de API.

A distribuição via npm, a diversidade dos ambientes e as formas de acesso e cobrança dos modelos tornam essa mudança significativa.

### 6.4. Comparativo

| Critério | Skills atuais | Orquestração própria | Runtime próprio |
|---|---|---|---|
| Controle de contexto | Baixo a médio | Alto na preparação | Muito alto |
| Controle de turnos | Baixo | Parcial | Alto |
| Complexidade | Baixa | Média | Muito alta |
| Compatibilidade atual | Alta | Alta | Exige implementação |
| Reaproveitamento do código | Alto | Alto | Parcial |
| Independência do harness | Baixa | Média | Alta |
| Manutenção | Baixa | Média | Alta |
| Direção sugerida | Preservar compatibilidade | Priorizar avaliação | Reavaliar após medições |

### 6.5. Perfis especializados

| Perfil | Responsabilidade | Contexto principal |
|---|---|---|
| Analista de produto | Descoberta e especificação | Pedido, visão e regras pertinentes |
| Arquiteto de software | Definição técnica | PRD, arquitetura e código relevante |
| Planejador de tasks | Decomposição e dependências | Requisitos, contratos e plano técnico |
| Executor de task | Implementação e certificação | Task e contexto selecionado |

Cada agente adicional pode gerar custo de inicialização, coordenação e transferência de contexto. Perfis especializados podem ser implementados como procedimentos distintos antes de criar processos autônomos. Validação estrutural, montagem de contexto e atualização mecânica permanecem candidatas à CLI.

## 7. Oportunidades de redução em ordem de investigação

### 7.1. Reduzir turnos

Prioridade máxima. Nas 95 execuções do OpenCode encerradas com sucesso sem aviso de certificação, a divisão por quantidade de turnos resultou nas seguintes medianas.

| Grupo | Execuções | Turnos | Tokens contabilizados | Tokens excluindo leitura de cache |
|---|---:|---:|---:|---:|
| Menos turnos | 47 | 17 | 756.432 | 64.823 |
| Mais turnos | 48 | 46,5 | 2.990.760 | 155.046 |

A associação pode refletir maior complexidade das tasks. Não demonstra que reduzir turnos isoladamente produzirá a mesma diferença. O [estudo de turnos nos testes](../analises/0002-turnos-em-tasks-de-teste.md) também identificou o peso da reapresentação do contexto.

Entregar arquivos e símbolos já localizados, agrupar consultas independentes, evitar redescoberta e releituras, disponibilizar operações determinísticas, apresentar falhas objetivas e preservar estado nas retomadas são medidas a testar. Cada uma deve manter as verificações necessárias.

### 7.2. Selecionar o contexto de cada task

Prioridade máxima. Comparar a entrega integral do contexto compartilhado com a seleção por referências da task. A simulação da seção 4.3 encontrou 25,9% de redução nesse componente. Medir o efeito em consultas adicionais, duração, cache e certificação.

### 7.3. Transferir trabalho determinístico à CLI

Prioridade muito alta. A CLI pode atualizar checkboxes, status e índice depois de validar as evidências, conferir arquivos, referências, cobertura e pendências, registrar metadados, localizar seções, detectar alterações e montar relatórios.

O validador atual cruza identificadores CT, ENV e SEC. Ampliar a verificação estrutural para RF, RNF e critérios de aceite, incluindo requisitos sem contrato. Preservar a avaliação semântica. Um vínculo existente não comprova que a implementação satisfaz a regra.

### 7.4. Melhorar retomadas

Prioridade muito alta. A série registra 111 reinícios após esperas, 39,6 milhões de tokens recuperados por diferença em intervalos com limites e 107,8 milhões de tokens em encerramentos adicionais de chaves de task já observadas. Os encerramentos adicionais formam um subconjunto dos totais. Revisões deliberadas e diferenças de versão podem explicar parte das repetições.

Exemplo de checkpoint para recuperação.

```json
{
  "task": "task-04",
  "completedSteps": [1, 2],
  "pendingSteps": [3, 4],
  "modifiedFiles": ["src/services/access-service.ts"],
  "lastValidation": {
    "build": "passed",
    "tests": "pending"
  },
  "nextAction": "Implementar testes de regressão"
}
```

Na retomada, conferir o estado real dos arquivos e das fontes, recuperar decisões pertinentes e refazer as validações exigidas. O checkpoint orienta a recuperação sem substituir a certificação.

### 7.5. Quando faz sentido carregar skills

Prioridade alta. A recomendação é manter o procedimento principal de cada etapa e selecionar especializações pela contribuição concreta à tarefa. A descoberta do catálogo, a leitura do corpo da skill e o acesso às referências são três operações distintas.

#### Comportamento vigente

- A TechSpec seleciona e carrega integralmente as skills pertinentes à análise.
- A geração de tasks faz descoberta independente antes do checkpoint para detectar alterações no ambiente. A seção 9 de cada task associa nome, tipo, origem, motivo e passos de aplicação. É permitida uma ausência justificada.
- A execução orienta carregar integralmente as skills disponíveis declaradas antes do contrato e verificar MCPs. A regra geral admite prosseguir quando um item está indisponível, salvo exigência explícita do executor.
- No lote Codex, os itens declarados são obrigatórios. Há conferência de evidência de uso e de chamada bem-sucedida para MCP declarado. Tratar um item como sugestão somente no texto da task poderia invalidar a certificação.

#### Critérios aprovados para seleção de skills

Na geração do PRD, selecionar especializações de negócio pertinentes. Na TechSpec, selecionar as que influenciam decisões técnicas. No planejamento, consultar o catálogo atualizado e vincular cada especialização aos passos que dependem dela. Na execução, carregar as skills obrigatórias e as especializações selecionadas para a task.

Antes de declarar uma especialização, responder a três perguntas.

1. Qual decisão ou implementação a skill influencia?
2. Qual erro ela ajuda a evitar?
3. Como será possível verificar sua contribuição?

#### Aplicação dos critérios e cuidados com MCPs

| Situação | Conduta sugerida |
|---|---|
| Procedimento SDD da etapa ou regra obrigatória do projeto | Aplicar sempre que exigido. Reutilizar uma cópia já disponível e atual na mesma sessão. |
| Skill acrescenta um procedimento específico de validação ou domínio | Associar ao passo e carregar conforme as regras dessa skill antes da ação relevante. |
| Skill contém apenas orientações já cobertas pelo projeto e pelo executor | Evitar declará-la por afinidade de nome ou linguagem. |
| Skill utilizada apenas para decidir a solução na TechSpec | Registrar a decisão e sua fonte. Reavaliar a necessidade durante a decomposição. |
| Referência complementar de uma skill | Abrir quando aplicável ou quando exigida pela própria skill. |
| MCP de documentação | Distinguir disponibilidade, chamada e resultado retornado. Consultar conforme a obrigação e a API envolvida. |

Exemplos práticos ajudam a decidir. Uma alteração de texto de ajuda em TypeScript pode exigir somente o procedimento de execução e os testes de saída. Uma mudança de autenticação pode exigir uma especialização que defina verificações ausentes da arquitetura. Uma skill que já informou uma decisão de projeto pode agregar pouco a uma task de atualização de documentação.

Para decidir a inclusão na seção 9, registrar qual passo muda, qual erro a instrução ajuda a evitar e como o uso será demonstrado. Se a remoção não alterar decisão, implementação ou validação, revisar sua seleção. Preservar todas as obrigações explícitas do usuário e do projeto.

Começar ajustando a seleção durante o planejamento, dentro do contrato atual. Uma futura distinção entre itens obrigatórios e opcionais exigiria mudar em conjunto template, validador, procedimento, adaptadores e certificação. Até lá, todo item declarado mantém a semântica vigente.

Medir por skill o tamanho do corpo e das referências entregues, em quais etapas houve carga, quantas vezes o conteúdo foi reapresentado na mesma sessão, passos atendidos, falhas e retrabalho. Comparar tasks equivalentes com e sem especializações dispensáveis. Contar itens do catálogo ou ler uma assinatura em disco não mede consumo do modelo.

### 7.6. Otimizar templates

Prioridade média. O template custa na leitura das instruções e na produção da estrutura. Avaliar a geração de conteúdo estruturado pela IA, seguida de validação e renderização local em Markdown. A CLI pode produzir títulos, tabelas, metadados, checkboxes e seções padronizadas. Medir também a verbosidade do formato intermediário e garantir compatibilidade com templates personalizados.

### 7.7. Melhorar evidências

Prioridade média a alta. A seção 8 contém cerca de 39,5 mil tokens nas 33 tasks analisadas. Preservar evidências objetivas e rastreáveis, reduzir narrativas repetidas e evitar reprodução de logs já disponíveis. Separar estado de retomada e histórico de auditoria. A economia na primeira tentativa pode ser pequena quando as notas ainda estão vazias.

### 7.8. Otimizar testes

Prioridade média. Havendo passo de testes, o procedimento exige suíte completa com testes efetivos antes de DONE. Durante o desenvolvimento, usar testes direcionados e processar os resultados localmente. Na certificação, preservar a suíte completa, o código de saída, a quantidade de testes e as falhas pertinentes. Evitar reenviar logs inalterados. O histórico do projeto indica impacto limitado de compactar isoladamente a saída de terminal.

## 8. Novo ciclo SDD proposto

| Etapa | Entradas | Saídas |
|---|---|---|
| 1. Gerar PRD | Desejo, visão pertinente e regras relacionadas | PRD completo, requisitos e critérios identificáveis |
| 2. Gerar TechSpec | PRD completo, arquitetura pertinente, evidências técnicas e código relacionado | TechSpec completa, contratos, decisões e vínculos com requisitos |
| 3. Gerar tasks | PRD por requisitos, TechSpec por contratos e decisões, plano técnico e inventário atualizado de capacidades | Tasks executáveis, dependências, manifesto por task, matriz de rastreabilidade e validação de cobertura |
| 4. Executar task | Procedimento, task selecionada, contexto montado pela CLI, regras e estado anterior | Implementação, evidências, certificação, estado atualizado e telemetria |

Na execução, recuperar contratos adicionais, requisitos complementares, arquitetura, código e documentação externa conforme a necessidade. O índice pode ser construído em memória a partir dos próprios documentos. A geração adicional de um contexto compartilhado por IA torna-se uma opção a comparar quando houver potencial de reaproveitamento.

## 9. Medição e experimento comparativo

### 9.1. Indicadores

A métrica principal proposta é o custo total por feature concluída e certificada. Onde o custo financeiro estiver indisponível, apresentar separadamente as medidas de consumo e declarar a lacuna.

| Indicador | Finalidade |
|---|---|
| Tokens por PRD, TechSpec e geração de tasks | Medir especificação, investigação e planejamento |
| Tokens por task certificada e feature concluída | Incluir falhas, construção de contexto e retomadas |
| Entrada inédita, criação e leitura de cache, saída e raciocínio | Separar componentes conforme a semântica do adaptador |
| Turnos, duração e espera por task | Medir esforço operacional e limites |
| Consultas adicionais e seções recuperadas | Verificar suficiência do contexto |
| Reexecuções e motivo registrado | Identificar retrabalho evitável |
| Taxa de certificação e requisitos não atendidos | Proteger a qualidade funcional |
| Custo financeiro e consumo de janela disponíveis | Avaliar impacto econômico |

Correlacionar as quatro etapas por projeto, feature, revisão, task, tentativa, ferramenta, modelo e esforço. Registrar versão das skills, estratégia, assinaturas das fontes e volumes, preservando informações sensíveis. Distinguir conteúdo preparado, enviado, recuperado e efetivamente observável. Evitar somar o mesmo consumo em eventos de tentativa e encerramento.

### 9.2. Experimento pareado

| Estratégia | Contexto fornecido |
|---|---|
| A | Contexto compartilhado atual |
| B | Leitura dirigida sem geração, injeção ou leitura autônoma do pacote |
| C | Contexto específico redigido junto da task |
| D | Contexto específico montado deterministicamente pelas referências |
| E | Contexto específico combinado com invariantes compartilhadas selecionadas |

Executar cada variante sobre a mesma revisão inicial restaurada em ambientes isolados, com o mesmo harness, modelo, esforço e critérios de avaliação. Usar repetições, registrar cache e alternar a ordem das variantes. Separar execução inicial de retomada. Incluir a geração dos recortes e eventuais reconstruções no total.

Cobrir funcionalidade simples, muitos contratos, infraestrutura, refatoração, implementação com testes, documentação e interrupção. Conferir independentemente requisitos, contratos, testes, certificação e regressões. Uma redução que aumente omissões ou custo de correção deve ser reavaliada.

A simulação documental da seção 4 já foi feita. O experimento com modelos reais permanece proposto. Os logs históricos não fornecem uma linha de base completa das quatro etapas.

## 10. Roteiro aprovado

| Ordem | Iniciativa | Resultado esperado |
|---|---|---|
| 1 | [Telemetria do ciclo SDD](#101-telemetria-do-ciclo-sdd) | Conhecer o custo das quatro etapas, incluindo tentativas, consultas, cache e certificação. |
| 2 | [Rastreabilidade semântica](#102-rastreabilidade-semântica) | Estabelecer identidades e vínculos entre artefatos, com resolução inicial em memória. |
| 3 | [Gerenciamento de contexto](#103-gerenciamento-de-contexto) | Recuperar trechos pertinentes por task, verificar dependências e medir custo e qualidade. |
| 4 | [Banco de conhecimento local](#104-banco-de-conhecimento-local) | Comparar o índice em memória com SQLite para consultas recorrentes, análise de impacto e histórico. |

O Markdown permanece como fonte de verdade. A quarta iniciativa deve comparar as alternativas com os mesmos vínculos, dados e consultas, conforme os [ensaios da seção 13.6](#136-como-decidir-se-sqlite-compensa). A adoção de SQLite depende da demonstração de benefício e de uma revisão explícita da seção 11 da arquitetura.

A automação de atualizações mecânicas, checkpoints e validações pode apoiar as quatro iniciativas. A avaliação de um runtime independente permanece como possibilidade futura, fora do roteiro aprovado.

A sequência e os objetivos das quatro iniciativas estão aprovados. Os critérios de conclusão abaixo são propostas para orientar os respectivos PRDs. As decisões em aberto delimitam o que ainda precisa ser especificado.

### 10.1. Telemetria do ciclo SDD

**Pergunta central.** Quanto custa entregar uma feature certificada e em quais etapas ocorrem as repetições?

**Entrega proposta.** Um relatório por feature e revisão que reúna PRD, TechSpec, geração de tasks e execução. Identificar tentativas, retomadas, construção de contexto, ferramenta e versão das skills. Separar dados observados, estimativas e métricas indisponíveis.

**Como verificar.** Acompanhar uma feature do pedido à certificação, incluindo uma tentativa interrompida e retomada. Reconciliar os totais por etapa sem duplicar eventos. Quando um harness não expuser o consumo, mostrar a lacuna e evitar registrar zero como medição. Essa linha de base permitirá avaliar as iniciativas seguintes.

**Em aberto.** Definir como coletar dados das etapas interativas em cada harness, quais metadados reter e por quanto tempo.

**Referências.** [Histórico e limites da amostra](#13-telemetria-histórica) · [Turnos](#71-reduzir-turnos) · [Retomadas](#74-melhorar-retomadas) · [Indicadores](#91-indicadores) · [Experimento pareado](#92-experimento-pareado)

[Voltar ao roteiro](#10-roteiro-aprovado)

### 10.2. Rastreabilidade semântica

**Pergunta central.** Quando um requisito muda, quais decisões, contratos, tasks e verificações precisam de revisão?

**Entrega proposta.** Um mapa em memória das relações declaradas nos documentos Markdown, consultável nos dois sentidos. Distinguir projeto, feature de origem, tipo de item, identificador e revisão. Incluir requisitos sem contrato e vínculos entre features.

**Como verificar.** Usar duas features com RF-001 e confirmar que cada consulta retorna apenas os vínculos da origem correta. Declarar uma alteração entre elas e verificar o impacto direto e indireto. Exercitar também uma referência ausente, um ciclo e um requisito sem verificação. O resultado deve identificar a fonte de cada vínculo e sinalizar ambiguidades.

**Em aberto.** Escolher a sintaxe das referências, o tratamento de renomeações e a compatibilidade com documentos antigos. O mapa em memória será usado pelo seletor de contexto e servirá de referência para avaliar persistência.

**Referências.** [Identificação no PRD](#31-gerar-prd) · [Geração de tasks](#33-gerar-tasks) · [Cobertura pela CLI](#73-transferir-trabalho-determinístico-à-cli) · [Evolução entre features](#132-exemplo-de-evolução-entre-features) · [Dados mínimos](#134-dados-mínimos-para-um-índice-derivado)

[Voltar ao roteiro](#10-roteiro-aprovado)

### 10.3. Gerenciamento de contexto

**Pergunta central.** Qual conjunto de informações permite certificar cada task com menor consumo total e sem perder requisitos?

**Entrega proposta.** Usar os vínculos da iniciativa 2 para recuperar trechos literais das fontes vigentes e as dependências da task. Aplicar os critérios de seleção de skills, registrar consultas adicionais e ampliar a leitura quando faltar informação. Medir o resultado com a telemetria da iniciativa 1.

**Como verificar.** Comparar as cinco estratégias da seção 9.2 na mesma revisão. Incluir um contrato com dependências, uma referência imprecisa, uma fonte alterada e um pacote existente com a injeção desativada. Conferir cobertura, testes e certificação antes de comparar consumo e retrabalho. A redução documental simulada de 25,9% é uma referência experimental, sem meta de economia aprovada.

**Em aberto.** Definir o formato do manifesto, a política de expansão da leitura e os critérios para escolher entre leitura dirigida, recorte por task e contexto compartilhado.

**Referências.** [Execução atual](#41-comportamento-observado) · [Simulação](#43-simulação-de-seleção-por-contrato) · [Ponto de equilíbrio](#44-ponto-de-equilíbrio) · [Manifesto](#52-manifesto-por-task) · [Divergências](#54-prevenção-de-divergência) · [Skills](#75-quando-faz-sentido-carregar-skills) · [Experimento](#92-experimento-pareado)

[Voltar ao roteiro](#10-roteiro-aprovado)

### 10.4. Banco de conhecimento local

**Pergunta central.** A persistência de um índice local compensa seu custo de manutenção nas consultas entre processos e na análise histórica?

**Entrega proposta.** Comparar o mapa em memória da iniciativa 2 com um índice SQLite derivado, mantendo o Markdown como fonte de verdade. Usar as mesmas consultas de impacto e os mesmos recortes da iniciativa 3. Separar ganhos de latência e navegação de eventuais reduções de tokens.

**Como verificar.** Comparar respostas e tempos em consultas frias e repetidas. Alterar arquivos sem commit, trocar de branch, remover uma fonte e reconstruir o índice. Verificar se os resultados continuam corretos e se as revisões históricas podem ser recuperadas das fontes preservadas. Registrar as condições em que cada alternativa compensa.

**Em aberto.** Definir os ganhos mínimos para justificar persistência e quais revisões precisam ser recuperáveis. A decisão de adotar SQLite exige rever a [restrição da arquitetura vigente](../../specs/core/architecture.md#11-não-goals-o-que-não-faremos).

**Referências.** [Consultas de produto](#131-qual-problema-merece-o-investimento) · [Comparação de alternativas](#133-alternativas-sob-os-mesmos-critérios) · [Revisões e falhas](#135-revisões-atualização-e-falhas) · [Ensaios de decisão](#136-como-decidir-se-sqlite-compensa)

[Voltar ao roteiro](#10-roteiro-aprovado)

## 11. Respostas às questões originais

| Questão | Recomendação |
|---|---|
| Vale gerar contexto de execução? | Condicionar à economia líquida esperada e à suficiência do conteúdo. |
| Enviar PRD e TechSpec completos para cada task? | Começar pelas referências pertinentes e ampliar quando necessário. |
| Criar contexto durante a geração da task? | Identificar dependências durante o planejamento e recuperar o conteúdo vigente pela CLI. |
| Criar agentes específicos? | Avaliar perfis especializados com orquestração própria sobre os harnesses existentes. |
| Eliminar a dependência do harness? | Adiar o investimento em runtime completo até medir o benefício do controle adicional. |
| Onde reduzir tokens? | Atacar turnos, contexto recorrente, redescoberta, reexecuções, duplicação documental e operações mecânicas. |
| Carregar skills? | Preservar as obrigatórias e declarar especializações com contribuição verificável para passos concretos. |
| Adotar SQLite? | Validar primeiro a correlação em memória e comparar persistência indexada sob a mesma carga. |

## 12. Visão de produto

O Specifica-br nasceu com comandos e templates, evoluiu para skills e hoje possui execução em lote, adaptadores, gerenciamento de contexto, controle de consumo, certificação e roteamento por task.

A próxima evolução sugerida é um orquestrador de desenvolvimento orientado a especificações com gestão própria de contexto e compatibilidade com múltiplos harnesses. O produto identifica o conteúdo necessário para cada etapa, preserva o estado da execução e fornece ao modelo as informações para realizar o trabalho.

A primeira decisão recomendada é priorizar o contexto específico por task montado deterministicamente a partir de referências semânticas, com compatibilidade para skills e documentos existentes. O mérito dessa direção dependerá das medições de custo e qualidade.

## 13. SQLite, correlação entre documentos e evolução do produto

### 13.1. Qual problema merece o investimento

Vale investir em rastreabilidade entre visão, arquitetura, PRDs, TechSpecs, tasks e evidências. O primeiro valor para o usuário é responder a perguntas de impacto sem entregar dezenas de documentos ao modelo.

- Quais funcionalidades implementam um objetivo da visão de produto?
- Quais contratos e tasks dependem de uma regra que mudou?
- Quais decisões técnicas dependem de uma convenção substituída na arquitetura?
- Quais requisitos aprovados ainda não possuem verificação?
- Qual feature introduziu uma regra, qual a modificou e quais implementações precisam de revisão?
- Qual era a definição usada na certificação de uma task?

Essas perguntas exigem identidade, relações explícitas e, para a última, uma revisão recuperável. O SQLite pode tornar consultas recorrentes mais simples e rápidas. A economia de tokens depende de o seletor entregar menos texto e evitar turnos. Consultar SQLite e devolver o mesmo Markdown integral ao modelo mantém o volume documental.

### 13.2. Exemplo de evolução entre features

Na amostra, 15 PRDs contêm o identificador RF-001. Uma busca global apenas por esse ID pode misturar requisitos de funcionalidades diferentes. A identidade inicial deve combinar projeto, feature de origem, tipo de artefato e identificador local. Para histórico, incluir a revisão. Documentos CORE têm escopo de projeto.

Considere um exemplo fictício em que a feature controle-de-acesso define RF-012 com bloqueio após cinco tentativas e a feature politica-de-acesso altera o limite para três.

| Origem | Relação | Destino |
|---|---|---|
| controle-de-acesso / RF-012 | contribui para | visão / OBJ-002 |
| controle-de-acesso / CT-004 | implementa | controle-de-acesso / RF-012 |
| controle-de-acesso / task-03 | implementa | controle-de-acesso / CT-004 |
| controle-de-acesso / task-03 | verifica | controle-de-acesso / CA-012.1 |
| controle-de-acesso / DT-007 | depende de | arquitetura / ARC-003 |
| politica-de-acesso / RF-003 | altera | controle-de-acesso / RF-012 |

Ao consultar o impacto de RF-003, a CLI pode devolver a definição anterior, o novo limite, CT-004, task-03 e o critério que exige revisão. Uma substituição integral, uma alteração parcial e uma referência informativa têm consequências diferentes. Registrar explicitamente o tipo de vínculo e o status de aprovação evita promover um rascunho a regra vigente.

Uma task já certificada comprova o atendimento à revisão usada naquela execução. Identificar impacto futuro não invalida automaticamente o histórico. O relatório deve distinguir itens diretamente afetados, dependências indiretas e candidatos a revisão humana.

### 13.3. Alternativas sob os mesmos critérios

| Critério | Markdown e índice em memória | Markdown e SQLite derivado | SQLite como fonte principal |
|---|---|---|---|
| Autoria e revisão | Fluxo atual em arquivos | Fluxo atual em arquivos | Exige edição própria ou sincronização com Markdown |
| Consultas entre features | Resolver vínculos a cada processo | Reutilizar vínculos e índices persistentes | Consultas diretas na base |
| Troca de branch | Releitura do estado atual | Exige conferir revisão e alterações locais | Exige política de sincronização e conflitos |
| Histórico | Recuperar revisões disponíveis no Git e registros de execução | Indexar revisões recuperáveis conforme necessidade | Definir versionamento, exportação e recuperação |
| Recuperação de falha | Reprocessar documentos | Descartar e reconstruir se todas as fontes estiverem disponíveis | Exige proteger a base como dado primário |
| Custo operacional | Menor, com repetição de parsing | Migrações de índice, atualização e isolamento de cópias de trabalho | Maior, incluindo portabilidade, backup e colaboração |
| Compatibilidade com a arquitetura vigente | Compatível com a persistência em arquivos | Requer rever a exclusão de bancos | Requer revisão ampla do modelo de persistência |

A [seção 11 da arquitetura aprovada](../../specs/core/architecture.md#11-não-goals-o-que-não-faremos) exclui banco de dados e ORM. A aplicação já mantém configurações e registros locais em arquivos fora do repositório. A adoção de SQLite, mesmo como índice auxiliar, precisaria de uma decisão explícita para rever essa restrição. Esta análise não altera o CORE.

### 13.4. Dados mínimos para um índice derivado

| Entidade conceitual | Dados úteis |
|---|---|
| Documento | Projeto, escopo, tipo, caminho, status, revisão e assinatura do conteúdo |
| Item | Documento, tipo, ID local, título, seção e assinatura do trecho |
| Relação | Origem, tipo de vínculo, destino, revisão e referência que fundamenta o vínculo |
| Execução | Identificador de tentativa, task, revisão de entrada, desfecho e localização das evidências |

O modelo pode ser exercitado em memória antes de escolher persistência. É possível iniciar com referências e posições de seções, lendo o corpo na fonte apenas quando solicitado. Um trecho pode ser armazenado como cópia derivada se houver benefício medido e controle de atualização. Evitar duplicar a íntegra de todos os documentos por padrão.

As relações duráveis devem estar declaradas nas fontes versionadas ou em registros recuperáveis. Relações inferidas pelo modelo são sugestões até validação. Se uma correlação aprovada existir apenas no índice, descartar o banco causará perda de conhecimento.

### 13.5. Revisões, atualização e falhas

1. Identificar o projeto e a cópia de trabalho. Considerar arquivos alterados e ainda não versionados, inclusive quando o commit de referência é o mesmo.
2. Detectar inclusões, alterações, renomeações e exclusões. Atualizar itens e relações afetados de maneira consistente.
3. Preservar a distinção entre conteúdo vigente e histórico. Uma assinatura detecta mudança, mas não recupera o texto antigo. Para reproduzir uma certificação, manter a revisão acessível ou uma cópia recuperável do conteúdo usado, conforme a política do projeto.
4. Diante de ID ambíguo, vínculo quebrado, ciclo de dependências ou índice desatualizado, emitir diagnóstico, limitar a expansão de ciclos e consultar as fontes. Nunca resolver silenciosamente pela primeira ocorrência.
5. Em caso de ausência ou falha do índice derivado, usar leitura direta e permitir reconstrução. Restringir a indexação às fontes de especificação autorizadas e evitar incluir credenciais, prompts de rascunho e saídas brutas de ferramentas.

Um índice somente da versão atual responde a perguntas sobre dependências presentes. A análise de evolução exige preservar as relações válidas em cada revisão, inclusive vínculos de alteração e substituição entre features. Um banco local recém-criado não recupera por conta própria decisões que nunca foram registradas.

### 13.6. Como decidir se SQLite compensa

Usar uma mesma operação de consulta para as duas alternativas. Começar pelas 15 features e 117 tasks disponíveis, ampliando a amostra para projetos com volumes e históricos maiores.

| Ensaio | O que comparar |
|---|---|
| Montar o contexto de uma task isolada | Tempo de inicialização, arquivos lidos, referências resolvidas e tokens entregues |
| Executar um lote | Tempo total, reúso dentro do processo e custo por task |
| Repetir consultas entre processos da CLI | Latência mediana e p95, custo de abrir ou reconstruir o índice |
| Alterar um requisito ou contrato | Precisão da lista de impacto e tempo de atualização incremental |
| Trocar de branch, editar sem commit ou remover arquivo | Ausência de referências obsoletas e correção dos resultados |
| Reconstruir o índice | Equivalência dos vínculos e possibilidade de recuperar evidências antigas |

Comparar os mesmos vínculos e recortes, com consultas frias e repetidas. Verificar manualmente um conjunto de respostas esperadas, incluindo IDs repetidos e requisitos sem contrato. Registrar tempo, memória, armazenamento, custo de manutenção, turnos, tokens e omissões. Um índice mais rápido pode valer pelo ganho de navegação e análise de impacto, mesmo quando o volume enviado ao modelo permanece igual.

**Diretriz aprovada.** Começar por referências qualificadas e consultas em memória, aproveitando o Markdown e a arquitetura atuais. Se consultas frequentes entre processos, análises históricas ou reconstruções repetidas justificarem persistência, propor uma revisão da arquitetura e um piloto de SQLite local como índice derivado e reconstruível. Preservar a autoria, a revisão e a colaboração em Markdown. A migração dos documentos para um banco como fonte principal exigiria uma necessidade de produto adicional.
