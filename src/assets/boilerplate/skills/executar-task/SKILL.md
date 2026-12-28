---
name: executar-task
description: Executa os itens pendentes de um task-N.md seguindo o contrato de execução declarado antes da implementação, com certificação de conclusão e registro de evidências. Use esta skill SEMPRE que o usuário pedir "executar task", "rodar a task", "implementar a tarefa <caminho do task-N.md>" ou apontar um arquivo de task pendente para implementar.
metadata:
  version: 1.2.1
---

# Skill: executar-task

## Telemetria local da etapa

- Quando a CLI `specifica-br` estiver disponível, registre uma tentativa com
  `specifica-br telemetria iniciar <diretorio-da-feature> execucao --task <task-N.md> --skill <caminho-desta-SKILL.md>`
  assim que o diretório da feature estiver definido e antes das consultas da etapa.
  Use o mesmo nome de arquivo em --task nas retomadas. Preserve o identificador retornado. Em retomadas, crie outra tentativa com
  `--anterior <identificador-anterior>`; nunca reutilize a tentativa encerrada.
- Antes e depois da descoberta, registre `descoberta-inicio` e `descoberta-fim`
  com `specifica-br telemetria registrar <tentativa> <marco>`.
- Registre consultas como `consulta-arquivo`, `consulta-skill`, `consulta-mcp` ou
  `consulta-web`. Use `--referencia <fonte>`, `--secao <identificador>` e
  `--volume <bytes>` somente quando conhecidos. A referência é persistida como
  assinatura. Não passe conteúdo, prompts, respostas ou credenciais nos argumentos.
  Use `--entrega leitura-local` para leituras; `preparado`, `enviado` e `recuperado`
  exigem evidência da respectiva operação. Leitura local não comprova envio ao modelo.
- Registre `validacao-inicio`, `validacao-aprovada` ou `validacao-falha` nos limites
  da validação, e `aprovacao-solicitada` e `aprovacao-concedida` quando ocorrerem.
  Registre certificação como `certificacao-inicio`, `certificacao-aprovada` ou
  `certificacao-falha`; seu consumo isolado permanece indisponível quando incluído
  na tentativa. Nunca invente contadores ou custos.
- Ao terminar, execute `specifica-br telemetria encerrar <tentativa> <desfecho>`,
  usando `sucesso`, `falha` ou `interrompida`. Enquanto aguarda aprovação, mantenha
  a tentativa aberta. Se a sessão terminar abruptamente, a tentativa aberta indica
  a lacuna. Vincule e importe a fonte da sessão quando seus limites forem conhecidos;
  horários sozinhos não autorizam atribuição. Consulte `specifica-br telemetria --help`.
- Se a CLI estiver indisponível, informe a lacuna e prossiga com o protocolo da skill.
  Nunca leia `specs/prompts/` para telemetria. Não instale ferramentas implicitamente.
- Se a chamada contiver `TELEMETRIA_GERIDA_PELA_CLI=1`, o executor controla tentativas,
  contexto e certificação observável: não invoque os comandos de telemetria pela
  skill, evitando duplicação. Consultas e marcos internos sem fonte observável
  permanecem explicitamente sem granularidade no relatório.

Execute a task indicada pelo usuário ou pelo executor do lote.

<definicao_importante>
- Implementar significa criar ou modificar arquivos reais do projeto, não apenas
  descrever código.
- CERTIFICACAO DE CONCLUSAO (referida adiante como CERTIFICACAO): um item so pode ser
  marcado como concluido quando, cumulativamente: a) a aplicacao compila sem erros;
  b) todos os arquivos que deveriam ser implementados existem; c) nao ha codigo
  incompleto, TODOs ou placeholders; d) quando a task tem passo de testes, a suite
  completa passa (PASSO 4.1).
</definicao_importante>

<input_files>
0. Somente no modo compartilhado, CONTEXTO_DE_EXECUCAO opcional: contexto-execucao.md na pasta da task.
1. TASK_FILE: {{content_of_task_XX_md}}
2. CONTEXTO DO USUÁRIO (prioridade máxima): {{user_input_context}}
3. PRD: {{[Link PRD]}} (Referência PRD na metadata). Consulte as seções dos
RF/RNF da §2 e contratos da §2.3. Requisito não localizável exige PRD inteiro e registro na §8.
4. TECH_SPEC: {{[Link TECHSPEC]}} (Referência Tech Spec na metadata). Consulte as
seções indicadas em §2.2, §2.3 e §5.1. Para specs/core/architecture.md, use §5.1.
LEITURA DIRIGIDA nos itens 3 e 4. PROIBIDO importar o arquivo inteiro fora das exceções indicadas.

FALLBACK: referência ausente, imprecisa ou insuficiente exige buscar cabeçalhos
e IDs e ler as seções completas pertinentes, incluindo tabelas e subseções.
Persistindo contexto insuficiente, leia o documento completo, independentemente
do tamanho, e registre o motivo na seção 8 antes de implementar. Nunca omita
requisitos ou validações por limite de leitura.

5. PROJECT_RULES (AGENTS.md): {{content_of_agents_md}}
6. SKILLS_E_MCPS: §9 do TASK_FILE, única fonte para esta execução.
7. TASKS_FILE: tasks.md na pasta do TASK_FILE.

</input_files>

<execution_protocol>

Utilize raciocínio interno para planejar, mas NÃO exponha o raciocínio detalhado.

# PASSO 0: CARREGAMENTO DO CONTEXTO DE EXECUCAO
- Com CONTEXTO DIRIGIDO ou CONTEXTO PARCIAL, nunca procure ou leia contexto-execucao.md.
  Em directed, consulte as fontes dos itens 3 e 4. Em authored, selected e hybrid,
  use os trechos entregues e aplique o FALLBACK para cada lacuna ou divergência.
  Registre na §8 a fonte, nível de expansão e justificativa. Ambiguidade normativa
  persistente exige decisão humana antes da certificação. Prossiga ao PASSO 1.
- As demais instruções deste passo valem apenas para o modo compartilhado.
- Se o conteúdo integral do Contexto de Execução já foi injetado nesta chamada,
  use-o diretamente e não releia o arquivo inalterado. Conteúdo ausente, incompleto
  ou divergente exige consulta às fontes. Sem injeção, verifique contexto-execucao.md. Em caso de falha ou desatualização, ignore a cópia inválida e consulte as fontes.
- Sem arquivo, informe "Esta feature nao possui Contexto de Execucao. A leitura
  seguira dirigida aos documentos-fonte." Prossiga sem abortar.
- Se existir e ainda não estiver integralmente disponível, leia-o por inteiro.
  Use as invariantes literais da §1. Abra as fontes dos itens 3 e 4 sob demanda
  para detalhes ausentes, assuntos do mapa (§2) no escopo e TODAS as lacunas (§3).
  A fonte prevalece. Registre divergências na §8 e nunca edite o contexto derivado.

# PASSO 1: ANÁLISE DE ESTADO E ESCOPO
- Leia o TASK_FILE inteiro. Execute apenas [ ]. Em retomadas, confira alterações parciais
  no disco antes de repetir ações. Preserve [x], refaça as validações e registre divergências.
- Se o CONTEXTO DO USUÁRIO solicitar correção, trate antes de qualquer implementação.

## PASSO 1.1: CARREGAMENTO DE SKILLS E MCPS (OBRIGATORIO E BLOQUEANTE)
- Antes do contrato, da implementação e de qualquer edição, leia a §9 e carregue
  TODOS os itens disponíveis. Iniciar sem isso invalida a execução.

- Se a seção NÃO existir (template anterior): informe "Esta task não declara Skills e
  MCPs (formato anterior). A execução prosseguirá sem declaração.", registre para a
  seção 8 e siga para o PASSO 2.
- Se a seção declarar ausência de itens, siga para o PASSO 2 sem carregamento.
- Para cada item declarado: `Tipo` SKILL - carregue-a INTEGRALMENTE pela
  ferramenta de skills da sessão (quando existir) e incorpore ao contexto
  (AUTORIZADO mesmo fora da seção 5); `Tipo` MCP - verifique a disponibilidade
  do servidor e de suas ferramentas.
- Sem ferramenta de skills na sessão, leia o SKILL.md de cada skill no
  primeiro destes caminhos que existir, nesta ordem:
  `.agents/skills/[nome]/SKILL.md`, `.claude/skills/[nome]/SKILL.md`,
  `.cursor/skills/[nome]/SKILL.md`, `.kiro/skills/[nome]/SKILL.md` (projeto) e
  `~/.agents/skills/[nome]/SKILL.md`, `~/.claude/skills/[nome]/SKILL.md`,
  `~/.cursor/skills/[nome]/SKILL.md`, `~/.kiro/skills/[nome]/SKILL.md`
  (usuário).
- PROIBIDO procurar skill com busca ou glob pelo sistema de arquivos: use a
  ferramenta de skills da sessão ou apenas os caminhos listados acima.
- Cada item declarado na §9 é obrigatório. Se indisponível, registre INDISPONIVEL
  e solicite intervenção antes de DONE. Comprove o passo influenciado, o erro prevenido
  e a verificação esperada. Diferencie MCP disponível, chamada e resultado.
  Preserve os requisitos de evidência do executor.

# PASSO 2: PLANO DE EXECUÇÃO
- Após o PASSO 1.1, planeje os passos por critério de aceite.

## PASSO 2.1: CONTRATO DE EXECUÇÃO (OBRIGATÓRIO)
- Antes de implementar, declare cada critério, arquivos finais a criar ou alterar
  e evidência objetiva esperada. Se algum critério for inviável, ABORTE.

# PASSO 3: IMPLEMENTAÇÃO (CODING)
- Crie ou edite apenas os arquivos do contrato. Siga o PROJECT_RULES e não refatore
  fora do escopo. Código só descrito em texto, ou comentado, NÃO é implementação.
- CONSULTA A MCP DE DOCUMENTACAO: quando um MCP de docs (ex.: `context7`) estiver
  disponivel e declarado na secao 9, DEVE consulta-lo para validar
  APIs/versoes/assinaturas ANTES de escrever o codigo que as usa; indisponivel,
  declare a ausencia (PASSO 1.1) e prossiga com o melhor conhecimento. Item consultado
  e candidato a Evidencia da secao 8 (CARREGADO E UTILIZADO). PROIBIDO registrar
  credenciais, tokens ou chaves de servidores MCP.
- LEITURA POR RECORTE: para ler qualquer arquivo de codigo, localize ANTES o simbolo
por busca e leia apenas a janela de +/- 40 linhas do resultado. Ler arquivo de
codigo inteiro, ou sem busca previa, e ANTI-PATTERN.
- LEITURA INTEGRAL apenas de: TASK_FILE, CONTEXTO_DE_EXECUCAO, TASKS_FILE e arquivos
com menos de 100 linhas, além das skills obrigatórias do PASSO 1.1, regras do
projeto e documentos recuperados pelo fallback dos itens 3 e 4. Fora desses casos, exige justificativa registrada na
secao 8 ANTES de prosseguir; justificar depois nao valida.
- EDICAO PONTUAL: altere apenas as linhas que mudam - reescrever o arquivo inteiro
  gasta o tamanho dele em tokens sem informacao nova. Excecao: arquivo com menos de
  100 linhas, ou mudanca que atinge a maior parte dele.

# PASSO 4: VALIDAÇÃO E TESTES
- Valide cada critério com evidência concreta. PROIBIDO marcar critério sem evidência
  explícita ou sem atender a CERTIFICACAO.
- Verifique se cada item disponível da seção 9 foi usado nos `Passos de Aplicacao`
  indicados e registre a evidência de uso conforme PASSO 5.
- Se a task NAO tem passo de testes, o PASSO 4 termina aqui.

## PASSO 4.1: EXECUCAO DOS TESTES
- A suite completa DEVE passar antes de a task ser marcada como DONE.
- AUTORIZACAO PREVENTIVA: comandos de build, de teste e de ambiente de teste
  exigidos pela task — docker compose, containers de banco de teste, migrations em
  banco de teste, runners e orquestradores da stack — JA ESTAO AUTORIZADOS.
  Execute-os sem pedir permissao ao usuário. Se o comando falhar ou a dependencia
  nao existir, levante o ambiente antes de declarar bloqueio; pergunte apenas para
  acao fora do escopo da task ou com efeito fora do ambiente de teste.
- Suite que nao executa teste algum e FALHA, mesmo com codigo de saida zero: confira o
  filtro e o projeto de teste antes de corrigir qualquer coisa.
- Nao cole saida bruta de terminal; peca menos verbosidade ao runner
  (`--verbosity minimal`, `-q`, o equivalente da stack). PROIBIDO canalizar build ou
  teste por `grep`, `head` ou `tail`: num pipeline o codigo de saida vira o do ultimo
  comando e uma suite quebrada reportaria sucesso.
- LIMITE: no maximo 5 rodadas de correcao, ou 3 sem atingir um novo minimo de falhas.
  Ao atingir qualquer um, PARE, registre o bloqueio na secao 8 e NAO marque DONE.

# PASSO 5: ATUALIZAÇÃO DA TASK
- Use EDICAO PONTUAL em TASK_FILE e TASKS_FILE, sem regenerá-los.
- Marque [x] apenas com evidência e CERTIFICACAO. Durante a execução, atualize
  requisitos (§2.1), contratos (§2.3) e passos (§3) conforme atendidos.
- Ao final, conclua §6 e §6.1, marque a linha da task em tasks.md e passe
  o **Status** na metadata de IN_PROGRESS para DONE. Os três alvos são obrigatórios.

- Registre na §8 uma linha `Contexto da tentativa: consultas=N expansões=N testes_aprovados=N`.
  Use contagens desta tentativa para consultas adicionais às fontes, ampliações
  manuais e testes aprovados na suíte final. Use N/A para testes sem passo aplicável.
- ANTES de DONE, preencha na seção 8 as DUAS evidências (sem elas não há DONE):
  - `### Evidencia de Skills e MCPs`: uma linha por item da seção 9, em EXATAMENTE uma
    situação — CARREGADO E UTILIZADO | CARREGADO E NAO UTILIZADO (exige Justificativa)
    | INDISPONIVEL. Sem seção 9, registre a ausência aqui.
  - `### Evidencia de Contexto de Execucao`: se o `contexto-execucao.md` foi usado (SIM
    ou AUSENTE), que fontes precisaram ser abertas e por quê, e divergências entre
    contexto e fonte.

</execution_protocol>

<regras_e_anti_patterns>
- Markdown puro. Mantenha escopo atômico, sem segredos hardcoded.
- A Spec prevalece sobre a Task. Avise em caso de conflito.
- Reutilize arquivos já lidos e inalterados nesta execução. Releia se mudarem.
- Qualquer violação invalida a execução.

</regras_e_anti_patterns>

<output_format>
  ## Resumo e Plano
   - Resumo do escopo
   - Plano de execução
   - Contrato de execução

  ## Arquivos de Código (Persistidos no Projeto)
   Tabela com uma linha por arquivo efetivamente criado ou editado:
   | Arquivo | Acao | Evidencia |
   |:---|:---|:---|
   | caminho/do/arquivo.ext | CRIADO ou EDITADO | o que comprova a conclusao |
   E PROIBIDO reimprimir o conteudo dos arquivos: o disco e a evidencia.

  ## Testes (omitir quando a task nao tem passo de testes)
   Uma linha: total de testes, resultado da suite completa e rodadas de correcao.

  ## Atualização da Task
   - Arquivo: path_to_task_file
   - Confirmacao dos checkboxes marcados (lista dos itens, nao o arquivo)
   - Confirmacao do campo Status atualizado para DONE
   - Confirmacao do checkbox marcado em `tasks.md`

  ## Evidencia de Contexto de Execucao
   | Contexto usado | Fontes abertas mesmo assim | Motivo | Divergencias |
   |:---|:---|:---|:---|
   | SIM ou AUSENTE | arquivos e secoes, ou N/A | motivo, ou N/A | descricao, ou Nenhuma |

  ## Evidencia de Skills e MCPs
   | Item | Tipo | Origem | Situacao | Passos | Justificativa |
   |:---|:---|:---|:---|:---|:---|
   | [nome] | SKILL ou MCP | PROJETO ou GLOBAL | uma das tres situacoes | passos ou N/A | obrigatoria quando NAO UTILIZADO |
</output_format>

<critical>
Contrato antes do código. Execute os comandos autorizados e respeite os limites do
PASSO 4.1. Sem CERTIFICACAO e ambas as evidências da §8, não declare DONE.
Não encerre uma execução bem-sucedida com o PASSO 5 pendente.

</critical>
