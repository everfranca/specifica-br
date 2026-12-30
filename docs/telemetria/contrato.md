# Telemetria local do ciclo SDD

Esta entrega segue o plano aprovado: tentativas das etapas PRD, TechSpec, planejamento, elaboração, certificação e execução são a unidade de atribuição. O armazenamento é local, separado dos registros existentes do executor. Nenhuma regra de orçamento é alterada.

Eventos JSONL versão 1 contêm somente identificadores, assinaturas, horários, resultados enumerados e métricas. Cada métrica registra valor anulável, origem e condição observada, estimada ou indisponível. Entrada inédita, criação e leitura de cache, saída e raciocínio são parcelas separadas. Raciocínio incluso na saída é descontado antes da soma. Consumo de janela e custo sem fonte permanecem indisponíveis.

O identificador do projeto deriva do diretório Git comum; cada cópia de trabalho recebe identidade própria pelo caminho real. Fora de Git, usa-se o caminho real do projeto. Revisões combinam commit e assinaturas dos documentos da feature e regras do projeto, inclusive arquivos modificados sem commit. Caminhos em specs/prompts e seus destinos simbólicos são bloqueados.

Vínculos usam harness, sessão e posições inclusivas na fonte. Sobreposição, ambiguidade, fonte cumulativa sem limite confiável e ausência de sessão ficam visíveis como pendências. Nenhum consumo é dividido automaticamente. Importações repetidas são reconciliadas por fonte, sessão e registro. Encerramentos agregados nunca são somados novamente às tentativas.

Consultas registram tipo, assinatura da referência, seção e volume quando expostos. Leitura local não comprova envio ao modelo. Certificação sem contadores próprios aparece como incluída na tentativa, com parcela indisponível. Prompts, respostas, código, saídas brutas e credenciais não são copiados.

A implementação é validada com fontes sanitizadas dos três harnesses, reconciliação de históricos e ciclo das seis etapas com interrupção e retomada, build, suíte e inspeção do pacote npm.


O teste de aceite usa 1.000 tokens de PRD, 500 e 1.200 de TechSpec com interrupção e retomada, 800 de geração de tasks, 300 de construção do contexto e 2.000 e 1.500 de execução. O total observado deve permanecer em 7.300 após reaproveitamento do contexto, reconciliação, reimportação e cópia dos arquivos. O consumo da janela é uma visão das mesmas parcelas. O filtro de revisão usa a assinatura conjunta do commit e dos artefatos.

## Três sessões de tasks

Cada sessão abre sua própria tentativa. Use `planejar-tasks` para a decomposição, `tasks` para a autoria e `certificar-tasks` para a revisão. O histórico anterior mantém os identificadores originais. A revisão dos artefatos inclui o plano, o índice, as tasks, os pareceres e o histórico de autoria da rodada. Os arquivos de cópias anteriores ficam fora dessa revisão.

O campo `ciclosTasks` no relatório JSON consolida as parcelas atribuídas às três etapas. Vincule uma revisão delegada à tentativa de certificação somente quando os limites forem conhecidos e o consumo ainda não estiver incluído no registro principal. O pico por sessão é o maior valor de janela disponível. A duração e o tempo até o primeiro pedido de aprovação usam os horários dos marcos locais. Contagens representam apenas marcos registrados.

Registre `certificacao-inicio` por rodada e `bloqueio-planejamento` ou `bloqueio-elaboracao` por impedimento. A taxa de aprovação na primeira certificação considera o primeiro resultado registrado de cada feature no recorte. Sem resultado, a taxa é indisponível. As estimativas de leitura do medidor de contexto em caracteres divididos por quatro não representam uso observado do provedor.

## Turnos nativos e interações com o modelo

O JSONL permanece na versão 1. Os eventos `attempt_end`, `end` e `pack_build` registram `num_turns` e `model_interactions`. A telemetria expõe `turnos` e `interacoesModelo` com valor, origem e condição. Uma contagem indisponível aparece como `n/d`. O campo numérico legado `num_turns` mantém zero quando o executor não recebe contagem. Registros antigos sem interações são lidos com valor nulo.

| Ferramenta | Turnos nativos | Interações com o modelo |
|---|---|---|
| Codex | IDs distintos iniciados na tentativa, conferidos em todas as páginas de `thread/turns/list` com `itemsView: "notLoaded"` após `turn/completed`. Se a consulta falhar ou estiver incompleta, o executor avisa e conserva os IDs observados. | IDs `response_id` distintos em `token_usage_record` da sessão e dos turnos da tentativa, lidos depois que o processo termina. |
| Claude Code | Inteiro não negativo em `num_turns`, inclusive em erros e interrupções com resposta válida. | IDs `message.id` distintos de mensagens do assistente com consumo positivo na sessão detalhada. |
| OpenCode | Eventos `step_finish` recebidos, inclusive antes de uma interrupção. | IDs distintos de passos finalizados com consumo positivo. A exportação usa partes `step-finish`. |

Uma interação mede uma resposta identificável. A ausência de identificadores não autoriza estimar chamadas por tokens ou pelo número de turnos. Uma sessão parcial permite observar apenas os registros disponíveis. Na comparação entre ferramentas, considere a definição própria de turno de cada uma.

Ao reimportar uma sessão detalhada, o relatório pode preencher a contagem ausente de uma tentativa única da mesma ferramenta e sessão. Para o Codex, o evento `attempt_end` guarda assinaturas dos IDs de turno em `turn_signatures`. O relatório usa essas assinaturas para filtrar as respostas. Em logs antigos, só enriquece uma sessão exclusiva cuja quantidade de turnos identificados corresponda à registrada. Os dados detalhados não são somados novamente ao consumo do executor. A coleta não altera tokens, custos, orçamento ou janela de contexto. O histórico não armazena conteúdo bruto da sessão.
