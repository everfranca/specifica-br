# Medição do fluxo de tasks

## Estimativa reproduzível

Execute `npm run build` e `node scripts/medir-contexto-sdd.mjs` em cada cópia. Use o cenário normal com dez tasks e compare somente o trecho entre a Tech Spec e a execução. A unidade T4 corresponde a quatro caracteres Unicode. Cada etapa contabiliza as leituras simuladas e os recursos estáticos declarados no medidor. A versão nova inclui um plano de 6.000 caracteres e uma revisão de 2.000 caracteres.

| Fluxo | Planejamento | Elaboração | Certificação | Maior etapa | Soma |
|---|---:|---:|---:|---:|---:|
| Unificado em `4bf8776` | integrado | 30.838 | integrada | 30.838 | 30.838 |
| Três sessões | 9.037,25 | 28.136,75 | 22.124,25 | 28.136,75 | 59.298,25 |

A maior estimativa por etapa caiu 8,8% e a soma aumentou 92,3%. A releitura dos documentos e do lote em sessões independentes entra em cada parcela. O modelo anterior contabilizava uma única leitura das tasks. O medidor exclui histórico, sistema, cache do provedor e respostas variáveis. Esses valores não permitem inferir a ocupação real da janela nem o custo.

## Laboratório

Preserve a árvore de trabalho de `specifica-br-lab-biblioteca` e isole os rascunhos anteriores fora da feature na cópia. Use o PRD e a Tech Spec atuais de `specs/features/cadastro-de-livros`. Registre as tentativas interrompidas separadamente. Use GPT-6 Luna com esforço médio, uma sessão por skill e os dois aceites humanos. Vincule o intervalo de cada registro nativo à tentativa correspondente, importe o arquivo e consulte `specifica-br telemetria relatorio --json`. Compare picos e totais somente quando houver limites equivalentes e métricas observadas nos dois experimentos.

A verificação complementar automatizada em `tests/skills-boilerplate.test.ts` usa Backend e Database em paralelo e duas tasks de Frontend e Infraestrutura que consomem entregas anteriores. O teste também introduz um ciclo, uma referência inexistente e falhas de cobertura.

## Primeira janela observada

Na cópia isolada, a sessão de planejamento chegou à proposta de revisão 1 com oito tasks, nove RF, três CT e uma ENV. O cache CORE cobriu 147 seções, sem pendência ou DIV candidata. Nenhuma task individual foi gravada. A execução usou uma cópia de desenvolvimento da skill. A proposta foi revalidada com o validador final, após uma correção na distinção entre produção e consumo de contratos. Uma tentativa anterior interrompida por dificuldades com o ambiente ficou fora da medição abaixo.

O registro nativo da sessão até a apresentação da proposta forneceu 38 parcelas de consumo. A entrada inédita somou 122.688 tokens e a leitura de cache, 2.748.603. A saída teve 18.271 tokens além dos 18.901 de raciocínio. A soma foi 2.908.463 tokens e o maior uso de janela observado foi 133.279. O custo permaneceu indisponível. O histórico de revisão do experimento anterior não registra pico ou total comparáveis. O marco local de solicitação de aprovação foi registrado após a apresentação, de modo que seu horário é aproximado.
