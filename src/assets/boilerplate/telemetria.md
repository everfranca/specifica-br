# Telemetria local do ciclo SDD

A telemetria consolida metadados e consumo por projeto, cópia de trabalho, feature, revisão, etapa, tentativa e task. Não há envio remoto, tabela de preços, retenção automática ou cópia de prompts, respostas, código e saídas brutas. Os registros permanecem até exclusão explícita.

## Uso

```bash
specifica-br telemetria iniciar specs/features/pagamentos prd --skill /caminho/gerar-prd/SKILL.md
specifica-br telemetria registrar <tentativa> descoberta-inicio
specifica-br telemetria registrar <tentativa> consulta-arquivo --referencia specs/core/architecture.md --secao 2.1 --volume 320 --entrega leitura-local
specifica-br telemetria registrar <tentativa> descoberta-fim
specifica-br telemetria registrar <tentativa> validacao-aprovada
specifica-br telemetria registrar <tentativa> aprovacao-solicitada
specifica-br telemetria registrar <tentativa> aprovacao-concedida
specifica-br telemetria encerrar <tentativa> sucesso
specifica-br telemetria iniciar specs/features/pagamentos techspec
specifica-br telemetria encerrar <tentativa> interrompida
specifica-br telemetria iniciar specs/features/pagamentos techspec --anterior <tentativa-interrompida>
```

Etapas aceitas: `prd`, `techspec`, `planejar-tasks`, `tasks`, `certificar-tasks`, `execucao`. Desfechos: `sucesso`, `falha`, `interrompida`. Uma retomada cria outra tentativa. Use `--task task-1.md` para execução individual, `--modelo`, `--esforco`, `--ferramenta-versao` quando expostos e `--simulado` para excluir dos totais reais. `--skill` registra a assinatura e versão do arquivo efetivamente usado; sem ele, a skill usada fica desconhecida. Versões das ferramentas ausentes permanecem desconhecidas.

## Fontes e vínculos

```bash
specifica-br telemetria importar /caminho/sessao.jsonl --harness codex
specifica-br telemetria vincular <tentativa> --harness codex --sessao <id> --arquivo /caminho/sessao.jsonl --inicio 12 --fim 28
specifica-br telemetria importar /caminho/claude.jsonl --harness claude-code
specifica-br telemetria importar /caminho/opencode-export.json --harness opencode
specifica-br telemetria importar /caminho/run_20261228_100000.jsonl --harness executor
specifica-br telemetria relatorio --feature specs/features/pagamentos
specifica-br telemetria relatorio --feature specs/features/pagamentos --json
specifica-br telemetria relatorio --revisao <assinatura-da-revisao-de-entrada> --json
```

Os leitores detectam os formatos abaixo. Se a detecção não for possível, informe o harness explicitamente. Eles descartam todo campo de conteúdo e não acessam bancos de dados. Apenas o arquivo indicado é lido; não há varredura automática de sessões privadas.

| Fonte | Formato e posições |
| --- | --- |
| Codex | JSONL local com `session_meta`, `turn_context` e `event_msg/token_count`; posições são números de linha, começando em 1. |
| Claude Code | JSONL local com `sessionId`, `assistant/message/usage` e mensagens opcionais `result`; posições são números de linha. Mensagens repetidas com o mesmo ID são uma parcela. |
| OpenCode | Exportação JSON `{info,messages}`, com mensagens diretas ou `{info,parts}`, e JSONL `step_finish`. Na exportação, posições enumeram parcelas de consumo, começando em 1; no JSONL são números de linha. |
| Executor | `run_*.jsonl` local. Tentativas são consumo; encerramentos e totais servem somente para reconciliação. Históricos sem identificadores suficientes mantêm a limitação explícita. |

Para OpenCode, gere a exportação usando a CLI instalada, conforme a versão disponível (`opencode session export <id>` nas versões atuais; `opencode export <id>` em versões anteriores), e importe o JSON local. A telemetria não instala ferramentas nem acessa SQLite. Exportações podem conter conteúdo sensível: sua origem é responsabilidade do usuário; a telemetria persiste apenas a projeção de metadados.

Importe novamente o mesmo caminho para atualizar a coleta de um arquivo em crescimento. A tentativa do executor é identificada por `attempt_id`, inclusive em cópias do histórico. Cada `run_start` abre um lote independente. Claude e OpenCode usam identificadores nativos quando disponíveis e recorrem ao caminho real e à posição quando faltam. O leitor de sessões Codex usa a sessão e o número da linha para reconhecer cópias integrais. Preserve a ordem e a numeração das linhas. Mover ou reordenar fontes sem IDs pode impedir reconciliação segura. Não vincule a mesma parcela a tentativas diferentes: intervalos inclusivos sobrepostos permanecem pendentes, sem rateio. Sessões compartilhadas exigem intervalos distintos. Horários não resolvem ambiguidade. Quando uma sessão já possui consumo do executor, importações dessa sessão ficam pendentes até que haja informação suficiente para reconciliar os limites.

No Codex, a leitura e a criação de cache informadas são descontadas da entrada inclusiva e raciocínio é descontado da saída inclusiva. `last_token_usage` é usado quando disponível; contadores exclusivamente cumulativos só geram deltas entre limites observados, nunca presumindo uma linha de base zero. No OpenCode as cinco parcelas são separadas. No Claude, entrada, criação e leitura de cache são separadas; raciocínio isolado não exposto permanece indisponível, sem somá-lo novamente à saída.

## Interpretação do relatório

Os filtros de feature e de revisão delimitam os contadores de cobertura, as pendências e os avisos atribuíveis. O campo `semVinculoNoProjeto` informa separadamente o número de parcelas sem atribuição em todo o projeto. A assinatura de revisão combina o commit disponível e as assinaturas dos artefatos. Uma mudança em qualquer um deles abre uma revisão distinta.

A métrica `janela` mede tokens consumidos, sem adicionar outra parcela ao total. No executor, acompanha os tokens da tentativa contabilizados pelo orçamento. Para históricos compatíveis, a diferença entre os saldos anterior e posterior da mesma tentativa também serve de evidência. No JSONL do Codex, o leitor usa o total do evento ou o delta confiável do total cumulativo. A capacidade máxima da janela não representa consumo.

A CLI registra a conclusão da descoberta, o início e o resultado do preflight, as decisões de aprovação e a verificação do estado da task. Uma certificação aprovada exige execução real, saída zero, ausência de erro e confirmação da certificação. A leitura do arquivo da task registra o volume em bytes e a condição de leitura local. O Codex registra também as referências das skills e o volume das instruções de contexto enviados ao abrir o turno. Uma chamada MCP com falha não comprova recuperação de conteúdo.

## Cobertura e limites

Cada métrica possui `valor`, `origem` e `condicao` (`observada`, `estimada`, `indisponivel`). Custo ausente não é zero e não é calculado por preços. Não há estimativas automáticas. Duração, turnos, consumo de janela e espera só aparecem quando observáveis. Totais incompletos são parciais; o JSON permite inspecionar cada origem e todas as parcelas pendentes.

`registrar` aceita descoberta, consulta por arquivo/skill/MCP/web, validação, aprovação, preparação/envio/recuperação de contexto e certificação. Consulte `--help` e os exemplos das skills. `--volume` representa bytes quando expostos, não estimativa de tokens. Referências são assinadas; seções devem ser identificadores. Não forneça texto sensível nos campos de metadados. Leitura local não prova envio ao modelo. Certificação sem consumo próprio é registrada como incluída na tentativa, com parcela isolada indisponível. Consultas e certificação internas do harness sem detalhamento não ganham contadores inventados.

O `executar-tasks` registra os eventos automaticamente, com assinatura das skills empacotadas e revisão antes da chamada. O marcador `TELEMETRIA_GERIDA_PELA_CLI=1` impede duplicação pelas skills. Construção de contexto é uma tentativa de execução; reaproveitamento é uma ocorrência sem novo custo de construção. Cache de leitura do modelo continua sendo consumo observado. Tentativas interrompidas preservam o consumo disponível mesmo que as regras atuais do orçamento não o contabilizem. Simulações não entram nos totais reais. Falha de gravação da telemetria avisa e permite continuar a execução; o JSONL original pode ser importado depois.

Os arquivos ficam em `~/.specifica-br/logs/<nome>-<assinatura-do-projeto>/telemetria/<assinatura-da-copia>/eventos-v1.jsonl`. O projeto usa o diretório Git comum e a cópia usa a raiz real. Projetos homônimos e worktrees permanecem separados. Mudanças sem commit alteram a assinatura dos artefatos de entrada. Arquivos de `specs/prompts/`, inclusive por links simbólicos, são bloqueados.

O armazenamento mantém um índice em memória por instância. Ao abrir um processo, reconstrói o índice do JSONL. Nas operações seguintes, lê os dados acrescentados e detecta a substituição do arquivo após exclusões. Se o processo que detinha a trava local terminar abruptamente, a próxima operação recupera a trava após verificar a ausência do processo.

## Exclusão

```bash
specifica-br telemetria excluir --feature specs/features/pagamentos
specifica-br telemetria excluir --tentativa <id>
specifica-br telemetria excluir --fonte /caminho/sessao.jsonl
specifica-br telemetria excluir --todos
```

A exclusão exige seleção explícita. Quando várias fontes comprovam o mesmo consumo, excluir uma fonte preserva as demais referências e a parcela correspondente. Remove eventos e consumo atribuído sem ambiguidade daquela seleção; fontes ainda sem vínculo ou pendentes permanecem disponíveis para revisão. Não apaga sessões originais, registros antigos do executor, configurações ou artefatos do projeto. Os dois filtros juntos selecionam sua interseção. Para limpar fontes sem atribuição, use `--fonte`; `--todos` remove somente toda a telemetria da cópia atual, inclusive fontes pendentes, e não aceita outros filtros.

## Consistência CORE

Para cada operação de planejamento, leitura seletiva e registro das skills, use o objeto metricas retornado uma única vez, conforme as regras da tentativa. Exemplo de leitura local

```bash
specifica-br telemetria registrar <tentativa> consistencia-core --core '{"bytes":320,"secoes":2}'
```

O relatório JSON separa os eventos em consistenciaCore por tentativa. bytes e secoes medem trechos recuperados. reutilizadas e invalidadas são contagens por plano, sem deduplicação entre planos. detectadas e reapresentadas contam novos IDs e reaberturas. Esses dados não comprovam envio ao modelo e não alteram os totais de tokens ou o cache do provedor.
