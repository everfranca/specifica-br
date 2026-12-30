# Consistência incremental dos documentos CORE

## Protocolo e aceite

A linha de base é o cruzamento de PRD e Tech Spec com quatro alvos em planejar-tasks. As leituras de descoberta e os gates de qualidade continuam obrigatórios. A nova verificação começa na descoberta do PRD, aprofunda a arquitetura na descoberta técnica, volta às decisões ao salvar cada artefato e completa a cobertura antes da revisão das tasks.

Execute na raiz do projeto `node <skill>/scripts/consistencia-core.mjs <operação> specs/features/<nome> <etapa>`. As etapas são prd, techspec, planejar-tasks, tasks, certificar-tasks e execucao. Apenas certificar-tasks registra PLANEJADA após a publicação. O argumento final opcional é JSON, também aceito pela entrada padrão com `-`. Use `inventariar` para obter o índice, `planejar` para descobrir o trabalho e a revisão, `ler` com uma lista de IDs, `registrar` para salvar um lote concluído, `resumir` para retomar e `validar` para conferir a cobertura. Uma saída inválida ou incompleta nunca atesta alinhamento. A IA responde pela interpretação e pela veracidade da declaração de cobertura.

Cada seção tem uma identidade derivada do caminho, da hierarquia e da ocorrência. O hash do conteúdo decide se houve alteração. A IA declara quais seções terminou de confrontar com o contexto disponível e agrupa as referências relacionadas em comparações. Uma seção inédita deve ser confrontada inclusive com seções já cobertas. Cada comparação registra as decisões e divergências envolvidas. Mudanças invalidam os grupos diretamente dependentes. Uma revisão do inventário e dos registros protege a gravação contra resultados obsoletos. O histórico Markdown contém eventos estruturados imutáveis por DIV, com evidências mínimas e assinatura da base documental. A alteração de uma evidência pede conferência semântica antes de reabrir uma decisão.

Versione divergencias-core.md. Acrescente somente a linha abaixo ao .gitignore da raiz, preservando as regras existentes.

```text
/specs/features/*/.cache/consistencia-core.json
```

## Medição

Use uma cópia isolada de cadastro-de-livros, mesma configuração e modelo. Compare o fluxo anterior, leitura integral nas três etapas, primeira leitura incremental, repetição, mudança localizada, nova decisão técnica e retomada em outra sessão. Registre consultas e contadores documentais por tentativa. Importe e vincule os intervalos observados pelo provedor conforme [contrato de telemetria](telemetria/contrato.md). Separe entrada, saída, raciocínio e cache de tokens. Só calcule a redução como 1 menos a razão entre entradas incremental e integral com intervalos atribuíveis e denominador positivo. A meta é pelo menos 50% com cache válido, sem perder conflitos conhecidos. Bytes locais e ensaios simulados não demonstram essa meta.

O caso de regressão confronta contratos em Domain e Application com a orientação em AGENTS.md. Implementações em Infrastructure têm outra responsabilidade. A correção imediata ou manual verificada elimina a pendência. A postergação conserva o CORE e a orientação até a aprovação individual na única task final. O descarte explícito sobrevive ao apagamento do cache.

## Ensaio isolado em cadastro-de-livros

No pacote instalado em diretório temporário, a cópia da arquitetura manteve a regra de contratos de casos de uso na Application. Uma subseção separada em §3.2 atribuiu os contratos de repositório à Application, em conflito com §1 e com AGENTS.md. O ensaio recuperou os quatro trechos e usou decisões simuladas. Verificou a correção imediata, a conservação do arquivo após postergação, a retomada na Tech Spec, a associação à task final e o reconhecimento de correção manual. A revisão independente e a aprovação reais de um lote de tasks ficaram fora da simulação.

Para isolar o volume de contexto, o ensaio voltou aos documentos originais e abriu um processo por operação. A contagem local usou o200k_base com gpt-tokenizer 4.1.2 em diretório temporário. A tabela mede apenas conteúdos selecionados para o cruzamento. A linha de base aproxima uma leitura dos quatro CORE durante a etapa de tasks. A referência integral repete essa leitura nas três etapas.

| Cenário | Tokens estimados no recorte | Bytes de documentos recuperados | Seções recuperadas pelo script |
| --- | ---: | ---: | ---: |
| Linha de base aproximada | 11.368 | 45.095 | Não se aplica |
| Integral em três etapas | 34.104 | 135.285 | Não se aplica |
| Incremental inicial em três etapas | 43.973 | 99.999 | 147 |
| Repetição com cache em três etapas | 498 | 0 | 0 |
| Retomada da Tech Spec em processo novo | 164 | 0 | 0 |
| Alteração localizada em §3.2 | 2.042 | 402 | 1 |
| Decisão técnica acrescentada ao final | 2.493 | 1.646 | 2 |

O ensaio incremental contou as saídas JSON de planejar e, quando havia pendências, a referência semântica, o índice restrito, as seções pendentes completas, as saídas de registro e validação. A primeira rodada incluiu PRD e Tech Spec. Simulou cobertura independente por seção para medir recuperação, sem reproduzir o raciocínio do modelo. A nova decisão também alterou a quebra de linha da seção anterior. Os valores podem variar com os identificadores de revisão. A contagem exclui instruções gerais das skills, chamadas de ferramentas, gates, conversas e respostas. O resultado mostra redução de contexto na repetição e custo inicial maior. A meta de economia de entrada real continua sem confirmação pelo provedor.
