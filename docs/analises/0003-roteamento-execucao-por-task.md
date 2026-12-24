# Análise 0003 — Viabilidade do roteamento de execução por task (tool, modelo, esforço e seleção)

| Metadado | Valor |
|:---|:---|
| **Data da análise** | 22/12/2026 |
| **Caso** | Avaliação de viabilidade pré-feature: roteamento declarado por feature, grupo e task num arquivo no diretório da feature |
| **Base** | specifica-br v2.0.0, comando `executar-tasks` (`src/commands/executar-tasks.ts`) |
| **Requisito confirmado** | Tool diferente por task dentro de um mesmo lote é requisito do produto; esta análise avalia como viabilizar |
| **Premissa fixa** | Roteamento inválido aborta a execução antes de qualquer gasto de tokens, no padrão do preflight atual |
| **Escopo** | Somente este documento; nenhum arquivo de código ou de spec foi alterado |
| **Continuação de** | [0001](./0001-consumo-de-tokens-loop-tasks.md), [0002](./0002-turnos-em-tasks-de-teste.md) |

---

## 1. Resumo executivo

O pedido é permitir que o usuário declare, num arquivo no diretório da feature, qual
tool, modelo, esforço e seleção de tarefas aplicar por feature, por grupo de tasks e
por task, preservando a ordem natural de execução.

O código sustenta o pedido em dois níveis distintos:

- **Modelo e esforço por task e por grupo são uma abertura real.** O loop de tasks lê
  `model` e `effort` no momento de cada task (`src/utils/task-runner.ts`, eventos
  `start`/`taskStart`/`end` e a entrada `BuildTaskArgsInput`, montada por task). O
  impacto é localizado: 4 arquivos alterados, 9 pontos de mudança.
- **Tool por task é o ponto de maior impacto.** O orquestrador
  `src/commands/executar-tasks.ts` constrói, uma vez por lote, seis amarrações
  batch-level que assumem uma ferramenta única: adapter, ajuste por capacidades,
  preflight, evento `run_start`, cabeçalho e arquivo de apoio do OpenCode. Viabilizar
  tool por task exige reordenar o fluxo (a descoberta de tasks passa a preceder a
  resolução da ferramenta) e repontuar cada amarração para "uma por ferramenta
  distinta do plano": 10 arquivos alterados, cerca de 24 pontos de mudança.

As decisões de desenho comparadas nesta análise:

| Decisão | Recomendação (única e nominal) | Seção |
|:---|:---|:---|
| Formato do arquivo | **JSONC**, lido com o parser `parseJsonc` existente, arquivo `roteamento-tasks.json` no diretório da feature | §6 |
| Forma de declarar grupos | **Grupos declarados no arquivo**, com seleção numérica; ordem de execução continua sendo a numérica crescente das tasks | §7 |
| Precedência CLI x arquivo | **Flag CLI explícita vence o arquivo**, campo a campo; dentro do arquivo, task > grupo > padrao, campo a campo | §8 |
| Comportamento de erro | **Aborto nominal na validação do plano, antes do run_start e do preflight**; erros de ambiente seguem no preflight | §9 |

**Veredito geral: viável em fases.** Fase 1 entrega arquivo de roteamento com model,
effort e seleção (risco baixo, 3 arquivos novos e 4 alterados); fase 2 entrega tool
por task no mesmo lote (6 amarrações repontuadas, 10 arquivos alterados). O detalhe
por eixo está na §10 e o fechamento na §12.

---

## 2. Perguntas centrais e vereditos

| # | Pergunta | Veredito | Fundamento principal |
|:--|:---|:---|:---|
| 1 | É viável trocar tool entre tasks de um mesmo lote? | **Viável com condições** | As seis amarrações batch-level (`src/commands/executar-tasks.ts` passos 5 a 8, `src/utils/preflight-service.ts`) precisam passar de "uma por lote" para "uma por ferramenta distinta do plano"; codex permanece modo de lote exclusivo; ferramentas sem contrato validado continuam recusadas nominalmente (`src/utils/tool-adapters/tool-registry.ts`) |
| 2 | É viável sobrescrever model e effort por task e por grupo? | **Viável** | O loop já lê `model`/`effort` por task no momento da execução (`src/utils/task-runner.ts`); a mudança é a construção de opções efetivas por task; os eventos `start`/`end` do registro JSONL já gravam esses campos por task (`src/types/executar-tasks.ts`) |
| 3 | O que muda no pipeline quando tasks consecutivas usam ferramentas distintas? | Mapeamento nominal na §3 | Adapter e capacidades por ferramenta distinta; preflight verifica cada executável; `run_start` e cabeçalho passam a representar o plano; arquivo de apoio do OpenCode passa a existir quando o plano o contém |

---

## 3. Impacto arquitetural: os seis pontos de amarração batch-level

Esta seção confirma no código cada ponto citado no contexto da análise e descreve o
que muda quando tasks consecutivas usam ferramentas distintas. A numeração de passos
é a do próprio código-fonte (`src/commands/executar-tasks.ts`).

### 3.1 Adapter da ferramenta

**Onde está hoje.** Passo 5 resolve a ferramenta uma única vez via
`ToolResolver.resolve` (linhas 153-165) e o passo 6 monta um único adapter via
`montarAdapter` (linhas 167-193), função de `src/utils/executar-tasks-wiring.ts`
(linhas 40-55). O adapter é injetado no `TaskRunner` (linhas 391-412) e consumido
por `buildTaskArgs`/`runTask` em toda task do lote. O `getAdapter` de
`src/utils/tool-adapters/tool-registry.ts` (linhas 198-232) recusa ferramenta sem
contrato validado com mensagem nominal, antes do início do lote e sem consumir
tokens (RF-019).

**O que muda com ferramentas distintas.** O plano resolve para um conjunto de K
ferramentas distintas; o comando passa a montar K adapters (memoizados por slug).
A preparação única por lote (CT-055, `TaskRunner.run` chama
`adapter.preparar?.()` uma vez antes da primeira task, `src/utils/task-runner.ts`
linhas 449-457) passa a ser uma chamada por adapter distinto: o OpenCode carrega o
corpo de execução em `preparar()` (`src/utils/tool-adapters/opencode-adapter.ts`
linhas 160-162); o ClaudeCode é no-op. O memo de módulo de `getAdapter`
(`tool-registry.ts` linhas 121-231) não pode ser usado entre ferramentas quando há
dependências — a função já documenta que "chamada **com** dependências constrói um
adapter novo".

### 3.2 Ajuste por capacidades

**Onde está hoje.** `ajustarPorCapacidades` (`src/utils/task-runner.ts` linhas
123-204) roda uma vez por lote (passo 6, linhas 181-189 do comando) e produz as
opções efetivas e os avisos nominais a partir das capacidades do adapter único. As
capacidades diferem concretamente entre as duas ferramentas validadas
(`tool-registry.ts` linhas 19-51): o OpenCode não tem `modeloDeFallback`,
`otimizacaoDeCacheDePrompt`, `liberacaoDeDiretoriosDeLeitura` nem
`relatoDeNegacoesDePermissao`; só o OpenCode tem
`formaDeInjecaoSelecionavel`.

**O que muda com ferramentas distintas.** O ajuste passa a rodar uma vez por
ferramenta distinta do plano, com efeitos concretos:

- `--window-budget-tokens` e `--max-budget-usd` são zerados para a ferramenta que
  não reporta tokens (`task-runner.ts` linhas 131-146) — num lote misto, a trava
  precisa ser avaliada com a capacidade da ferramenta da task seguinte, e a
  contabilidade acumulada vira parcial quando uma delas não relata;
- `contextInjection` é forçado a `prompt` para o ClaudeCode (linhas 185-192) — a
  forma efetiva de entrega do destilado muda com a ferramenta da task corrente;
- os avisos nominais precisam ser emitidos por ferramenta (hoje são acumulados uma
  vez em `avisosCapacidade` e impressos no passo 8, linhas 340-342 do comando).

### 3.3 Preflight

**Onde está hoje.** Passo 10 (linhas 446-511) com `PreflightService`
(`src/utils/preflight-service.ts`): o grupo A verifica o executável no PATH e a
versão contra o piso (linhas 160-200, `abaixoDoPiso` linhas 649-656); o grupo C
verifica permissões e as configurações por slug (`CONFIGS_POR_SLUG`, linhas 51-57);
os itens exclusivos do OpenCode — incluindo a verificação do arquivo de apoio pelo
PID do processo — só rodam quando `ferramenta === 'opencode'` (linhas 252-255 e
264-320). O `PreflightContexto` carrega uma única `ferramenta`
(`src/types/executar-tasks.ts` linhas 151-162). O serviço invoca a CLI da
ferramenta no máximo duas vezes por execução, `--version` e `mcp list` (linhas
75-77 do próprio serviço).

**O que muda com ferramentas distintas.** O grupo A passa a verificar cada
executável distinto do plano (presença, versão, piso) — o teto de invocações de CLI
sobe de 2 para 2 x K, todas sem gasto de tokens; o grupo C passa a avaliar
permissões e configurações por ferramenta; `itensDoOpenCode` passa a rodar quando
`opencode` está no plano, mesmo que a primeira task não seja dele. O preflight
permanece a porta que garante "abortado antes de gastar tokens" (a mensagem nominal
do grupo A é literalmente essa, linha 163).

### 3.4 Evento `run_start`

**Onde está hoje.** Passo 8 grava o `run_start` uma vez por lote (linhas 272-308),
com `tool`, `cli_version`, `model`, `effort`, `task_selection` e os demais campos de
`RunEventRunStart` (`src/types/executar-tasks.ts` linhas 191-223).

**O que muda com ferramentas distintas.** `tool`, `model` e `effort` deixam de ter
um valor único. O contrato é preservado sem remoção ou renomeação (RNF-005 do
techspec: "Nenhum campo existente foi removido ou renomeado"): os campos existentes
passam a carregar os valores do nível `padrao` do roteamento (ou das flags CLI, pela
precedência da §8) e um campo opcional novo grava o plano resolvido, no mesmo
espírito da adição de `modo_de_execucao` (CT-054). Os eventos por task `start` e
`end` **já gravam `tool`, `model` e `effort` por task** (`src/utils/task-runner.ts`
linhas 665-675 e 793-832; `RunEventStart` e `RunEventEnd` em
`src/types/executar-tasks.ts` linhas 321-363): o registro JSONL já é capaz de
expressar o roteamento sem mudança de schema por task.

### 3.5 Cabeçalho

**Onde está hoje.** Passo 8 chama `layout.header(DadosDeAbertura)` (linhas 310-338).
`DadosDeAbertura` (`src/types/executar-tasks.ts` linhas 547-590) é um conjunto
fechado por contrato: "a lista é fechada — as tres formas exibem **todos** estes
campos e nenhum campo fora deles". As três formas estão em `src/utils/cabecalho/`
(`compacto.ts`, `painel.ts`, `regua.ts`), mais o preview em
`src/utils/layout-preview.ts`, e exibem `ferramenta`, `executavel`, `versao`,
`model` e `effort` únicos.

**O que muda com ferramentas distintas.** Esses cinco campos não têm valor único.
A proposta é mantê-los com os valores do nível `padrao` (o mesmo princípio do
`run_start`) e acrescentar um dado novo de resumo do plano (por exemplo, `2
ferramentas, 2 grupos, 7 tasks`), exibido pelas três formas. Como o conjunto é
fechado, a mudança de contrato toca as três formas de cabeçalho e o preview — 4
arquivos, 1 ponto cada.

### 3.6 Arquivo de apoio do OpenCode

**Onde está hoje.** Passo 8 grava o arquivo de apoio antes do preflight (linhas
249-260), via `prepararArquivoDeApoio` (`src/utils/executar-tasks-wiring.ts` linhas
81-120), quando a ferramenta do lote é o OpenCode. O arquivo vive em
`~/.specifica-br/opencode/executor-<RUN_ID>-<PID>.json`
(`src/utils/opencode-executor-config.ts` linhas 197-205), a instância única do
serviço é compartilhada entre comando e adapter para exportar `OPENCODE_CONFIG`
(ENV-002, comentário nas linhas 170-172 do comando e linhas 28-34 do wiring), o
preflight o verifica (grupo C, `localizarArquivoDeApoio` pelo PID) e o runner o
remove no encerramento (`src/utils/task-runner.ts` linhas 950-954).

**O que muda com ferramentas distintas.** O arquivo é por processo/lote, não por
task: gravado uma vez quando o plano contém `opencode` — mesmo que as tasks dele
venham depois de tasks de outra ferramenta — ele permanece válido e dormente durante
as tasks de outras ferramentas, porque `OPENCODE_CONFIG` só é exportado pelo
`buildEnv` do adapter do OpenCode nas invocações dele. O que muda de fato: (a) a
gravação e a verificação do preflight deixam de estar condicionadas a
"ferramenta do lote === opencode" e passam a "opencode presente no plano"; (b) a
entrega do destilado por forma (`entregarDestilado`, `task-runner.ts` linhas
386-437) usa a capacidade do adapter corrente — na forma `instructions` o arquivo de
apoio é regravado, na forma `prompt` o conteúdo é lido e concatenado; a troca de
ferramenta no meio do lote precisa invalidar a entrega anterior quando a forma
efetiva muda; (c) a remoção no encerramento e a limpeza de restos de lotes mortos
(`limparRestos`, linhas 266-292 do serviço) permanecem inalteradas.

### 3.7 O que não muda

- **Descoberta, ordenação e seleção** (`src/utils/task-discovery.ts`): leitura de
  `task-*.md` no primeiro nível, ordenação numérica estável (linhas 186-191),
  seleção como filtro, nunca ordenação (RF-003, linhas 140-150).
- **Guarda de tasks não certificadas** (RF-018): usa `task.arquivo` como chave
  (`executar-tasks.ts` linhas 637-693) — inalterada pelo roteamento.
- **Contexto de Execução**: continua construído uma vez, antes do loop, com o
  adapter e os valores do lote — "RF-012: `model` e `effort` sao os do lote"
  (`src/utils/context-pack-service.ts` linhas 62-68 e 305-306). O roteamento de
  model/effort por task não alcança a construção do destilado, que permanece com os
  valores resolvidos no nível mais largo (padrao/CLI).
- **Contabilidade e resumo**: o `AccountingService` acumula por task de forma
  agnóstica à ferramenta; o resumo final não citava ferramenta por task e continua
  sem citar.

---

## 4. Eixo 1 — Override de model e effort por task e por grupo

**Leitura por task já existente.** O loop constrói, a cada task, a entrada
`BuildTaskArgsInput` (task-runner.ts linhas 697-703), cujo campo `opcoes` carrega o
modelo e o esforço (`src/types/tool-adapter.ts` linhas 73-79). O adapter do OpenCode
compõe `--model <model>#<effort>` no momento da montagem dos argumentos
(`opencode-adapter.ts`, `modeloComSufixo` linhas 88-89 e uso nas linhas 218-219), e
o mecanismo de reexecução única sem variante usa `entrada.opcoes.effort` e o arquivo
da task corrente (linhas 597-631) — ou seja, o contrato por task já está preparado
para receber valores distintos por task. Os eventos `start`, o `taskStart` do layout
e o evento `end` leem `opcoes.model`/`opcoes.effort` no momento de cada task
(task-runner.ts linhas 665-684 e 793-801).

**A mudança necessária.** Construir, para cada task, um objeto de opções efetivas
(cópia rasa das opções do lote com os overrides resolvidos do plano) e usá-lo
nesses 4 pontos de leitura. O restante do pipeline não consome `model`/`effort` por
task: o `ContextPackService` usa os do lote (RF-012) e `fallbackModel` permanece do
lote (é capacidade do ClaudeCode, desligada por ferramenta no ajuste de
capacidades).

**Composição do par model/effort.** No OpenCode o esforço viaja como sufixo do
modelo; a resolução campo a campo (model de uma fonte, effort de outra) compõe um
sufixo legítimo, e o resultado final é visível no dry-run e nos eventos por task. A
composição parcial entre fontes é intencional e auditável, não um estado ambíguo.

**Veredito do eixo: viável.** 4 arquivos alterados, 9 pontos de mudança (detalhe na
§10.2).

---

## 5. Eixo 2 — Tool por task num mesmo lote

É o requisito confirmado do produto. A viabilização tem quatro condições nominais:

1. **Reordenação do fluxo.** A descoberta de tasks (hoje passo 7, linhas 195-231 do
   comando) precisa subir para antes da resolução da ferramenta (passo 5), porque o
   conjunto de ferramentas passa a depender do plano. A descoberta não depende de
   ferramenta — `TaskDiscoveryService.discover` apenas lê o diretório
   (`task-discovery.ts` linhas 28-56) — e `ToolResolver.resolve` passa a resolver
   cada ferramenta distinta do plano, gravando no projeto a do nível `padrao`
   (`setProjectTool`, `src/utils/tool-resolver.ts` linhas 67-79).
2. **As seis amarrações da §3 passam a "uma por ferramenta distinta".** Nenhuma
   exige reescrita de contrato: adapter e capacidades já são construções por
   ferramenta (`montarAdapter` é função pura por ferramenta); o preflight já é
   parametrizado por `ferramenta` no `PreflightContexto`; o registro por task já
   grava `tool`; o cabeçalho e o `run_start` preservam os campos existentes com o
   valor padrão e ganham um resumo do plano.
3. **Codex não participa de lote misto.** O Codex opera em modo especial de lote:
   `modoDeExecucao: 'app-server'` (`src/utils/tool-adapters/codex-adapter.ts` linha
   132), com preflight próprio que executa um diálogo de verificação (linhas
   218-232), guard de certificação específico por caminho de task
   (`executar-tasks.ts` linhas 202-219) e recusa de `--allow`/`--permission-mode`
   (`src/utils/executar-tasks-validation.ts` linhas 246-248). Um lote cujo
   roteamento declare `codex` como tool de grupo ou de task, ou uma invocação
   `--tool codex` com arquivo que roteia tool por task, é recusado nominalmente:
   codex vale apenas como ferramenta do lote inteiro, como hoje.
4. **Apenas ferramentas com contrato validado.** `cursor`, `gemini-cli` e `kiro`
   são reconhecidas e recusadas nominalmente até validação (`tool-registry.ts`
   linhas 84-104 e 198-208). O roteamento herda a recusa: tool declarada no arquivo
   sem contrato validado aborta na validação do plano com a mensagem nominal de
   RF-019, no mesmo padrão atual de "antes do início do lote e sem consumir tokens".

**Custos colaterais concretos:**

- preflight invoca a CLI até 2 x K vezes (versão e `mcp list`), contra 2 hoje —
  custo de tempo, zero tokens;
- a trava de custo por task consulta a capacidade do adapter corrente
  (`travaDeCusto`, task-runner.ts linhas 553-576) — com lote misto, ela passa a ser
  avaliada com a ferramenta da task seguinte, preservando o comportamento por task;
- lote misto com ferramenta que não reporta tokens produz contabilidade parcial
  (campo `contabilidade_parcial` já existente no evento `end`).

**Veredito do eixo: viável com condições** (as quatro acima). 10 arquivos
alterados, cerca de 24 pontos de mudança (detalhe na §10.3).

---

## 6. Eixo 3 — Formato do arquivo: JSON x YAML

| Critério | JSONC (com `parseJsonc` existente) | YAML (dependência nova) |
|:---|:---|:---|
| **Custo de dependência** | Zero: o parser já existe (`src/utils/jsonc.ts`, com testes em `tests/jsonc.test.ts`). O pacote npm distribuído não ganha peso nem superfície de auditoria. `package.json` declara 6 dependências de runtime, nenhuma de parse YAML. | Exige adicionar `yaml` ou `js-yaml` ao pacote publicado: mais um ponto de atualização de segurança, mais peso de instalação, sem ganho proporcional para um arquivo de 20 a 40 linhas. |
| **Ergonomia de edição manual** | Suficiente para o tamanho do roteamento: os três níveis (padrao, grupos, tasks) têm poucas chaves. Perde para YAML em documentos longos, que não é o caso. | Melhor para documentos longos e aninhados; o roteamento não é longo. |
| **Comentários** | Suportados: o parser JSONC remove comentários de linha e de bloco preservando strings e aceita vírgula final (CT-036, `jsonc.ts`). O arquivo pode ser documentado inline. | Suportados nativamente. Empate prática. |
| **Validação estrita** | O valor parseado chega como `unknown` e é estreitado por verificação de campo com whitelist — o mesmo padrão que o preflight aplica às configurações das ferramentas (grupo C, `preflight-service.ts` linhas 231-255). Tipos não têm coerção implícita. | O YAML tem coerções e recursos que atrapalham validação estrita (âncoras, tags; no YAML 1.1, `effort: no` vira booleano). Validar estritamente exige mais código defensivo que JSON. |

**Recomendação única: JSONC.** O arquivo chama-se `roteamento-tasks.json`, vive no
diretório da feature (ao lado de `prd.md`, `techspec.md` e `tasks.md`, no modelo SDD
de feature autocontida) e é lido com `parseJsonc` — o usuário ganha comentários e
vírgula final sem custo algum de dependência. YAML foi rejeitado porque o único
argumento a favor (ergonomia em documentos longos) não se aplica ao tamanho real do
roteamento, e o custo (dependência no pacote npm distribuído + coerções na
validação estrita) é permanente.

---

## 7. Eixo 4 — Grupos: declarados no arquivo x diretórios por grupo

**Grupos declarados no arquivo.** Cada grupo é um envelope de configuração com uma
seleção numérica de tasks (a mesma gramática de `--tasks`: `1-4`, `1-3,7`). A
seleção é validada e expandida por `TaskDiscoveryService.expandSelection`
(`task-discovery.ts` linhas 67-125), que já produz as mensagens nominais de erro
(`selecao invalida`, `intervalo invertido`, `trecho invalido`,
`task N nao existe nesta feature (disponiveis: X-Y)`). A ordem de execução segue
sendo a numérica crescente da descoberta (`ordenarEstavel`, linhas 186-191): grupo é
filtro de configuração, nunca de ordem — o mesmo princípio de "a seleção é filtro,
nunca ordenação" (RF-003) que o comando já aplica.

**Estrutura de diretórios por grupo.** Exigiria mover as tasks para
subdiretórios (por exemplo `backend/task-1.md`). O custo é alto e concreto:

- `discover` lê apenas o primeiro nível com `entrada.isFile()` e
  `TASK_FILE_PATTERN` (`task-discovery.ts` linhas 28-56) — a recursão quebra o
  contrato de descoberta;
- a ordenação "numérica crescente" deixa de existir entre grupos: seria preciso
  inventar uma regra de ordem inter-grupo (ordem alfabética? ordem de declaração?),
  e o requisito fixa a ordem numérica como regra de execução;
- chaves por arquivo quebrariam: a guarda de tasks não certificadas (RF-018) usa
  `task.arquivo`, a certificação do codex usa `task.caminho`, o skip de DONE usa o
  arquivo descoberto;
- `run_start` gravaria `tasks_selecionadas` com caminhos diferentes, mudando o
  formato do registro existente.

O benefício em relação ao arquivo é nenhum: o grupo do diretório não acrescenta
informação que a seleção numérica não carregue, e tira a possibilidade de um grupo
com tasks não contíguas (por exemplo `1-2,7`).

**Recomendação única: grupos declarados no arquivo, com seleção numérica.** A
ordem numérica crescente das tasks permanece a única regra de execução; grupos
sobrepostos (uma task em dois grupos) são recusados na validação, e o nível task
vence o grupo para os campos que declarar (§8).

---

## 8. Eixo 5 — Precedência CLI x arquivo, campo a campo

**Regra geral recomendada: a flag CLI explícita vence o arquivo; o arquivo vence o
default e a configuração registrada. Dentro do arquivo, task > grupo > padrao,
campo a campo (composição por campo, não por bloco: uma task que declara só
`effort` herda `tool` e `model` do grupo ou do padrao).**

| Campo | 1. Flag CLI explícita | 2. Arquivo | 3. Default atual |
|:---|:---|:---|:---|
| **tool** | `--tool` (se informada) | task.tool > grupo.tool > padrao.tool | ferramenta registrada do projeto / escolha interativa (RF-003.2 atual, `tool-resolver.ts`) |
| **model** | `--model` (se informada) | task.model > grupo.model > padrao.model | erro nominal (RF-011) quando nem flag nem arquivo cobrem |
| **effort** | `--effort` (se informada) | task.effort > grupo.effort > padrao.effort | erro nominal (RF-011) quando nem flag nem arquivo cobrem |
| **tasks** (seleção do lote) | `--tasks` (se informada) | padrao.tasks do arquivo | todas as tasks da feature |

Corolários nomeados:

- `--tool X` informada faz o lote inteiro rodar com X, e o arquivo continua
  roteando model, effort e seleção — a flag é escape hatch nominal, anunciado no
  dry-run, não um desligamento silencioso do roteamento;
- `padrao.tasks` é o único nível de arquivo que restringe o lote; grupos e tasks
  individuais são envelopes de configuração, não seleção. Task fora da seleção
  final: o roteamento dela simplesmente não se aplica;
- a presença do arquivo que cobre model e effort relaxa a obrigatoriedade de
  `--model`/`--effort` (RF-011) — sem arquivo, tudo permanece como hoje.

**Justificativa da direção (flag vence arquivo).** Três razões, em ordem:

1. **Hábito enraizado do produto.** `--model` e `--effort` são obrigatórias em toda
   invocação hoje (RF-011, `src/utils/executar-tasks-validation.ts` linhas 77-107).
   Usuários vão digitar as flags por reflexo mesmo com roteamento presente; se o
   arquivo vencesse, a execução silenciosamente ignoraria o que foi digitado — o
   pior modo de falha para quem acredita ter configurado algo.
2. **Escape hatch para experimentação.** As análises 0001 e 0002 construíram todo o
   método do projeto em variar a execução por flags para medir e comparar
   (dispersão, A/B, piso de ruído). Manter a flag como override permite repetir
   essa prática sem editar o arquivo da feature.
3. **Princípio de menor surpresa.** CLI vence arquivo declarado é a convenção de
   eslint, docker e npm; a regra cabe num parágrafo e vale para os quatro campos de
   uma vez, sem casos especiais por nível.

A alternativa (arquivo vence CLI) foi considerada e rejeitada: é coerente com a
filosofia SDD ("o documento é a verdade"), mas cria o engano silencioso do item 1 e
remove o escape hatch do item 2. O plano efetivo resolvido é sempre auditável antes
de qualquer gasto: no dry-run, no cabeçalho e no `run_start`, e a confirmação de
execução (RF-025, "a última porta antes do primeiro gasto real") permanece depois de
tudo isso.

---

## 9. Eixo 6 — Comportamento de erro: aborto nominal antes de tokens

O fluxo atual tem dois portões antes de qualquer gasto: a validação de argumentos do
passo 1 ("Zero tokens gastos", `executar-tasks.ts` linhas 71-77, via
`AbortoExecucao` com exit 1) e o preflight do passo 10, que aborta o lote com
`preflight_reprovado` antes de gastar tokens (linhas 506-510, RNF-001). O
roteamento segue exatamente esse padrão, com um portão novo entre eles.

**Portão novo: validação do plano (antes do run_start, do arquivo de apoio e do
preflight).** O arquivo é lido e o plano resolvido logo após a descoberta de tasks
antecipada, ainda antes da resolução de ferramentas. Abortam nominalmente (exit 1,
zero tokens):

| Erro | Mensagem (padrão do código atual) |
|:---|:---|
| Arquivo presente com parse inválido | erro de sintaxe do `JSON.parse` normalizado com o caminho do arquivo |
| Campo malformado ou desconhecido | `campo '<nome>' inválido em <nível>: <motivo>` — whitelist estrita: tipo errado, campo fora da lista, grupo sem `nome`/`tasks`, task sem `numero` |
| Seleção com gramática inválida | mensagens literais existentes de `expandSelection`: `selecao invalida`, `intervalo invertido`, `trecho invalido`, `selecao vazia` |
| Task inexistente | `task N nao existe nesta feature (disponiveis: X-Y)` — mensagem literal existente de `expandSelection` (`task-discovery.ts` linhas 118-122) |
| Tool inválida | `ferramenta <valor> invalida. Use um de: ...` (padrão de `validateOptions`) ou `contrato de execucao de <nome> ainda nao validado nesta versao. Disponiveis: ClaudeCode, OpenCode` (padrão de RF-019 no `getAdapter`) |
| Grupos sobrepostos | `task N declarada nos grupos 'A' e 'B'` |
| Codex em lote misto | `codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex` |
| Model/effort sem cobertura | mensagem de RF-011 com exemplo de invocação, estendida com "ou declare model/effort no roteamento" |

**Erros de ambiente seguem no preflight.** Executável de cada ferramenta distinta
ausente no PATH (grupo A, com a mensagem nominal atual "Abortado antes de gastar
tokens"), versão abaixo do piso, arquivo de apoio ausente quando o plano contém o
OpenCode (grupo C). Ambos os portões precedem a primeira invocação que gasta tokens
(construção do destilado, passo 11) e a primeira task (passo 12).

**Veredito do eixo: viável.** O comportamento de erro não cria mecanismo novo: reusa
`AbortoExecucao`, as mensagens nominais existentes e a ordem de portões do fluxo
atual.

---

## 10. Esforço de implementação por eixo

Quantidades concretas: arquivos novos, arquivos alterados e pontos de mudança (um
ponto = uma alteração localizada, função ou bloco).

### 10.1 Fase 1a — Leitura, validação e resolução do plano (base de tudo)

| Arquivo | Novo/alterado | Justificativa |
|:---|:---|:---|
| `src/types/roteamento.ts` | novo | Tipos do schema do arquivo (padrao, grupos, tasks) e do plano resolvido por task |
| `src/utils/roteamento-service.ts` | novo | Leitura do arquivo, parse com `parseJsonc`, validação estrita (whitelist, gramática via `expandSelection`, contrato de tool, overlaps), resolução task > grupo > padrao |
| `tests/roteamento-service.test.ts` | novo | Suíte do parser e da resolução, no padrão dos testes existentes (compilados via `tsconfig.test.json`) |

3 arquivos novos, 0 alterados, 7 pontos de implementação (parse, 5 regras de
validação, resolução).

### 10.2 Fase 1b — Model, effort e seleção por roteamento

| Arquivo | Alteração | Justificativa |
|:---|:---|:---|
| `src/utils/task-runner.ts` | 4 pontos | Opções efetivas por task (cópia rasa com overrides) aplicadas nas quatro leituras: evento `start`, `taskStart` do layout, entrada `BuildTaskArgsInput` e evento `end` |
| `src/utils/executar-tasks-validation.ts` | 2 pontos | Relaxar `modeloObrigatorio` e `esforcoObrigatorio` quando o plano cobre model/effort (RF-011 mantida sem arquivo) |
| `src/commands/executar-tasks.ts` | 2 pontos | Antecipar a descoberta de tasks, ler o plano, aplicar a seleção de `padrao.tasks` e ligar o plano ao runner e ao `run_start` |
| `src/types/executar-tasks.ts` | 1 ponto | Campo opcional de roteamento em `RunEventRunStart`, sem remover/renomear campos (RNF-005) |
| `tests/task-runner.test.ts`, `tests/executar-tasks-validation.test.ts` | extensão | Regressão dos pontos acima |

4 arquivos alterados, 9 pontos de mudança. Nenhuma amarração batch-level é tocada
nesta fase.

### 10.3 Fase 2 — Tool por task no mesmo lote

| Arquivo | Pontos | Justificativa |
|:---|:---|:---|
| `src/commands/executar-tasks.ts` | 8 | Resolver K ferramentas (gravando a do padrao); montar K adapters reusando `montarAdapter`; ajustar por capacidades por ferramenta; colher versões por ferramenta; preflight por ferramenta; `run_start` com plano; cabeçalho com resumo; confirmação com plano |
| `src/utils/task-runner.ts` | 5 | Adapter e ferramenta correntes por task; `preparar()` por adapter distinto (CT-055 vira uma por ferramenta); `getExecutavel` por task no dry-run; invalidar a entrega do destilado quando a forma efetiva muda; travas com a capacidade da ferramenta da task |
| `src/utils/preflight-service.ts` | 3 | Grupo A por executável distinto; grupo C por ferramenta (configs e permissões); `itensDoOpenCode` quando o plano contém o OpenCode |
| `src/types/executar-tasks.ts` | 2 | `DadosDeAbertura` com dado de resumo do plano; `PreflightContexto` com as ferramentas do plano |
| `src/utils/cabecalho/compacto.ts` | 1 | Exibir o resumo do plano (contrato fechado: as três formas exibem todos os campos) |
| `src/utils/cabecalho/painel.ts` | 1 | Idem |
| `src/utils/cabecalho/regua.ts` | 1 | Idem |
| `src/utils/layout-preview.ts` | 1 | Idem no preview de layout |
| `src/utils/tool-resolver.ts` | 1 | Resolver N ferramentas sem gravar N registros; gravar a do nível padrao |
| `src/utils/confirmacao-execucao.ts` | 1 | `montarPergunta` com o plano resumido em vez de ferramenta/model/effort únicos |
| `src/utils/executar-tasks-wiring.ts` | 0 | `montarAdapter` e `prepararArquivoDeApoio` já são por ferramenta; a instância única do serviço do OpenCode permanece única |
| `src/utils/codex-*` e testes de regressão | extensão | Recusa nominal de codex em lote misto; regressão RNF-001 (execução sem arquivo idêntica à de hoje) |

10 arquivos alterados, cerca de 24 pontos de mudança, distribuídos sobre as seis
amarrações da §3.

### 10.4 Estimativa consolidada

| Entrega | Arquivos novos | Arquivos alterados | Pontos de mudança |
|:---|---:|---:|---:|
| Fase 1 (1a + 1b) | 3 | 4 (mais 2 suítes estendidas) | 16 |
| Fase 2 (tool por task) | 0 | 10 (mais suítes estendidas) | ~24 |

---

## 11. Exemplo canônico do arquivo de roteamento

Arquivo `specs/features/minha-feature/roteamento-tasks.json`, no formato recomendado
(JSONC, com comentários), cobrindo feature, grupo e task:

```json
{
  // Roteamento de execucao desta feature. Lido por `specifica-br executar-tasks`.
  // Comentarios e virgula final sao aceitos: o mesmo parser JSONC do preflight.
  "padrao": {
    "tool": "opencode",
    "model": "glm-5.3",
    "effort": "high"
  },
  "grupos": [
    {
      "nome": "backend",
      "tasks": "1-4",
      "model": "glm-5.3",
      "effort": "xhigh"
    },
    {
      "nome": "testes",
      "tasks": "5-6",
      "tool": "claudecode",
      "model": "claude-sonnet-4-5",
      "effort": "medium"
    }
  ],
  "tasks": [
    { "numero": 7, "effort": "low" }
  ]
}
```

Leitura do exemplo, na semântica da §8:

| Task | Tool | Model | Effort | Fonte |
|:---|:---|:---|:---|:---|
| 1-4 | opencode | glm-5.3 | xhigh | grupo `backend` (tool/model herdados do padrao, effort do grupo) |
| 5-6 | claudecode | claude-sonnet-4-5 | medium | grupo `testes` (todos os campos do grupo) |
| 7 | opencode | glm-5.3 | low | task individual (só effort; tool/model do padrao) |

A ordem de execução permanece a numérica crescente: 1, 2, 3, 4, 5, 6, 7. Uma
invocação `--tool claudecode` sobre esta feature roda o lote inteiro com claudecode,
mantendo os efforts roteados; `--tasks 5-7` restringe o lote e o roteamento de
backend deixa de se aplicar.

---

## 12. Vereditos

Por eixo:

| Eixo | Veredito |
|:---|:---|
| Model e effort por task e por grupo | **Viável** — leitura por task já existente no loop; 4 arquivos, 9 pontos |
| Tool por task num mesmo lote | **Viável com condições** — reordenação do fluxo, seis amarrações repontuadas para "uma por ferramenta distinta", codex excluído de lote misto, ferramentas sem contrato validado recusadas nominalmente; 10 arquivos, ~24 pontos |
| Formato do arquivo | **JSONC com `parseJsonc` existente** — zero dependências novas, comentários aceitos, validação estrita |
| Grupos | **Declarados no arquivo com seleção numérica** — ordem numérica crescente permanece a única regra de execução |
| Precedência CLI x arquivo | **Flag CLI explícita vence o arquivo, campo a campo**; no arquivo, task > grupo > padrao |
| Comportamento de erro | **Aborto nominal na validação do plano, antes do run_start e do preflight** — mensagens literais existentes, exit 1, zero tokens |

**Veredito geral: viável em fases.** A fase 1 (arquivo de roteamento com model,
effort e seleção; 3 arquivos novos e 4 alterados) entrega valor imediato sem tocar
as amarrações batch-level. A fase 2 (tool por task; 10 arquivos alterados) atende o
requisito confirmado do produto com risco isolado, porque a fase 1 já ter deixado o
plano resolvido cedo no fluxo é justamente a reordenação que a fase 2 precisa. Uma
entrega única é possível, mas misturaria um eixo localizado com um eixo que repontua
seis amarrações — a divisão em fases mantém cada entrega auditável e cada regressão
rastreável (RNF-001: execução sem arquivo de roteamento permanece byte a byte igual
à atual).

---

## 13. Referências

Arquivos lidos e citados nesta análise:

- `AGENTS.md` — convenções de idioma, estilo e distribuição npm do repositório.
- `package.json` — manifesto do pacote distribuído; confirma as 6 dependências de
  runtime e a ausência de dependência de parse YAML.
- `src/commands/executar-tasks.ts` — orquestrador do lote; passos 5 a 8 e 10, seis
  amarrações batch-level, `AbortoExecucao` e a ordem dos portões.
- `src/types/executar-tasks.ts` — `ExecutarTasksOptions`, `TaskInfo`,
  `PreflightContexto`, `RunEventRunStart`, `RunEventStart`, `RunEventEnd`,
  `DadosDeAbertura` (conjunto fechado do cabeçalho).
- `src/utils/task-runner.ts` — loop de tasks, leitura de model/effort por task,
  `ajustarPorCapacidades`, `entregarDestilado`, travas e `preparar()` (CT-055).
- `src/utils/task-discovery.ts` — descoberta no primeiro nível, `expandSelection`
  e `applySelection` (mensagens nominais e regra "seleção é filtro, nunca
  ordenação"), `ordenarEstavel`.
- `src/utils/tool-adapters/tool-registry.ts` — registro das ferramentas,
  capacidades distintas, recusa nominal de contrato não validado (RF-019), memos de
  adapter.
- `src/utils/tool-adapters/opencode-adapter.ts` — composição `model#effort`,
  `preparar()`, reexecução única sem variante.
- `src/utils/tool-adapters/codex-adapter.ts` — modo `app-server`, preflight próprio
  (fundamento da exclusão do codex de lote misto).
- `src/utils/executar-tasks-validation.ts` — `validateOptions`,
  `modeloObrigatorio`/`esforcoObrigatorio` (RF-011), recusa de `--allow` para codex.
- `src/utils/executar-tasks-wiring.ts` — `montarAdapter` e
  `prepararArquivoDeApoio` (fases de fiacao por ferramenta).
- `src/utils/preflight-service.ts` — grupos A a F, `CONFIGS_POR_SLUG`,
  `itensDoOpenCode`, `localizarArquivoDeApoio`, `abaixoDoPiso`, limite de 2
  invocações da CLI.
- `src/utils/opencode-executor-config.ts` — ciclo de vida do arquivo de apoio
  (`~/.specifica-br/opencode/executor-<RUN_ID>-<PID>.json`), `limparRestos`.
- `src/utils/jsonc.ts` — `parseJsonc`, tolerância a comentários e vírgula final
  (CT-036).
- `src/utils/tool-resolver.ts` — ordem de resolução RF-003.2 e `setProjectTool`.
- `src/utils/context-pack-service.ts` — model/effort do lote na construção do
  destilado (RF-012).
- `src/types/tool-adapter.ts` — `BuildTaskArgsInput` (contrato por task) e
  `ToolAdapter`.
- `specs/features/executar-tasks-opencode-v2/prd.md` — RNF-001 (regressão zero) e
  requisitos do fluxo atual.
- `specs/features/executar-tasks-opencode-v2/techspec.md` — CT-031/CT-035 (execução
  e arquivo de apoio), CT-054 (`run_start`), RNF-005 (campos preservados).
- `docs/analises/0001-consumo-de-tokens-loop-tasks.md` e
  `docs/analises/0002-turnos-em-tasks-de-teste.md` — padrão estrutural desta
  análise e o método de experimentação por flags que fundamenta a precedência da
  §8.
