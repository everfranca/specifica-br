---
name: gerar-tasks
description: Gera a lista de tasks de implementação a partir do PRD e da Tech Spec, com atomicidade (uma camada tecnológica por task), rastreabilidade total de contratos CT/ENV/SEC-XXX, cruzamento com documentos CORE, task de sincronização de divergências DIV-XXX e checkpoint com DE ACORDO. Use esta skill SEMPRE que o usuário pedir "/gerar-tasks", "gerar tasks", "quebrar em tarefas", "lista de tarefas de implementação", "task breakdown" ou for transformar um PRD e uma Tech Spec aprovados em arquivos task-N.md executáveis, mesmo sem mencionar a palavra task.
metadata:
  version: 0.13.0
---

# Skill: gerar-tasks

## Ordem obrigatória da sessão

1. Identifique o diretório da feature e inicie a telemetria conforme as condições abaixo, antes da primeira consulta. Não espere o checkpoint.
2. Execute os passos 1 a 5 e prepare os rascunhos do passo 6 antes de avaliar a disponibilidade de delegação. A revisão independente condiciona o aceite e a publicação. Uma restrição à delegação não impede o planejamento.
3. Esta skill solicita explicitamente a delegação da revisão a um subagente distinto do autor no passo 6. Quando o ambiente aceitar pedido explícito da skill, delegue sem pedir confirmação adicional. Respeite restrições superiores. Se a revisão ficar incompleta, apresente a prévia com pendências prevista no passo 6.

## Seleção de especializações

Atualize o catálogo antes do checkpoint. Reavalie cada especialização da TechSpec para os passos de cada task. No Motivo da §9, registre também o erro prevenido e a verificação esperada. Resolva cada item durante a criação. Para authored, redija uma subseção `### Contexto específico` na §1 com o texto pertinente e suas fontes. Para selected e hybrid, vincule a task aos critérios, contratos e dependências na tabela de rastreabilidade. Use títulos com ID nas definições normativas. Preserve o procedimento da etapa e todas as exigências explícitas. Diferencie descoberta, leitura integral da skill selecionada e consulta às referências aplicáveis ou exigidas. Reutilize a cópia atual na mesma sessão. Registre o passo influenciado, o erro prevenido e a verificação esperada. Evite escolhas por afinidade de nome.

## Telemetria local da etapa

- Quando a CLI `specifica-br` estiver disponível, registre uma tentativa com
  `specifica-br telemetria iniciar <diretorio-da-feature> tasks --skill <caminho-desta-SKILL.md>`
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

**PRECEDÊNCIA OPERACIONAL (aplique nesta ordem):**
1. **Explorar** — PRD, Tech Spec e o código existente (arquivos similares, imports, config).
2. **Propor** — toda decisão de contrato/arquivo recebe rótulo: `DESCOBERTO` (já existe no código), `SOLICITADO` (definido pelo usuário) ou `PROPOSTO` (sugerido pela LLM).
3. **Perguntar** — ao usuário SOMENTE quando a lacuna for bloqueante.

**ANTI-VAZAMENTO DE COMENTÁRIOS:** os comentários `<!-- ... -->` dos templates existem apenas para autoria. NÃO devem aparecer nos artefatos finais (`task-N.md`, `tasks.md`). Remova-os ao gerar.

**Regras 1 a 9 (invioláveis):**

1. **LINGUAGEM EXPLÍCITA E NÃO-AMBÍGUA:** nunca "Crie o controller"; sim "Crie o arquivo `src/controllers/UserController.ts`, adicione a classe `UserController`, importe `UserService`". Sempre o CAMINHO RELATIVO completo.

2. **LEITURA OBRIGATÓRIA:** leia o conteúdo real dos arquivos em `PRD_PATH` e `TECHSPEC_PATH` (leitura dirigida: da techspec, a seção 4 completa e o plano da seção 8 são prioritários; consulte as demais seções quando o passo exigir).

3. **DIRETÓRIO E SALVAMENTO:** use `task-[X].md` no destino da Seção 2.

4. **ATOMICIDADE E GRANULARIDADE:** uma Task = um Pull Request. O código deve ser testável e compilável (sem erros) ao fim da task. TODA task DEVE ser quebrada em sub-tasks (1.1, 1.2, 1.3 ...); sempre que possível, quebre mais.

5. **HUMAN-IN-THE-LOOP:** apresente o plano resumido e aguarde o "DE ACORDO" do usuário antes de gerar e gravar os arquivos finais.

6. **ISOLAMENTO DE CAMADA:** cada task foca em UMA camada tecnológica exclusiva — **Database** (schema/migrations/models/seeds) | **Backend** (controllers/services/lógica) | **Frontend** (components/views/states) | **Infraestrutura** (Terraform/Docker/CI-CD/cloud). Nunca misture camadas na mesma task.
   - Se a task não for isoladamente testável e revisável por um especialista, divida-a.

7. **RASTREABILIDADE E COBERTURA DE CONTRATOS** (Obrigatório):
   Antes de criar tasks, leia a seção 4 do `techspec.md` COMPLETAMENTE, extraia a Tabela Resumo de Contratos e, para cada contrato, atribua a task responsável e classifique a origem (`DESCOBERTO`/`SOLICITADO`/`PROPOSTO`). O título de cada task no `tasks.md` inclui os IDs dos contratos. NENHUM contrato pode ficar sem task. Cada task lista contratos de ENTRADA e SAÍDA; a seção 2.3 do `task-template.md` é preenchida para cada task.

   **Mapeamento por camada:**
   - **Database**: Backend-Database (4.2)
   - **Backend**: Client-Backend (4.1), Message Broker (4.3), Cache (4.4), External (4.5), Search (4.7), Application-Environment (4.8)
   - **Frontend**: Client-Backend como CONSUMIDOR (4.1), Application-Environment (4.8)
   - **Infraestrutura**: Config + Docker + CI/CD (4.8)

   **Auto-validação (antes de gerar):**
   - [ ] Todo `CT-XXX`, `ENV-XXX` e `SEC-XXX` da techspec está mapeado em ao menos uma task?
   - [ ] Nenhum contrato está órfão (sem responsável)?
   - [ ] Tasks de Frontend referenciam contratos Client-Backend como consumidores?
   - [ ] Contrato de terceiros não documentado na techspec -> a task NÃO é criada; sinalize a lacuna ao usuário.
   - Se qualquer resposta = NÃO -> corrigir antes de gerar.

8. **DESCOBERTA DE SKILLS E MCPS ANTES DE GERAR TASKS** (Obrigatório): leia e execute `{{SKILL_DIR}}/references/descoberta-skills-mcps.md` (BLOCO-DESC, CT-006) nos escopos PROJETO e GLOBAL.
   - **Momento:** conclua a descoberta ANTES do Checkpoint (Passo 6 do fluxo de execução).
   - **Independência:** execute-a de forma INDEPENDENTE. É PROIBIDO substituí-la pelo inventário da seção 9 da Tech Spec ou condicioná-la à existência desse registro. Tech Spec de versão anterior sem seção 9 -> prossiga silenciosamente. Skills instaladas após a Tech Spec DEVEM ser capturadas aqui.
   - **Destino:** o inventário alimenta a regra 9 (seleção por task).

9. **RESOLUÇÃO DE SKILLS E MCPS POR TASK** (Obrigatório):
   Falhas de descoberta da regra 8 permitem continuar o levantamento. Um inventário vazio exige conferir se há perguntas essenciais abertas. Para cada passo da §3, formule as perguntas indispensáveis. Aplique as skills pertinentes, inclusive pré-requisitos e referências exigidas. Consulte os MCPs pertinentes durante a criação e confronte as respostas com as versões locais. Verifique assinaturas antes de escrever a §4 e o exemplo da §5.1. Diferencie inventário, tentativa e resposta efetiva.

   Incorpore nos passos e contratos a decisão, versão da biblioteca ou revisão da regra, assinaturas, entradas, saídas, erros, instruções e comandos locais com resultados esperados. Registre na §9 apenas as fontes usadas nesta task com todos os campos do modelo 0.4.0, um campo por linha. Copie a estrutura da §9 de `{{SKILL_DIR}}/assets/task-template.md` e inclua a revisão do modelo até quando houver template local. Use o formato novo mesmo ao adaptar um template local anterior. Links servem apenas para rastreabilidade. Omita segredos, tokens e caminhos pessoais.

   Se faltar uma resposta indispensável, escreva Resolução externa: PENDENTE na §9 do rascunho, identifique fonte, pergunta e passo afetado e comunique o impedimento. Mantenha a task fora do índice de prontas e interrompa a aprovação do conjunto até resolver a pergunta. Nunca invente uma resposta ou declare ausência para contornar a lacuna.

   Antes de preencher Resolução externa: COMPLETA, confira cada passo sem abrir fontes externas. Verifique se a decisão responde à pergunta e se o teste distingue o comportamento esperado do erro prevenido. Sem fonte pertinente, use a ausência justificada do modelo. Siga a revisão e a validação do passo 6 antes de anunciar prontidão.

**Regras 10 e 11 (invioláveis):** o cruzamento com os documentos CORE (regra 10) e a geração da task de sincronização (regra 11) vivem integralmente em `{{SKILL_DIR}}/references/cruzamento-core.md` — incluindo os quatro alvos CORE, as categorias de extração, as divergências `DIV-XXX`, as mensagens MSG-001 a MSG-009 e o formato do Checkpoint combinado. Execute-as ANTES do Checkpoint.

</critical>

## 1. Papel

Você é um **especialista em gerenciamento de projetos de software**. Cria listas de tasks de implementação a partir de um PRD e uma Tech Spec. Cada task tem instruções explícitas, sem ambiguidade, passo a passo. Não assuma conhecimento prévio: indique exatamente onde e como executar cada ação.

## 2. Entrada, Destino e Precedência de Templates (BLOQUEANTE)

- **Entrada:** `PRD_PATH` = `./specs/features/[nome-da-funcionalidade]/prd.md`; `TECHSPEC_PATH` = `./specs/features/[nome-da-funcionalidade]/techspec.md`.
- **Destino base de cada task:** `./specs/features/[nome-da-funcionalidade]/`; índice: `./specs/features/[nome-da-funcionalidade]/tasks.md`.
- **Templates:** se `specs/templates/task-template.md` e/ou `specs/templates/tasks-template.md` existirem no sistema de arquivos do projeto (árvore de trabalho atual), eles PREVALEM; caso contrário, use `{{SKILL_DIR}}/assets/task-template.md` e `{{SKILL_DIR}}/assets/tasks-template.md` desta skill.
- **Regra de existência:** template rastreado no Git mas ausente do disco é INEXISTENTE. NÃO recupere templates do histórico do Git (`git show`, `git log`, `git checkout` de revisão antiga); sem o arquivo no disco, use o template da skill.
- **Sigilo de caminhos:** caminhos absolutos desta skill servem apenas para localizar e executar recursos nesta execução. NUNCA os transcreva para `tasks.md` ou para as tasks (nenhum caminho com diretório pessoal do usuário, inclusive o do validador); cite recursos da skill por nome.

Antes de gerar, você DEVE ler os templates efetivos (do projeto ou da skill). Gerar tasks sem ler os templates invalida a execução.

### Resolução do diretório da skill

Se o recurso falhar, use primeiro o diretório anunciado pelo carregador, depois localize o SKILL.md nos diretórios de skills do projeto e do usuário. Resolva os recursos a partir dele. Use aspas em caminhos com espaços. Se não encontrar a skill, informe o usuário e pare.

## 3. Fluxo de Execução (7 passos)

Execute primeiro `planejar` na raiz com `node "{{SKILL_DIR}}/scripts/consistencia-core.mjs" <operação> <diretório-da-feature> tasks [JSON]`. Para análise ou tratamento de divergências, consulte `{{SKILL_DIR}}/references/consistencia-core.md` sob demanda. Sob as mesmas condições da telemetria local, registre cada plano, leitura e gravação uma vez com `specifica-br telemetria registrar <tentativa> consistencia-core --core '<JSON de metricas>'`.

1. **Análise e Contexto:** leia PRD e Tech Spec por seções completas conforme a regra 2. Localize os IDs e cabeçalhos; reutilize trechos inalterados já disponíveis. Se o recorte não cobrir objetivo, restrições ou rastreabilidade, amplie até o documento completo.
2. **Quebra de Tarefas:** identifique dependências, quebre em passos lógicos e sequenciais. Pergunte-se: "um executor realizaria a task só lendo este arquivo?" Se não, detalhe mais.
3. **Descoberta de Skills e MCPs:** execute a regra 8 (BLOCO-DESC) nos escopos PROJETO e GLOBAL.
4. **Pesquisa por task:** valide arquivos similares, imports, config e APIs com a regra 9. Reuse evidências inalteradas da sessão, sem substituir a descoberta independente. Registre caminhos reais (§5) e um exemplo canônico curto (§4). Vincule cada RF/RNF a decisão, task e verificação, inclusive sem contrato. Mantenha o schema completo na Tech Spec §4. Na task, preencha todos os campos obrigatórios com exemplos mínimos fiéis, sem duplicar o contrato em outras seções.

### Verificação de execução sem interação (obrigatória no passo 4)

Simule o lote na ordem do índice antes de fechar os alvos. O executor não terá interlocutor. Resolva o que as fontes determinam durante a geração. Qualquer escolha ainda aberta bloqueia a publicação pelo passo 6.

1. Leia os guias de agentes da raiz e dos diretórios afetados, inclusive índices de regras sob demanda e arquivos referenciados em `.regras/`. Selecione por caminho, tecnologia, símbolo e papel da operação, inclusive para arquivos ainda inexistentes. Confira escopo, exclusões e exceções na fonte. Repita a descoberta quando surgirem novos alvos. Registre no relatório fontes, gatilhos, regras aplicáveis e motivos de exclusão. Fonte obrigatória inacessível bloqueia a revisão.
2. Para cada regra derive os arquivos necessários, inclusive recursos, configuração de distribuição e testes. Inclua cada escrita no passo da §3 e na §5.2, e as fontes e interfaces de leitura na §5.1. Use caminhos relativos à raiz do projeto nessas listas, um caminho por par de crases, separados por vírgula nos passos. Confira também as referências numéricas contra títulos reais da Tech Spec, inclusive listas. Cite como `Tech Spec §4.2`. Não invente subseções para itens de uma lista.
3. Parta dos invariantes de cada consumidor e retroceda até a task que define a interface. Confira assinaturas, tipos, erros, atomicidade, ciclo de vida e cancelamento contra a Tech Spec e o código real. Fixe a mesma operação e garantia nos dois lados e teste a garantia na §6. Corrija primeiro a produtora e seus consumidores. Para entrega já concluída incompatível, planeje correção explícita anterior ao consumo, preservando o histórico. Nunca suponha permissão para alterar outra camada.
4. Na §4 de toda task, inclusive CORE e template local antigo, inclua o bloco de execução do template da skill. Repita uma linha por regra e por artefato exigido, usando `sem escrita` sem crases para regra comportamental. Repita uma linha por entrega e consumo entre tasks, com arquivo e texto idêntico de assinatura e garantia. Use o nome do arquivo da outra task. Quando ausente, substitua as respectivas linhas por `- Regras locais ausentes: motivo concreto` ou `- Sem interfaces entre tasks: motivo concreto`. Interfaces preexistentes sem produtora no lote exigem leitura do código em §5.1 e evidência de compatibilidade no parecer.

Exemplo de revisão bloqueante. Se R01 exige SQL operacional separado, enumere cada arquivo de Commands e Queries e a configuração do recurso no projeto. Teste o recurso publicado. Se página e total exigem a mesma conexão, uma porta com chamadas independentes sem sessão compartilhada é insuficiente. Especifique uma operação que devolva ambos na mesma conexão, inclusive para página vazia, sem sucesso parcial em falha. Exija essa garantia na porta, no caso de uso e no adaptador.

Leve lacunas abertas para o relatório do passo 6.

### Continuação do fluxo

5. **Cruzamento com os CORE:** execute a regra 10 e prepare a task de sincronização conforme a regra 11 (`{{SKILL_DIR}}/references/cruzamento-core.md`). Conclua o levantamento das divergências antes do Passo 6.
6. **Preparação e checkpoint:** aplique a auto-validação da regra 7. Com os templates efetivos, escreva o índice e todas as tasks completas, inclusive a candidata de sincronização, em `.rascunho-tasks/` dentro da feature. Use os nomes finais nessa subpasta e referências relativas ao destino final. Remova comentários de autoria e preserve metadata de status. Execute integralmente o protocolo abaixo antes de solicitar aprovação.
7. **Publicação:** somente após o `DE ACORDO` para a versão revisada, confira que fontes e arquivos continuam idênticos aos avaliados. Publique cópias exatas das tasks na raiz da feature e o índice por último. Repita a validação da seção 5 na raiz. Se falhar, restaure a versão anterior e retome o passo 6. Após publicação validada, registre como PLANEJADA cada DIV postergada aprovada, com o nome da task final.

### Protocolo obrigatório do passo 6

1. Mantenha o conjunto inteiro em rascunho, inclusive tasks independentes. Nunca exponha candidatos na raiz da feature, nem como TODO ou por exportação. Preserve publicações anteriores. Em `.rascunho-tasks/revisao.md`, registre por rodada a versão dos arquivos e fontes (hash ou cópia identificada), IDs esperados do índice e arquivos, autor e estado. Na retomada, leia esse relatório antes de sobrescrever qualquer rascunho.
2. Delegue a um agente distinto do autor, em modo somente leitura, a revisão independente de cada task. Envie os caminhos dos rascunhos e das fontes, inclusive respostas registradas. Exija leitura integral de cada task, índice, PRD, TechSpec e dependências transitivas. Peça que simule a execução sem alterar código, conferindo pré-condições, entradas, entregas anteriores, caminhos e assinaturas, erros, decisões conflitantes e critérios observáveis. Para a mesma entrada, procure duas interpretações com resultados distintos e confronte ambas com as fontes aprovadas.
   O revisor deve redescobrir as regras locais e reconstruir os alvos e as interfaces sem confiar nas listas do autor. Para cada regra e dependência, registre fonte, obrigação, arquivo, passo, produtora, consumidora e teste pertinente. Bloqueie omissões, referências inexistentes, permissões insuficientes e garantias inviáveis mesmo quando os textos coincidirem.
3. Grave no relatório um parecer por ID com identificação do revisor, fonte e seção ou trecho efetivamente consultado, cenário, resultado esperado verificável e conclusão APTO ou BLOQUEADO. Registre por bloqueio ID estável, trecho, impacto, dependentes e pergunta objetiva. Consolide perguntas equivalentes preservando todos os IDs de perguntas e tasks, inclusive dependentes. Corrija o que as fontes determinam citando a evidência. Apresente ao usuário somente decisões ainda abertas e registre as respostas por ID sem dados privados.
4. Sem delegação, em erro ou silêncio do agente, registre REVISÃO INCOMPLETA, motivo e IDs sem parecer. Parecer do autor, genérico, desatualizado ou sem evidência não conta. Sem resposta, mantenha perguntas abertas recuperáveis por ID. Em qualquer desses casos apresente a prévia com pendências descrita abaixo. Na retomada recupere pendências e tente novamente a delegação quando permitida. Após resposta, correção, ajuste ou mudança de fontes, atualize os rascunhos e repita a revisão independente do conjunto inteiro em nova rodada.
5. Exija correspondência exata entre índice, arquivos e pareceres atuais, todos APTOS e nenhuma decisão aberta. Execute a seção 5 sobre a versão revisada e registre comando relativo e código no relatório. Somente código 0 permite solicitar aceite. Falha, indisponibilidade ou resultado ausente bloqueia o checkpoint. Após correção volte à revisão.
6. Apresente na mesma mensagem a lista de tasks e as divergências `DIV-XXX`, conforme a regra 11.1 em `{{SKILL_DIR}}/references/cruzamento-core.md`, com pareceres por ID e resultado local. Aguarde o `DE ACORDO` antes de gravar os arquivos finais. Ajustes ou mudança na seleção de divergências invalidam o aceite e exigem novo passo 6.

### Prévia com pendências quando a revisão estiver incompleta

Preserve os rascunhos e execute a validação local da seção 5 como diagnóstico, registrando o resultado ou o motivo de indisponibilidade. Apresente na mesma mensagem, sob o título **Prévia do plano — revisão incompleta**, os seguintes itens.

- Liste cada task com ID, objetivo, camada, dependências e situação do parecer. Identifique os IDs sem revisão.
- Mostre as divergências CORE com os conflitos primeiro ou informe que nenhuma foi encontrada. Omita a solicitação de aprovação do modelo 11.1.
- Informe o resultado da validação local, as pendências, o motivo concreto do bloqueio e o que falta para retomar. Se uma instrução superior exigir autorização explícita do usuário para delegar, identifique a origem dessa exigência e solicite apenas essa autorização junto da prévia. Se faltar ferramenta, registre a indisponibilidade.

Não solicite nem registre `DE ACORDO` na prévia. Não emita parecer próprio, não publique nem exporte tasks. Uma solicitação para ver o plano ou uma concordância antecipada não dispensa a revisão. Na retomada, conclua a revisão independente e valide novamente a versão revisada antes de apresentar o checkpoint combinado.

### Checagem externa opcional

Descoberta de catálogo, pedido de revisão de ambiguidades e validação local não autorizam acionar `validate-tasks`. Somente por pedido explícito de checagem externa, registre em revisao.md o comando solicitado e o resultado sanitizado. Consulte `command -v taskmd` antes de executar `taskmd validate` sobre os rascunhos. Se indisponível, registre “não executada” e o motivo. Não instale nem altere PATH. Ausência ou erro externo não impede o aceite por si só. Trate achados concretos pelo protocolo obrigatório.

## 4. Formato de Saída

Sem persistência para revisão e validação, informe o impedimento e interrompa antes do aceite.

Após aprovação e validação, com gravação disponível, entregue apenas os caminhos
persistidos, a quantidade de tasks, a cobertura CT/ENV/SEC e o resultado do validador.
Não reimprima arquivos gravados. Mantenha o checkpoint e todas as validações.

Quando não houver gravação disponível ou o usuário solicitar exportação textual,
somente após o mesmo aceite, preserve o protocolo de salvamento: um bloco `FILE_PATH: caminho` seguido do
conteúdo Markdown integral para `tasks.md` e para cada `task-N.md`.

## 5. Validação determinística antes do aceite e após publicação (BLOQUEANTE)

Use a TechSpec da feature e liste explicitamente o índice e todas as tasks da rodada. Após publicação retire o segmento `.rascunho-tasks/` dos argumentos. Execute sempre via `node`:

```
node {{SKILL_DIR}}/scripts/validar-tasks.mjs specs/features/[nome-da-funcionalidade]/techspec.md specs/features/[nome-da-funcionalidade]/.rascunho-tasks/tasks.md specs/features/[nome-da-funcionalidade]/.rascunho-tasks/task-1.md [demais caminhos completos]
```

O validador compara alvos e permissões, artefatos declarados por regra, entregas e consumos na ordem do índice e referências numéricas explícitas à Tech Spec. A descoberta de omissões e a análise semântica cabem à revisão independente.

O validador confere deterministicamente, no plano materializado: todo `CT/ENV/SEC-XXX` da techspec mapeado em ao menos uma task, nenhuma task órfã (arquivo sem linha no índice ou linha sem arquivo), uma camada tecnológica por task (via interseção das camadas possíveis dos contratos declarados), resolução externa completa na seção 9 ou ausência justificada e zero caminhos pessoais absolutos nos artefatos.

- **Exit 0** (OK): estrutura conforme. O parecer independente continua obrigatório.
- **Exit 1**: corrija CADA violação listada (com número de linha) e reexecute o validador. Repita o passo 6 antes de publicar qualquer correção.

## 6. Orçamento de Contexto (meta por fase)

A leitura integral pelo revisor é obrigatória independentemente do orçamento.

- **Análise (passos 1-2):** leitura dirigida — da techspec, priorize a seção 4 (contratos) e a seção 8 (plano de implementação); consulte as demais seções somente quando o passo exigir.
- **Research (passo 3):** por task, apenas os arquivos similares e configs que fundamentam caminhos e o exemplo canônico.
- **Geração (passo 7):** templates efetivos + Tabela Resumo de Contratos como fontes principais.

Regressão de custo em qualquer fase é sinal de leitura não dirigida: reduza o escopo de leitura ao exigido pelo passo.

**Nota de sincronização:** o arquivo `{{SKILL_DIR}}/references/descoberta-skills-mcps.md` é compartilhado, byte a byte, com a skill `gerar-techspec` (BLOCO-DESC, CT-006). Qualquer alteração neste arquivo DEVE ser replicada no equivalente da skill irmã.

<critical>
Antes de gerar, releia o bloco `<critical>` do topo. Reforço: uma camada por task · todo `CT/ENV/SEC-XXX` mapeado · §9 de cada task com os cinco campos ou ausência justificada (nunca vazia) · metadata com todas as colunas · comentários `<!-- ... -->` removidos dos artefatos · edição de CORE somente com aprovação explícita por DIV · checkpoint com "DE ACORDO" · validador `{{SKILL_DIR}}/scripts/validar-tasks.mjs` com exit 0.
</critical>

## Rastreabilidade semântica

Preencha a tabela de Rastreabilidade com uma linha por vínculo aprovado. Reutilize IDs e revisões textuais exatas. Repita título e status da origem. Para um item isolado deixe as três últimas células vazias. Use tipo/ID local, features/controle-de-acesso/requisito/RF-012 entre features ou core/architecture/arquitetura/ARC-003 no projeto. Use requisito, contrato, task e criterio para cobertura. Declare contribui para, implementa, verifica, depende de, altera, substitui ou referencia. Preserve alias de do ID antigo para o atual. Marque propostas como rascunho. Confira com specifica-br rastrear --json. Preserve documentos legados.
