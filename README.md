<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/brand/readme-header-light.png">
  <img src="docs/assets/brand/readme-header-dark.png" alt="specifica-br — orquestrador CLI SDD pt-BR" width="600">
</picture>

[![Versão no npm](https://img.shields.io/npm/v/specifica-br?style=flat-square&label=npm&color=5FC9D6&labelColor=0B2E33)](https://www.npmjs.com/package/specifica-br)
[![Node.js](https://img.shields.io/node/v/specifica-br?style=flat-square&label=node&color=5FC9D6&labelColor=0B2E33)](https://nodejs.org)
[![Licença MIT](https://img.shields.io/npm/l/specifica-br?style=flat-square&label=licen%C3%A7a&color=5FC9D6&labelColor=0B2E33)](LICENSE)
[![Documentação](https://img.shields.io/badge/documenta%C3%A7%C3%A3o-github-5FC9D6?style=flat-square&labelColor=0B2E33)](https://github.com/everfranca/specifica-br#readme)

# Specifica-BR

Ferramenta de automação para desenvolvimento guiado por especificações (SDD) com IA. Otimizado para o ecossistema brasileiro.

## Sobre

O **Specifica-BR** é uma ferramenta de linha de comando (CLI) que automatiza o setup do workflow de Spec Driven Development (SDD), reduzindo o tempo de inicialização de minutos/horas para segundos.

## O que é Spec Driven Development (SDD)?

Spec Driven Development é uma metodologia de desenvolvimento que prioriza a documentação e especificação antes da escrita de código. Essa abordagem traz benefícios como:

- Documentação antes do código
- Redução de retrabalho
- Comunicação alinhada entre times
- Maior qualidade e manutenibilidade

## Instalação

Para instalar o Specifica-BR como uma ferramenta CLI global:

```bash
npm install -g specifica-br
```

A instalação do pacote entrega apenas a CLI. O passo obrigatório seguinte instala as 9 skills SDD no diretório global da sua ferramenta de IA, uma única vez por máquina:

```bash
specifica-br init
```

> Se você executar qualquer comando da CLI antes do init, a própria CLI detecta a
> ausência das skills e oferece executar o init na hora.

> **Breaking change da versão 2.0:** a camada de comandos customizados foi removida; a
> distribuição do fluxo SDD é exclusiva por skills. Migração da série 1.x: atualize o
> pacote e execute `specifica-br init`. O comando preserva os comandos legados.

## Comandos Básicos

### `specifica-br init`

Instala as skills SDD no **diretório global** da ferramenta de IA. Os templates ficam embutidos nas próprias skills (em `assets/`).

```bash
specifica-br init                     # instalação global (padrão)
specifica-br init --local             # instala tudo dentro do projeto atual
specifica-br init --local --templates # além disso, copia os templates para specs/templates/ do projeto
```

**O que faz:**
- Permite selecionar **uma ou mais** ferramentas de IA (OpenCode, ClaudeCode, Cursor, Gemini CLI, Kiro, Codex)
- Instala **exclusivamente as 9 skills** no diretório de skills de cada ferramenta — basta rodar uma vez por máquina, e elas ficam disponíveis em todos os projetos
- Os templates vivem dentro das skills; com `--templates`, os 7 templates também são copiados para `specs/templates/` **no projeto** (customização e versionamento por override)
- Após a confirmação da instalação, atualiza as skills globais sem procurar ou remover instalações anteriores
- Com `--local`, lista os arquivos que seriam sobrescritos e pede autorização antes de copiar. Se você recusar, a instalação é cancelada sem alterar arquivos
- Com `--templates`, a mesma proteção vale para os templates do projeto, mesmo quando as skills são globais
- Exibe informações sobre o workflow SDD

**Opções:**

| Opção | Descrição |
|:---|:---|
| `--local` | Instala as skills dentro do projeto atual, em vez do diretório global. |
| `--templates` | Copia também os 7 templates para `specs/templates/` do projeto. Projetos legados com o diretório commitado continuam funcionando: o template do projeto sempre prevalece sobre o da skill. |

**Exemplo de uso:**
```bash
$ specifica-br init
Inicializando estrutura Spec Driven Development...

Selecione as ferramentas de IA (espaço para marcar, enter para confirmar):
◉   ClaudeCode
◯   Cursor
◯   Gemini CLI
◯   Kiro
◯   OpenCode
◯   Codex

ℹ Instalação global — os seguintes diretórios serão criados:

  Skills:
    • ~/.claude/skills/ (ClaudeCode)

  Os templates ficam dentro das próprias skills (em assets/).
  Use --templates para copiá-los também em specs/templates/ do projeto.

[?] Deseja continuar? Yes

✓ Estrutura SDD criada com sucesso!
```

> Ao marcar Gemini CLI, OpenCode e/ou Codex juntos, as skills são gravadas uma única vez:
> as ferramentas compartilham `~/.agents/skills/`.

### `specifica-br help`

Exibe ajuda simplificada dos comandos disponíveis.

```bash
specifica-br help
```

**O que faz:**
- Lista todos os comandos disponíveis
- Mostra opções globais
- Sugere uso de `help --completo` para mais detalhes

### `specifica-br help --completo`

Exibe ajuda detalhada com o workflow completo de SDD.

```bash
specifica-br help --completo
```

**O que faz:**
- Mostra o fluxo completo de SDD em 7 passos
- Explica cada etapa do workflow
- Lista as ferramentas de IA suportadas
- Lista os benefícios do SDD

**Workflow SDD:**

1. **Inicialização:** `specifica-br init` instala as 9 skills SDD no diretório global da ferramenta de IA
2. **Definição do Contexto:** Escolha a skill baseada no tipo de projeto
   - **Projeto Novo (Green Field):** Use a skill `gerar-visao` - Define Fundação (Contexto + Stack) - Role: Product Manager + Tech Lead - Foco: Visão macro
   - **Projeto em Desenvolvimento (Brown Field):** Use a skill `gerar-contexto` - Analisa código e INFERE (Contexto + Stack) - Role: Engenheiro Senior + Arquiteto - Foco: Análise automática
3. **Geração de PRD:** A skill `gerar-prd` define requisitos funcionais e regras de negócio
4. **Geração de Tech Spec:** A skill `gerar-techspec` define arquitetura técnica e plano de implementação
5. **Geração de Tarefas:** A skill `gerar-tasks` decompõe o plano técnico em tarefas executáveis
6. **Execução de Tarefas:** Implementa cada tarefa seguindo a especificação — individual (skill `executar-task`) ou em lote (`specifica-br executar-tasks`)
7. **Code Review:** A skill `realizar-codereview` realiza code review do código implementado

**Ferramentas de IA suportadas:**
- OpenCode
- ClaudeCode
- Cursor
- Gemini CLI
- Kiro
- Codex

### `specifica-br executar-tasks`

Executa **em lote** todos os arquivos `task-*.md` de uma feature, invocando a CLI da ferramenta de IA uma vez por task, na ordem numérica, pulando as que já estão `DONE`.

```bash
specifica-br executar-tasks <diretório-da-feature> --model <modelo> --effort <nível> [opções]
```

O comando roda **a partir de qualquer diretório de qualquer projeto** e **não copia nenhum arquivo** para dentro do projeto. O único arquivo criado dentro do repositório é `contexto-execucao.md`, escrito pela própria ferramenta de IA; os arquivos de task nunca são modificados.

**Opções (com o valor padrão, quando existe):**

| Opção | Padrão | Descrição |
|:---|:---|:---|
| `--tool <slug>` | registrada | Ferramenta de IA: `claudecode`, `codex`, `cursor`, `gemini-cli`, `kiro`, `opencode` (sem distinção de caixa). Atualiza o registro do projeto. Sem `--tool`, a resolução segue a ordem documentada em **Como a ferramenta é resolvida**. |
| `--model <modelo>` | **obrigatória sem roteamento** | Modelo da ferramenta. Não há valor padrão: sem um `roteamento-tasks.json` que cubra o modelo de todas as tasks do lote, a opção precisa ser informada em toda invocação; com cobertura completa pelo roteamento, a flag é dispensável (ver **Roteamento por task**, abaixo). |
| `--effort <nível>` | **obrigatória sem roteamento** | Nível de esforço canônico (`low`, `medium`, `high`, `xhigh`, `max`) ou nome de variante do provedor, repassado verbatim (ex.: `default`); o valor não pode conter `#`. Não há valor padrão: sem um `roteamento-tasks.json` que cubra o esforço de todas as tasks do lote, a opção precisa ser informada em toda invocação; com cobertura completa pelo roteamento, a flag é dispensável (ver **Roteamento por task**, abaixo). |
| `--fallback-model <modelo>` | `''` | Modelo de fallback. |
| `--auto-approve` | `true` para todas as ferramentas | Concede acesso total, sem prompts de permissão. No Codex, vale para o preflight, o Contexto de Execução e as tasks. `--no-auto-approve` desativa o acesso total (o preflight então exige `--permission-mode`). |
| `--permission-mode <modo>` | `''` | `acceptEdits`, `auto`, `dontAsk`, `manual`, `bypassPermissions`. |
| `--no-skill-dirs` | dirs ligados | Não adiciona os diretórios de skills como `--add-dir`. |
| `--max-budget-usd <n>` | `0` | Teto de custo em USD (`0` desliga). Além do teto nativo por task, quando a ferramenta o oferece, o próprio comando verifica o custo acumulado entre as tasks, para qualquer ferramenta que reporte custo, e encerra o lote antes de iniciar a task que ultrapassaria o teto. |
| `--window-budget-tokens <n>` | `0` | Teto de tokens da janela de execução (`0` desliga). |
| `--stop-on-failure` | `false` | Interrompe o lote na primeira task com erro. |
| `--sleep <segundos>` | `0` | Pausa entre tasks. |
| `--no-cache-tuning` | ligado | Desliga a otimização de cache do prompt. |
| `--context-strategy` | shared | shared, directed, authored, selected ou hybrid. |
| `--no-context-pack` | desligado | Equivale a directed e proíbe consultar o pacote existente. |
| `--context-injection <forma>` | `prompt` | Forma de injeção do Contexto de Execução: `prompt` concatena o destilado ao prompt da task; `instructions` declara o caminho do destilado na definição do agente de execução. Só tem efeito no OpenCode. |
| `--max-wait <duração>` | `6h` | Teto de espera acumulada pela renovação da cota, somando todas as esperas de todas as tasks do lote. Aceita segundos (`90`), minutos (`30m`), horas (`6h`) e a forma composta (`1h30m`). O teto absoluto é de 12 horas. |
| `--no-wait-on-limit` | espera ligada | Não aguarda a renovação da cota: encerra o lote no primeiro limite de uso. |
| `--pack-max-tokens <n>` | `0` | Teto de tamanho do Contexto de Execução (`0`, default, deixa o Contexto crescer sem teto e sem aviso). |
| `--pack-timeout <segundos>` | `900` | Teto de tempo da construção do Contexto de Execução (`0` desliga o teto). Estourado o teto, o processo é encerrado, o lote segue sem o destilado e a mensagem nomeia o motivo. |
| `--tasks <seleção>` | `''` | Seleção de tasks, ex.: `1-3,7`. |
| `--allow <regra>` | `[]` | Regra adicional de `--allowedTools` (repetível). |
| `--preflight` | `false` | Executa apenas as verificações prévias e encerra. |
| `--skip-preflight` | `false` | Pula as verificações prévias. |
| `--require-cmd <cmd>` | `[]` | Comando que deve existir no PATH (repetível). |
| `--mcp-timeout <seg>` | `15` | Timeout da verificação de MCPs. |
| `--no-mcp-check` | ligado | Não verifica os MCPs declarados no preflight. |
| `--dry-run` | `false` | Mostra o que seria executado sem invocar a CLI. Nenhuma chamada é feita — nem para as tasks, nem para construir o Contexto de Execução. Zero tokens gastos. |
| `--yes`, `-y` | `false` | Pula a pergunta de confirmação antes de iniciar o lote (ver **Confirmação antes de gastar**, abaixo). |

**Confirmação antes de gastar:** em terminal interativo, depois das verificações prévias e antes da primeira etapa que custa tokens, o comando relaciona as tasks selecionadas que estão `DONE` e farão parte do lote só para serem puladas e faz uma única pergunta: `> iniciar a execucao? 3 tasks com claudecode/sonnet/medium (Y/n)` — com arquivo de roteamento em uso, o trio ferramenta/modelo/esforço cede lugar ao resumo do plano: `> iniciar a execucao? 7 tasks com 2 ferramentas (opencode, claudecode) (Y/n)` — com o sufixo `(acesso total)` quando o modo de permissão efetivo é `bypassPermissions`. `Enter`, `y`, `yes`, `s` e `sim` seguem o fluxo; `n`, `no` e `nao` cancelam sem consumir nada, com o aviso `execucao cancelada pelo usuario` e **código de saída 0** (recusar não é erro); qualquer outra resposta repete a pergunta; `Ctrl+C` durante a pergunta encerra com 130, como no resto do lote. O comando **não pergunta** — e não lê stdin — com `CI` definida, fora de terminal interativo, com `--dry-run` nem com `--yes`; um fim de arquivo no stdin sem resposta nunca inicia o lote.

**Onde ficam os registros:** em `~/.specifica-br/logs/<projeto>/`, com um arquivo de eventos (`run_<ID>.jsonl`) e um de erro (`run_<ID>.stderr`) por execução. **Nada é gravado dentro do projeto.** O evento de início do lote carrega a ferramenta, o modelo, o esforço e a seleção vigentes; quando um plano de roteamento é aplicado, ele ganha o campo `roteamento` com o plano resolvido — o trio efetivo de cada task do lote e os campos vencidos por flag (ver **Roteamento por task**, abaixo) —, e os eventos por task gravam a ferramenta, o modelo e o esforço com que cada task executou de fato.

**Identificação do projeto** (chaveia o registro da ferramenta e o diretório de logs), nesta ordem: (1) nome do repositório remoto `origin` do git; (2) nome do diretório raiz do repositório git; (3) nome do diretório de trabalho atual. O nome é sanitizado para `[A-Za-z0-9._-]` e truncado em 64 caracteres. Dois projetos de mesmo nome compartilham o diretório de registros.

**Layouts** (preferência por máquina, escolhida em `specifica-br config`):

| Layout | Descrição |
|:---|:---|
| `coluna` | Uma linha por task; o indicador de andamento vira o rótulo de estado ao terminar. É o padrão. |
| `moldura` | Cada task dentro de uma moldura, com os campos de início e de consumo destacados. |
| `regua` | Uma régua horizontal separando as tasks, com os mesmos campos de `coluna`. |
| `lote` | Visão condensada do lote inteiro. **Sem terminal interativo cai para `coluna`.** |

**Estilo do cabeçalho** (preferência por máquina, escolhida em `specifica-br config`): o cabeçalho de abertura do lote é apresentado em uma de três formas — `painel`, um quadro emoldurado; `regua`, blocos separados por uma régua horizontal; e `compacto`, uma linha condensada. O padrão é `painel`. A escolha é independente do layout e vale para todos os projetos da máquina. Não há opção de linha de comando para trocar o estilo numa execução isolada.

**Dependências externas obrigatórias:** exclusivamente a CLI da ferramenta de IA no PATH — com roteamento misturando ferramentas, a CLI de cada ferramenta distinta do plano. O preflight verifica cada ferramenta distinta antes da primeira task, no máximo duas invocações de CLI por ferramenta (`--version` e `mcp list`), sem gasto de tokens. Nenhum comando do specifica-br precisa estar instalado: o prompt de cada task é o **corpo de execução empacotado** (ver abaixo). **Nenhum utilitário de shell** — interpretador de comandos, processador de JSON, calculadora ou formatador de colunas — é exigido, em nenhum sistema operacional.

**Corpo de execução empacotado:** cada task é invocada com o corpo do `SKILL.md` da skill `executar-task` publicado no próprio pacote — o frontmatter é removido em runtime — seguido do caminho da task. É o mesmo protocolo da skill usada no fluxo interativo, lido do pacote em vez de um artefato instalado: o lote roda em qualquer máquina com o pacote e a CLI da ferramenta no PATH. No ClaudeCode a task executa como `claude -p "<corpo de execução> <caminho da task>"`; no OpenCode, como `opencode run` (ver **Contrato de execução com OpenCode série 2.0** abaixo); no Codex, pelo protocolo app-server da CLI.

**Títulos das sessões**

O executor identifica cada task no histórico como `Task-1 Cadastro de Livros`. O nome vem do campo `Feature` do PRD ou, na ausência dele, da pasta da feature. Para preservar acentos e siglas, use a grafia desejada no PRD.

O Codex recebe o título ao final do turno pelo App Server. O Claude Code recebe `--name` e o OpenCode recebe `--title`. Se a CLI rejeitar explicitamente a opção antes da execução, o executor repete a chamada sem o título e desativa a opção para essa ferramenta até o fim do lote.

**Ferramentas com contrato de execução validado:** **ClaudeCode**, **OpenCode** e **Codex**. `cursor`, `gemini-cli` e `kiro` são reconhecidas e **recusadas com mensagem explícita** até que seus contratos sejam preenchidos em versões futuras.

**Como a ferramenta é resolvida**, nesta ordem: (1) `--tool`; (2) ferramenta declarada em `padrao.tool` do `roteamento-tasks.json`, quando o arquivo existe (ver **Roteamento por task**, abaixo); (3) ferramenta registrada para o projeto em `~/.specifica-br/config.json` (gravada pelo próprio `executar-tasks`, consultável e alterável em `specifica-br config`); (4) escolha interativa, apenas em terminal interativo. Fora de terminal interativo, sem registro e sem `--tool`, o lote encerra antes de qualquer gasto de tokens com erro nominal sugerindo `--tool` ou `specifica-br config ferramenta <slug>`. A ferramenta resolvida é sempre gravada como a registrada do projeto. Não há detecção automática pelos diretórios do projeto. Com roteamento declarando ferramenta por grupo ou por task, o lote pode misturar ferramentas distintas por task — ver **Roteamento por task**.

**Toda a saída nomeia a ferramenta efetivamente resolvida** — cabeçalho, avisos, erros, resumo e registros —, incluindo a versão da CLI dessa ferramenta. Nenhum texto fixo referente a uma ferramenta aparece quando outra está em uso.

**Roteamento por task (`roteamento-tasks.json`):** o diretório da feature pode conter um arquivo `roteamento-tasks.json` que declara ferramenta, modelo e esforço por task — o `executar-tasks` lê o arquivo, valida o plano e o aplica ao lote. O formato é JSONC: comentários de linha e de bloco e vírgula final são aceitos. Arquivo ausente, objeto vazio ou contendo apenas comentários deixam o mecanismo desativado — a execução é idêntica à execução sem arquivo, sem mensagem adicional, sem campo novo no registro e sem relaxamento de validação. Arquivo presente com ao menos uma declaração, em qualquer nível, ativa a leitura, a validação e a resolução do plano.

O arquivo declara três níveis, e cada campo é independente — declaração parcial é válida e compõe com os níveis mais largos:

| Nível | O que declara | Campos |
|:---|:---|:---|
| `padrao` | configuração da feature inteira | `tool`, `model`, `effort` e `tasks` (seleção do lote) |
| `grupos` | envelopes de configuração, cada um com `nome` e `tasks` (ex.: `1-4`, `1-3,7`) | `tool`, `model`, `effort` |
| `tasks` | declarações individuais, cada uma com `numero` | `tool`, `model`, `effort` |

A composição é **campo a campo, nunca por bloco**: uma task que declara apenas `effort` herda ferramenta e modelo do grupo ou do `padrao`. Para cada campo (ferramenta, modelo, esforço), o valor efetivo de uma task é o primeiro encontrado nesta ordem: flag explícita da invocação vence o arquivo; dentro do arquivo, declaração da task vence a do grupo, que vence a do `padrao`. A seleção do lote segue a mesma precedência: `--tasks` informada vence `padrao.tasks`; sem `padrao.tasks` e sem flag, o lote é o de sempre, com todas as tasks pendentes. `padrao.tasks` é o único nível do arquivo que restringe o lote — grupos e tasks individuais são envelopes de configuração, nunca seleção. Task fora da seleção final: o roteamento dela simplesmente não se aplica. Grupos nunca reordenam: a ordem de execução permanece a numérica crescente das tasks descobertas, inclusive entre grupos. A ferramenta declarada em qualquer nível é normalizada ignorando a caixa, como a flag `--tool`.

Exemplo canônico, com grupos `backend` e `testes` e uma declaração individual:

```json
{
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

Resolução do exemplo canônico (composição campo a campo):

| Task | Ferramenta | Modelo | Esforço | Fonte da resolução |
|:---|:---|:---|:---|:---|
| 1 a 4 | opencode | glm-5.3 | xhigh | grupo `backend`: ferramenta e modelo herdados do `padrao`, esforço do grupo |
| 5 e 6 | claudecode | claude-sonnet-4-5 | medium | grupo `testes`: os três campos do grupo |
| 7 | opencode | glm-5.3 | low | task individual: apenas esforço declarado; ferramenta e modelo do `padrao` |

Com cobertura completa de modelo e esforço pelo roteamento, como no exemplo acima, **as flags `--model` e `--effort` são dispensáveis** — cada task executa com o par resolvido para ela, inclusive quando modelo e esforço vêm de níveis distintos, e o par efetivo é exibido no dry-run e gravado por task no registro de execução. O Contexto de Execução (destilado) continua construído uma vez, antes do loop, com o par modelo/esforço do nível mais largo — flag explícita ou `padrao` —, porque o roteamento por task não alcança o destilado. Sem arquivo, ou sem cobertura completa de ambos os campos, as duas flags continuam obrigatórias e a mensagem de obrigatoriedade vigente passa a citar a alternativa, com o sufixo `ou declare model/effort no roteamento`.

**Lote misto (ferramentas distintas no mesmo lote):** o plano pode declarar ferramentas distintas por grupo e por task, e tasks consecutivas executam com ferramentas distintas dentro do mesmo lote, na ordem numérica. Antes da primeira task, cada ferramenta distinta do plano recebe no preflight verificação de ambiente própria — executável presente, versão, configurações e permissões — e ajuste por capacidades próprio, com avisos nominais emitidos por ferramenta. O arquivo de apoio de execução do OpenCode é gravado quando o plano contém o OpenCode, mesmo que as tasks dele venham depois de tasks de outra ferramenta. Quando o plano mistura ferramentas que reportam tokens com ferramentas que não reportam, a contabilidade do lote é sinalizada como parcial, pelo mecanismo existente.

**Auditoria do plano resolvido em quatro pontos**, todos antes do primeiro gasto: (1) `--dry-run` exibe, na ordem numérica, uma linha por task do lote — `roteamento: task-<n> <tool> <model> <effort>` com o trio efetivo resolvido —, seguida de uma linha por campo vencido por flag explícita, `[ INFO] flag --<campo> sobrepoe o arquivo de roteamento para o campo <campo>` (com `<campo>` em `tool`, `model`, `effort` ou `tasks`), e das linhas vigentes `dry-run: <executavel> <args resumidos>` por task; (2) o cabeçalho de abertura exibe o resumo do plano — `<K> ferramentas, <G> grupos, <N> tasks`, como em `2 ferramentas, 2 grupos, 7 tasks` (o número `1` mantém o plural; grupos cuja seleção não intersecta o lote saem da contagem) — nas três formas de cabeçalho; (3) o evento de início do lote no registro grava o campo `roteamento` com o plano resolvido — o trio efetivo por task e os campos vencidos por flag —, preservando os campos existentes de ferramenta, modelo e esforço com os valores do nível mais largo (flag explícita ou `padrao`); (4) a confirmação de execução resume o plano no lugar do trio único (ver **Confirmação antes de gastar**).

**Ferramentas no roteamento:** apenas ferramentas com contrato de execução validado nesta versão — ClaudeCode, OpenCode e Codex. Ferramenta declarada em qualquer nível sem contrato validado (ex.: `cursor`) aborta a validação do plano com a mensagem vigente de recusa; ferramenta desconhecida, com a mensagem vigente de valor inválido. O **Codex é ferramenta de lote exclusivo**: declarar `codex` como ferramenta de grupo ou de task, ou invocar com `--tool codex` um arquivo que roteia ferramenta por grupo ou task, é recusado nominalmente na validação do plano — declarar `codex` em `padrao.tool` vale como ferramenta do lote inteiro, desde que nenhum grupo ou task declare ferramenta, e o Codex segue válido como ferramenta do lote inteiro, com o fluxo especial que tem hoje.

**Erros de modelo em tempo de execução:** a validação do plano é estrutural e não verifica existência de modelo ou de variante — quem valida é o provedor da ferramenta, em tempo de execução, por task. Modelo ou variante recusada pelo provedor segue o tratamento vigente: repetição única da task sem o sufixo de esforço, com aviso nominal, por valor de esforço recusado (ver **Contrato de execução com OpenCode série 2.0**); recusa persistente registra a task como falha com o motivo do provedor e o lote prossegue para a próxima, salvo `--stop-on-failure`. Nenhum aborto do lote por erro de provedor.

**Validação do plano antes de qualquer gasto:** o arquivo é lido e o plano resolvido imediatamente após a descoberta das tasks, antes do evento de início do lote, do arquivo de apoio, do preflight e de qualquer invocação que consuma tokens. A validação é estrutural, com whitelist estrita de campos por nível, e aborta o comando com **código de saída 1 e zero tokens gastos** quando: o arquivo tem erro de sintaxe; um campo é malformado ou desconhecido; uma seleção usa gramática inválida ou aponta task inexistente; a ferramenta declarada é inválida, sem contrato validado ou é o Codex em roteamento de grupo/task; grupos se sobrepõem (uma task declarada em dois grupos); ou o par modelo/esforço não fica resolvido para todas as tasks do lote. Mensagens nominais:

| Situação | Mensagem |
|:---|:---|
| Sintaxe JSONC inválida | `erro de sintaxe em roteamento-tasks.json: <mensagem do parser com a posição>` |
| Campo fora da whitelist do nível | `campo '<nome>' invalido em <nivel>: campo fora da lista nominal` |
| Tipo errado | `campo '<nome>' invalido em <nivel>: tipo invalido - esperado <tipo>` |
| Valor vazio em string obrigatória | `campo '<nome>' invalido em <nivel>: valor vazio` |
| Grupo sem `nome` ou sem `tasks`; task sem `numero` | `campo '<nome>' invalido em <nivel>: obrigatorio` |
| `effort` contendo `#` | `campo 'effort' invalido em <nivel>: valor nao pode conter '#'` |
| Nome de grupo duplicado | `campo 'nome' invalido em grupos: nome duplicado '<nome>'` |
| `numero` duplicado nas tasks individuais | `campo 'numero' invalido em tasks: task <n> declarada duas vezes` |
| Seleção com gramática inválida | `selecao invalida`, `intervalo invertido`, `trecho invalido`, `selecao vazia` |
| Seleção apontando task inexistente | `task <n> nao existe nesta feature (disponiveis: X-Y)` |
| Ferramenta inválida (não reconhecida) | `ferramenta <valor> invalida. Use um de: <lista>` |
| Ferramenta sem contrato de execução validado | `contrato de execucao de <nome> ainda nao validado nesta versao. Disponiveis: <lista>` |
| Grupos sobrepostos (task em dois grupos) | `task <n> declarada nos grupos '<a>' e '<b>'` |
| Codex em roteamento de grupo/task, ou `--tool codex` com roteamento de ferramenta | `codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex` |
| Par model/effort sem cobertura para todo o lote | mensagem vigente de obrigatoriedade, estendida com o sufixo `ou declare model/effort no roteamento` |

**Capacidades por ferramenta:**

| Capacidade | ClaudeCode | OpenCode | Codex |
|:---|:---:|:---:|:---:|
| Execução não interativa | sim | sim | sim |
| Modo sem prompt de permissão | sim | sim | sim |
| Saída estruturada com contagem de tokens | sim | sim | sim |
| Identificador de sessão | sim | sim | sim |
| Injeção de contexto no system prompt | sim | sim | sim |
| Liberação de diretórios de leitura | sim | não | não |
| Consulta aos MCPs | sim | sim | não |
| Relato de custo em USD | sim | sim | não |
| Teto de custo nativo | sim | não | não |
| Modelo de fallback | sim | não | não |
| Otimização de cache do prompt | sim | não | não |
| Relato de permissões negadas | sim | não | não |
| Forma de injeção selecionável | não | sim | não |

**Opções que dependem de capacidade ausente são recusadas com aviso nominal, e o lote prossegue** — nunca são ignoradas em silêncio e nunca causam aborto. Com OpenCode, `--no-skill-dirs`, `--fallback-model` e `--no-cache-tuning` produzem um aviso cada e as funcionalidades correspondentes ficam desativadas para a execução; nenhuma configuração de cache específica de outra ferramenta é repassada ao OpenCode. `--permission-mode` com modo sem equivalente também é recusado com aviso. Do outro lado, `--context-injection` informada para o ClaudeCode é recusada com aviso.

**Permissão durante o lote com OpenCode:** o lote opera com **permissão total**, sobrepondo deliberadamente as regras de permissão configuradas no projeto, inclusive negações explícitas. Sem isso, um projeto que negue a edição de arquivos faria todas as tasks falharem em escrever código. A sobreposição é **relatada nas verificações prévias**, nunca aplicada em silêncio, e vale apenas enquanto o lote executa: **nenhum arquivo é escrito dentro do projeto**, porque a permissão é entregue por um arquivo de apoio mantido em `~/.specifica-br/opencode/` e removido ao final. A razão técnica: na série 2.0 as regras de permissão formam uma lista ordenada em que a última regra que casa vence, e as regras do agente de execução são concatenadas depois das globais, de modo que o agente de permissão total vence qualquer negação do projeto sem nada escrever nele. Regras adicionais informadas por `--allow` são traduzidas para o OpenCode quando têm equivalente, sempre como liberação e nunca como negação; a forma sem equivalente, como as regras de MCP, é recusada com aviso. Nomes de ação vigentes na tradução (caixa ignorada): `shell`, `edit`, `subagent`, `read`, `glob`, `grep`, `webfetch`, `websearch` e `skill`; equivalências da série anterior: `bash` vira `shell`, `task` vira `subagent`, `write` e `patch` viram `edit`, inclusive na forma `Ferramenta(padrao)`, com o padrão repassado sem alteração. Sobre `--permission-mode`: `bypassPermissions` é o comportamento padrão do lote e `acceptEdits` é tratado como permissão total sem aviso, porque em lote não há quem responda a uma pergunta. Desativar o acesso total com `--no-auto-approve` sem informar `--permission-mode` é ERRO no preflight.

**Contrato de execução com OpenCode série 2.0:** cada task executa `opencode run --standalone --format json --model <modelo[#variante]> --agent specifica-executor --auto --title "<título>" "<mensagem>"`, em que a mensagem é o corpo de execução empacotado — o `SKILL.md` da skill `executar-task` publicado no pacote, sem o frontmatter — seguido do caminho da task e, na forma de injeção `prompt`, do destilado do Contexto de Execução. O nível de `--effort` viaja como sufixo `#variante` no `--model`, de forma literal e para qualquer valor: `low` vira `#low`, `medium` vira `#medium`, `xhigh` vira `#xhigh`, e qualquer outro valor (ex.: `default`) também é repassado como veio; nenhum parâmetro separado de variante é emitido. Quem valida a existência da variante é o provedor. Variante recusada pelo provedor repete a task uma única vez sem o sufixo, com aviso nominal — e a repetição é **por valor de esforço recusado**: cada valor distinto recusado ganha sua reexecução única e o sufixo deixa de ser emitido apenas para os valores já recusados, de modo que, com roteamento variando o esforço por task, valores diferentes são tentados e recusados de forma independente. Sem arquivo de roteamento o lote tem um único valor de esforço e o comportamento é o de sempre: uma reexecução e sufixo desabilitado para o restante.

**Processo privado por task e sobrecusto:** o `--standalone` sobe um servidor privado por execução, isolado do serviço compartilhado do usuário: o lote não lê nem depende do estado dele, e um lote em paralelo com uma sessão interativa aberta termina sem interferência em nenhum dos dois lados. O sobrecusto esperado é de cerca de 2,2 s por task (teto de 5 s). O modo fica gravado no registro de execução (`modo_de_execucao`); a saída visível não ganha linha adicional por causa dele.

**Piso de versão do OpenCode:** `2.0.0`, com comportamento de aviso nominal e sem aborto: versão abaixo do piso prossegue com aviso, e versão não reconhecida prossegue com aviso e cabeçalho exibindo `desconhecida`. A versão é extraída como semver limpo (ex.: `2.0.29`).

**Teto de custo:** `--max-budget-usd` é verificado pelo próprio comando, antes de iniciar cada task, para **qualquer ferramenta que reporte custo**. Se o custo acumulado do lote já tiver ultrapassado o teto, a próxima task não é iniciada e o lote encerra com o motivo registrado como orçamento de custo. No ClaudeCode a trava nativa por task continua valendo, e essa verificação atua como rede de segurança adicional. Se a ferramenta reportar custo zero durante todo o lote, o resumo avisa uma única vez que o teto não teve efeito.

**Contexto de Execução no OpenCode:** a construção, o reaproveitamento, o teto de tamanho e `--no-context-pack` são os mesmos de qualquer ferramenta. Muda apenas a forma de entrega, escolhida por `--context-injection`: `prompt`, o padrão, concatena o destilado ao prompt da task e é funcionalmente garantida; `instructions` declara o caminho do destilado na definição do agente de execução e tende a preservar a economia de cache, reduzindo o custo por task. As duas entregam o mesmo conteúdo — a diferença observável está nos contadores de cache e no custo registrados, o que permite compará-las com a própria contabilidade da execução. A forma efetivamente usada aparece no cabeçalho. Com `--no-context-pack`, a opção não tem efeito e o cabeçalho exibe o Contexto de Execução como desligado.

**Tokens de raciocínio e permissões negadas no resumo:** o resumo traz um campo de tokens de raciocínio, somado ao total de tokens da execução; para ferramentas que não relatam esse dado, como o ClaudeCode, o campo aparece como `nao reportado`, nunca como zero. A mesma regra vale para permissões negadas: com OpenCode o campo aparece como `n/d`, e o comando nunca afirma que houve zero negações nem estima o número a partir de mensagens de erro.

**Contabilidade parcial:** se parte da saída estruturada de uma task for ilegível, a task é contabilizada com o que pôde ser lido e o comando avisa que a contabilidade pode estar subestimada, em vez de descartar a task ou zerar seus números.

### `specifica-br telemetria`

Registra e consolida localmente as quatro etapas do ciclo SDD, com tentativas,
retomadas, importação de sessões Codex/Claude Code/OpenCode e métricas de cobertura.
Não envia dados remotamente nem persiste conteúdo das sessões. Totais incompletos
são identificados como parciais.

```bash
specifica-br telemetria --help
specifica-br telemetria relatorio --feature specs/features/minha-feature --json
```

Consulte o [guia de telemetria](src/assets/boilerplate/telemetria.md) para formatos,
vínculos, marcos e exclusão seletiva. O guia também é distribuído no pacote npm em
`dist/boilerplate/telemetria.md`.

### `specifica-br config`

Exibe e altera três preferências gravadas em `~/.specifica-br/config.json`: o **layout** e o **estilo de cabeçalho** (preferências únicas por máquina, valem para todos os projetos) e a **ferramenta de IA** (registrada **por projeto**). O padrão de layout é `coluna` e o padrão de cabeçalho é `painel`.

Sem argumentos, o comando exibe a configuração vigente e abre um **carrossel interativo de três etapas**, uma opção por vez, navegável pelas setas ↑/↓ (a navegação é cíclica), com contador de posição e pré-visualização em cada cartão: primeiro o layout, com pré-visualização dos quatro; depois o estilo do cabeçalho, com pré-visualização das três formas; por último a **ferramenta de IA do projeto**, com os cinco cartões em linha. `Enter` aplica o cartão e avança — cada etapa grava ao ser confirmada, com um `[OK]` imediato; `Esc` ou `Ctrl+C` encerra o fluxo mantendo o que as etapas anteriores já gravaram. Os cartões de ferramenta sem contrato de execução validado nesta versão (Cursor, Gemini CLI e Kiro) aparecem desabilitados, com o aviso nominal.

```bash
specifica-br config                       # exibe a configuração e abre o carrossel: layout, cabecalho e ferramenta
specifica-br config layout <nome>         # grava o layout, sem interação
specifica-br config cabecalho <estilo>    # grava o estilo do cabeçalho: painel, regua ou compacto, sem interação
specifica-br config ferramenta <slug>     # grava a ferramenta do projeto atual, sem interação
```

O estilo do cabeçalho decide como o comando `executar-tasks` apresenta os dados de abertura do lote, em uma de três formas: `painel`, um quadro emoldurado, que é o padrão; `regua`, blocos separados por uma régua horizontal; e `compacto`, uma linha condensada. A escolha é independente do layout.

Sem terminal interativo, `specifica-br config` sem argumentos apenas exibe a configuração vigente e encerra. **Não há configuração dentro do repositório do usuário**, nem opção de linha de comando para trocar o layout numa execução isolada.

### `specifica-br upgrade`

Atualiza a CLI para a versão mais recente do NPM.

```bash
specifica-br upgrade
```

#### Requisitos

- **npm instalado:** O comando npm deve estar disponível no sistema
- **Permissões:** Dependendo do sistema operacional, pode ser necessário executar com permissões elevadas

#### Instruções por Plataforma

**Windows:**

- Execute o comando normalmente
- Se receber erro de permissão, clique com botão direito no terminal/CMD e selecione "Executar como administrador"
- Alternativamente, abra PowerShell como administrador e execute o comando

**Linux:**

- Execute o comando normalmente
- Se receber erro de permissão, use `sudo`:
  ```bash
  sudo specifica-br upgrade
  ```

**MacOS:**

- Execute o comando normalmente
- Se receber erro de permissão, use `sudo`:
  ```bash
  sudo specifica-br upgrade
  ```

#### Exemplos

**Atualização bem-sucedida:**

```bash
$ specifica-br upgrade

Verificando instalação do npm...

✓ npm encontrado.

Atualizando specifica-br para a versão mais recente...
Executando: npm i -g specifica-br@latest

[output do npm]

✓ specifica-br atualizado com sucesso!
```

**Erro de permissão no Windows:**

```bash
$ specifica-br upgrade

✗ Permissão negada.
Execute como administrador (clique com botão direito > Executar como administrador)
```

**Erro de permissão no Linux/MacOS:**

```bash
$ specifica-br upgrade

✗ Permissão negada.
Execute: sudo specifica-br upgrade
```

**npm não encontrado:**

```bash
$ specifica-br upgrade

✗ npm não encontrado.
Instale Node.js e npm em: https://nodejs.org
```

#### Logs

Em caso de erro, um log detalhado será gerado no diretório `/logs` do pacote, com formato `log_yyyy_MM_dd_hh_mm_ss.txt`. O caminho completo do log será exibido na mensagem de erro.

**Caminhos de Log por Plataforma:**

- **Windows:** `C:\Users\[usuario]\AppData\Roaming\npm\node_modules\specifica-br\logs\log_2026_02_18_14_30_15.txt`
- **Linux/MacOS:** `/usr/local/lib/node_modules/specifica-br/logs/log_2026_02_18_14_30_15.txt` (ou caminho semelhante, dependendo da instalação)

## Sistema de Notificações de Atualização

A CLI `specifica-br` verifica automaticamente se há atualizações disponíveis no NPM durante a execução dos comandos habilitados.

### Como Funciona

1. Ao executar um comando habilitado (ex: `init`, `help`, `upgrade`), a CLI verifica se existe uma versão mais recente no NPM
2. A verificação é assíncrona e não afeta o tempo de execução do comando
3. Se uma nova versão estiver disponível, uma notificação será exibida ao final do output
4. Funciona em Windows, Linux e MacOS

### Notificação de Atualização

Quando uma nova versão estiver disponível, você verá uma mensagem como esta:

```
 Update disponível 

1.0.0 → 1.1.0

Run specifica-br upgrade (em algum projeto)
Run npm i -g specifica-br para atualizar
```

### Comandos que Exibem Notificações

Por padrão, os seguintes comandos verificam atualizações:
- `init` - Inicializa estrutura SDD
- `help` - Exibe informações de ajuda
- `upgrade` - Atualiza a CLI

**Nota:** A lista de comandos pode ser configurada editando o arquivo `settings.json`.

### Configuração de Comandos Habilitados

Você pode configurar quais comandos da CLI devem verificar atualizações editando o arquivo de configuração.

#### Arquivo de Configuração

O arquivo `settings.json` está localizado no diretório `assets` do pacote.

**Caminho por Plataforma:**

- **Desenvolvimento:** `src/assets/settings.json` (no diretório do projeto)
- **Instalação Global:**
  - **Windows:** `C:\Users\[usuario]\AppData\Roaming\npm\node_modules\specifica-br\dist\assets\settings.json`
  - **Linux:** `/usr/local/lib/node_modules/specifica-br/dist/assets/settings.json`
  - **MacOS:** `/usr/local/lib/node_modules/specifica-br/dist/assets/settings.json`

#### Estrutura do Arquivo

```json
{
  "enabledUpgradeCommands": ["init", "help", "upgrade"]
}
```

#### Modificando a Configuração

**Para habilitar verificação em um comando:**

Adicione o nome do comando ao array `enabledUpgradeCommands`:

```json
{
  "enabledUpgradeCommands": ["init", "help", "upgrade", "generate"]
}
```

**Para desabilitar verificação em um comando:**

Remova o nome do comando do array `enabledUpgradeCommands`:

```json
{
  "enabledUpgradeCommands": ["init", "help"]
}
```

**Para desabilitar todas as verificações:**

Use um array vazio:

```json
{
  "enabledUpgradeCommands": []
}
```

#### Editando o Arquivo de Configuração

**Windows (PowerShell):**
```powershell
notepad "C:\Users\[usuario]\AppData\Roaming\npm\node_modules\specifica-br\dist\assets\settings.json"
```

**Windows (CMD):**
```cmd
notepad "C:\Users\[usuario]\AppData\Roaming\npm\node_modules\specifica-br\dist\assets\settings.json"
```

**Linux/MacOS (Nano):**
```bash
nano /usr/local/lib/node_modules/specifica-br/dist/assets/settings.json
```

**Linux/MacOS (Vim):**
```bash
vi /usr/local/lib/node_modules/specifica-br/dist/assets/settings.json
```

**Nota:** Dependendo de como o npm está configurado, o caminho de instalação pode variar. Execute `npm root -g` para verificar o caminho global de node_modules no seu sistema.

#### Fallback

Se o arquivo `settings.json` não for encontrado ou estiver inválido, a CLI usará a configuração padrão:
```json
{
  "enabledUpgradeCommands": ["init", "help", "upgrade"]
}
```

### Compatibilidade

Este sistema funciona nativamente em todos os sistemas operacionais:
- ✅ Windows (10, 11)
- ✅ Linux (Ubuntu, Debian, Fedora, etc.)
- ✅ MacOS (todas as versões suportadas pelo Node.js)

## Workflow SDD Completo

O workflow completo de Spec Driven Development é composto por 7 etapas:

### 1. Inicialização

```bash
specifica-br init
```

Instala as 9 skills no diretório global da ferramenta de IA (uma vez por máquina). Os
templates ficam embutidos nas próprias skills; use `--templates` para copiá-los também
em `specs/templates/` no projeto, e `--local` para instalar tudo dentro do projeto atual.

### 2. Definição do Contexto

Peça à sua ferramenta de IA para usar a skill conforme o tipo do seu projeto:

**Projeto Novo (Green Field):**
```bash
skill gerar-visao [sua ideia]
```

Define a Fundação do projeto (Contexto + Stack Tecnológica).
- **Role:** Product Manager + Tech Lead
- **Foco:** Visão macro e estratégica
- **Resultado:** `specs/core/product_vision.md` (visão de negócio) e `specs/core/architecture.md` (arquitetura técnica)

**Projeto em Desenvolvimento (Brown Field):**
```bash
skill gerar-contexto
```

Analisa o código existente e INFERE o contexto.
- **Role:** Engenheiro Senior + Arquiteto
- **Foco:** Análise automática do código base
- **Resultado:** `specs/core/product_vision.md` (inferida do código) e `specs/core/architecture.md` (com níveis de confiança)

### 3. Geração de PRD

```bash
skill gerar-prd [sua ideia]
```

Define requisitos funcionais e regras de negócio da feature.

### 4. Geração de Tech Spec

```bash
skill gerar-techspec [caminho do prd]
```

Define arquitetura técnica, componentes e plano de implementação.

Antes da entrevista técnica, a skill levanta o inventário de skills e MCPs disponíveis nos escopos de projeto e global, carrega os itens pertinentes e os utiliza na elaboração do documento. A Tech Spec gerada contém a seção `9. Skills e MCPs Utilizados`, que registra nome, tipo (SKILL ou MCP), origem (PROJETO ou GLOBAL), situação e quais seções ou decisões cada item embasou. Quando nenhum item é aplicável, a seção registra a ausência com justificativa.

### 5. Geração de Tarefas

```bash
skill gerar-tasks [caminho do prd] [caminho do tech spec]
```

Decompõe o plano técnico em tarefas executáveis. Antes da publicação, a skill verifica as regras locais aplicáveis e simula a execução na ordem do índice. A seção 4 registra os arquivos exigidos pelas regras e as interfaces compartilhadas entre tasks. O validador compara essas declarações com os passos, as permissões e as entregas das outras tasks. Também verifica as seções citadas da Tech Spec. A revisão independente procura omissões e confirma se as interfaces permitem cumprir as garantias exigidas. Decisões pendentes ficam no rascunho até serem resolvidas durante o planejamento.

Se a revisão independente ficar incompleta, a skill mantém os rascunhos e apresenta uma prévia com as tasks, as divergências CORE, o resultado da validação local e as pendências por ID. O pedido de `DE ACORDO` só ocorre após a revisão independente de todas as tasks, a resolução das pendências e a validação da versão revisada.

A skill executa sua própria varredura de skills e MCPs, independente da Tech Spec, e seleciona por relevância os itens pertinentes a cada task. Cada arquivo de task gerado contém a seção `9. Skills e MCPs`, com os itens rastreáveis por checkbox e cinco campos obrigatórios por item: nome, tipo (SKILL ou MCP), origem (PROJETO ou GLOBAL), motivo da seleção e passos do plano de execução em que o item deve ser aplicado. Quando nenhum item é aplicável à task, a seção registra a ausência com justificativa.

A skill também cruza automaticamente as decisões registradas no PRD e na Tech Spec com os documentos CORE do projeto, antes do checkpoint de aprovação do plano de tarefas e sem exigir flag ou argumento adicional. São inspecionados quatro alvos: `specs/core/product_vision.md`, `specs/core/architecture.md`, `README.md` e o guia de agentes da raiz (`AGENTS.md` ou, quando ausente, `CLAUDE.md`). Cada diferença encontrada vira uma divergência identificada por `DIV-XXX`, com documento alvo, seção afetada, evidência citando o trecho de origem no PRD ou na Tech Spec e categoria. As divergências são classificadas em **EVOLUÇÃO**, quando o documento apenas omite a decisão, e **CONFLITO**, quando o documento afirma explicitamente algo incompatível com ela; os conflitos aparecem em destaque, no topo da lista. A aprovação é explícita e item a item, no mesmo checkpoint em que o plano de tarefas é submetido ao "DE ACORDO": divergência não aprovada não gera trabalho e nenhum documento é alterado durante a geração de tarefas. Havendo divergências aprovadas, é gerada uma única task de sincronização, acrescentada ao final da lista de tarefas, com uma sub-tarefa por documento impactado; sua execução edita apenas as seções divergentes e atualiza a linha **Data** dos documentos que possuem tabela de metadata. Projetos que não possuem documentos CORE seguem o fluxo sem etapa adicional, sem pergunta e sem erro.

### 6. Execução de Tarefas

```bash
skill executar-task [caminho da task]
```

Implementa cada tarefa individualmente seguindo a especificação.

Para rodar todas as tasks de uma feature de uma vez, sem invocar a ferramenta de IA task a task manualmente, use a forma em lote:

```bash
specifica-br executar-tasks [diretório da feature] --model <modelo> --effort <nível>
```

Ela percorre os `task-*.md` na ordem numérica, pula os que já estão `DONE`, grava os registros em `~/.specifica-br/logs/<projeto>/` e não escreve nada dentro do projeto. Ver `specifica-br executar-tasks` em **Comandos Básicos** para todas as opções.

Antes de qualquer implementação, o comando carrega as skills e verifica os MCPs declarados na seção 9 da task. Um item indisponível não interrompe a execução: o comando informa a indisponibilidade, registra o fato e prossegue. Ao final, as Notas de Execução da task recebem a evidência de uso, com cada item declarado classificado em uma de três situações: CARREGADO E UTILIZADO, CARREGADO E NAO UTILIZADO (com justificativa) ou INDISPONIVEL. O registro completo é condição para marcar a task como concluída.

### 7. Code Review

```bash
skill realizar-codereview
```

Realiza code review do código implementado.

## Estrutura do Projeto

A partir da versão 2.0, a distribuição é **exclusiva de skills**: as 9 skills ficam no **diretório global do usuário** — instaladas uma única vez por máquina. Os templates ficam embutidos nas próprias skills; `specs/templates/` no projeto é opt-in (`init --templates`).

**Estrutura do projeto após `specifica-br init --templates`** (sem a flag, `specs/` não recebe templates):

```
seu-projeto/
└── specs/
    └── templates/
        ├── prd-template.md
        ├── techspec-template.md
        ├── task-template.md
        ├── tasks-template.md
        ├── architecture-template.md
        ├── product_vision-template.md
        └── codereview-template.md
```

**Diretórios globais por ferramenta e sistema operacional:**

| Ferramenta | Skills (Linux/macOS) | Skills (Windows) |
|:---|:---|:---|
| ClaudeCode | `~/.claude/skills/` | `%USERPROFILE%\.claude\skills\` |
| Cursor | `~/.cursor/skills/` | `%USERPROFILE%\.cursor\skills\` |
| Gemini CLI | `~/.agents/skills/` | `%USERPROFILE%\.agents\skills\` |
| Kiro | `~/.kiro/skills/` | `%USERPROFILE%\.kiro\skills\` |
| OpenCode | `~/.agents/skills/` | `%USERPROFILE%\.agents\skills\` |
| Codex | `~/.agents/skills/` | `%USERPROFILE%\.agents\skills\` |

`~` e `%USERPROFILE%` correspondem a `/home/usuario` (Linux), `/Users/usuario` (macOS) e `C:\Users\usuario` (Windows 10/11).

**Estrutura no projeto com `--local`:**

Com `specifica-br init --local`, as skills voltam para dentro do projeto, nos diretórios de skills de cada ferramenta selecionada (Gemini CLI, OpenCode e Codex compartilham `.agents/skills/`):

```
seu-projeto/
├── .claude/
│   └── skills/          (quando ClaudeCode é selecionada)
│       └── ... (as 9 skills)
├── .agents/
│   └── skills/          (Gemini CLI, OpenCode e Codex)
│       ├── executar-task/
│       │   └── SKILL.md
│       ├── gerar-prd/
│       │   └── SKILL.md
│       └── ... (as 9 skills)
└── specs/
    └── templates/ (apenas com --templates)
```

**Skills disponíveis (9):**
1. `executar-task` - Skill de execução de um task-N.md pendente, com contrato de execução e certificação de conclusão
2. `gerar-prd` - Skill do fluxo de PRD (discovery, entrevista, quality gate e validador)
3. `gerar-techspec` - Skill do fluxo de Tech Spec (varredura de contratos e validador)
4. `gerar-tasks` - Skill do fluxo de tarefas (atomicidade, rastreabilidade e validador)
5. `gerar-visao` - Skill do fluxo de visão de produto para projetos novos
6. `gerar-contexto` - Skill do fluxo de inferência de contexto para projetos existentes
7. `realizar-codereview` - Skill do protocolo de code review com veredito
8. `product-manager` - Skill especializada para criar PRDs, definindo requisitos funcionais, regras de negócio e critérios de aceitação
9. `techspec-generator` - Skill especializada para criar Tech Specs, definindo arquitetura técnica, componentes e plano de implementação

**Templates disponíveis (7):**
1. `prd-template.md` - Template de PRD
2. `techspec-template.md` - Template de Tech Spec
3. `task-template.md` - Template de Task
4. `tasks-template.md` - Template de Tasks
5. `architecture-template.md` - Template de Arquitetura/Contexto
6. `product_vision-template.md` - Template de Visão de Produto
7. `codereview-template.md` - Template de Code Review

## Opções Globais

- `-V, --version`: Exibe o número da versão
- `-h, --help`: Exibe ajuda para o comando

## Opções por Comando

- `init --local`: Instala as skills no projeto atual em vez do diretório global
- `executar-tasks`: `--tool`, `--model` (**obrigatória sem roteamento**), `--effort` (**obrigatória sem roteamento**), `--fallback-model`, `--auto-approve` (`true`), `--no-auto-approve`, `--permission-mode`, `--no-skill-dirs`, `--max-budget-usd` (`0`), `--window-budget-tokens` (`0`), `--stop-on-failure`, `--sleep` (`0`), `--no-cache-tuning`, `--no-context-pack`, `--context-injection` (`prompt`), `--max-wait` (`6h`), `--no-wait-on-limit` (espera ligada), `--pack-max-tokens` (`0`), `--pack-timeout` (`900`), `--tasks`, `--allow`, `--preflight`, `--skip-preflight`, `--require-cmd`, `--mcp-timeout` (`15`), `--no-mcp-check`, `--dry-run`, `--yes`/`-y` (`false`) — ver a tabela completa em **Comandos Básicos**
- `config [chave] [valor]`: sem argumentos exibe a configuração e abre o carrossel interativo — layout, estilo de cabeçalho e ferramenta do projeto, um cartão por vez com pré-visualização; `config layout <nome>`, `config cabecalho <estilo>` e `config ferramenta <slug>` gravam sem interação

## Desenvolvimento

### Requisitos

- Node.js 18 ou superior
- npm 8 ou superior
- Git

### Setup

```bash
git clone https://github.com/everfranca/specifica-br.git
cd specifica-br
npm install
```

### Scripts npm

| Script | O que faz |
|:---|:---|
| `npm run build` | Compila o TypeScript para `dist/`, copia os assets e adiciona o shebang ao ponto de entrada |
| `npm run dev` | Compila e executa a CLI a partir de `dist/` |
| `npm start` | Executa a CLI já compilada |
| `npm run build:tests` | Compila o projeto e a suíte de testes (`tsconfig.test.json`) |
| `npm test` | Compila e roda os testes no runner nativo do Node, com cobertura |
| `npm run test:watch` | Roda os testes em modo watch |
| `npm run copy:assets` | Copia `src/assets/` para `dist/` |
| `npm run add:shebang` | Insere o shebang em `dist/index.js` |

### Testes

A suíte usa o runner nativo do Node (`node --test`), sem framework externo. Os arquivos ficam em `tests/`, espelhando a estrutura de `src/`.

```bash
npm test

# Um arquivo específico
node --test tests/utils/nome-do-servico.test.js

# Filtrando por nome do teste
node --test --test-name-pattern="descrição do teste" "tests/**/*.test.js"
```

### Estrutura de `src/`

```
src/
├── commands/          # Comandos da CLI
├── utils/             # Funções e serviços utilitários
│   ├── terminal/      # Primitivas de terminal (cor, glifo, banner, spinner)
│   ├── layouts/       # Estratégias dos layouts de exibição
│   └── tool-adapters/ # Adapters de capacidades por ferramenta de IA
├── types/             # Definições de tipos TypeScript
├── assets/            # Arquivos estáticos incluídos no pacote (templates, boilerplate, JSON)
└── index.ts           # Ponto de entrada principal
```

Arquivos estáticos precisam ser acessados por caminho relativo ao pacote instalado (`__dirname`, `path.resolve()`), nunca por caminhos que só existem no ambiente de desenvolvimento. As demais diretrizes de estilo, nomenclatura e idioma estão em [AGENTS.md](AGENTS.md).

## Publicação

### Os dois READMEs

O repositório mantém dois READMEs versionados, para dois públicos diferentes:

| Arquivo | Público | Conteúdo |
|:---|:---|:---|
| `README.md` (raiz) | GitHub | Documentação completa: workflow, todos os comandos e opções, arquitetura, desenvolvimento e publicação |
| `docs/README.npm.md` | npm | Versão enxuta: pitch, instalação, quick start, comandos resumidos e link para o GitHub |

O npm sempre publica o `README.md` da raiz do pacote, ignora o campo `files` para esse arquivo e renderiza apenas ele na página do registry — não há como apontar o npm para outro arquivo. Por isso os dois são trocados automaticamente durante o empacotamento.

**O README exibido na página do npm é gerado a partir de `docs/README.npm.md`.** Alterações destinadas ao registry devem ser feitas nesse arquivo; editar o `README.md` da raiz não muda a página do npm.

### O mecanismo de swap

O script [`scripts/swap-readme.js`](scripts/swap-readme.js) é Node puro, sem dependências e sem chamadas de shell, portanto funciona igual em Windows, Linux e macOS. Ele tem dois modos:

```bash
node scripts/swap-readme.js --npm       # guarda o README do GitHub em .readme-github.bak.md e aplica o do npm
node scripts/swap-readme.js --restore   # restaura o README do GitHub e remove o backup
```

Os dois modos estão ancorados no ciclo de vida do npm:

```json
"prepack": "node scripts/swap-readme.js --npm",
"postpack": "node scripts/swap-readme.js --restore"
```

`prepack` e `postpack` são o par correto porque cobrem os dois comandos que geram tarball:

- `npm publish` executa `prepublishOnly`, `prepack`, `prepare`, `postpack`, `publish`, `postpublish`
- `npm pack` executa `prepack`, `prepare`, `postpack`

`prepublishOnly` não serve para restaurar, por não rodar no `npm pack`, e `prepare` também roda em `npm install` local, o que dispararia o swap fora de hora. Como o `postpack` roda depois do tarball já estar montado e antes do envio, o pacote publicado leva a versão npm do README e o repositório volta ao estado original.

O backup `.readme-github.bak.md` é ignorado pelo Git.

### Recuperação de swap travado

Se o empacotamento falhar entre `prepack` e `postpack`, o `postpack` não roda e o `README.md` da raiz fica com a versão do npm, com o backup ainda presente. O script detecta esse estado: uma nova execução de `--npm` é recusada, para não sobrescrever o backup legítimo com o README errado.

Para sair desse estado:

```bash
node scripts/swap-readme.js --restore
git status
```

Se o backup tiver sido perdido e o `README.md` da raiz estiver com a versão do npm, recupere pelo Git:

```bash
git checkout -- README.md
rm -f .readme-github.bak.md
```

### Verificando antes de publicar

```bash
npm pack
tar -tf specifica-br-<versão>.tgz
```

O tarball deve conter apenas `dist/**/*`, `package.json`, `README.md` e `LICENSE` — sem `scripts/`, sem `docs/` e sem o backup. Após o `npm pack`, `git status` precisa ficar limpo.

## Licença

MIT

## Suporte

**Instalei o pacote, mas as skills não aparecem na minha ferramenta de IA.** O `npm install` entrega apenas a CLI. Execute `specifica-br init` para instalar as skills.

Para mais informações, use:

```bash
specifica-br help --completo
```

## Contexto por task e experimentos locais

```bash
specifica-br executar-tasks minha-feature --tool codex --model gpt-5 --effort medium --context-strategy selected --dry-run
specifica-br telemetria relatorio --feature minha-feature --comparar-contextos
specifica-br telemetria relatorio --feature minha-feature --comparar-contextos --json
```

A CLI aceita o diretório ou o nome em `specs/features`. Sem roteamento, informe modelo e esforço.
O modo `--dry-run` mostra referências, lacunas e estimativas sem enviar a task.

| Estratégia | Fonte inicial |
| --- | --- |
| shared | Pacote compartilhado atual, padrão. O tamanho pode ficar indisponível antes da geração. |
| directed | Leitura das fontes, sem pacote. Também ativado por `--no-context-pack`. |
| authored | Subseção `### Contexto específico` da task. |
| selected | Trechos literais das definições e dependências vinculadas no Markdown. |
| hybrid | selected com seções de invariantes compartilhadas da arquitetura, PRD e TechSpec. |

Reserve as opções de construção e injeção por arquivo para shared. Nos demais modos, a CLI orienta o executor a ignorar qualquer pacote existente. A leitura autônoma depende do cumprimento do procedimento pela ferramenta.

Identifique cada definição com seu ID no título e registre os vínculos em `## Rastreabilidade`. Em documentos legados use IDs ou links como `[Contrato](techspec.md#contrato-de-entrada)`. A cada tentativa a CLI verifica novamente as fontes. Se necessário, amplie para a seção com subseções e depois para o documento integral, registre os motivos na §8 e resolva ambiguidades antes da certificação. Nenhum limite de tokens autoriza omitir requisitos.

Compare as mesmas tasks na mesma revisão inicial, ferramenta, modelo e esforço. Confira lacunas, testes e certificação antes dos tokens e do custo. A construção do pacote integra o consumo uma vez, no grupo que a executou. Consultas e testes declarados vêm da §8. Valores nulos são indisponíveis. A estimativa documental usa quatro bytes por token e não mede consumo. Simulações ficam fora dos totais reais. A redução de 25,9% é apenas uma referência experimental.
