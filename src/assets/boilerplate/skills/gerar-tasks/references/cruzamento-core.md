# Sincronização aprovada no plano

### 11.3 Unicidade e posição

Havendo ao menos uma divergência aprovada, gera-se **exatamente uma** task de sincronização por execução, como **último item** da lista, com o próximo `task-N.md` e sua linha própria em `tasks.md`.

### 11.4 Mapeamento sobre o `task-template.md` vigente

A task de sincronização obedece ao template vigente; o `task-template.md` **não é alterado**.

| Seção do template | Conteúdo na task de sincronização |
|:---|:---|
| Metadata | Todas as colunas: Status `TODO`, Data, Task, Feature, Referência PRD, Referência Tech Spec |
| 1. Contexto e Objetivo | Objetivo da sincronização e citação dos `DIV-XXX` aprovados |
| 2.1 Funcionais | Um item por divergência: `- [ ] (DIV-XXX) [descrição da alteração]` |
| 2.3 Contratos | `Não aplicável: esta task edita documentação, não implementa contratos da seção 4 do techspec.md` |
| 3. Plano de Execução | **Uma sub-tarefa (Passo) por documento CORE impactado** |
| 5.1 Arquivos de Leitura | `prd.md`, `techspec.md` e cada CORE impactado e DIV atribuídas no histórico |
| 5.2 Arquivos para Escrita | Somente CORE impactados, `divergencias-core.md` e `.cache/consistencia-core.json` da feature |
| 6. Critérios de Aceite | Critérios do template + os específicos de 11.6 |
| 7. Arquivos Relevantes | Documentos CORE impactados e histórico da feature |
| 9. Skills e MCPs | Conforme regras 8 e 9, ou declaração de ausência com justificativa |

### 11.5 Schema de cada sub-tarefa da seção 3 da task gerada

```
- [ ] **Passo 1: Sincronizar specs/core/architecture.md**
    - *Acao:* Editar EXCLUSIVAMENTE a secao "2.1 Backend" para refletir DIV-001,
      e a secao "3.2 Padroes Arquiteturais Especificos" para refletir DIV-004.
      Em seguida atualizar a linha **Data** da tabela de metadata para a data da execucao.
    - *Divergencias:* DIV-001, DIV-004
    - *Arquivos Alvo:* `specs/core/architecture.md`
    - *Atualiza linha Data:* Sim (documento possui tabela de metadata)
    - *Criterio de Saida:* Secoes indicadas refletem as decisoes citadas; linha **Data**
      atualizada; campo **Status** inalterado; demais secoes byte-identicas ao original.
```

**Validações bloqueantes na geração:** número de sub-tarefas **exatamente igual** ao de documentos CORE distintos referenciados pelas divergências aprovadas; toda sub-tarefa referencia ao menos um `DIV-XXX`; metadata com todas as colunas; seção 9 preenchida ou com ausência declarada.

Transcreva também a conferência das evidências antes da edição, a exigência de nova decisão se invalidadas, a revalidação, o registro CORRIGIDA por ID e a invalidação do cache via script.

### 11.6 Regras de edição transcritas na própria task gerada (para o executor não reabrir PRD/Tech Spec)

| Alteração | Condição | Comportamento |
|:---|:---|:---|
| (a) Edição de conteúdo | Sempre | Editar **exclusivamente** as seções das divergências aprovadas, preservando o resto do documento |
| (b) Atualização de data | Só com a tabela de metadata do critério 10.3 | Atualizar `**Data**` para a data da execução, formato `dd/MM/aaaa` |

- O campo `**Status**` do CORE permanece **inalterado** sempre.
- Nenhum CORE inexistente é criado. Sem sincronização inversa: `prd.md`/`techspec.md` não são reescritos.
- CORE sem tabela de metadata recebe só a alteração (a), silenciosamente (MSG-009).

| ID | Gatilho | Severidade | Mensagem |
|:---|:---|:---|:---|
| MSG-007 | Todas as divergências descartadas pelo usuário | Baixa | `Nenhuma divergência aprovada. Task de sincronização não gerada.` |
| MSG-008 | Seção alvo não localizada na execução | Média | `Seção [nome] não localizada em [caminho]. Atualização não aplicada — revisar manualmente.` |
| MSG-009 | CORE sem tabela de metadata | Baixa | Nenhuma mensagem; comportamento silencioso |

MSG-007 -> nenhuma task de sincronização, nenhum CORE alterado, geração prossegue. MSG-008 -> sub-tarefa registrada como não aplicada, documento preservado, demais sub-tarefas prosseguem.
