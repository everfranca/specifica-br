# Cruzamento com os Documentos CORE (Regras 10)

## 1. Regra 10: Cruzamento com os documentos CORE

### 10.1 Cobertura incremental

Retome o plano inicial, as orientações e as mudanças posteriores à Tech Spec. Complete as comparações pendentes, inclusive internas e entre CORE. Revalide cada POSTERGADA nas seções indicadas. Trate novas divergências e resoluções invalidadas pelo protocolo compartilhado antes de apresentar a proposta. Só edite imediatamente com aprovação explícita por ID. Replaneje após cada correção. Use `candidatas` do plano como filtro inicial. Inclua no plano somente postergações ainda existentes com resolução definida. Em regenerações, reconfirme as PLANEJADA ainda abertas e retorne-as a POSTERGADA antes de substituir a task anterior com autorização. Sem candidatas, omita a task.

### 10.2 Alvos (exatamente quatro, na raiz do repositório)

| Alvo lógico | Caminho | Regra de resolução |
|:---|:---|:---|
| `product_vision` | `specs/core/product_vision.md` | Caminho único |
| `architecture` | `specs/core/architecture.md` | Caminho único |
| `readme` | `README.md` | Caminho único, raiz |
| `guia_agentes` | `AGENTS.md` ou `CLAUDE.md` | Alvo único. Precedência para `AGENTS.md`; `CLAUDE.md` só quando `AGENTS.md` ausente |

Cubra todas as seções de cada alvo existente. Reutilize comparações válidas do cache e seções inalteradas já disponíveis; busque cabeçalhos para ler as demais uma vez. Se faltar contexto para comparar qualquer decisão, recupere o documento completo. Não descarte categorias ou divergências por limite de leitura. Alvo inexistente -> estado `AUSENTE`, ignorado **sem erro, sem aviso bloqueante e sem pergunta**. Alvo existente e ilegível -> `NAO_INSPECIONADO`.

Formato de apresentação do inventário:

```
| Alvo | Caminho | Estado |
|:---|:---|:---|
| Visao de Produto | specs/core/product_vision.md | AUSENTE |
| Arquitetura | specs/core/architecture.md | ENCONTRADO |
| README | README.md | ENCONTRADO |
| Guia de Agentes | AGENTS.md | AUSENTE |
```

### 10.3 Detecção de metadata (critério literal)

O alvo tem metadata se, e somente se, contiver uma tabela iniciada por `| Metadata | Details |` com uma linha cuja primeira coluna seja `**Data**`. `**Ultima Atualizacao**` NÃO é equivalente.

### 10.4 Categorias de extração

Leia o `prd.md` e o `techspec.md` e extraia apenas decisões enquadráveis em uma destas quatro categorias. Cada decisão referencia `arquivo_origem`, `secao_origem` e `trecho` literal.

| Código | Categoria | Fonte típica | CORE correspondente |
|:---|:---|:---|:---|
| `STACK` | Stack, dependências e versões | Tech Spec 1, 3.3 | `architecture.md` |
| `TECNICO` | Camadas, padrões e invariantes técnicos | Tech Spec 2, 5, 7 | `architecture.md`, guia de agentes |
| `PRODUTO` | Personas, escopo, proposta de valor, métricas | PRD 2, 3, 6 | `product_vision.md` |
| `INTERFACE` | Interface pública e operação (comandos, flags, instalação, uso) | PRD 4, Tech Spec 4 | `README.md`, guia de agentes |

Decisão fora das quatro categorias é **descartada** e não gera divergência.

### 10.5 Geração e classificação das divergências

Compare cada decisão ao CORE correspondente (tabela 10.4). Classificação **binária e derivada da evidência**.

| Condição no CORE | Tipo |
|:---|:---|
| Decisão aprovada exige complemento ausente, sem afirmação contrária | `EVOLUCAO` |
| CORE afirma algo incompatível com a decisão | `CONFLITO` |
| Decisão já consta de forma equivalente | Nenhuma divergência |

Cada divergência inédita recebe do plano `DIV-XXX` estável e sequencial (três dígitos, a partir de `DIV-001`) e **6 campos obrigatórios:** 1) `id`; 2) `documento_alvo` (CORE a alterar, estado `ENCONTRADO`); 3) `secao_alvo`; 4) `evidencia` (`arquivo_origem` + `secao_origem` + `trecho` literal); 5) `categoria` (uma das quatro); 6) `tipo` (`EVOLUCAO`|`CONFLITO`). Divergência com qualquer campo ausente ou com placeholder é **descartada antes da apresentação** (MSG-005) e não pode ser aprovada nem virar sub-tarefa.

### 10.6 Mensagens (todas NÃO bloqueantes)

| ID | Gatilho | Severidade | Mensagem |
|:---|:---|:---|:---|
| MSG-001 | Nenhum dos quatro alvos CORE existe | Baixa | `Nenhum documento CORE encontrado. Cruzamento não aplicável.` |
| MSG-002 | Alvo existe mas não pôde ser lido | Média | `Documento CORE [caminho] não pôde ser inspecionado. Os demais documentos foram cruzados.` |
| MSG-003 | Feature sem `techspec.md` | Média | `Tech Spec não encontrada. O cruzamento cobriu apenas as decisões de produto do PRD.` |
| MSG-004 | Feature sem `prd.md` | Alta | `PRD não encontrado. Cruzamento com os documentos CORE não executado.` |
| MSG-005 | Divergência sem evidência completa | Média | `Divergência descartada por evidência incompleta.` |
| MSG-006 | CORE existe, cobertura completa e nenhuma divergência identificada | Baixa | `Documentos CORE alinhados às decisões desta feature.` |

MSG-001 -> cruzamento pulado, geração prossegue. MSG-003 e MSG-004 bloqueiam o planejamento. MSG-006 -> nenhuma lista de divergências e nenhuma task de sincronização.

