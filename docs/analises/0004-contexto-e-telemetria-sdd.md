# Contexto e telemetria no ciclo SDD

**Quando gerar?** Depois de validar as tasks e confirmar a seleção, imediatamente antes da primeira tentativa elegível. Reutilizar um contexto íntegro e atual quando compensar entregá-lo. Para poucos consumidores ou fontes instáveis, começar com leitura dirigida. Gerar o compartilhado se a economia líquida esperada nas tasks restantes superar construção e atualizações. Não há número universal demonstrado.

**O que entregar por task?** O objetivo e o estado, requisitos rastreáveis, contratos aplicáveis com literais intactos, arquivos e símbolos, testes, critérios de aceite, ferramentas e referências precisas. Gerar esse recorte junto da task. Experimentar combiná-lo com invariantes comuns selecionadas por ID. Hoje a skill manda ler o pacote inteiro quando disponível. Alterar isso exige um protocolo explícito de seleção e retorno às fontes.

**O que medir primeiro?** Correlacionar as quatro etapas e cada tentativa com revisão, componentes de tokens, conteúdo efetivamente enviado, consultas retornadas e validações independentes. Em 121 lotes reais encerrados, 390.378.024 tokens registrados incluem 39.621.475 recuperáveis por diferença após limites e 7.323.064 de construção. Os 173 encerramentos de task não identificam leituras de PRD ou TechSpec. **A inclusão integral recorrente de ambos permanece hipótese.** A economia por feature completa continua desconhecida.

## 1. Mapa do ciclo e força da evidência

Recorte de 28/12/2026. Árvore local comparada ao HEAD `455d677` somente nas fontes permitidas. `AGENTS.md` §§1–4 orienta SDD, idioma, decisões e distribuição. `package.json` declara 2.0.0, executável em `dist/index.js`, build com carimbo e cópia de assets e distribuição de `dist/**/*`. A fonte local, o pacote instalado, a skill selecionada pelo usuário e o procedimento realmente carregado podem diferir. Em `src/commands/executar-tasks.ts:406,472`, `cli_version` vem de `adapter.getVersion()`. É a versão da ferramenta. Versão do Specifica-br, commit, conteúdo instalado e revisão das fontes são **desconhecidos em todos os logs**.

### Fluxo previsto

Referências de skill abaixo relativas a `src/assets/boilerplate/skills/<nome>/SKILL.md`. Nas três gerações, o template efetivo no projeto prevalece sobre o asset da skill. Os validadores `scripts/validar-*.mjs` são instruções de execução com correção até saída zero. Ler arquivos em um validador local só gasta contexto do modelo se houver conteúdo encaminhado. Nenhum evento comprova execução desses validadores na amostra.

| Etapa e fonte | Entradas e transformação | Saída, validação e repetição possível |
| --- | --- | --- |
| Regras e PRD, `gerar-prd` §§2–8 | Pedido, regras, visão se disponível, seções relacionadas por domínio e IDs, documento inteiro se conflito ou lacuna. Descoberta, entrevista do que falta, confirmação da interpretação, template efetivo | `prd.md` com US e RF, restrições e aceite. Gate prévio, `validar-prd.mjs` confere seções 1–8, resíduos e vínculos US/RF. Revisões repetem gate e validador. Aprovação explícita do usuário |
| TechSpec, `gerar-techspec` §3 passos 0–6, §§4–6 | PRD completo no passo de análise, com reúso de trechos íntegros inalterados. README, regras, arquitetura dirigida, configuração e código, oito fronteiras, descoberta de skills e MCPs, integrações e perguntas | `techspec.md`, invariantes e contratos por origem na §4, plano e inventário. Gate antes e depois do preenchimento, `validar-techspec.mjs` verifica seções 1–9, origem e resíduos. Resolver lacunas altas e médias. Há sobreposição com descoberta posterior |
| Tasks, `gerar-tasks` regras 2, 7–11 e §§2–6 | PRD e TechSpec reais por seções, §4 técnica completa e plano §8 prioritário. Pesquisa por task, descoberta própria de ferramentas, cruzamento CORE e divergências. Ampliar se insuficiente | Após DE ACORDO, `tasks.md` e `task-N.md`. `validar-tasks.mjs` cruza CT/ENV/SEC, índice, camada e §9. Conferir também RF/RNF sem contrato. Schemas, exemplos, inventários e pesquisa repetidos podem custar na autoria e em cada retomada |
| Execução, `executar-task` entradas e passos 0–5 | Correções do usuário prioritárias, regras, task inteira e pendências, índice, contexto opcional, seções referenciadas, skills declaradas disponíveis completas, MCPs pertinentes. Busca por símbolo e janela de código de ±40 linhas com exceções. Declarar contrato de execução antes de editar | Implementar, provar critérios, usar ferramentas e registrar §8. Havendo passo de teste, suíte completa com testes efetivos, até cinco rodadas de correção ou três sem novo mínimo de falhas. Atualizar §6/6.1, índice e DONE. Na retomada conferir estado parcial e refazer validações |

Em sessão interativa, a skill orienta a obtenção do caminho, das instruções e das fontes. O preenchimento dos marcadores, a memória da conversa e o carregamento automático de regras dependem do hospedeiro. Não há amostra interativa identificada. `gerar-contexto` produz arquitetura e visão CORE, função distinta da construção do contexto de execução do lote.

### O que muda localmente

Os oito arquivos divergentes examinados são as quatro skills, as duas cópias do template individual, `src/utils/context-pack-prompt.ts` e `src/utils/task-runner.ts`. No HEAD já havia leitura dirigida e expansão por insuficiência na execução e na geração das tasks. O PRD completo permanece entrada da TechSpec. Localmente há instruções mais curtas, reúso explícito de evidências, respostas resumidas após gravação e exemplos mínimos de contrato. O template ainda exige campos de entrada, saída e erro. A mudança na §4 é orientação de autoria. As cópias em `templates/task-template.md` e `skills/gerar-tasks/assets/task-template.md` do boilerplate local coincidem.

No HEAD o gerador 0.4.0 referencia duas vezes o marcador de template. A substituição por conteúdo em `ContextPackService` duplica o template no prompt. Localmente 0.5.0 o inclui uma vez ao final. Antes de substituir as quatro ocorrências do diretório, o texto interpolado passa de 13.459 para 9.002 bytes UTF-8. O HEAD verifica deriva entre tasks. Localmente `prepararTentativa` a verifica também após espera, com travas de janela e custo. Ambos têm `attempt_end` no código, ausente na série. Não há base para atribuir as diferenças históricas a essas mudanças.

### Lote e entrega por tentativa

`src/commands/executar-tasks.ts` registra parâmetros, pré-verificação, seleção e confirmação, prepara roteamento e chama `ensure` no passo 11 antes do laço, pulando construção na simulação. `TaskRunner` ignora DONE conforme seleção, monta opções por task, controla orçamento, espera e reinicia a execução após limite. A escolha efetiva no `start` merece registro próprio, pois pode haver roteamento. Nestes dados as ferramentas de início e fim coincidem com a do lote.

`src/utils/context-pack-service.ts` em `ensure`, `precisaReconstruir` e construção, `context-pack-fingerprint.ts` e `CONTEXT_PACK_PROMPT` descrevem o seguinte fluxo.

1. Desligado, segue sem injeção do runner. Quando habilitado, verifica existência e assinatura das fontes, do gerador e do arquivo. O legado sem assinatura usa datas e pode receber assinatura sem comprovação de equivalência semântica. A assinatura cobre TechSpec, PRD, arquitetura, AGENTS e CLAUDE, inclusive ausências, além de prompt e template. Não cobre toda regra alternativa, plano de tasks ou histórico de correções. Ler bytes para assinatura é I/O local.
2. O adaptador recebe prompt com diretório e template. As fontes aparecem como referências em ordem TechSpec, PRD e arquitetura, mais proibições do projeto. Visão fica fora. O gerador deve extrair invariantes literais com procedência, mapa de seções e lacunas. Falta de fonte deve ser declarada. Não há concatenação automática dos dois documentos nesse passo.
3. Saída sem erro, código zero, existência, fontes estáveis e gravação de assinatura permitem sucesso. Não há prova automática de completude dos literais. Teto estimado gera aviso. Falha comum degrada para fontes e é memorizada no lote para evitar repetição com mesmas fontes. Limite esgotado encerra. `pack_reused` evita nova geração, mas cada nova chamada pode pagar pela entrega.

| Harness e fonte em `src/utils/` | Fronteira observável no código local | O que fica desconhecido |
| --- | --- | --- |
| Claude Code, `tool-adapters/claude-code-adapter.ts:99–142` | Corpo empacotado sem metadados iniciais por `corpo-execucao.ts`, caminho da task e aviso quando há pacote. `--append-system-prompt-file` recebe o caminho | Leitura do arquivo pela CLI, texto final do sistema, consultas e uso semântico. Diretórios extras concedem acesso |
| OpenCode, `tool-adapters/opencode-adapter.ts:205–235`, `opencode-executor-config.ts:144–162` | Corpo e caminho no argumento. Em `prompt`, runner lê e guarda conteúdo por entrega e o adaptador anexa o texto a cada chamada. Em `instructions`, grava caminho absoluto na configuração e envia aviso | Inclusão real pela ferramenta no segundo modo, truncamento, expansão automática, consultas e peso de cada trecho. Repetição interna sem variante pode ocorrer em recusa sem consumo segundo `deveReexecutarSemVariante` |
| Codex, `tool-adapters/codex-adapter.ts:241–291,383–410,476` | Lê task localmente para requisitos e substitui marcadores por instruções de consulta, caminho e regras. Resolve skills e dependências, envia itens de skill e texto no turno. Lê pacote e envia texto não vazio em `developerInstructions` na sessão. Exige evidência da §9 e chamada MCP pertinente bem-sucedida | Falha de leitura pode seguir sem texto. Eventos MCP indicam chamadas, não o documento lido. Sem reconstrução do conteúdo final do modelo |

Nos dois primeiros adaptadores, `lerCorpoDeExecucao` remove o frontmatter e mantém os marcadores. Os links do template e os caminhos não equivalem a conteúdo injetado. `TaskRunner.tentarTask:704–728,879` calcula `usou_contexto_execucao` **antes** do resultado. Em adaptador com forma selecionável e modo prompt testa conteúdo não nulo, inclusive vazio. Nas demais formas testa caminho não nulo. `entregarDestilado` pode limpar o caminho por erro, mas o Codex pode falhar ao ler depois. Verdadeiro não prova recebimento ou leitura. Falso também não exclui consulta autônoma pelo passo 0, inclusive com injeção desligada. A tabela de evidência da §8 seria declaração do agente e não está nos logs.

### Volume estático e incerteza das etapas sem medição

Cada linha usa uma cópia local por arquivo em bytes UTF-8 e compara a mesma skill no HEAD. A aproximação é `floor(bytes × 10 / 35)`, emprestada de `context-pack-service.ts:477`, aplicada à soma local. Templates em `assets/` da skill são um cenário sem substituição pelo projeto. A última linha usa o corpo sem frontmatter nos dois estados.

| Etapa | Skill HEAD | Skill local | Templates locais | Tokens aproximados de uma exposição local |
| --- | --- | --- | --- | --- |
| PRD | 13276 | 12772 | 5198 | 5134 |
| TechSpec | 17140 | 16397 | 13145 | 8440 |
| Tasks | 14648 | 14028 | 7735 + 788 | 6443 |
| Execução, corpo antes de interpolar | 13833 | 10926 | fora da conta | 3121 |

É uma escala de texto disponível. Não mede uma sessão nem estabelece limite inferior. Tokenizador, comentários, substituições, referências adicionais, diálogos, respostas, cache e reapresentações mudam o volume. O template individual não mede uma task preenchida. PRD, TechSpec, geração de tasks e execução interativa têm zero observações identificáveis de uso, duração, custo, validações ou tentativas em qualquer grupo. Período, totais e percentis dessas etapas são desconhecidos.

## 2. Diagnóstico quantitativo

### Inventário e vínculo

De 03/09 a 24/12/2026 UTC, 15 diretórios de projeto em `~/.specifica-br/logs/`, 133 JSONL e 133 stderr homônimos, sem órfãos, outros arquivos ou links. Leitura local de todas as linhas, sem o limite de 100 do `RunLoggerService.readPreviousRuns`. Foram 1.564 eventos válidos, zero linhas inválidas, um `run_start` por arquivo. `RunLoggerService.open` usa append e ID local por segundo, razão para conferir essa unicidade. Período pelo `ts` ISO. Os valores dos logs foram tratados como dados, sem seguir caminhos.

| Eventos | Reais | Simulação |
| --- | --- | --- |
| run_start / preflight / confirmacao_execucao / run_end | 122 / 122 / 107 / 121 | 11 / 6 / 5 / 9 |
| pack_build / pack_build_failed / pack_reused | 16 / 11 / 67 | 0 / 0 / 0 |
| start / end / skip | 296 / 173 / 11 | 4 / 4 / 60 |
| rate_limited / aguardando_limite / retomada | 120 / 116 / 111 | 0 / 0 / 0 |
| interrompido / tasks_nao_certificadas | 12 / 60 | 0 / 0 |

- Separação por `run_start.dry_run`. Reais significam apenas fora da simulação. Não se distinguiu produção de testes de CLI. Das 107 confirmações reais, 97 confirmadas, 8 puladas e 2 recusadas. Todos os 71 skips têm motivo DONE. As simulações de 03/09 foram 09O1.18.27 (4 lotes, 37 skips) e 09C2.1.259 (2, 22). Em 15/10, 15O2.0.29 (1, 1). Em 02/11, 05O2.2.5 (4, quatro fins sintéticos de zero tokens, dois arquivos terminam em end). Sem inferir custo de modelo ou certificação dessas linhas.
- Dos 121 finais reais, 101 por fim da lista, 12 por interrupção, 4 por limite, 2 por preflight reprovado e 2 cancelados na confirmação. Um arquivo real termina em preflight sem início de task nem resumo. Mantido no inventário, sem imputar custo. Houve 105 lotes com início. Fim da lista admite erros.
- Grupo por ordinal do diretório ordenado lexicograficamente, ferramenta O OpenCode, C Claude Code ou X Codex e primeira versão numérica de `cli_version`. Não faltaram esses campos. Em 15O2.0.29, a grafia com prefixo e v em 14/10 cobre 8 lotes reais, 7 finais, 12 fins parciais com zero, 76 s registrados. A simples em 15/10 cobre 3 reais encerrados, 6 fins, p50/p90 de 712660,5/976151 tokens, 825 s. Preservar essa diferença de formato em investigação de compatibilidade. `modo_de_execucao` real tem 55 processo privado, 29 app-server e 38 desconhecidos. Não classificar os últimos como interativos.
- Chave de feature por diretório e valor exato de `feature`, de task acrescentando `task`. Há 25 features incluindo simulações, 22 reais e 21 com início. Dentro do arquivo, ordem das linhas e ocorrência de start por task identificam a tentativa. Fora dele, ordenar por ts e manter a chave apenas como aproximação. Homônimos, revisões e reinicializações podem confundir repetições. Não usar sessão como chave de feature.

### Reconciliação das tentativas

Os 296 inícios reais se dividem em 173 seguidos de end, 119 de rate_limited com contexto task e 4 de interrupção direta. São 185 pares lote/task mais 111 reinícios. Em 07O1.18.27 há ainda um limite sem contexto nem ordinal depois de um end de sucesso. Esse evento encerra o lote e não acrescenta tentativa. Das 120 ocorrências de limite, 116 levaram a espera, 4 a encerramento direto. Foram 118 por sondagem, 1 com horário informado e 1 desconhecida. As 111 retomadas renovaram janela e precederam start da mesma task. As outras 5 esperas foram interrompidas. Somadas a 4 interrupções em task e 3 após falha de geração, explicam as 12 interrupções.

Para cada start seguido de end, a diferença entre acumulado depois e antes coincide com `tokens_gastos_task`. Para cada um dos 119 limites imediatos usei o próximo `start.tokens_gastos_acumulado_antes` ou, ao terminar, `run_end.tokens_gastos_total`, menos o acumulado anterior ao limite. Não houve geração interveniente. Encontrados 111 deltas zero e 8 positivos em 3 grupos, 39.621.475 tokens, 10,15% do total. É atribuição por intervalo, sem decomposição por componente ou garantia de que um zero corresponda a ausência de uso. A renovação da janela preserva o acumulado em `AccountingService.renovarJanelaDeExecucao`.

**Conferência por arquivo encerrado**. A soma de `end` (343.433.485), `pack_build` (7.323.064), `pack_build_failed` (0 registrado) e diferenças (39.621.475) resulta em 390.378.024. O saldo é zero em cada lote. Não somar novamente run_end, acumulados, snapshots ou contadores de cache. Interrupções sem fechamento de tentativa continuam com gasto efetivo desconhecido. O indicador de consumo não contabilizado consta como falso em 109 finais reais e falta em 12. Isso não certifica captura integral.

`tempo_total_segundos` e espera em 111/121 finais reais somam 239.648 s e 172.745 s, respectivamente. A espera já está incluída. As retomadas somam 172.396 s efetivos, diferença de 349 s em esperas interrompidas. Os 47.419 s de fins de task têm outra cobertura. `duration_api_ms` só é positivo nos 7 fins Claude. USD 26,929934 em run_end vêm de dois lotes Claude, contra USD 26,93 somados nos sete fins, diferença de precisão de USD 0,000066. Os demais zeros são valores registrados e não demonstram gratuidade.

### Componentes e comparabilidade

`src/utils/accounting.ts`, método `accumulate`, usa I + O + W + L + R quando R existe. A igualdade vale em 173/173 fins reais. Este é tráfego contabilizado pela CLI, incluindo cache, sem equivalência direta a preço ou a texto único.

- Claude, `claude-code-adapter.ts:315–364`, soma `modelUsage` quando disponível, com alternativa `usage`, sem juntar os dois. R nulo nos sete. OpenCode, `opencode-adapter.ts:317–437`, soma cinco componentes de `step_finish`, ignora `part.tokens.total` e sinaliza parse parcial. A exclusividade no provedor histórico é desconhecida. R excede O em parte da série, portanto não cabe subtraí-lo universalmente.
- Codex, `codex-adapter.ts:87–100,383–384`, usa o último total válido conforme normalização do evento acumulado, retirando leituras e gravações da entrada e raciocínio da saída antes de separar os campos. Não repetir essas subtrações nos logs. Um turno Codex pode incluir múltiplas ações. Não comparar diretamente com passos OpenCode ou turnos Claude.
- L soma 326.876.661, cerca de 95,2% dos fins. Restam 16.556.824 sem L, ainda com W. Não se pode identificar PRD, pacote ou código nesses contadores. Em pack_build faltam campos de raciocínio e os quatro componentes ficam 107.739 abaixo do total. É saldo não discriminado compatível com o campo ausente, sem atribuí-lo como fato.
- `attempt-accounting.ts:dadosDaTentativa`, `task-runner.ts:786–830` e `context-pack-service.ts:366–380` já preveem `attempt_end` com UUID criado no fechamento, parcialidade e `consumo_contabilizado` no evento montado. Há zero na amostra. Em versões futuras usar a tentativa detalhada para decompor o total e end para desfecho. Separar tentativas excluídas do acumulado e nunca adicionar os dois registros da mesma chamada.

### Certificação, repetição e diagnósticos

`run_end.tasks_executadas` soma 173 e `tasks_com_erro` soma 35. Aplicando `TaskRunner.tentarTask:838–894`, 106/173 têm sucesso sem aviso, 32/173 sucesso sem certificação e 35/173 erro. Filtrar primeiro `is_error`, pois `sem_certificacao=false` inclui erros e simulações. Há inclusive um erro com subtipo success e outro com saída zero. O runner relê DONE e verifica falha específica quando informada. Não inspecionamos as tasks, a cobertura funcional ou os testes. Dos 32 avisos, 22 são Codex e 6 desses registram falha explícita. Os 60 eventos `tasks_nao_certificadas` são listas possivelmente repetidas, com 249 entradas em tasks e 78 em nesta_execucao, fora do denominador.

Os 106 sucessos pelo indicador somam 272.873.710 tokens, os 32 avisos 49.366.846 e os 35 erros 21.192.929. Há 141 fins positivos, p50/p90 de 1.374.101/5.812.902. Os 32 zeros são erros sem turnos, 12 parciais de parse e 20 sem marca de parcialidade. A tabela principal inclui todos para reconciliar, sem interpretar a mediana de zeros como eficiência.

Das 111 chaves iniciadas, 110 têm end em algum momento e 91 chegam a sucesso sem aviso. Pelo último end há 90 sucessos, 8 avisos e 12 erros. Em 19 chaves há 63 fins adicionais, somando 107.852.519 tokens. Destes, 24 seguem aviso, 23 erro e 16 sucesso anterior. Podem ser revisões deliberadas. A soma é subconjunto dos fins e não representa economia disponível. Dez chaves cruzam grupos. A causa das repetições entre lotes permanece desconhecida.

Os 133 stderr totalizam 2.246 bytes, 117 vazios. Classificação local por termos e evento associado, sem reproduzir mensagens. Sete de 15O2.0.29 indicam opção não reconhecida, coincidindo com 12 parse_error e sete falhas de pacote. Não é possível isolar a origem de cada linha por subprocesso. Três de OpenCode indicam SIGTERM em lotes interrompidos. Dos seis Codex, quatro trazem diagnóstico mesmo com turno completed, um acompanha falha de turno e outro reprovação preliminar. Em 11 fins Codex há 34 chamadas MCP registradas, 22 sucessos, 4 falhas e 8 sem resultado. Não há evento que identifique uma seção de documento devolvida ao modelo.

### Contexto observado

Dos 122 lotes reais, 102 tinham contexto habilitado. Houve 94 decisões registradas e oito habilitados sem decisão observável. Vinte desabilitados. Das 16 construções, 15 por ausência e uma por fonte mais recente em 02O2.2.5. As 11 falhas por arquivo não gerado trazem 8 error OpenCode e 3 parse_error Claude, todas com zero registrado e sem componentes. Os 8 lotes com falha que avançaram tiveram 15 fins sem sinalização de contexto. Dos 67 reúsos, 63 tiveram início. Uma construção de 252.780 tokens em 15O2.0.29 ficou sem início no mesmo lote. Não se pode excluir aproveitamento posterior.

| Ferramenta e modo do lote | Indicador | Inícios / fins | Tokens dos fins | p50 / p90 por fim | Avisos / erros |
| --- | --- | --- | --- | --- | --- |
| OpenCode prompt | sim | 148 / 64 | 174435479 | 1209218,5 / 9072923 | 8 / 14 |
| OpenCode prompt | não | 20 / 20 | 1791566 | 0 / 111856 | 0 / 15 |
| OpenCode instructions | sim | 93 / 54 | 107273154 | 1553528 / 4544523 | 1 / 5 |
| Claude n/a | sim | 7 / 7 | 24578328 | 3216270 / 7465197 | 1 / 0 |
| Codex n/a | sim | 12 / 12 | 21296738 | 651776 / 4621545 | 9 / 1 |
| Codex n/a | não | 16 / 16 | 14058220 | 538800 / 2862814 | 13 / 0 |

São 260/296 inícios e 137/173 fins sinalizados. Dos 36 fins sem sinalização, 21 tinham contexto desligado e 15 vieram após falha. A concentração de erros, as diferentes features, versões e modelos impedem usar essa divisão para atribuir efeito. O n/a indica ausência de escolha de modo, não ausência de contexto.

### Amostra por grupo

Datas UTC em mês-dia de 2026. Lotes iniciados/encerrados, F features, T chaves iniciadas, G/F/R construções/falhas/reúsos, Cob. número de finais com tempo. USD é soma de run_end. Traço indica indisponibilidade ou ausência de amostra. Valores numéricos nas tabelas calculadas usam ponto decimal sem separador de milhar. Mediana convencional com média central e p90 pelo posto `ceil(0,90 × n)` a partir de 1. Em amostras pequenas o p90 pode ser o máximo. Totais recalculados sobre observações, sem somar cardinalidades distintas.

| Grupo | UTC | Lotes | F | T | Inícios/fins/limites/retomadas | G/F/R | Espera/total(s) | Cob. | USD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01O2.1.3 | 10-22 a 10-23 | 2/2 | 1 | 10 | 10/10/0/0 | 1/0/1 | 0/2727 | 2 | 0.0 |
| 01O2.1.4 | 10-26 a 10-26 | 1/1 | 1 | 2 | 2/2/0/0 | 0/0/1 | 0/848 | 1 | 0.0 |
| 02C2.1.268 | 11-01 a 11-01 | 1/1 | 1 | 0 | 0/0/0/0 | 0/0/0 | 0/3 | 1 | 0.0 |
| 02O2.2.5 | 11-01 a 11-03 | 10/10 | 1 | 11 | 74/15/58/52 | 2/0/8 | 124400/134358 | 10 | 0.0 |
| 02O2.4.1 | 11-25 a 11-26 | 13/13 | 1 | 11 | 36/22/13/13 | 1/0/11 | 34373/51832 | 13 | 0.0 |
| 02O2.4.2 | 11-27 a 11-27 | 3/3 | 1 | 2 | 3/2/0/0 | 0/0/3 | 0/6369 | 3 | 0.0 |
| 02X0.172.0 | 11-26 a 11-27 | 29/29 | 1 | 10 | 28/28/0/0 | 1/0/11 | 0/5132 | 29 | 0.0 |
| 03O1.18.27 | 09-03 a 09-03 | 3/3 | 2 | 4 | 4/4/0/0 | 2/0/0 | – | 0 | 0.0 |
| 04O1.18.32 | 09-24 a 09-26 | 17/17 | 1 | 8 | 18/18/0/0 | 1/0/15 | 0/3813 | 17 | 0.0 |
| 06O2.5.0 | 12-09 a 12-09 | 1/1 | 1 | 1 | 1/1/0/0 | 1/0/0 | 0/247 | 1 | 0.0 |
| 07C2.1.259 | 09-03 a 09-04 | 1/1 | 1 | 4 | 4/4/0/0 | 0/0/1 | – | 0 | 14.238274 |
| 07C2.1.261 | 09-05 a 09-05 | 2/2 | 1 | 3 | 3/3/0/0 | 0/1/1 | 0/1890 | 2 | 12.69166 |
| 07O1.18.27 | 09-04 a 09-04 | 1/1 | 1 | 1 | 1/1/1/0 | 0/0/1 | – | 0 | 0.0 |
| 08O2.0.32 | 10-19 a 10-19 | 4/4 | 2 | 13 | 13/13/0/0 | 2/0/2 | 0/3155 | 4 | 0.0 |
| 08O2.1.0 | 10-20 a 10-20 | 1/1 | 1 | 6 | 6/6/0/0 | 1/0/0 | 0/1167 | 1 | 0.0 |
| 08O2.1.1 | 10-20 a 10-20 | 1/1 | 1 | 6 | 6/6/0/0 | 1/0/0 | 0/1404 | 1 | 0.0 |
| 09C2.1.260 | 09-04 a 09-04 | 1/1 | 1 | 0 | 0/0/0/0 | 0/1/0 | – | 0 | 0.0 |
| 09C2.1.261 | 09-04 a 09-04 | 1/1 | 1 | 0 | 0/0/0/0 | 0/1/0 | – | 0 | 0.0 |
| 09O1.18.27 | 09-03 a 09-04 | 3/3 | 2 | 3 | 3/3/0/0 | 0/1/0 | – | 0 | 0.0 |
| 09O2.6.7 | 12-23 a 12-24 | 10/10 | 1 | 10 | 59/11/48/46 | 1/0/9 | 13972/25235 | 10 | 0.0 |
| 10O2.0.29 | 10-14 a 10-14 | 1/1 | 1 | 1 | 1/1/0/0 | 0/0/0 | 0/82 | 1 | 0.0 |
| 11O2.0.29 | 10-14 a 10-14 | 1/1 | 1 | 1 | 1/1/0/0 | 0/0/0 | 0/67 | 1 | 0.0 |
| 12O2.0.29 | 10-14 a 10-14 | 1/1 | 1 | 1 | 1/1/0/0 | 0/0/0 | 0/64 | 1 | 0.0 |
| 13O2.0.29 | 10-14 a 10-14 | 2/2 | 1 | 1 | 2/2/0/0 | 1/0/1 | 0/281 | 2 | 0.0 |
| 14O2.0.29 | 10-14 a 10-14 | 1/1 | 1 | 1 | 1/1/0/0 | 0/0/0 | 0/73 | 1 | 0.0 |
| 15O2.0.29 | 10-14 a 10-15 | 11/10 | 2 | 12 | 19/18/0/0 | 1/7/2 | 0/901 | 10 | 0.0 |
| O | 09-03 a 12-24 | 87/86 | 22 | 104 | 261/138/120/111 | 15/8/54 | 172745/232623 | 79 | 0.0 |
| C | 09-03 a 11-01 | 6/6 | 3 | 7 | 7/7/0/0 | 0/3/2 | 0/1893 | 3 | 26.929934 |
| X | 11-26 a 11-27 | 29/29 | 1 | 10 | 28/28/0/0 | 1/0/11 | 0/5132 | 29 | 0.0 |
| Total | 09-03 a 12-24 | 122/121 | 22 | 111 | 296/173/120/111 | 16/11/67 | 172745/239648 | 111 | 26.929934 |

### Execução e reconciliação por grupo

Em cada linha, fins, contexto gerado e diferença nos limites somam o lote. As duas últimas colunas usam p50/p90 em tokens por chave iniciada com diferenças atribuídas e por encerramento individual, respectivamente. Incluem zeros registrados. Uma chave pode cruzar grupos. Os totais recalculam as chaves.

| Grupo | Fins | Geração | Diferença | Lote | Chave | Fim |
| --- | --- | --- | --- | --- | --- | --- |
| 01O2.1.3 | 18198028 | 996118 | 0 | 19194146 | 1678017/2821337 | 1678017/2821337 |
| 01O2.1.4 | 9271288 | 0 | 0 | 9271288 | 4635644/6359849 | 4635644/6359849 |
| 02C2.1.268 | 0 | 0 | 0 | 0 | – | – |
| 02O2.2.5 | 35559971 | 910344 | 23604884 | 60075199 | 3452100/5761960 | 2691344/5761960 |
| 02O2.4.1 | 38802864 | 283891 | 8364803 | 47451558 | 1334533/12592348 | 118431/4227545 |
| 02O2.4.2 | 11509901 | 0 | 0 | 11509901 | 5754950.5/10673235 | 5754950.5/10673235 |
| 02X0.172.0 | 35354958 | 249945 | 0 | 35604903 | 2235085.5/8204008 | 635260/3916859 |
| 03O1.18.27 | 949140 | 401379 | 0 | 1350519 | 191597.5/380887 | 191597.5/380887 |
| 04O1.18.32 | 28651239 | 341546 | 0 | 28992785 | 1633000/14563407 | 1530035/3085480 |
| 06O2.5.0 | 694862 | 207217 | 0 | 902079 | 694862/694862 | 694862/694862 |
| 07C2.1.259 | 12808022 | 0 | 0 | 12808022 | 3354040.5/3524344 | 3354040.5/3524344 |
| 07C2.1.261 | 11770306 | 0 | 0 | 11770306 | 3216270/7465197 | 3216270/7465197 |
| 07O1.18.27 | 2988916 | 0 | 0 | 2988916 | 2988916/2988916 | 2988916/2988916 |
| 08O2.0.32 | 20883237 | 2007486 | 0 | 22890723 | 1150945/4017754 | 1150945/4017754 |
| 08O2.1.0 | 12872252 | 513946 | 0 | 13386198 | 1407663.5/6555743 | 1407663.5/6555743 |
| 08O2.1.1 | 15211441 | 622827 | 0 | 15834268 | 2665398.5/4365909 | 2665398.5/4365909 |
| 09C2.1.260 | 0 | 0 | 0 | 0 | – | – |
| 09C2.1.261 | 0 | 0 | 0 | 0 | – | – |
| 09O1.18.27 | 0 | 0 | 0 | 0 | 0/0 | 0/0 |
| 09O2.6.7 | 83332828 | 411986 | 7651788 | 91396602 | 8192886/15776845 | 7312849/12290595 |
| 10O2.0.29 | 120628 | 0 | 0 | 120628 | 120628/120628 | 120628/120628 |
| 11O2.0.29 | 95188 | 0 | 0 | 95188 | 95188/95188 | 95188/95188 |
| 12O2.0.29 | 96680 | 0 | 0 | 96680 | 96680/96680 | 96680/96680 |
| 13O2.0.29 | 171776 | 123599 | 0 | 295375 | 171776/171776 | 85888/89576 |
| 14O2.0.29 | 111856 | 0 | 0 | 111856 | 111856/111856 | 111856/111856 |
| 15O2.0.29 | 3978104 | 252780 | 0 | 4230884 | 164877.5/849673 | 0/849673 |
| O | 283500199 | 7073119 | 39621475 | 330194793 | 1546296.5/8878829 | 1032017/5761960 |
| C | 24578328 | 0 | 0 | 24578328 | 3216270/7465197 | 3216270/7465197 |
| X | 35354958 | 249945 | 0 | 35604903 | 2235085.5/8204008 | 635260/3916859 |
| Total | 343433485 | 7323064 | 39621475 | 390378024 | 1793414/9035355 | 976151/4819752 |

### Componentes dos encerramentos reais

I e O são entrada e saída. W e L são gravação e leitura de cache. R é raciocínio. A coluna positiva/parcial conta fins com tokens positivos e fins com contabilidade parcial. C/A/E separa certificados pelo indicador, avisos e erros. Repetições são fins além do primeiro dentro da linha. A duração usa wall_seconds em soma e p50/p90 por fim. Turnos seguem a unidade de cada adaptador.

| Grupo | I | O | W | L | R | Positiva/parcial | C/A/E | Repetições | Segundos | p50/p90 | Turnos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01O2.1.3 | 541828 | 111889 | 0 | 17440256 | 104055 | 10/0 | 10/0/0 | 0 | 2580 | 268/368 | 324 |
| 01O2.1.4 | 420760 | 57645 | 0 | 8751872 | 41011 | 2/0 | 2/0/0 | 0 | 824 | 412/536 | 102 |
| 02O2.2.5 | 933796 | 162021 | 0 | 34292096 | 172058 | 9/0 | 8/0/7 | 5 | 5871 | 314/1076 | 555 |
| 02O2.4.1 | 1224123 | 228223 | 0 | 37195072 | 155446 | 11/0 | 5/6/11 | 11 | 6681 | 24/1107 | 379 |
| 02O2.4.2 | 288147 | 68334 | 0 | 11126208 | 27212 | 2/0 | 1/0/1 | 0 | 2577 | 1288.5/2393 | 97 |
| 02X0.172.0 | 1704733 | 163060 | 0 | 33474432 | 12733 | 28/0 | 5/22/1 | 18 | 4778 | 92.5/430 | 28 |
| 03O1.18.27 | 76757 | 9465 | 0 | 853056 | 9862 | 4/0 | 4/0/0 | 0 | 483 | 110/184 | 36 |
| 04O1.18.32 | 1428648 | 167589 | 0 | 26951273 | 103729 | 18/0 | 16/2/0 | 10 | 3452 | 180.5/243 | 505 |
| 06O2.5.0 | 33400 | 8533 | 0 | 652032 | 897 | 1/0 | 1/0/0 | 0 | 146 | 146/146 | 20 |
| 07C2.1.259 | 256 | 133031 | 481458 | 12193277 | – | 4/0 | 4/0/0 | 0 | 1738 | 435.5/489 | 164 |
| 07C2.1.261 | 198 | 126092 | 391196 | 11252820 | – | 3/0 | 2/1/0 | 0 | 1766 | 481/1073 | 122 |
| 07O1.18.27 | 89782 | 16273 | 0 | 2866304 | 16557 | 1/0 | 1/0/0 | 0 | 739 | 739/739 | 40 |
| 08O2.0.32 | 1244215 | 131830 | 0 | 19380096 | 127096 | 13/0 | 12/1/0 | 0 | 2876 | 168/373 | 330 |
| 08O2.1.0 | 913261 | 83906 | 0 | 11828608 | 46477 | 6/0 | 6/0/0 | 0 | 1066 | 167/367 | 174 |
| 08O2.1.1 | 557662 | 78520 | 0 | 14522368 | 52891 | 6/0 | 6/0/0 | 0 | 1312 | 178.5/504 | 203 |
| 09O1.18.27 | 0 | 0 | 0 | 0 | 0 | 0/0 | 0/0/3 | 0 | 12 | 4/4 | 0 |
| 09O2.6.7 | 2540156 | 243234 | 0 | 80035840 | 513598 | 11/0 | 11/0/0 | 1 | 9383 | 985/1368 | 747 |
| 10O2.0.29 | 16504 | 1464 | 0 | 98304 | 4356 | 1/0 | 1/0/0 | 0 | 82 | 82/82 | 7 |
| 11O2.0.29 | 14221 | 1065 | 0 | 77376 | 2526 | 1/0 | 1/0/0 | 0 | 67 | 67/67 | 6 |
| 12O2.0.29 | 18516 | 1121 | 0 | 74368 | 2675 | 1/0 | 1/0/0 | 0 | 63 | 63/63 | 6 |
| 13O2.0.29 | 31772 | 1850 | 0 | 131008 | 7146 | 2/0 | 2/0/0 | 1 | 155 | 77.5/79 | 10 |
| 14O2.0.29 | 10443 | 1299 | 0 | 97472 | 2642 | 1/0 | 1/0/0 | 0 | 73 | 73/73 | 7 |
| 15O2.0.29 | 349612 | 28136 | 0 | 3582523 | 17833 | 6/12 | 6/0/12 | 6 | 695 | 0/144 | 107 |
| O | 10733603 | 1402397 | 0 | 269956132 | 1408067 | 106/12 | 95/9/34 | 35 | 39137 | 145/880 | 3655 |
| C | 454 | 259123 | 872654 | 23446097 | – | 7/0 | 6/1/0 | 0 | 3504 | 461/1073 | 286 |
| X | 1704733 | 163060 | 0 | 33474432 | 12733 | 28/0 | 5/22/1 | 18 | 4778 | 92.5/430 | 28 |
| Total | 12438790 | 1824580 | 872654 | 326876661 | 1420800 | 141/12 | 106/32/35 | 63 | 47419 | 145/712 | 3969 |

### Gerações com arquivo produzido

A diferença interna é o total de pack_build menos I, O, W e L. W foi zero em todas. Est. soma est_tokens_pack. Tempo vem de duracao_segundos com cobertura entre parênteses. Todos os custos de geração bem-sucedida registram USD 0. Os percentis são por construção.

| Grupo | N | I | O | L | Dif.interna | Total | p50/p90 | Bytes | Est. | Tempo(s) | Turnos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01O2.1.3 | 1 | 80097 | 11644 | 895872 | 8505 | 996118 | 996118/996118 | 30947 | 8842 | 141 (1) | 16 |
| 02O2.2.5 | 2 | 137069 | 13643 | 742144 | 17488 | 910344 | 455172/504794 | 37537 | 10724 | 408 (2) | 18 |
| 02O2.4.1 | 1 | 64544 | 6033 | 208192 | 5122 | 283891 | 283891/283891 | 17042 | 4869 | 105 (1) | 7 |
| 02X0.172.0 | 1 | 36276 | 5118 | 208384 | 167 | 249945 | 249945/249945 | 21160 | 6045 | 120 (1) | 1 |
| 03O1.18.27 | 2 | 39409 | 5251 | 342464 | 14255 | 401379 | 200689.5/206744 | 12620 | 3605 | 0 (0) | 15 |
| 04O1.18.32 | 1 | 53365 | 7977 | 278792 | 1412 | 341546 | 341546/341546 | 20587 | 5882 | 47 (1) | 8 |
| 06O2.5.0 | 1 | 63696 | 9712 | 131840 | 1969 | 207217 | 207217/207217 | 32055 | 9158 | 98 (1) | 5 |
| 08O2.0.32 | 2 | 158024 | 18405 | 1820416 | 10641 | 2007486 | 1003743/1245955 | 44015 | 12575 | 239 (2) | 33 |
| 08O2.1.0 | 1 | 93983 | 10366 | 404224 | 5373 | 513946 | 513946/513946 | 27500 | 7857 | 87 (1) | 10 |
| 08O2.1.1 | 1 | 77890 | 14550 | 524160 | 6227 | 622827 | 622827/622827 | 39996 | 11427 | 89 (1) | 11 |
| 09O2.6.7 | 1 | 85890 | 11145 | 288256 | 26695 | 411986 | 411986/411986 | 32959 | 9416 | 345 (1) | 7 |
| 13O2.0.29 | 1 | 29842 | 1214 | 84928 | 7615 | 123599 | 123599/123599 | 2606 | 744 | 126 (1) | 6 |
| 15O2.0.29 | 1 | 55755 | 7709 | 187046 | 2270 | 252780 | 252780/252780 | 21801 | 6228 | 100 (1) | 6 |
| O | 15 | 939564 | 117649 | 5908334 | 107572 | 7073119 | 405550/996118 | 319665 | 91327 | 1785 (13) | 142 |
| X | 1 | 36276 | 5118 | 208384 | 167 | 249945 | 249945/249945 | 21160 | 6045 | 120 (1) | 1 |
| Total | 16 | 975840 | 122767 | 6116718 | 107739 | 7323064 | 373548/996118 | 340825 | 97372 | 1905 (14) | 143 |

### Acumulado por feature observada

F em ordem de primeira aparição UTC entre lotes reais, com desempate por ordem de arquivo. Grupo lista as combinações presentes. As chaves agregam tentativas entre lotes. O total inclui geração uma vez por evento. Sem revisão, a linha pode unir trabalhos distintos. São fragmentos da execução, sem garantia de ciclo fechado.

| F | Grupo | Lotes | Inícios/fins | Chaves | Execução | Geração | Total | p50/p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 09O1.18.27 | 2/2 | 0/0 | 0 | 0 | 0 | 0 | – |
| 2 | 03O1.18.27 | 2/2 | 2/2 | 2 | 565945 | 206744 | 772689 | 282972.5/380887 |
| 3 | 03O1.18.27 | 1/1 | 2/2 | 2 | 383195 | 194635 | 577830 | 191597.5/193149 |
| 4 | 07C2.1.259, 07C2.1.261, 07O1.18.27 | 4/4 | 8/8 | 8 | 27567244 | 0 | 27567244 | 3201450/7465197 |
| 5 | 09C2.1.260, 09C2.1.261, 09O1.18.27 | 3/3 | 3/3 | 3 | 0 | 0 | 0 | 0/0 |
| 6 | 04O1.18.32 | 17/17 | 18/18 | 8 | 28651239 | 341546 | 28992785 | 1633000/14563407 |
| 7 | 15O2.0.29 | 5/5 | 10/10 | 6 | 0 | 0 | 0 | 0/0 |
| 8 | 15O2.0.29 | 6/5 | 9/8 | 6 | 3978104 | 252780 | 4230884 | 712660.5/976151 |
| 9 | 11O2.0.29 | 1/1 | 1/1 | 1 | 95188 | 0 | 95188 | 95188/95188 |
| 10 | 12O2.0.29 | 1/1 | 1/1 | 1 | 96680 | 0 | 96680 | 96680/96680 |
| 11 | 13O2.0.29 | 2/2 | 2/2 | 1 | 171776 | 123599 | 295375 | 171776/171776 |
| 12 | 10O2.0.29 | 1/1 | 1/1 | 1 | 120628 | 0 | 120628 | 120628/120628 |
| 13 | 14O2.0.29 | 1/1 | 1/1 | 1 | 111856 | 0 | 111856 | 111856/111856 |
| 14 | 08O2.0.32 | 3/3 | 7/7 | 7 | 11852942 | 1245955 | 13098897 | 1186635/4584734 |
| 15 | 08O2.0.32 | 1/1 | 6/6 | 6 | 9030295 | 761531 | 9791826 | 1012000/4017754 |
| 16 | 08O2.1.0 | 1/1 | 6/6 | 6 | 12872252 | 513946 | 13386198 | 1407663.5/6555743 |
| 17 | 08O2.1.1 | 1/1 | 6/6 | 6 | 15211441 | 622827 | 15834268 | 2665398.5/4365909 |
| 18 | 01O2.1.3, 01O2.1.4 | 3/3 | 12/12 | 12 | 27469316 | 996118 | 28465434 | 1881378/2992603 |
| 19 | 02C2.1.268, 02O2.2.5 | 11/11 | 74/15 | 11 | 59164855 | 910344 | 60075199 | 3452100/5761960 |
| 20 | 02O2.4.1, 02O2.4.2, 02X0.172.0 | 45/45 | 67/52 | 12 | 94032526 | 533836 | 94566362 | 4889104/17321586 |
| 21 | 06O2.5.0 | 1/1 | 1/1 | 1 | 694862 | 207217 | 902079 | 694862/694862 |
| 22 | 09O2.6.7 | 10/10 | 59/11 | 10 | 90984616 | 411986 | 91396602 | 8192886/15776845 |

## 3. Decisão econômica e proteção de qualidade

### Modelo de custo por feature

Para cada estratégia s, escolher uma unidade de cada vez. Em tokens, somar componentes exclusivos. Em USD, usar custo observado ou vetor de preços por modelo e classe de token na data, deixando desconhecido se não houver preço. Em tempo, medir também espera e caminho crítico. Uma leitura de cache pode pesar muito em tokens e pouco em dinheiro.

`C_s = B_s + G_s + U_s + Σ_i Σ_a (E_sia + D_sia + Q_sia + V_sia)`

- B cobre PRD, TechSpec e planejamento comum, com diálogos e correções. G inclui todo acréscimo de autoria inicial do contexto, inclusive dentro de gerar-tasks e falhas. U inclui reconstruções, atualização de recortes e revalidação desses artefatos. Não cobrar geração embutida duas vezes.
- i percorre tasks elegíveis, a inclui tentativas barradas, interrompidas e reaberturas. E cobre procedimento, código e trabalho restante. D cobre exposição inicial e reapresentação do contexto na conversa. Q cobre buscas e retornos adicionais, incluindo expansão integral. V cobre validações e correções dentro da tentativa. A parte com a maior que 1 é o custo de repetição. Cada token pertence a uma parcela. Se só houver total por chamada, usar esse total e deixar a partição desconhecida.
- Para estimar antes de executar, usar número esperado de tentativas por task e custo condicionado à ordem da tentativa e ao estado do cache. Se houver no máximo m tentativas, o valor esperado é a soma para a de 1 a m da probabilidade de chegar a a multiplicada pelo custo esperado dado que chegou. Não extrapolar o custo de um primeiro envio para toda a sessão.

Na amostra, a única conta agregada defensável é o trecho observado de execução. G + U registrado soma 7.323.064 e o restante dos lotes soma 383.054.960, incluindo limites. O mix de estratégias e a ausência de B impedem medir C completo. Os 16 arquivos gerados somam 340.825 bytes e 97.372 tokens estimados, p50/p90 de 6.082,5/9.416 por arquivo. Três excederam o teto entre 15 com teto 8.000, um tinha teto desligado. Para os lotes de construção, `Σ est_tokens_pack × starts do próprio lote` dá 426.894 tokens nominais, contra 296.550 se contados apenas os fins. Isso simula uma cópia por chamada, inclusive barradas. Não acrescentar ao total medido. Faltam tamanhos nos 67 reúsos, confirmação de entrega, multiplicação por turno e identificação da versão reutilizada.

### Matriz das cinco estratégias

A coluna de custo explicita G + U e D + Q por tentativa a inserir na fórmula acima. E, V e a quantidade de tentativas também podem mudar. P e T representam PRD e TechSpec, S o pacote compartilhado, K o recorte específico, J o subconjunto comum selecionado, d o custo de exposição e q o de consultas restantes.

| Estratégia | G + U | D + Q | Qualidade, atualização e rastreabilidade |
| --- | --- | --- | --- |
| Integrais em cada execução | 0 extra se usar originais atuais | d(P + T) + q(código e demais fontes) | Cobertura textual ampla, risco de truncamento e dispersão. Fixar revisão e citar IDs. Controle experimental |
| Dirigida sem pacote | Índice de seções e sua manutenção se necessário | d(referências) + q(seções, buscas e expansão) | Fonte atual e baixo custo fixo. Referência vaga ou requisito transversal aumenta consultas e risco de omissão |
| Compartilhado por feature | Construir S e regenerar por deriva | d(S inteiro) + q(mapa, lacunas e conflitos) | Consistência de literais comuns. Pode carregar contratos irrelevantes e propagar erro global. Assinatura e origem por item |
| Específico com cada task | Soma da autoria incremental de K e atualizações dos dependentes | d(K) + q(exceções e fontes) | Precisão local. Duplicar campos comuns multiplica correções. Vincular cada item a revisão e ID canônico |
| Híbrido | Construir núcleo, selecionar J e escrever apenas K exclusivo, atualizar dependentes | d(J e K sem interseção) + q(lacunas e confirmação) | Evita repetir o catálogo. Risco de filtro incompleto. Validar cobertura e dependências transitivas, preservar fonte integral acessível |

Para comparar compartilhado com dirigida, seja F a diferença fixa de B + G + U e Δ a economia média variável por task da dirigida menos a compartilhada, já incluindo tentativas, validações, entrega e consultas. Há economia estrita quando `Σ Δ_i > F`. Se F for não negativo e Δ positivo constante, `N mínimo = floor(F / Δ) + 1`. Com Δ não positivo não há amortização de F positivo. Havendo mudanças dependentes de N, recomputar U(N) e usar a desigualdade original. Para pacote existente considerar somente custos futuros evitáveis na decisão marginal, mantendo a geração passada no balanço da feature.

**Sensibilidade, não previsão.** Com a mediana observada de construção de 373.548 tokens e nenhuma atualização, seriam necessárias economias líquidas maiores que 124.516 por task em três tasks ou 37.354,8 em dez. Se a economia líquida fosse 50.000, seriam oito tasks, ou quinze com uma reconstrução de mesmo custo. O valor de 50.000 é hipotético. Tamanho do pacote e consumo total de uma task não medem Δ. Para decidir agora, só antecipar geração quando houver evidência de reúso suficiente, ou testar em braço controlado.

### Conteúdo mínimo e retorno às fontes

Usar o contrato de `src/assets/boilerplate/templates/task-template.md`, sem remover campos obrigatórios.

1. Metadata, objetivo, limites, camada, dependências, estado e pendências. Incluir revisão e referências de seção estáveis. Mapear cada RF/RNF, regra negativa e caso de borda a passo, critério e verificação, inclusive sem CT.
2. §§2.2–2.3 e 4 com CT/ENV/SEC aplicáveis, direção, origem, tipos, campos obrigatórios, limites, regex, status, erros e valores padrão literais. Manter entrada, saída e erro com exemplo mínimo fiel. Schema canônico completo na TechSpec §4. Usar nomes de variáveis sem segredos.
3. §§3, 5 e 7 com passos, caminhos e símbolos autorizados, padrões e seções de arquitetura, efeitos colaterais e condições de retomada. §§6–6.1 com testes positivos, negativos, integração quando aplicável, comandos, evidência esperada, suíte e atualização do índice. §9 só com ferramentas pertinentes e seus cinco campos ou ausência justificada. §8 registra fontes, motivos, divergências e resultados.
4. Na execução atual, usar pacote integral já injetado sem reler cópia inalterada. Se faltar injeção, verificar arquivo e validade. Consultar fontes para todas as lacunas, itens do mapa no escopo, conflito, assinatura alterada, schema duvidoso, requisito sem vínculo ou teste contraditório. Buscar IDs e cabeçalhos e recuperar seções completas com tabelas e subseções. Requisito não localizável exige PRD inteiro. Persistindo insuficiência, abrir documento integral independentemente do tamanho e registrar motivo antes de implementar. A fonte prevalece sobre derivados. Em conflito entre fontes ou critério inviável, interromper e obter decisão. Não corrigir apenas a cópia.
5. No híbrido proposto, calcular união dos IDs locais com dependências e proibições globais, conferir literais e cobertura antes do envio e invalidar recortes afetados por alteração. Se o índice não fechar, voltar ao procedimento integral pertinente. Marcar seleção parcial explicitamente para não disparar o aviso de pacote integral de `contexto-injetado.ts`.

## 4. Telemetria proposta

Reaproveitar `RunLoggerService.logEvent`, `run_start`, `start`, `attempt_end`, `end`, eventos pack, limite e `run_end`. Hoje existem parâmetros, modelos solicitados e reportados, esforço, sessão, tempos, contadores, custo, estado, listas de avisos e evidência MCP parcial. As linhas abaixo são extensões propostas. Em etapas interativas a emissão depende de integração com o hospedeiro. Validador sozinho só comprova a própria execução.

| Lacuna e evento | Campo, tipo e unidade | Coleta e decisão |
| --- | --- | --- |
| Continuidade, `stage_start/end` em PRD, TechSpec, tasks, pacote e execução | feature_id, revision_id, stage_id, parent_id, run_id como IDs opacos, etapa e modo enum, ts UTC, duração inteira ms, versão do pacote, skill, template, adaptador e esquema como strings | Comando, carregador ou integração de sessão. Distinguir revisão, versão e etapa ausente, fechar custo por feature |
| Regras, entrevista e aprovação, `decision_recorded` | origem enum usuário/projeto/CORE, revisão opaca, ação enum confirmar/corrigir/aprovar, rodada e pendências inteiras | Checkpoint de cada skill. Separar iteração solicitada de falha técnica, evitar regeneração indevida |
| Autoria e deriva, `artifact_written`, `pack_build/reused/failed` | classe enum, revisão e assinatura protegida, bytes UTF-8 inteiros, tokens estimados inteiros, método string, consumidores previstos inteiros, motivo enum, cobertura de IDs em contagens | Gravação, `ensure` e reutilização. Mensurar G e U, escolher geração tardia e detectar desatualização |
| Identidade da chamada, `attempt_start/end` | attempt_id UUID criado antes do envio, task_id e previous_attempt_id opacos, ordinal inteiro, contexto, harness, versão, modelo solicitado/efetivo, esforço, cache e causa enum, parcial e contabilizado booleanos | Runner, gerador e cada subprocesso interno do adaptador. Distinguir limite, recusa de variante, timeout, sinal, reabertura, correção e causa desconhecida |
| Entrega, `context_delivery` | classe e canal enum, revisão, estado enum referenciado/lido-local/montado/enviado/confirmado/falhou, integral booleano, bytes e tokens por bloco inteiros, método e truncamento | Após montar argumento, configuração ou mensagem e no reconhecimento disponível. Medir D e falhas de injeção sem confundir caminho com texto |
| Consulta, `source_access` | attempt_id, classe enum PRD/TechSpec/CORE/regras/task/skill/código, seção opaca, escopo enum busca/seção/integral, motivo enum lacuna/conflito/deriva/validação, bytes retornados e tokens inteiros, evidência enum ferramenta/declaração | Instrumentar retorno de ferramenta ou leitor mediado e separar declaração da §8. Medir Q, reincidência de leituras e frequência de expansão |
| Consumo, `usage_observed` ou extensão de `attempt_end` | I/O/W/L/R e total nativo inteiros em tokens, semântica enum acumulado/delta/inclusivo, sequência inteira, custo decimal USD, origem enum reportado/estimado/ausente, tempo ms, motivo de parcialidade | Parser por turno ou última medição acumulada. Conciliar sobreposição, custo marginal, cache e consumo antes de interrupção |
| Validação, `validation_end` | etapa e tipo enum gate/validador/build/teste/contrato/índice, revisão, rodada, exit code, executados, falhas, ignorados, IDs cobertos/esperados como inteiros, duração ms, aprovado booleano | Scripts, runner de testes e conferência independente após edição. Bloquear suíte vazia, contrato ausente, falha e regressão |
| Desfecho, `certification_checked` e `run_end` | DONE, índice, critérios e evidência como booleanos anuláveis, motivo enum, reabertura vinculada, espera e tempo ativo em ms, tentativas sem fim inteiras | Releitura pós-task e fechamento. Distinguir sucesso de processo, certificação e retrabalho. Reconciliar tentativas órfãs |

**Limites de coleta.** Claude em resultado agregado não oferece trilha de arquivo nesta implementação. OpenCode tem fluxo de passos, mas o parser atual não prova acesso por seção. Codex observa totais e itens MCP, sem garantia sobre leitura via comandos genéricos. Em qualquer harness, só classificar retorno da ferramenta quando houver evento confiável. Um reconhecimento de transporte não prova atenção do modelo. Se não houver integração, registrar desconhecido e a fração observável por canal. Não inferir conteúdo pelo comando ou stderr.

**Privacidade e integridade.** Usar lista permitida de campos, IDs aleatórios e assinaturas locais com chave por projeto, sem caminhos absolutos, prompts, respostas, argumentos, segredos, conteúdo de documentos, mensagens de erro livres ou raciocínio textual. Coletar somente contadores de raciocínio. Separar diagnóstico bruto opcional com acesso restrito e retenção curta. Deduplicar por ID da chamada e sequência, guardar nulos para indisponível e reconciliar antes de exportar agregados. Manter falhas e execuções incompletas no denominador de cobertura.

## 5. Recomendações em ordem

| Ordem e ação | Economia potencial e base | Confiança, esforço e risco |
| --- | --- | --- |
| 1. Correlacionar tentativas e validar pré-requisitos, compatibilidade e certificação antes de repetir | Alta se evitável. Medidos 39,62 milhões em intervalos de limite e 107,85 milhões em fins posteriores. Não tratar esses volumes como desconto. Retomar com inspeção de estado e validação obrigatória | Alta na existência, média na economia. Esforço médio, risco médio de pular trabalho parcial |
| 2. Medir entregas e leituras e corrigir referências imprecisas na geração de tasks | Potencial alto se houver expansão recorrente. Hipótese ainda sem contagem. Preservar fallback integral e teste de cobertura | Alta na lacuna, baixa na magnitude. Esforço médio a alto por harness, risco baixo com coleta mínima |
| 3. Adiar construção para a primeira task elegível e conferir deriva antes de cada tentativa | Potencial médio. 16 construções, uma sem início no lote, 67 reúsos. Evitar geração inútil e pacote antigo. Reavaliar custo de entrega mesmo em reúso | Média. Esforço baixo a médio, risco baixo se preservar travas e assinatura |
| 4. Testar recorte híbrido com verificação de IDs e literais | Potencial alto em features com grande interseção ou muito material irrelevante. Hipótese. Comparar com leitura dirigida e pacote atual | Baixa sobre ganho líquido. Esforço alto, risco alto de omissão ou deriva |
| 5. Manter compactação de autoria e remover duplicações comprovadas no prompt | Ganho estático de 4.457 bytes no gerador e 2.907 no corpo de execução local frente ao HEAD. Economia faturada desconhecida | Alta nos bytes. Esforço baixo, risco médio se instrução obrigatória desaparecer |

## 6. Experimento pareado proposto, sem execução

1. **Amostra.** Selecionar prospectivamente 24 features autorizadas, oito por faixa de 1–3, 4–8 e 9 ou mais tasks, equilibrando contrato externo, volume documental e complexidade de testes. Estratificar pelo plano de referência congelado. Usar piloto separado para dimensionar potência de 80% para redução de 10% com a variância pareada observada. Ampliar a amostra antes do estudo principal se necessário. Não derivar o tamanho do efeito do histórico.
2. **Pares.** Para cada feature congelar revisão do código, regras, pedido, respostas e decisões aprovadas, PRD, TechSpec, plano, testes e conjunto de requisitos de referência. Medir autoria comum uma vez por repetição e atribuí-la igualmente aos cinco braços. A partir da mesma revisão técnica gerar as variantes das tasks com a mesma decomposição, cobrando toda autoria incremental. Em bloco separado aplicar a mesma atualização documental planejada a todos para medir U. Preservar um braço sem alteração.
3. **Controles.** Comparar as cinco linhas da matriz com três repetições independentes por combinação feature, braço, harness e regime de cache. Randomizar a ordem em blocos balanceados. Restaurar cópia limpa e sessão nova por braço, conservando o estado entre tasks do mesmo braço. Fixar versão do pacote, modelo efetivo, esforço, permissões, ferramentas, orçamento, política de espera e suíte. Desativar roteamento variável. Bloquear por harness quando não houver modelo comum. Cache frio isolado e quente com aquecimento idêntico e custo de preparação discriminado. Se não controlável, registrar cache observado e separar o estrato. No braço dirigido impedir descoberta automática de pacote residual.
4. **Métrica primária.** Tokens normalizados do ciclo completo por feature atribuída, incluindo autoria, atualização, ferramentas incorporadas ao uso, validações, falhas e todas as tentativas até certificação ou limite comum. Usar uma fonte exclusiva por chamada. Não adicionar estimativas de entrega aos contadores do provedor. Reportar também tokens sem leitura de cache, USD quando disponível, p90 de duração, taxa de expansão integral, consultas por ID, repetições e custo por feature certificada. Execução incompleta permanece na análise e falha no critério de qualidade. Uso irrecuperável torna o par inconclusivo para economia.
5. **Qualidade.** Revisão independente cega ao braço e testes de referência externos às tasks geradas. Exigir 100% dos RF/RNF e CT/ENV/SEC aplicáveis rastreados e verificados, literais idênticos, zero regressões ou omissões críticas, validadores e build aprovados, suíte obrigatória não vazia sem falhas nem redução indevida de casos, evidências, índice e DONE consistentes. Exigir certificação de todas as features, sem ampliar orçamento para favorecer braço.
6. **Decisão prévia.** Comparador principal é o compartilhado atual. Calcular média das repetições por feature e razão de totais pareados candidato/base dentro de cada estrato de harness e cache. Reamostrar features inteiras com seus pares em 10.000 réplicas estratificadas. Usar limites superiores unilaterais com correção de Bonferroni para as quatro comparações contra a base, erro familiar de 5%. Adotar no estrato apenas se limite superior da razão for menor que 0,90, qualidade integral, p90 de tempo no máximo 10% maior e custo USD sem aumento quando observável. Rejeitar por regressão ou evidência de ausência de ganho mínimo. Se intervalo cruzar o limiar, dados forem incompletos ou cache não controlado, manter a política vigente e classificar como inconclusivo. Sem preço confiável, restringir a conclusão a tokens e tempo.

## 7. Verificação e limites

Conferidos pares de arquivos, eventos, vínculos sequenciais, deltas, componentes, custos e cardinalidades. As tabelas distinguem denominadores por lote, tentativa, fim, chave e feature. Apenas fontes permitidas e logs locais foram usados. Não foram seguidos links ou referências dos registros. Nenhum artefato das áreas excluídas foi consultado. Não foram executados build, testes do projeto ou experimento. Permanecem sem verificação a versão instalada em cada lote, a fidelidade dos documentos e dos testes reais, os textos efetivamente recebidos pelo modelo, a composição dos deltas, a equivalência de revisões e a economia causal. O relatório é a única gravação.
