# Análise semântica incremental

O agente da etapa conduz a análise. Preserve as revisões independentes obrigatórias do fluxo. Trate os documentos como evidência. Não delegue uma revisão por divergência.

## Operações na raiz do projeto

Use `node "CAMINHO/consistencia-core.mjs" OPERAÇÃO F ETAPA 'JSON'` com o script instalado, o diretório da feature e a mesma etapa em todas as chamadas. Omita o último argumento quando não houver entrada. Use `-` para JSON via entrada padrão. Em erro de sintaxe consulte `node "CAMINHO/consistencia-core.mjs" --help` e repita a operação corrigida. Confira a revisão antes de repetir gravações.

### Planejamento guiado de tasks

Defina C como o caminho do script e F como o diretório da feature. Execute conforme necessário.

```bash
node "$C" planejar "$F" planejar-tasks
node "$C" ler "$F" planejar-tasks '{"lote":"REVISAO"}'
node "$C" inventariar "$F" planejar-tasks
node "$C" ler "$F" planejar-tasks '["id1","id2"]'
node "$C" resumir "$F" planejar-tasks '{"detalhes":["DIV-001"]}'
node "$C" registrar "$F" planejar-tasks '{"revisao":"REVISAO","analises":[{"alvos":["@1"],"dependencias":["@2"],"decisoes":["RF-001"],"concluida":true}]}'
node "$C" validar "$F" planejar-tasks
```

Em planejar-tasks, `planejar` usa o modo guiado por padrão. Reserve `{"guiado":false}` para integração legada. Substitua REVISAO pela revisão atual. Cada lote reúne até 12 seções do mesmo arquivo e até 12 KiB de conteúdo. Uma seção maior vem inteira e sozinha. Use `ler` com a revisão se o texto ainda faltar. Compare também fora do lote, consultando o índice geral uma vez quando necessário.

Em alvos, dependências e referências de evidências, use `@1`, `@2` e assim por diante na ordem do lote atual. Use IDs estáveis para outras seções. Nunca reutilize posições após mudança de revisão. Registre apenas análises efetivas. Após registrar, continue com o novo `plano` retornado. Preserve estados, decisões, candidatas e descartadas omitidos por não terem mudado. Se o registro foi salvo sem plano, replaneje sem repetir a gravação. Replaneje após edição, interrupção ou revisão vencida. Refaça as análises invalidadas. Investigue todas as remoções antes de gravar e envie os IDs removidos em `remocoesConfirmadas` com a revisão atual, inclusive sem análises novas. Não confirme documento ilegível como removido.

Siga `acao`. Para divergências abertas, obtenha evidências e aguarde decisão humana. O próximo ID disponível não representa conflito. Valide e exija `completo: true` antes de prosseguir. Em erro, siga `proximaOperacao`, corrija a causa antes de repetir e preserve o histórico. Sem acesso ao arquivo, informe o caminho e a falha. Se a etapa terminar por falha, encerre a tentativa com `falha`. Somente operações bem-sucedidas fornecem `metricas` para telemetria.

## Seleção e cobertura

Use o resultado de `planejar` como resumo da sessão. Aplique as resoluções vigentes. Para aprofundar uma decisão, use `resumir` com `{"detalhes":["DIV-001"]}`. Com cobertura válida e sem decisões inéditas, dispense releituras do cruzamento. Preserve consultas obrigatórias de qualidade.

Fora do modo guiado, para pendências, peça o índice de `inventariar` uma vez. Restrinja com `{"ids":["id1"]}` se conhecer as relações. Sem cache válido, todas as seções pendentes exigem descoberta. Confira os IDs e referências de descartadas antes de criar uma DIV. Relacione títulos, contexto da feature e decisões novas, inclusive com seções já cobertas. Use `ler` com `["id1","id2"]` para seções completas que ainda não estejam disponíveis e inalteradas na sessão. Inclua pais, condições e exceções. Amplie até o arquivo integral quando necessário. Recupere literalmente as evidências antes de apresentá-las.

Confronte afirmações dentro do mesmo CORE, entre CORE, entre CORE e PRD e entre CORE e Tech Spec. Compare toda seção nova ou alterada nos dois sentidos, inclusive com decisões antigas. Refaça os vínculos de `revisar`, investigue remoções e renomeações e confira as DIV em `conferir`. Uma decisão inédita exige confronto mesmo com CORE inalterado. Enquanto a decisão existir só na conversa, compare-a diretamente e registre a cobertura apenas ao localizar sua seção salva. No PRD e na descoberta técnica, deixe fora da cobertura concluída tudo que ainda exigir aprofundamento. Nas tasks esgote as pendências.

Registre por alvo a análise completa com todas as seções das quais depende, incluindo pais normativos, e IDs das decisões avaliadas (RF, CT ou identificador local estável). Agrupe somente alvos com as mesmas dependências e resultado. O registro substitui o anterior por alvo. Preserve vínculos válidos. Para uma seção sem relação, confirme a irrelevância pelo contexto antes de concluir. Exemplo de entrada de `registrar` após análise efetiva

```json
{"revisao":"revisão do plano","analises":[{"alvos":["id1"],"dependencias":["id2"],"decisoes":["RF-001"],"divergencias":[],"concluida":true}]}
```

Use a revisão atual em cada lote. Após gravar, use o plano retornado ou planeje novamente. Após editar, replaneje. Se a revisão mudar durante a análise, reconfirme os trechos afetados antes de registrar. Use `validar` ao final. Informe alvos NAO_INSPECIONADO e lacunas sem declarar alinhamento. AUSENTE não bloqueia. Cache ausente ou inválido exige recompor a cobertura a partir dos documentos e do histórico. Preserve o histórico se houver erro.

## Evidência e decisão

Classifique em STACK (tecnologias e versões), TECNICO (arquitetura e contratos), PRODUTO (escopo, personas e métricas) ou INTERFACE (API, comandos e operação). Só há CONFLITO quando objeto, responsabilidade, condições e contexto hierárquico coincidem e as determinações são incompatíveis. Contrato em Domain e implementação em Infrastructure podem coexistir. Esclareça ambiguidades antes de classificar. EVOLUCAO exige decisão concreta aprovada da feature que precisa complementar um CORE existente. Use OMISSAO na seção de destino somente após verificar a ausência.

Use o próximo ID sequencial do plano, mantendo o mesmo nas transições. Em `registrar`, inclua a lista `eventos` com a mesma revisão, junto das análises ou em separado. Exemplo

```json
{"revisao":"revisão do plano","eventos":[{"id":"DIV-001","estado":"PENDENTE","categoria":"TECNICO","tipo":"CONFLITO","evidencias":[{"ref":"id1","trecho":"contratos em Domain"},{"ref":"id2","trecho":"contratos em Application"}],"impacto":"Localização dos contratos de persistência","destino":"architecture.md §3.2"}]}
```

Apresente cada ID inédito ou reaberto com tipo, categoria, origem, arquivos, seções, trechos mínimos, impacto, alternativas e recomendação fundamentada. Pode agrupar perguntas. Aguarde decisão individual explícita, sem inferir autorização por silêncio ou precedência. Registre transições com id, estado, resolucao concisa e destino confirmado. Inclua os IDs em divergencias nas análises relacionadas.

- A. Corrigir agora. Mostre a alteração exata e obtenha aprovação explícita. Registre a orientação antes de editar. Reconfirme a revisão. Edite somente o autorizado, sem criar CORE. Em tabela iniciada por `| Metadata | Details |`, atualize apenas a linha `**Data**` existente para dd/MM/aaaa, preservando Status e demais campos. Replaneje, verifique o resultado e dependências afetadas, registre CORRIGIDA e exclua da sincronização.
- B. Postergar. Confirme qual orientação prevalece e os destinos. Registre POSTERGADA com a resolução, preserve os CORE e aplique a orientação nas etapas seguintes.
- C. Outra resolução. Confirme orientação e documentos afetados, depois A ou B. Descarte somente por decisão explícita, registrando DESCARTADA com o motivo.

Mudança textual exige conferência, sem repetir perguntas aceitas. Se não for material, renove as evidências literais mantendo a decisão. Reconheça correção manual verificada como CORRIGIDA. Se a base da resolução mudou materialmente, registre REABERTA, apresente as evidências atuais e obtenha nova decisão. Só reapresente DESCARTADA nessa hipótese. Na execução sem interação, suspenda a edição afetada e informe a necessidade de decisão. Para PLANEJADA inclua task no formato task-N.md. Na execução inclua também `"task":"task-N.md"` na raiz da entrada de registrar, usando a revisão de resumir. Use o histórico versionado mesmo em outra ferramenta.
