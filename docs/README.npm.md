<img src="https://raw.githubusercontent.com/everfranca/specifica-br/main/docs/assets/brand/readme-header-dark.png" alt="specifica-br — orquestrador CLI SDD pt-BR" width="600">

[![Versão no npm](https://img.shields.io/npm/v/specifica-br?style=flat-square&label=npm&color=5FC9D6&labelColor=0B2E33)](https://www.npmjs.com/package/specifica-br)
[![Node.js](https://img.shields.io/node/v/specifica-br?style=flat-square&label=node&color=5FC9D6&labelColor=0B2E33)](https://nodejs.org)
[![Licença MIT](https://img.shields.io/npm/l/specifica-br?style=flat-square&label=licen%C3%A7a&color=5FC9D6&labelColor=0B2E33)](https://github.com/everfranca/specifica-br/blob/main/LICENSE)
[![Documentação](https://img.shields.io/badge/documenta%C3%A7%C3%A3o-github-5FC9D6?style=flat-square&labelColor=0B2E33)](https://github.com/everfranca/specifica-br#readme)

# specifica-br

Ferramenta de linha de comando que automatiza o workflow de Spec Driven Development (SDD) com IA, do contexto do produto até a execução das tarefas. É para times e pessoas que desenvolvem com assistentes de IA e querem especificação antes de código, com todos os artefatos em português brasileiro.

O `specifica-br` instala as skills SDD na sua ferramenta de IA — OpenCode, ClaudeCode, Cursor, Gemini CLI, Kiro ou Codex — e executa as tarefas geradas em lote.

## O que é SDD

Spec Driven Development é a metodologia que coloca a documentação antes da escrita de código: visão de produto e arquitetura definem a fundação, o PRD define os requisitos, a Tech Spec define o desenho técnico e as tasks decompõem o trabalho. O ganho é menos retrabalho, comunicação alinhada e um contexto estável para a IA implementar.

## Instalação

```bash
npm install -g specifica-br
```

Após instalar, execute o passo obrigatório que instala as 11 skills SDD no diretório global da sua ferramenta de IA:

```bash
specifica-br init
```

> Se o init for esquecido, a própria CLI detecta a ausência das skills na primeira
> execução de qualquer comando e oferece executar o init na hora.

> **Versão 2.0 (breaking change):** a camada de comandos customizados foi removida; o
> fluxo SDD é distribuído exclusivamente pelas 11 skills. Vindo da série 1.x, rode
> `specifica-br init` para atualizar as skills globais. Os comandos legados são preservados.
> A CLI pede autorização antes de sobrescrever skills com `--local` ou templates do projeto com `--templates`.

## Quick start

```bash
specifica-br init
```

O `init` instala as 11 skills no diretório global da sua ferramenta de IA — uma vez por máquina. Os templates ficam embutidos nas próprias skills; use `init --templates` para copiá-los também em `specs/templates/` do projeto.

Com isso, o workflow SDD tem nove passos:

| Passo | Skill | Resultado |
|:---|:---|:---|
| 1. Inicialização | `specifica-br init` | Skills instaladas (`--templates` copia os templates) |
| 2. Contexto | `skill gerar-visao` (projeto novo) ou `skill gerar-contexto` (projeto existente) | `specs/core/product_vision.md` e `specs/core/architecture.md` |
| 3. PRD | `skill gerar-prd` | Requisitos funcionais e regras de negócio |
| 4. Tech Spec | `skill gerar-techspec` | Arquitetura, componentes e plano técnico |
| 5. Planejamento | `skill planejar-tasks` | Aprovação humana de `plano-tasks.md` |
| 6. Elaboração | `skill gerar-tasks` | Nova sessão para preparar `.rascunho-tasks/` |
| 7. Certificação | `skill certificar-tasks` | Nova sessão para revisão independente e publicação após aprovação |
| 8. Execução | `skill executar-task` ou `specifica-br executar-tasks` | Implementação, individual ou em lote |
| 9. Code review | `skill realizar-codereview` | Relatório de revisão do código implementado |

Saída real do `specifica-br help`:

```
Usage:
  specifica-br [options] [command]

Commands:
  init              Instala skills SDD no diretório global (--local para o projeto, --templates para copiar templates)
  executar-tasks    Executa em lote os task-*.md de uma feature
  telemetria        Consolida localmente consumo, tentativas e cobertura do ciclo SDD
  config            Exibe e altera o layout e a ferramenta de IA
  help [command]    display help for command
  upgrade           Atualiza a CLI para a versão mais recente do npm
```

## Comandos da CLI

| Comando | Descrição |
|:---|:---|
| `specifica-br init` | Instala as skills no diretório global da ferramenta de IA. `--local` instala tudo dentro do projeto. `--templates` copia também os 8 templates para `specs/templates/` (o template do projeto prevalece sobre o da skill). |
| `specifica-br executar-tasks <diretório>` | Executa em lote os `task-*.md` de uma feature, na ordem numérica, pulando as que já estão `DONE`. Possui mais de vinte opções de modelo, orçamento, permissão e contexto. |
| `specifica-br telemetria` | Registra tentativas, importa sessões locais de Codex/Claude Code/OpenCode e gera relatório de consumo e cobertura em português ou JSON. Não envia dados remotamente. Consulte `telemetria --help` e `dist/boilerplate/telemetria.md` no pacote instalado. |
| `specifica-br config` | Exibe e altera o layout de exibição e a ferramenta de IA registrada para o projeto. |
| `specifica-br upgrade` | Atualiza a CLI para a versão mais recente do npm. |
| `specifica-br help` | Ajuda simplificada. `--completo` exibe o workflow SDD detalhado. |


O executor exibe os turnos nativos (`turnos`) e as interações com o modelo (`int.IA`) por task. Um turno do Codex pode conter várias respostas. O Claude Code informa a quantidade de turnos e o OpenCode registra passos finalizados. As interações contam respostas, mensagens do assistente ou passos com consumo identificável, conforme a ferramenta. Quando a fonte está indisponível, o terminal mostra `n/d`. Consulte `specifica-br telemetria relatorio` para comparar tentativas.

As opções completas de `executar-tasks`, incluindo tabelas de padrões, capacidades por ferramenta e regras de orçamento, estão no README do GitHub.

## Skills distribuídas

Instaladas pelo `init` no diretório de skills da sua ferramenta de IA e invocadas pedindo pela skill pelo nome:

| Skill | Descrição |
|:---|:---|
| `gerar-visao` | Cria a visão de produto e a arquitetura de um projeto novo |
| `gerar-contexto` | Analisa um projeto existente e infere visão e arquitetura |
| `gerar-prd` | Gera o PRD de uma funcionalidade |
| `gerar-techspec` | Gera a Especificação Técnica a partir do PRD |
| `planejar-tasks` | Decompõe o PRD e a Tech Spec |
| `gerar-tasks` | Elabora rascunhos conforme o plano aprovado, inclusive em regenerações |
| `certificar-tasks` | Revisa e publica o conjunto. Tasks já publicadas continuam executáveis sem plano |
| `executar-task` | Executa uma task e atualiza o status |
| `realizar-codereview` | Faz code review e gera relatório |
| `product-manager` | Apoia a criação de PRDs com discovery e priorização |
| `techspec-generator` | Apoia a criação de Tech Specs com decisões técnicas |

## Documentação completa

Instalação detalhada, todas as opções de cada comando, sistema de notificações de atualização, estrutura de diretórios, capacidades por ferramenta de IA e guia de contribuição:

https://github.com/everfranca/specifica-br#readme

## Requisitos

- Node.js 18 ou superior
- npm 8 ou superior
- A CLI da ferramenta de IA escolhida disponível no PATH

## Licença

MIT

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
