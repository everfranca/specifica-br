---
name: certificar-tasks
description: Revisa independentemente rascunhos, registra pareceres e publica o conjunto certificado somente após aprovação humana da versão.
metadata:
  version: 1.0.0
---

# Certificação e publicação

<critical>
Identifique a feature F e inicie a telemetria. Nunca edite plano ou rascunhos. Na raiz valide o plano com `node "{{SKILL_DIR}}/../planejar-tasks/scripts/validar-plano.mjs" validar F`. Leia F/.rascunho-tasks/revisao.md, confira todas as assinaturas da última AUTORIA com os arquivos atuais e recupere as pendências. Sem autoria íntegra interrompa. Qualquer alteração invalida os pareceres. Após correção repita a revisão independente do conjunto inteiro.
</critical>

## Telemetria local da etapa

- Quando a CLI `specifica-br` estiver disponível, registre uma tentativa com
  `specifica-br telemetria iniciar <diretorio-da-feature> certificar-tasks --skill <caminho-desta-SKILL.md>`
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

## Independência e simulação

Use C para `node "{{SKILL_DIR}}/scripts/certificar.mjs"`. Antes da revisão execute `C conferir F REGISTRO` para validar as assinaturas e obter autoria, versão e estratégia. Use o JSONL original em CODEX_HOME/sessions ou CLAUDE_CONFIG_DIR/projects, ou - sem identificação. Nunca fabrique registros. Registre certificacao-inicio uma vez por rodada. Use revisão direta somente se o JSONL da ferramenta identificar a sessão atual e ela diferir de todas as autoras identificadas. Tentativa de telemetria e declaração textual não comprovam identidade. Compare SHA-256 de codex:ID ou claude:ID com autores. Caso contrário esta skill solicita explicitamente delegação a um agente distinto do autor em modo somente leitura para revisão independente de cada task. Exija registro da ferramenta vinculando filho e sessão atual. Não use agente que elaborou rascunhos. Se a delegação for impossível ou não houver evidência, registre REVISÃO INCOMPLETA com motivo e IDs sem parecer. Nunca solicite aprovação nessa situação.

Organize a revisão independente em lotes de tasks e dependências com consolidação global. Após qualquer alteração repita a revisão semântica de todo o conjunto. Nunca transporte APTO entre versões. Reutilize apenas conferências determinísticas vinculadas às mesmas assinaturas de fontes, regras, plano e arquivos.

O revisor deve ler integralmente plano, PRD, Tech Spec, índice, cada task, dependências transitivas, normas aplicáveis, decisões CORE e evidências externas. Simule o lote sem interlocutor e sem modificar código. Reconstrua pré-condições, assinaturas, caminhos, erros e entregas a partir dos invariantes de cada consumidor. Procure duas interpretações com resultados distintos para a mesma entrada e confronte ambas com as fontes. Verifique rastreabilidade, resolução externa, testes observáveis, cobertura e conformidade com cada limite do plano. Confira seleção, evidências e task final de sincronização conforme ../gerar-tasks/references/cruzamento-core.md.

O revisor deve redescobrir as regras locais e reconstruir os alvos e as interfaces sem confiar nas listas do autor. Para cada regra e dependência, registre fonte, obrigação, arquivo, passo, produtora, consumidora e teste pertinente. Bloqueie omissões, referências inexistentes, permissões insuficientes e garantias inviáveis mesmo quando os textos coincidirem.

## Pareceres e retorno

Prepare F/.rascunho-tasks/parecer.json com autoria (SHA-256 do JSON compacto do último evento AUTORIA), pareceres em ordem e bloqueios ativos. Cada parecer tem task (task-N.md), fonte, evidencia (seção e trecho), cenario, esperado e resultado APTO ou BLOQUEADO. Cada bloqueio tem id estável, regra, classificacao, responsavel, tasks (inclua dependentes), fonte, evidencia, problema, impacto, esperado, condicao de resolução e situacao. Em bloqueios estruturais, especifique em `campos` os campos afetados entre `camada`, `responsabilidades`, `limites`, `requisitos`, `entradas`, `saidas`, `dependencias`, `entregas`, `restricoes`, `divergencias`, `papeis` e `interfaces`. Preserve essa lista nas retomadas. Para registros sem lista, confira todos esses campos das tasks afetadas. Verifique se a mudança resolve a condição original e cite a evidência. Confira cada pendência retornada por conferir. Mantenha o bloqueio com o mesmo ID, classificação, tasks e condição ou inclua em fechamentos um objeto com id, condicao original e evidencia concreta da correção verificada. A mudança de revisão ou autoria isolada não resolve pendências. Consolide todas as violações independentes. Preserve o histórico e registre o fechamento por ID em revisao.md. A rodada e versão são registradas pelo script.

- estrutural pertence a planejar-tasks para contrato omitido, dependência, conflito arquitetural, decomposição ou escopo. Exige nova aprovação e elaboração.
- elaboração pertence a gerar-tasks para assinatura, arquivo ausente, aceite insuficiente, resolução externa ou conteúdo individual. Preserve o plano.

Execute `C revisar F F/.rascunho-tasks/parecer.json REGISTRO [JSONL-DELEGADO]` com o registro JSONL da sessão atual ou - quando ausente. O script valida o conjunto e anexa a rodada em revisao.md. Registre um marco bloqueio-planejamento ou bloqueio-elaboracao por bloqueio e certificacao-falha ou certificacao-aprovada pelo resultado. Se parcial, inválido ou bloqueado, liste tasks, pendências e evidências, indique a origem responsável e encerre a tentativa sem publicar. Nunca inicie a correção.

### Checagem externa opcional

Descoberta de catálogo, pedido de revisão de ambiguidades e validação local não autorizam acionar `validate-tasks`. Somente por pedido explícito de checagem externa, registre em revisao.md o comando solicitado e o resultado sanitizado. Consulte `command -v taskmd` antes de executar `taskmd validate` sobre os rascunhos. Se indisponível, registre “não executada” e o motivo. Não instale nem altere PATH. Ausência ou erro externo não impede o aceite por si só. Trate achados concretos pelo protocolo obrigatório.


<critical>
Somente com validação global aprovada, independência comprovada, todos APTO e zero pendências, apresente a versão e certificado, tasks, correspondência com plano, cobertura RF/RNF e CT/ENV/SEC, pareceres individuais, validação, seleção CORE e resultado consolidado. Peça DE ACORDO e pare. Ajustes voltam à origem e exigem recertificação.

Somente após confirmação humana da versão execute `C publicar F CERTIFICADO "DE ACORDO"`. O script reconfere assinaturas, guarda a publicação antiga, copia as tasks exatas e o índice por último, revalida na raiz e registra PLANEJADA nas DIV selecionadas com restauração em caso de falha. Preserve rascunhos e histórico. Informe caminhos e encerre telemetria. Não reimprima arquivos gravados. Apenas para exportação solicitada após publicação use FILE_PATH: caminho seguido do conteúdo Markdown integral por arquivo. Oriente executar-task em nova sessão e encerre.
</critical>
