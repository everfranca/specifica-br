---
name: planejar-tasks
description: Planeja ou revisa a decomposição de uma feature com PRD e Tech Spec, esclarece divergências CORE e registra o plano aprovado antes de gerar tasks.
metadata:
  version: 1.0.0
---

# Planejamento independente

<critical>
Identifique a feature F e inicie a telemetria antes de consultar fontes. Trabalhe na raiz. Nunca crie índice, task individual, rascunho de implementação ou publicação. Não preencha templates de implementação nem certifique. Limite pesquisa e consultas a skills e MCPs ao necessário para decidir o plano.
</critical>

### Resolução do diretório da skill

Use o caminho instalado da skill. Se ausente, localize SKILL.md no projeto ou diretório global. Use aspas nos caminhos com espaços. Sem os recursos obrigatórios interrompa a etapa.

## Análise

1. Exija prd.md e techspec.md em F. Recupere o plano anterior, bloqueios estruturais de .rascunho-tasks/revisao.md e histórico publicado quando existirem. Preserve IDs, entregas e arquivos DONE. Planeje correções em novas tasks. Incremente a revisão a cada alteração. Nunca infira aprovação retroativa.
2. Leia por seções completas objetivos, RF, RNF, restrições, inventário de contratos e plano técnico. Amplie conforme as lacunas. Inspecione estrutura, guias e regras locais. Identifique decisões DESCOBERTO, SOLICITADO ou PROPOSTO, origem e justificativa. Esclareça escolhas bloqueantes com o usuário.
3. Na raiz execute `node "{{SKILL_DIR}}/scripts/consistencia-core.mjs" planejar F planejar-tasks`. Substitua F pelo caminho da feature. O modo guiado é padrão. Siga `acao` e use as contagens retornadas. Após registrar, continue com `plano` na própria resposta. Pendências são seções a analisar. Nunca apresente listas de hashes ao usuário nem trate o próximo ID disponível como divergência. Em erro, siga `proximaOperacao`. Consulte `--help` e corrija argumentos na mesma sessão. Nunca repita uma gravação sem verificar a revisão. Se a etapa terminar sem proposta por falha, encerre a telemetria com `falha`. Aplique `{{SKILL_DIR}}/references/consistencia-core.md` e `{{SKILL_DIR}}/references/cruzamento-core.md`. Registre análises, evidências e resoluções, esgote pendências e execute validar. Para cada operação CORE bem-sucedida, registre `specifica-br telemetria registrar TENTATIVA consistencia-core --core 'JSON'` usando somente o objeto `metricas` da raiz. Não invente métricas para erros ou ajuda. Mostre conflitos primeiro, alternativas e impactos. Somente IDs explicitamente selecionados entre candidatas POSTERGADA entram em uma única task CORE final. Omissão preserva estado. Reserve PLANEJADA para a publicação.
4. Decomponha por entregas atômicas testáveis. Use somente camadas aplicáveis entre Backend, Frontend, Database, Infraestrutura e CORE. Derive o grafo das pré-condições, garantias e consumidores reais. Confira compatibilidade de assinaturas, erros e entregas. Ordene topologicamente com IDs numéricos crescentes. Separe contratos produzidos dos consumidos. Uma tarefa que apenas consome contrato de outra camada deve depender da produtora, direta ou transitivamente. Um adaptador de Infraestrutura pode consumir o schema da Database e entregar a persistência sem alterar o schema. Identifique grupos paralelos sem dependência ou conflito de escrita.

## Contrato e aprovação

O arquivo `specs/templates/plano-tasks-template.md` da árvore de trabalho atual PREVALECE. Se ausente, use `{{SKILL_DIR}}/assets/plano-tasks-template.md`, nunca git show. Sigilo de caminhos obrigatório. Use apenas caminhos relativos nos artefatos.

Em uma retomada, releia a proposta, recalcule a assinatura e apresente a revisão novamente se a aprovação ainda estiver pendente. Use V como abreviação de `node "{{SKILL_DIR}}/scripts/validar-plano.mjs"`. Prepare apenas a proposta temporária F/.plano-proposto.md. Preserve as onze seções e o JSON do template. Em §3 copie a saída de `V fontes F [arquivos adicionais da raiz]`, incluindo regras e código decisivos. Referencie schemas por seção. Em §6 e §7 associe cada ID numérico RF/RNF e CT/ENV/SEC dos dois documentos às mesmas tasks da §5. Use objetos vazios quando inaplicável. Em §8 paralelas é uma lista de listas de IDs. Em §9 cada interface tem produtora, consumidora (nomes task-N.md), assinatura e garantia. Em §10 cada item tem id, evidencia e resolucao. Repita selecionadas em divergencias da task CORE. Use listas vazias quando inaplicável.

Antes da decomposição execute `V inventario F`, inclusive para documentos externos. Consulte detalhes por ID e seção sob demanda. Guarde o resultado pela chave de conteúdo e versão das regras. Encaminhe erros do inventário a gerar-techspec. Registre requisitos SEC sem contrato na cobertura da §7, sem exigir produção de interface. Para cada contrato da feature exija uma saída efetiva na camada produtora. Frontend somente consome HTTP Client-Backend. Para contratos externos e preexistentes confira a evidência e planeje o consumo sem produtora local.

Na §9 use uma interface por vínculo com contrato, produtora, consumidora, assinatura, garantia e precondicoes quando aplicáveis. Omita contrato somente nas interfaces internas. Registre na task os papéis distintos quando houver várias entregas pelo mesmo ID, por exemplo `"papeis":{"CT-002":{"entrada":"schema","saida":"adaptador"}}`. A Database entrega schema. Infraestrutura recebe schema e entrega adaptador. O consumidor da persistência informa entrada adaptador. Para outras fronteiras o papel padrão é contrato. Informe papel na interface para desambiguar. Confira a dependência direta ou transitiva de cada entrega.

Antes do primeiro DE ACORDO confronte cada decisão e justificativa com a seção citada em origem e registre a evidência em revisao da decisão. Verifique as pré-condições e garantias de atomicidade, concorrência, erros, ciclo de vida e cancelamento exigidas pelas fontes, inclusive quando só aparecem em prosa. Reproduza campos explícitos da Tech Spec nas interfaces. Deixe arquivos concretos, passos e comandos para a geração salvo impacto estrutural. Na retomada, corrija os campos afetados de cada bloqueio estrutural e preserve as aprovações anteriores. Recupere pendências, diferenças e dependentes, refaça os vínculos afetados e valide todo o grafo.

Execute `V propor F F/.plano-proposto.md`. Corrija erros e valide a semântica. Apresente em uma resposta escopo, revisão e assinatura, tasks e camadas, grafo, paralelismo, cobertura, divergências e seleção, decisões e validação. Solicite DE ACORDO e IDs DIV explícitos. Pare. Qualquer ajuste inclusive de seleção exige nova validação e apresentação.

<critical>
Somente após resposta humana correspondente execute `V aprovar F F/.plano-proposto.md ASSINATURA "DE ACORDO" [DIV-001 ...]`, depois `V validar F`. Remova apenas a proposta aprovada. Encerre telemetria, informe F/plano-tasks.md e oriente abrir nova sessão para gerar-tasks. Nunca inicie a etapa seguinte.
</critical>

## Telemetria local da etapa

- Quando a CLI `specifica-br` estiver disponível, registre uma tentativa com
  `specifica-br telemetria iniciar <diretorio-da-feature> planejar-tasks --skill <caminho-desta-SKILL.md>`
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
  Nunca invente contadores ou custos.
- Ao terminar, execute `specifica-br telemetria encerrar <tentativa> <desfecho>`,
  usando `sucesso`, `falha` ou `interrompida`. Enquanto aguarda aprovação, mantenha
  a tentativa aberta. Se a sessão terminar abruptamente, a tentativa aberta indica
  a lacuna. Vincule e importe a fonte da sessão quando seus limites forem conhecidos;
  horários sozinhos não autorizam atribuição. Consulte `specifica-br telemetria --help`.
- Se a CLI estiver indisponível, informe a lacuna e prossiga com o protocolo da skill.
  Nunca leia `specs/prompts/` para telemetria. Não instale ferramentas implicitamente.
