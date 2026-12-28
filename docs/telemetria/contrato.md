# Telemetria local do ciclo SDD

Esta entrega segue o plano aprovado: tentativas das etapas PRD, TechSpec, geração de tasks e execução são a unidade de atribuição. O armazenamento é local, separado dos registros existentes do executor. Nenhuma regra de orçamento é alterada.

Eventos JSONL versão 1 contêm somente identificadores, assinaturas, horários, resultados enumerados e métricas. Cada métrica registra valor anulável, origem e condição observada, estimada ou indisponível. Entrada inédita, criação e leitura de cache, saída e raciocínio são parcelas separadas. Raciocínio incluso na saída é descontado antes da soma. Consumo de janela e custo sem fonte permanecem indisponíveis.

O identificador do projeto deriva do diretório Git comum; cada cópia de trabalho recebe identidade própria pelo caminho real. Fora de Git, usa-se o caminho real do projeto. Revisões combinam commit e assinaturas dos documentos da feature e regras do projeto, inclusive arquivos modificados sem commit. Caminhos em specs/prompts e seus destinos simbólicos são bloqueados.

Vínculos usam harness, sessão e posições inclusivas na fonte. Sobreposição, ambiguidade, fonte cumulativa sem limite confiável e ausência de sessão ficam visíveis como pendências. Nenhum consumo é dividido automaticamente. Importações repetidas são reconciliadas por fonte, sessão e registro. Encerramentos agregados nunca são somados novamente às tentativas.

Consultas registram tipo, assinatura da referência, seção e volume quando expostos. Leitura local não comprova envio ao modelo. Certificação sem contadores próprios aparece como incluída na tentativa, com parcela indisponível. Prompts, respostas, código, saídas brutas e credenciais não são copiados.

A implementação é validada com fontes sanitizadas dos três harnesses, reconciliação de históricos e ciclo das quatro etapas com interrupção e retomada, build, suíte e inspeção do pacote npm.


O teste de aceite usa 1.000 tokens de PRD, 500 e 1.200 de TechSpec com interrupção e retomada, 800 de geração de tasks, 300 de construção do contexto e 2.000 e 1.500 de execução. O total observado deve permanecer em 7.300 após reaproveitamento do contexto, reconciliação, reimportação e cópia dos arquivos. O consumo da janela é uma visão das mesmas parcelas. O filtro de revisão usa a assinatura conjunta do commit e dos artefatos.
