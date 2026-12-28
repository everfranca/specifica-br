# Code Review - Rastreabilidade semântica

## Metadados

- **Escopo**: Fluxo completo do item 10.2, incluindo especificações, indexação, comando, ajuda, templates, seis skills, validadores e teste de integração.
- **Data**: 28/12/2026
- **Contexto**: Revisão da árvore de trabalho. O teste `node --test tests/rastrear.test.js` passou. Os casos adicionais abaixo foram executados com a CLI compilada em projetos temporários. A suíte completa e o empacotamento ficaram fora desta rodada.
- **Especificações**: Plano aprovado, seção 13.2 de `docs/analises/0005-otimizacao-tokens-ciclo-sdd.md` e documentos de `specs/features/rastreabilidade-semantica`.

## Resumo

| Severidade | Quantidade |
|:---|---:|
| CRITICAL | 0 |
| HIGH | 3 |
| MEDIUM | 3 |
| LOW | 0 |
| **Total** | **6** |

## Findings Críticos (BLOCKER)

Nenhum finding crítico encontrado.

## Findings Alta Prioridade

### [F-001] Verificação de outro requisito encobre uma lacuna
`src/utils/rastreabilidade.ts:278` | **HIGH** | Funcionalidade

**Problema**: Declare T implementando A e verificando B, com A e B requisitos distintos. A consulta sem argumento omitiu a falta de verificação de A. A segunda condição aceita qualquer destino de uma verificação de T, inclusive outra revisão do requisito.

**Código atual**

```ts
if (!dependentes.some(v => v.relacao === 'verifica') &&
  !tasks.some(t => arestas.some(v => v.origem === t.origem && v.relacao === 'verifica'))) {
  lacuna('verificação');
}
```

**Correção recomendada**: Exigir correspondência com a revisão do requisito ou com um critério associado a ele. Restringir a cobertura a vínculos vigentes. O predicado proposto para critérios precisa usar relações declaradas e uma convenção documentada para o caso da seção 13.2.

```ts
const cobre = (v: Vinculo) => v.relacao === 'verifica' &&
  !rascunho(v.destino) && (v.destino === requisito ||
    criterioDoRequisito(v.destino, requisito));
```

*Por que*: A evidência deve explicar qual requisito foi verificado.

**Alternativas**: Quando a atribuição de um critério for ambígua, registrar cobertura desconhecida e expor os candidatos.

### [F-002] Um caminho alternativo vira ciclo e perde evidências
`src/utils/rastreabilidade.ts:232` | **HIGH** | Funcionalidade

**Problema**: C implementa A, T implementa A e C, D depende de T. Com T declarado antes de C, a consulta de A classificou A → C → T como ciclo e só mostrou A → T → D para D. O grafo é acíclico. A ordem das linhas influencia quais cadeias chegam ao usuário.

**Código atual**

```ts
if (visitados.has(proximo)) {
  if (passo.cadeia[passo.cadeia.length - 1] !== v) {
    ciclos.push(cadeia);
  }
```

**Correção recomendada**: Detectar repetição pela identidade e revisão presentes na cadeia em curso. Preservar predecessores alternativos ao consolidar a distância mínima. Rever também o descarte global de passos na linha 232.

```ts
if (passo.ancestrais.has(proximo)) {
  ciclos.push(cadeia);
  continue;
}
```

*Por que*: Uma visita por outro caminho não implica retorno a um ancestral.

**Alternativas**: Guardar um grafo de evidências e reconstruir os caminhos sob demanda. Testar as duas ordens de declaração e um ciclo real.

### [F-003] Alias em rascunho redireciona vínculos vigentes
`src/utils/rastreabilidade.ts:179` | **HIGH** | Funcionalidade

**Problema**: Declare um identificador antigo em rascunho como alias de A e um contrato aprovado implementando o identificador antigo. A CLI resolveu a consulta do antigo para A e incluiu o contrato como impacto confirmado de A. A resolução substitui o item antes da classificação por status.

**Código atual**

```ts
aliases.set(origem, destino);
```

**Correção recomendada**: Classificar o vínculo antes de atualizar o mapa. Manter a proposta entre as evidências de revisão humana, inclusive ao consultar qualquer extremo.

```ts
if (rascunho(origem) || rascunho(destino)) {
  propostasDeAlias.push(vinculo);
  continue;
}
aliases.set(origem, destino);
```

*Por que*: Uma proposta de renomeação pode mudar todos os contratos e tasks atribuídos a um requisito.

**Alternativas**: Separar as resoluções confirmadas e propostas e transportar o status por toda a cadeia de aliases.

## Demais Findings

### Média Prioridade

### [F-004] Um documento legado afeta todas as features
`src/utils/rastreabilidade.ts:273` | **MEDIUM** | Confiabilidade

**Problema**: Acrescentar somente `specs/features/b/antigo.md` com o título `# Histórico` mudou o diagnóstico de um requisito da feature A de “sem contrato” para “cobertura desconhecida de contrato”. O teste em `tests/rastrear.test.ts:70` procura a string global e deixa essa regressão passar.

**Código atual**

```ts
(legados.length ? ' cobertura desconhecida de ' : ' sem ') + nome
```

**Correção recomendada**: Manter a cobertura geral parcial e avaliar a incerteza de cada lacuna pelo escopo de origem e pelas dependências relevantes.

```ts
const incerta = escoposComLegado.has(escopoDo(requisito));
```

*Por que*: O usuário precisa distinguir lacunas acionáveis de informação ausente durante uma migração gradual.

**Alternativas**: Informar os arquivos que tornam cada diagnóstico inconclusivo.

### [F-005] Consulta ausente ou ambígua retorna candidatos alheios
`src/utils/rastreabilidade.ts:224` | **MEDIUM** | CLI e JSON

**Problema**: Ao consultar Z inexistente, a CLI retornou como candidata a task X em rascunho ligada apenas a B. Uma consulta ambígua entra no mesmo ramo. O código de saída 1 ajuda, mas o JSON ainda oferece conteúdo alheio ao futuro seletor de contexto.

**Código atual**

```ts
if (!item) {
  for (const v of arestas) {
```

**Correção recomendada**

```ts
if (!consulta) {
  for (const v of arestas) {
```

*Por que*: A seleção de candidatos globais pertence à execução sem referência.

**Alternativas**: Retornar um resultado de erro com as opções de desambiguação antes do percurso.

### [F-006] Os três documentos da feature falham na validação distribuída
`specs/features/rastreabilidade-semantica/prd.md:3` | **MEDIUM** | Documentação e governança

**Problema**: Os validadores de PRD, TechSpec e tasks terminaram com código 1. Faltam as seções 1 a 8 do PRD, 1 a 9 da TechSpec e os blocos de contratos e tarefas em `specs/features/rastreabilidade-semantica/tasks.md:3`. A TechSpec em `specs/features/rastreabilidade-semantica/techspec.md:3` também deixa implícita a regra de cobertura via task.

**Código atual**

```md
1. Indexar tabelas e IDs legados com localização.
2. Resolver revisões e aliases e calcular impacto.
3. Integrar comando, ajuda, templates e validação.
```

**Correção recomendada**: Preencher os templates oficiais com os contratos de resolução, impacto e diagnóstico. Mapear cada tarefa aos contratos e manter a tabela de rastreabilidade. Exemplo de estrutura para a lista, condicionado à criação da task correspondente.

```md
## Contratos
- CT-001 — Resolução de referências por escopo e revisão

## Tarefas
- [ ] task-1.md - Validar resolução e ambiguidades (CT-001)
```

*Por que*: A feature deve conseguir passar pelo próprio fluxo SDD.

**Alternativas**: Reutilizar os IDs já declarados e registrar aliases explícitos quando uma renomeação for necessária.

### Baixa Prioridade (Sugestões)

Nenhum finding de baixa prioridade registrado.

## Pontos Positivos

- A chave composta mantém as revisões textuais 01 e 1 distintas.
- O teste de integração usa o executável compilado e verifica as quatro distâncias do exemplo entre features.
- O índice mantém a localização de cada vínculo mesmo quando a origem se repete.

## Veredito

**Status**: APROVADO COM RESSALVAS

**Justificativa**: Três falhas de alta prioridade comprometem a confiabilidade de cobertura, caminhos e renomeações. O teste existente passa, mas os casos reproduzidos mostram que a saída ainda pode orientar uma revisão incorreta.

**Pré-condições para merge**

- [ ] Corrigir F-001 e testar uma task que verifica outro requisito e outra revisão.
- [ ] Corrigir F-002 e demonstrar caminhos convergentes nas duas ordens de leitura, além de ciclos reais.
- [ ] Corrigir F-003 e garantir que aliases propostos apareçam somente como candidatos.
- [ ] Testar F-004 e F-005 com duas features independentes e executar os três validadores de F-006 com sucesso.

**Recomendações gerais**

Registrar os cenários de aceitação na TechSpec e comparar as saídas em texto e JSON para cada um deles.

---

## Formato de Finding (Referência)

Cada finding inclui identificador, localização, severidade, dimensão, problema, código atual, correção recomendada, justificativa e alternativa. Os trechos de correção são ilustrativos.

---

**Template Version:** 0.1.0
**Generated by:** realizar-codereview.md v0.1.0
