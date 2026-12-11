# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui, da versão mais recente para a mais
antiga.

## 2.0.0

### Breaking change: camada de comandos removida

* A versão 2.0 assume publicamente a quebra de compatibilidade: a troca é direta, sem
  período de transição e sem convivência entre comandos e skills.
* A camada de comandos customizados sai do pacote: a distribuição do fluxo SDD é
  exclusiva por skills. São 9 skills distribuídas (as 8 existentes mais a nova skill
  `executar-task`, conversão do comando monolítico) para os 6 harnesses mapeados;
  nenhuma instalação grava comandos em diretórios de comandos das ferramentas.
* O lote `executar-tasks` fica desacoplado de comandos: cada task é invocada com o corpo
  de execução empacotado — o `SKILL.md` da skill `executar-task` publicado no próprio
  pacote, sem o frontmatter — seguido do caminho da task. A dependência externa
  obrigatória do lote passa a ser exclusivamente a CLI da ferramenta de IA no PATH, e o
  **Codex** passa a ter contrato de execução validado, ao lado de ClaudeCode e OpenCode.
* A resolução da ferramenta do lote passa a ser, nesta ordem: `--tool`, ferramenta
  registrada para o projeto e escolha interativa. A detecção automática pelos diretórios
  do projeto foi removida.
* O `init`, em modo global, oferece uma única vez por máquina a remoção dos comandos
  legados da série 1.x dos diretórios globais, com marcador persistente em
  `~/.specifica-br/config.json`; o modo `--local` não acessa nenhum diretório global.
* **Migração da série 1.x:** atualize o pacote, execute `specifica-br init` global e
  aceite a limpeza dos comandos legados oferecida na primeira execução.

### `--effort` literal no OpenCode

* O valor de `--effort` passa a viajar como sufixo `#<valor>` do `--model` sem tradução, para qualquer
  nível: `low` vira `#low` (antes `#minimal`), `xhigh` vira `#xhigh` (antes `#high`) e `medium` vira
  `#medium` (antes ia sem sufixo). O valor digitado é o que chega à ferramenta.
* Variante recusada pelo provedor mantém o comportamento já existente: a task é repetida uma única vez
  sem o sufixo, com aviso nominal, e o lote prossegue sem sufixo. Por isso, em provedores que não
  expõem a variante `medium` (ex.: `zai-coding-plan/glm-5.4`), `--effort medium` gasta uma tentativa
  recusada, sem consumo de tokens, antes de seguir sem esforço.
* No Claude Code nada muda: o valor já seguia cru em `--effort`.

### `--auto-approve` por padrão em todas as ferramentas

* O acesso total sem prompts de permissão passa a ser o default do lote para todas as ferramentas.
  Antes era `true` fixo apenas no Codex e `false` nas demais, o que fazia o preflight reprovar o lote
  com "nenhuma permissao concedida" sempre que a flag não vinha na linha de comando.
* A nova `--no-auto-approve` desativa o acesso total; nesse caso, sem `--permission-mode`, o preflight
  reprova com mensagem atualizada. O registro `run_start` continua gravando `auto_approve` com o valor
  efetivo e a confirmação pré-lote segue exibindo o aviso de acesso total.

### Tetos de tokens do Contexto de Execução removidos

* `--pack-max-tokens` passa a defaultar `0` (sem teto): o destilado pode exceder 8.000 tokens sem
  aviso. Informado, o teto volta a valer como aviso e registro `pack_over_ceiling`, sem abortar.
* O prompt de destilação perde o orçamento interno (alvo de 3.500 + 1.200 tokens por contrato, teto
  de 1,3x e a ordem de corte mapa e prosa): a seção de invariantes preserva tudo, sem cortes, e a
  linha `Tamanho` sai do template. Aplicado nas duas fontes: `scripts/context-pack/` e a cópia
  embutida no binário.

### Skills: continuidade da TechSpec e pré-autorização da execução

* `gerar-techspec` 0.7.2: nova regra de continuidade automática no Passo 4 — fechadas as lacunas
  ALTO/MÉDIO, o mesmo turno segue para geração, gate e validador até exit 0; proibido encerrar o
  turno pedindo permissão para continuar. Corrige a parada após as rodadas de perguntas, que exigia
  provocação do usuário para concluir a Tech Spec.
* `executar-task` 1.1.0: pré-autorização para comandos de build, teste e ambiente de teste exigidos
  pela task (docker compose, banco de teste, migrations, runners) — executar sem pedir permissão ao
  usuário, perguntando apenas para ação fora do escopo. O Passo 5 passa a listar os três alvos
  obrigatórios (checkboxes do task-N.md, campo Status IN_PROGRESS para DONE na tabela de metadata e a
  linha no tasks.md) e proíbe encerrar o turno com a atualização pendente.

## 1.13.0

### `--effort` com valor livre (pass-through de variante)

* `executar-tasks` aceita qualquer valor em `--effort`, além dos cinco níveis canônicos
  (`low`, `medium`, `high`, `xhigh`, `max`): qualquer outro valor é repassado verbatim como
  variante do provedor. Motivo: modelos expõem variantes que não têm nível canônico correspondente
  (o GLM 5.3 expõe `Default`; o Opus 5.5, não) e não há como consultar previamente as variantes de
  cada modelo.
* No OpenCode, `--effort default` viaja como sufixo `#default` no `--model`. Variante recusada pelo
  provedor mantém o comportamento já existente: a task é repetida uma única vez sem o sufixo, com
  aviso nominal, e o lote prossegue.
* No Claude Code o valor segue cru em `--effort`; quem valida é a própria CLI.
* A opção continua obrigatória e sem valor padrão; valor vazio ou com `#` é recusado na validação
  local, porque `#` corromperia a montagem `modelo#variante`.
* Mensagem de obrigatoriedade reescrita para citar a variante do provedor como forma aceita.

## 1.12.0

### Comandos convertidos em skills

* Os fluxos `gerar-prd`, `gerar-techspec`, `gerar-tasks`, `gerar-visao`, `gerar-contexto` e
  `realizar-codereview` passam a viver em `skills/` como fonte única (`SKILL.md` + `assets/` +
  `scripts/validar-*.mjs` + `references/`). Os arquivos em `commands/` viram dispatchers finos
  regenerados em build time por `scripts/gerar-dispatchers.mjs`; o build falha se o dispatcher
  commitado divergir da skill.
* `executar-task` permanece comando integral, sem skill correspondente, por exigência do
  `opencode run --command` e do preflight do lote.
* Templates embutidos nos `assets/` de cada skill. `specs/templates/` no projeto passa a ser
  opt-in via `specifica-br init --local --templates`; o template do projeto, quando existe,
  prevalece sobre o da skill. Projetos legados continuam funcionando.

### Inicialização e ferramentas

* Nova opção `init --templates` para copiar os 7 templates para `specs/templates/` do projeto.
* Novo mapeamento da ferramenta `Codex` (apenas skills em `~/.agents/skills/`, sem diretório
  global de comandos). `Gemini CLI`, `OpenCode` e `Codex` compartilham `~/.agents/skills/`
  em uma única gravação.
* Preflight do lote (grupo B) aceita `skills/executar-task/SKILL.md` como candidato, mantendo
  `commands/executar-task.md` como forma primária.
* `help` atualizado com `Codex`, `--templates` e descrição atual do `upgrade`.

### Build

* `npm run build` passa a rodar `node scripts/gerar-dispatchers.mjs` antes de copiar os assets.
* `add:shebang` passa a usar `node scripts/adicionar-shebang.mjs` em vez de `sed`, com
  comportamento idêntico no Linux, macOS e Windows.

## 1.11.0

* Melhorias visuais na sessão de configurações.

## 1.10.0

### Quebras de compatibilidade

Duas mudanças de linha de comando quebram invocações existentes do `executar-tasks`. Em versionamento
semântico estrito elas exigiriam uma versão maior; a escolha por versão menor foi tomada
deliberadamente, com essa informação na mesa.

**1. `--model` e `--effort` passam a ser obrigatórias.**

Antes elas tinham valor padrão embutido (`sonnet` e `medium`). Escolher com que modelo e com que
esforço um lote inteiro vai rodar é decisão de quem paga a conta, e um valor padrão embutido tomava
essa decisão em silêncio. A ausência de qualquer uma das duas agora é erro de validação, com
mensagem que traz o exemplo de invocação, antes de a ferramenta de IA ser chamada.

```
Antes:  specifica-br executar-tasks specs/features/minha-feature
Depois: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium
```

**2. `--pack-model` e `--pack-effort` foram removidas.**

O Contexto de Execução passa a ser construído com o modelo e o esforço do lote. Manter as opções
preservaria a possibilidade de o destilado ser construído por um modelo mais fraco do que o que o
consome, sem que a saída informasse a divergência. Não há sinônimo nem aviso de descontinuação: as
duas opções são recusadas pelo interpretador de linha de comando, que nomeia a opção recusada.
`--pack-max-tokens` permanece, por ser grandeza que não duplica nenhuma opção do lote.

```
Antes:  specifica-br executar-tasks specs/features/minha-feature --model opus --effort high --pack-model sonnet --pack-effort low
Depois: specifica-br executar-tasks specs/features/minha-feature --model opus --effort high
```

### Espera pela renovação da cota

* Nova opção `--max-wait <duracao>`, padrão `6h`, teto absoluto de `12h`. Formas aceitas: `90`
  (segundos), `30m`, `6h`, `1h30m`. Valor acima do teto é recusado na validação, não reduzido em
  silêncio.
* Nova opção `--no-wait-on-limit`. **A espera é ligada por padrão**: ao esbarrar no limite de uso da
  ferramenta, o lote aguarda a renovação da cota e retoma a task barrada, em vez de encerrar. A opção
  restaura o encerramento no primeiro limite.
* A tentativa barrada por limite não conta como task executada nem como erro — ela não rodou. Os
  tokens que ela consumiu continuam somados. A task é reenviada do início, com aviso, porque a
  tentativa barrada pode ter deixado arquivos alterados.
* O contador da janela de execução é renovado ao retomar: uma espera bem-sucedida significa que a
  janela do provedor foi renovada. Os totais do resumo continuam somando o lote inteiro.
* A interrupção pelo usuário (Ctrl+C) é atendida também durante a espera.

### Apresentação

* Nova chave de configuração `cabecalho`, com padrão `painel`: `specifica-br config cabecalho
  <painel|regua|compacto>`, ou pela seleção interativa de `specifica-br config`, com prévia das três
  formas. O estilo do cabeçalho é preferência da máquina, escolhida uma vez, e não opção de linha de
  comando.
* Abertura do lote em cabeçalho, nas três formas. Abaixo de 60 colunas as três degradam para a forma
  compacta.
* Rótulos de estado sem preenchimento interno (`[OK]`, `[AVISO]`, `[ERRO]`, `[INFO]`), alinhados numa
  calha de 7 colunas. O alinhamento é texto neutro, escrito fora da marcação de cor.
* Indicador de progresso em barra pulsante, de largura constante, com estado próprio de espera.
* Durações em forma humana e inteiros com separação de milhar pt-BR na linha de fim de task e no
  resumo final. O registro de execução em disco continua com durações numéricas e cruas: dado de
  auditoria não se formata.
* O Contexto de Execução informa o modelo efetivamente usado na construção do destilado, quando a
  ferramenta reporta essa informação.
