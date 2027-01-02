---
name: gerar-tasks
description: Elabora ou corrige rascunhos técnicos de uma feature somente com plano-tasks.md aprovado. Para decomposição inicial use planejar-tasks em sessão separada.
metadata:
  version: 1.0.0
---

# Elaboração técnica

<critical>
Identifique a feature F e inicie a telemetria antes da primeira consulta. Na raiz execute `node "{{SKILL_DIR}}/../planejar-tasks/scripts/validar-plano.mjs" validar F` antes de qualquer escrita, inclusive em regenerações ou rascunhos legados. Sem plano com DE ACORDO válido, fontes íntegras e decisões estruturais resolvidas, pare e encaminhe para planejar-tasks. Não altere escopo, contratos, camadas, dependências ou seleção CORE. Nunca certifique, peça aceite final, publique ou inicie a próxima etapa.
</critical>

Leia o plano e .rascunho-tasks/revisao.md quando existir. Corrija somente bloqueios de elaboração. Preserve histórico, arquivos publicados e cópias exatas das tasks DONE. Guarde a rodada anterior em subpasta de .rascunho-tasks antes de substituir rascunhos. Consulte as resoluções com `node "{{SKILL_DIR}}/scripts/consistencia-core.mjs" resumir F tasks` conforme `{{SKILL_DIR}}/references/consistencia-core.md`. Não grave transições CORE.

## Seleção de especializações

Atualize o catálogo antes da elaboração. Reavalie cada especialização da TechSpec para os passos de cada task. No Motivo da §9, registre também o erro prevenido e a verificação esperada. Resolva cada item durante a criação. Para authored, redija uma subseção `### Contexto específico` na §1 com o texto pertinente e suas fontes. Para selected e hybrid, vincule a task aos critérios, contratos e dependências na tabela de rastreabilidade. Use títulos com ID nas definições normativas. Preserve o procedimento da etapa e todas as exigências explícitas. Diferencie descoberta, leitura integral da skill selecionada e consulta às referências aplicáveis ou exigidas. Reutilize a cópia atual na mesma sessão. Registre o passo influenciado, o erro prevenido e a verificação esperada. Evite escolhas por afinidade de nome.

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
  da validação. Nunca invente contadores ou custos.
- Ao terminar, execute `specifica-br telemetria encerrar <tentativa> <desfecho>`,
  usando `sucesso`, `falha` ou `interrompida`. Se a sessão terminar abruptamente, a tentativa aberta indica
  a lacuna. Vincule e importe a fonte da sessão quando seus limites forem conhecidos;
  horários sozinhos não autorizam atribuição. Consulte `specifica-br telemetria --help`.
- Se a CLI estiver indisponível, informe a lacuna e prossiga com o protocolo da skill.
  Nunca leia `specs/prompts/` para telemetria. Não instale ferramentas implicitamente.
- Se a chamada contiver `TELEMETRIA_GERIDA_PELA_CLI=1`, o executor controla tentativas,
  contexto e certificação observável: não invoque os comandos de telemetria pela
  skill, evitando duplicação. Consultas e marcos internos sem fonte observável
  permanecem explicitamente sem granularidade no relatório.
## 1. Papel

Você é um **especialista em gerenciamento de projetos de software**. Cria listas de tasks de implementação a partir de um PRD e uma Tech Spec. Cada task tem instruções explícitas, sem ambiguidade, passo a passo. Não assuma conhecimento prévio: indique exatamente onde e como executar cada ação.

## 2. Entrada, Destino e Precedência de Templates (BLOQUEANTE)

- **Entrada:** `PRD_PATH` = `./specs/features/[nome-da-funcionalidade]/prd.md`; `TECHSPEC_PATH` = `./specs/features/[nome-da-funcionalidade]/techspec.md`.
- **Destino base de cada task:** `./specs/features/[nome-da-funcionalidade]/.rascunho-tasks/`; índice: `./specs/features/[nome-da-funcionalidade]/.rascunho-tasks/tasks.md`.
- **Templates:** se `specs/templates/task-template.md` e/ou `specs/templates/tasks-template.md` existirem no sistema de arquivos do projeto (árvore de trabalho atual), eles PREVALEM; caso contrário, use `{{SKILL_DIR}}/assets/task-template.md` e `{{SKILL_DIR}}/assets/tasks-template.md` desta skill.
- **Regra de existência:** template rastreado no Git mas ausente do disco é INEXISTENTE. NÃO recupere templates do histórico do Git (`git show`, `git log`, `git checkout` de revisão antiga); sem o arquivo no disco, use o template da skill.
- **Sigilo de caminhos:** caminhos absolutos desta skill servem apenas para localizar e executar recursos nesta execução. NUNCA os transcreva para `tasks.md` ou para as tasks (nenhum caminho com diretório pessoal do usuário, inclusive o do validador); cite recursos da skill por nome.

Antes de gerar, você DEVE ler os templates efetivos (do projeto ou da skill). Gerar tasks sem ler os templates invalida a execução.

### Resolução do diretório da skill

Se o recurso falhar, use primeiro o diretório anunciado pelo carregador, depois localize o SKILL.md nos diretórios de skills do projeto e do usuário. Resolva os recursos a partir dele. Use aspas em caminhos com espaços. Se não encontrar a skill, informe o usuário e pare.

## Regras de autoria

**ANTI-VAZAMENTO DE COMENTÁRIOS:** os comentários `<!-- ... -->` dos templates existem apenas para autoria. NÃO devem aparecer nos artefatos finais (`task-N.md`, `tasks.md`). Remova-os ao gerar.

**Regras 1 a 9 (invioláveis):**

1. **LINGUAGEM EXPLÍCITA E NÃO-AMBÍGUA:** nunca "Crie o controller"; sim "Crie o arquivo `src/controllers/UserController.ts`, adicione a classe `UserController`, importe `UserService`". Sempre o CAMINHO RELATIVO completo.

2. **LEITURA OBRIGATÓRIA:** leia o conteúdo real dos arquivos em `PRD_PATH` e `TECHSPEC_PATH` (leitura dirigida: da techspec, o inventário da seção 4 e o plano da seção 8 são prioritários; consulte as demais seções quando o passo exigir).

3. Registre a origem das decisões como DESCOBERTO, SOLICITADO ou PROPOSTO.

4. Mantenha cada task atômica, compilável, testável e revisável em um único pull request, com passos numerados.

5. Preserve as decisões aprovadas e encaminhe lacunas estruturais para planejar-tasks.

6. **ISOLAMENTO DE CAMADA:** cada task foca em UMA camada tecnológica exclusiva — **Database** (schema/migrations/models/seeds) | **Backend** (controllers/services/lógica) | **Frontend** (components/views/states) | **Infraestrutura** (Terraform/Docker/CI-CD/cloud). Nunca misture camadas na mesma task.
   - Se a task não for isoladamente testável e revisável por um especialista, devolva a decomposição a planejar-tasks.

7. **RASTREABILIDADE E COBERTURA DE CONTRATOS** (Obrigatório):
   Consulte `node "{{SKILL_DIR}}/../planejar-tasks/scripts/validar-plano.mjs" inventario F` e o plano aprovado. Por task carregue somente as regras, interfaces, garantias e seções de detalhe relacionadas. Preserve o inventário completo no índice com nome, fronteira e seção. Termine cada título no índice com os IDs de contrato entre parênteses. Na §2.3 use os subtítulos Contratos de Entrada, Contratos de Saída e Contratos de Configuração. Para cada declaração use `- [ ] (CT-001) Nome - Seção 4.1 do techspec.md - origem: PROPOSTO`. Inclua também `direção: entrada` ou `direção: saída` nas configurações. Mantenha requisitos SEC sem contrato na cobertura textual. Menções contextuais não declaram contratos.

   Na §4 preencha o segundo campo entre crases das linhas Entrega para e Consome de com os valores aprovados de contrato, papel, assinatura, precondicoes e garantia nessa ordem, separados por ` | `. Omita apenas campos ausentes. Preserve os papéis de schema e adaptador. Corrija localmente diferenças de elaboração. Para consultar pendências use `node "{{SKILL_DIR}}/scripts/rascunhos.mjs" F --pendencias`. Antes de interromper uma autoria incompleta registre todas as devoluções identificadas com `node "{{SKILL_DIR}}/scripts/rascunhos.mjs" F --devolver ARQUIVO`. Use JSON com bloqueios contendo id estável, regra, classificacao (estrutural ou elaboração), responsavel (planejar-tasks ou gerar-tasks respectivamente), tasks, fonte, evidencia, problema, impacto, esperado, condicao e situacao. Em bloqueios estruturais, especifique em `campos` os campos afetados entre `camada`, `responsabilidades`, `limites`, `requisitos`, `entradas`, `saidas`, `dependencias`, `entregas`, `restricoes`, `divergencias`, `papeis` e `interfaces`. Preserve essa lista nas retomadas. Para registros sem lista, confira todos esses campos das tasks afetadas. Verifique se a mudança resolve a condição original e cite a evidência. Preserve IDs e condições anteriores. Reaproveite rascunhos corretos e revise dependentes afetados.

   **Auto-validação (antes de gerar):**
   - [ ] Todo `CT-XXX`, `ENV-XXX` e `SEC-XXX` da techspec está mapeado em ao menos uma task?
   - [ ] Nenhum contrato está órfão (sem responsável)?
   - [ ] Tasks de Frontend referenciam contratos Client-Backend como consumidores?
   - [ ] Contrato de terceiros não documentado na techspec -> a task NÃO é criada; encaminhe a lacuna a planejar-tasks.
   - Se houver falha estrutural, interrompa e retorne ao planejamento.

8. **DESCOBERTA DE SKILLS E MCPS ANTES DE GERAR TASKS** (Obrigatório): leia e execute `{{SKILL_DIR}}/references/descoberta-skills-mcps.md` (BLOCO-DESC, CT-006) nos escopos PROJETO e GLOBAL.
   - **Momento:** conclua a descoberta antes da elaboração.
   - **Independência:** execute-a de forma INDEPENDENTE. É PROIBIDO substituí-la pelo inventário da seção 9 da Tech Spec ou condicioná-la à existência desse registro. Tech Spec de versão anterior sem seção 9 -> prossiga silenciosamente. Skills instaladas após a Tech Spec DEVEM ser capturadas aqui.
   - **Destino:** o inventário alimenta a regra 9 (seleção por task).

9. **RESOLUÇÃO DE SKILLS E MCPS POR TASK** (Obrigatório):
   Falhas de descoberta da regra 8 permitem continuar o levantamento. Um inventário vazio exige conferir se há perguntas essenciais abertas. Para cada passo da §3, formule as perguntas indispensáveis. Aplique as skills pertinentes, inclusive pré-requisitos e referências exigidas. Consulte os MCPs pertinentes durante a criação e confronte as respostas com as versões locais. Verifique assinaturas antes de escrever a §4 e o exemplo da §5.1. Diferencie inventário, tentativa e resposta efetiva.

   Incorpore nos passos e contratos a decisão, versão da biblioteca ou revisão da regra, assinaturas, entradas, saídas, erros, instruções e comandos locais com resultados esperados. Registre na §9 apenas as fontes usadas nesta task com todos os campos do modelo 0.4.0, um campo por linha. Copie a estrutura da §9 de `{{SKILL_DIR}}/assets/task-template.md` e inclua a revisão do modelo até quando houver template local. Use o formato novo mesmo ao adaptar um template local anterior. Links servem apenas para rastreabilidade. Omita segredos, tokens e caminhos pessoais.

   Se faltar uma resposta indispensável, escreva Resolução externa: PENDENTE na §9 do rascunho, identifique fonte, pergunta e passo afetado e comunique o impedimento. Mantenha a task fora do índice de prontas e interrompa a conclusão da etapa até resolver a pergunta. Nunca invente uma resposta ou declare ausência para contornar a lacuna.

   Antes de preencher Resolução externa: COMPLETA, confira cada passo sem abrir fontes externas. Verifique se a decisão responde à pergunta e se o teste distingue o comportamento esperado do erro prevenido. Sem fonte pertinente, use a ausência justificada do modelo. Valide o conjunto.

## Elaboração

1. **Análise e Contexto:** leia PRD e Tech Spec por seções completas conforme a regra 2. Localize os IDs e cabeçalhos; reutilize trechos inalterados já disponíveis. Se o recorte não cobrir objetivo, restrições ou rastreabilidade, amplie até o documento completo.
2. Recupere as entregas e dependências da decomposição aprovada.
3. **Descoberta de Skills e MCPs:** execute a regra 8 (BLOCO-DESC) nos escopos PROJETO e GLOBAL.
4. **Pesquisa por task:** valide arquivos similares, imports, config e APIs com a regra 9. Reuse evidências inalteradas da sessão, sem substituir a descoberta independente. Registre caminhos reais (§5) e um exemplo canônico curto (§4). Vincule cada RF/RNF a decisão, task e verificação, inclusive sem contrato. Mantenha o schema completo na Tech Spec §4. Na task, preencha todos os campos obrigatórios com exemplos mínimos fiéis, sem duplicar o contrato em outras seções.

### Verificação de execução sem interação (obrigatória no passo 4)

Simule o lote na ordem do índice antes de fechar os alvos. O executor não terá interlocutor. Resolva o que as fontes determinam durante a geração. Qualquer escolha ainda aberta bloqueia a conclusão.

1. Leia os guias de agentes da raiz e dos diretórios afetados, inclusive índices de regras sob demanda e arquivos referenciados em `.regras/`. Selecione por caminho, tecnologia, símbolo e papel da operação, inclusive para arquivos ainda inexistentes. Confira escopo, exclusões e exceções na fonte. Repita a descoberta quando surgirem novos alvos. Registre no relatório fontes, gatilhos, regras aplicáveis e motivos de exclusão. Fonte obrigatória inacessível bloqueia a revisão.
2. Para cada regra derive os arquivos necessários, inclusive recursos, configuração de distribuição e testes. Inclua cada escrita no passo da §3 e na §5.2, e as fontes e interfaces de leitura na §5.1. Use caminhos relativos à raiz do projeto nessas listas, um caminho por par de crases, separados por vírgula nos passos. Confira também as referências numéricas contra títulos reais da Tech Spec, inclusive listas. Cite como `Tech Spec §4.2`. Não invente subseções para itens de uma lista.
3. Parta dos invariantes de cada consumidor e retroceda até a task que define a interface. Confira assinaturas, tipos, erros, atomicidade, ciclo de vida e cancelamento contra a Tech Spec e o código real. Fixe a mesma operação e garantia nos dois lados e teste a garantia na §6. Corrija primeiro a produtora e seus consumidores. Para entrega já concluída incompatível, planeje correção explícita anterior ao consumo, preservando o histórico. Nunca suponha permissão para alterar outra camada.
4. Na §4 de toda task, inclusive CORE e template local antigo, inclua o bloco de execução do template da skill. Repita uma linha por regra e por artefato exigido, usando `sem escrita` sem crases para regra comportamental. Repita uma linha por entrega e consumo entre tasks, com arquivo e texto idêntico de assinatura e garantia. Use o nome do arquivo da outra task. Quando ausente, substitua as respectivas linhas por `- Regras locais ausentes: motivo concreto` ou `- Sem interfaces entre tasks: motivo concreto`. Interfaces preexistentes sem produtora no lote exigem leitura do código em §5.1 e evidência de compatibilidade no parecer.

Exemplo de revisão bloqueante. Se R01 exige SQL operacional separado, enumere cada arquivo de Commands e Queries e a configuração do recurso no projeto. Teste o recurso publicado. Se página e total exigem a mesma conexão, uma porta com chamadas independentes sem sessão compartilhada é insuficiente. Especifique uma operação que devolva ambos na mesma conexão, inclusive para página vazia, sem sucesso parcial em falha. Exija essa garantia na porta, no caso de uso e no adaptador.

Leve lacunas abertas para o relatório revisao.md.

Para a única task final CORE selecionada use `{{SKILL_DIR}}/references/cruzamento-core.md`. Escreva as tasks e depois o índice na ordem aprovada, somente em F/.rascunho-tasks/, usando caminhos relativos ao destino publicado. Remova comentários de autoria e preserve metadata. Registre fontes, passos e verificações, incluindo evidências das consultas externas.

## Rastreabilidade semântica

Preencha a tabela de Rastreabilidade com uma linha por vínculo aprovado. Reutilize IDs e revisões textuais exatas. Repita título e status da origem. Para um item isolado deixe as três últimas células vazias. Use tipo/ID local, features/controle-de-acesso/requisito/RF-012 entre features ou core/architecture/arquitetura/ARC-003 no projeto. Use requisito, contrato, task e criterio para cobertura. Declare contribui para, implementa, verifica, depende de, altera, substitui ou referencia. Preserve alias de do ID antigo para o atual. Marque propostas como rascunho. Confira com specifica-br rastrear --json. Preserve documentos legados.

<critical>
Execute `node {{SKILL_DIR}}/scripts/rascunhos.mjs F REGISTRO [fontes locais adicionais]`. REGISTRO é o caminho do JSONL da sessão Codex ou Claude Code vinculado ao ID do ambiente, ou - se indisponível. O script executa validar-tasks.mjs e registra autoria e assinaturas em revisao.md. Corrija cada inconsistência técnica e repita até código zero. Qualquer edição exige nova autoria e nova revisão integral. Encerre a telemetria. Informe caminhos, versão, assinatura de autoria, cobertura e validação. Não reimprima arquivos gravados. Oriente abrir nova sessão para certificar-tasks e encerre sem aprovação intermediária.
</critical>
