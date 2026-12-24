# Revisão de consumo no fluxo SDD

Implementação dos itens P1 a P5, aprovada pelo usuário após o diagnóstico somente leitura.

## Escopo e isolamento

Nenhuma consulta, cópia, compilação ou teste usou a árvore `specs/` original. As buscas usaram caminhos explícitos em `src`, `tests` e `scripts`, com exclusões quando aplicáveis. Para verificar, foram materializadas cópias em `/tmp/specifica-sdd-baseline` e `/tmp/specifica-sdd-after`, copiando somente `src`, `tests`, `scripts`, os dois tsconfigs, package/package-lock, README, AGENTS e LICENSE. A cópia recursiva rejeitou diretórios chamados `specs` e links simbólicos antes de descer. Apenas `node_modules` foi compartilhado por link. Os testes criaram seus próprios documentos sintéticos em diretórios temporários. Os validadores não receberam caminhos para documentos originais.

A linha de base foi materializada antes da primeira alteração. Commit: `98459e8f26c38ced7ae0a4377b4011a3d3807133`. O estado rastreado estava limpo. Não houve consulta a serviços de modelos nem uso de logs privados nos benchmarks. O build foi executado na cópia isolada, preservando os arquivos gerados do workspace original.

## Alterações e contratos

| Item | Alteração | Contratos preservados |
| --- | --- | --- |
| P1 | Evento aditivo `attempt_end` para tasks e construção do contexto, com UUID, número da tentativa, ferramenta/modelo/esforço, componentes normalizados, raciocínio anulável, turnos, tempos, custo, erro, parcialidade, simulação e indicação de contabilização | Os eventos e acumulados anteriores continuam presentes. A instrumentação não acumula tokens novamente nem altera orçamento ou espera |
| P2 | Após gravação, resposta com caminhos, quantidade, cobertura CT/ENV/SEC e validação. Exportação textual integral permanece disponível sem filesystem ou mediante solicitação | Checkpoint, arquivos completos, aprovação e validador continuam obrigatórios. Não foi encontrado parser `FILE_PATH` no código da CLI |
| P3 | Aviso explícito de contexto já entregue em ClaudeCode, OpenCode e Codex; skill evita segunda leitura quando o conteúdo integral está disponível | Conteúdo ausente, incompleto ou divergente exige fontes. Nenhuma invariante ou validação é dispensada |
| P4 | Leitura por seções completas, reutilização do já lido e recuperação integral sem limite artificial de linhas | Cobertura de todas as categorias CORE, descoberta independente, rastreabilidade e carregamento integral das skills obrigatórias mantidos |
| P5 | Fingerprint das fontes, existência, regras AGENTS/CLAUDE, prompt/template e conteúdo derivado; arquivo auxiliar `contexto-execucao.md.fingerprint.json` | Mudanças reais invalidam; mero toque não invalida contextos já registrados. Fonte alterada durante construção impede injeção. Falha não é repetida sem mudança das fontes |

Os novos módulos usam imports relativos ao pacote compilado e APIs do Node já disponível. Nenhuma dependência, flag, comando, teto de orçamento ou capacidade de adaptador foi removida. Os templates e validadores de artefatos permaneceram inalterados.

### Como agregar os eventos novos

`attempt_end` é uma visão detalhada das mesmas tentativas que alimentam a contabilidade existente, não consumo adicional. Para uma execução com essa instrumentação, somar exclusivamente seus componentes; não somar também `end`, `pack_build`, `pack_build_failed` ou `run_end`. O total legado continua sendo obtido por `run_end`.

Separar `dry_run`, `contabilidade_parcial` e `consumo_contabilizado=false`. Raciocínio `null` continua não reportado. Identificar tentativas pelo UUID; o número pode reiniciar em uma nova construção. Usar `run_end.tempo_em_espera_segundos` para espera; `wall_seconds` da tentativa não inclui essa espera posterior. Tempo de processo também inclui ferramentas e overhead, portanto não equivale a tempo puro de inferência. Contadores seguem a normalização específica de cada adaptador e não representam custo monetário intercambiável entre provedores.

## Comparação estimada de volume

Unidade única: T4 = caracteres Unicode / 4. Não é tokenização de um modelo nem consumo faturado. Os dados estruturados estão em [sdd-medicoes.json](sdd-medicoes.json); o programa reprodutível é [medir-contexto-sdd.mjs](../scripts/medir-contexto-sdd.mjs).

Cenário fixo: dez tasks de 6.000 caracteres; contexto de 8.000 caracteres; uma carga de cada recurso Markdown por invocação; gravação integral das tasks uma vez; leitura de cada task por tentativa; resposta/índice fixos de 500 caracteres; aviso de injeção incluído. A hipótese de redução supõe que antes havia segunda emissão das tasks e uma releitura evitável do contexto por tentativa, e que o agente obedece às novas instruções. Retomada tem onze tentativas para as mesmas dez tasks. Sem contexto tem dez tentativas sem injeção nem releitura do destilado.

Não entram nesta estimativa fontes variáveis da feature, código, testes, mensagens de sistema, saídas de ferramentas, histórico incremental nem custo real de construir o contexto. Assim, o total abaixo é apenas o subtotal modelado das quatro etapas; não comprova economia global do ciclo.

| Etapa no cenário normal | Antes T4 | Depois T4 | Diferença T4 | Diferença % |
| --- | ---: | ---: | ---: | ---: |
| PRD | 4.488,50 | 4.488,50 | 0 | 0% |
| Tech Spec | 10.172,00 | 10.210,50 | +38,50 | +0,38% |
| Tasks | 39.259,50 | 24.415,00 | -14.844,50 | -37,81% |
| Execução | 89.182,50 | 70.762,50 | -18.420,00 | -20,65% |
| Subtotal modelado | 143.102,50 | 109.876,50 | -33.226,00 | -23,22% |

| Cenário | Antes T4 | Depois T4 | Diferença T4 | Diferença % |
| --- | ---: | ---: | ---: | ---: |
| Normal | 143.102,50 | 109.876,50 | -33.226,00 | -23,22% |
| Sem contexto | 103.102,50 | 89.216,50 | -13.886,00 | -13,47% |
| Contexto desatualizado, após recuperação | 143.102,50 | 109.876,50 | -33.226,00 | -23,22% |
| Retomada | 152.020,75 | 116.952,75 | -35.068,00 | -23,07% |

PRD, Tech Spec e tasks têm os mesmos valores por etapa nos quatro cenários. Na execução sem contexto, o volume cresce de 49.182,50 para 50.102,50 T4: +920,00, ou +1,87%. Na retomada, cai de 98.100,75 para 77.838,75 T4: -20.262,00, ou -20,65%. Os valores por etapa de cada cenário constam no JSON. Para base zero, o percentual deve ser tratado como indefinido.

Os recursos estáticos, isoladamente, cresceram: o procedimento de execução foi de 3.418,25 para 3.510,25 T4. O ganho depende de evitar leituras e saídas redundantes; encurtamento dos prompts não foi demonstrado.

## Construção do contexto: experimento local

Ferramenta `simulador-local`, modelo `fixture-v1`, esforço `low`, dez tasks, mesmo relógio lógico, mesmos arquivos sintéticos, sem cache real de provedor. Cada chamada devolve os mesmos contadores fictícios: entrada 100, saída 20, leitura de cache 30, criação 0 e raciocínio não reportado. Esses valores servem apenas para conferir contabilização, não são tokens medidos de um modelo.

| Cenário | Chamadas antes | Chamadas depois | Diferença | Diferença % |
| --- | ---: | ---: | ---: | ---: |
| Normal | 1 | 1 | 0 | 0% |
| Contexto inicialmente ausente | 1 | 1 | 0 | 0% |
| Somente mtime alterado | 2 | 1 | -1 | -50% |
| Fonte realmente alterada | 2 | 2 | 0 | 0% |
| Novo serviço na retomada | 1 | 1 | 0 | 0% |

No cenário de toque, a contabilidade fictícia cai de 300 para 150 unidades: -150 (-50%). É a consequência de uma chamada a menos no simulador. As demais comparações ficam iguais. Não somar estes números aos T4 da tabela anterior: são unidades distintas. A construção é contabilizada uma vez por chamada.

Reprodução após compilar as duas cópias isoladas:

```bash
node scripts/medir-contexto-sdd.mjs /tmp/specifica-sdd-baseline
node scripts/medir-contexto-sdd.mjs /tmp/specifica-sdd-after
```

## Verificações

A configuração de cor foi fixada igualmente nas duas cópias: `env -u NO_COLOR FORCE_COLOR=3`. Sem isso, a primeira linha de base teve 935/936 testes aprovados, por um teste preexistente de cor de cartão. O código do menu não foi alterado; com ambiente explícito, a linha de base teve 936/936 aprovados.

Os testes de regressão cobrem soma única das tentativas, retomada, componentes do contexto, IDs de tentativa, toque sem alteração, alteração com mtime preservado, regras de agentes, fonte removida, contexto adulterado, manifesto corrompido, versão do gerador, alteração durante geração e supressão de reconstruções repetidas após falha.

O teste de rastreabilidade materializa PRD, Tech Spec, índice e tasks sintéticos em diretório temporário e executa os três validadores. Todos os RF/RNF declarados na amostra têm vínculo explícito com contrato/decisão, task e verificação. Isso comprova cobertura dos IDs da amostra, não qualidade semântica de artefatos produzidos por um modelo. Os testes existentes também continuam exercitando rejeição de artefatos inválidos e certificação da execução.

| Verificação | Resultado | Evidência local |
| --- | --- | --- |
| Linha de base, `env -u NO_COLOR FORCE_COLOR=3 npm test` | 936/936; exit 0 | `/tmp/specifica-sdd-baseline-test-color.log` |
| Build, `npm run build` | exit 0; também refeito pela suíte final | `/tmp/specifica-sdd-after-build-explicit.log` e `/tmp/specifica-sdd-after-test-final.log` |
| Compilação dos testes, `npm run build:tests` | exit 0 | `/tmp/specifica-sdd-after-build.log` |
| Seis arquivos de testes direcionados | 315/315; exit 0 | `/tmp/specifica-sdd-focused.log` |
| Suíte final, `env -u NO_COLOR FORCE_COLOR=3 npm test` | 943/943; exit 0 | `/tmp/specifica-sdd-after-test-final.log` |
| Três validadores sobre amostra integrada e casos positivos/negativos existentes | aprovados nos testes de skills; inválidos continuam rejeitados | `tests/skills-boilerplate.test.ts` e log da suíte final |
| Medição local antes/depois | exit 0 nos dois snapshots | `docs/sdd-medicoes.json` |
| `git diff --check -- . ':!specs' ':!specs/**'` | exit 0 | executado no workspace, com exclusão explícita |
| Correspondência do snapshot testado | 180 fontes/recursos idênticos; zero divergências | comparação por conteúdo em `src`, `tests` e `scripts`, excluindo JavaScript derivado que possui fonte TypeScript |

Os seis arquivos direcionados são `context-pack-service`, `task-runner`, `skills-boilerplate`, `opencode-adapter`, `claude-code-adapter` e `codex-executor`, sob `tests/`, compilados para `.test.js`. A suíte final inclui todos os 936 testes da linha de base e sete testes adicionais, sem falhas. As expectativas literais de prompts foram atualizadas apenas para o aviso de injeção e a versão da skill; as verificações de argumentos e conteúdo permanecem.

Os comandos de build e teste acima foram executados na cópia posterior isolada, exceto a linha de base na cópia anterior. Nenhuma validação foi executada sobre os artefatos originais excluídos.

## Limitações e riscos pendentes

- Não houve A/B com modelos reais. Consumo, cache, turnos e custo do ciclo completo permanecem não verificados. Não se declara economia global.
- Contextos legados sem fingerprint mantêm a compatibilidade pela comparação inicial de mtime, agora incluindo AGENTS/CLAUDE. Após aceitação, recebem fingerprint. Uma alteração anterior à migração com mtime preservado não pode ser detectada retroativamente. Contextos gerados pela versão nova têm fingerprint desde a geração.
- A validação semântica dos artefatos reais da feature e o efeito das novas instruções sobre comportamento de modelos não foram verificados, porque a tarefa restringe a revisão a recursos locais e exclui os documentos originais.
- O arquivo auxiliar acrescenta escrita local. Falha de leitura/gravação impede confiar no fingerprint e segue o mecanismo de reconstrução/fallback, sem remover as verificações de execução.
- Tokens de processos interrompidos sem relato do provedor continuam desconhecidos. O novo evento conserva essa distinção em vez de interpretar zeros como consumo inexistente.
- O teste de cor depende do ambiente. A comparação usou a mesma configuração explícita nos dois lados.
