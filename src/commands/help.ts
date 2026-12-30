import { Command } from 'commander';
import chalk from 'chalk';
import { updateNotifierMiddleware } from '../utils/update-notifier-middleware.js';

function showCompleteHelp(): void {
  console.log('');
  console.log(chalk.cyan.bold('Workflow Completo de Spec Driven Development (SDD)'));
  console.log('');
  console.log(chalk.yellow('1. Inicialização:'));
  console.log(chalk.white('   $ specifica-br init'));
  console.log(chalk.gray('   Instala as skills SDD no diretório global da ferramenta de IA'));
  console.log(chalk.gray('   (uma vez por máquina). Os templates ficam embutidos nas skills;'));
  console.log(chalk.gray('   use --templates para copiá-los também em specs/templates/ do projeto.'));
  console.log(chalk.gray('   Use --local para instalar tudo dentro do projeto atual.'));
  console.log('');
  console.log(chalk.yellow('2. Definição do Contexto:'));
  console.log(chalk.gray('   Peça à sua ferramenta de IA para usar a skill do tipo de projeto:'));
  console.log('');
  console.log(chalk.white('   Projeto Novo (Green Field):'));
  console.log(chalk.white('   skill gerar-visao [sua ideia]'));
  console.log(chalk.gray('   Define Fundação (Contexto + Stack) - Role: Product Manager + Tech Lead - Foco: Visão macro'));
  console.log('');
  console.log(chalk.white('   Projeto em Desenvolvimento (Brown Field):'));
  console.log(chalk.white('   skill gerar-contexto'));
  console.log(chalk.gray('   Analisa código e INFERE (Contexto + Stack) - Role: Engenheiro Senior + Arquiteto - Foco: Análise automática'));
  console.log('');
  console.log(chalk.yellow('3. Geração de PRD:'));
  console.log(chalk.white('   skill gerar-prd [sua ideia]'));
  console.log(chalk.gray('   Define requisitos funcionais e regras de negócio da feature.'));
  console.log('');
  console.log(chalk.yellow('4. Geração de Tech Spec:'));
  console.log(chalk.white('   skill gerar-techspec [caminho do prd]'));
  console.log(chalk.gray('   Define arquitetura técnica, componentes e plano de implementação.'));
  console.log('');
  console.log(chalk.yellow('5. Planejamento de Tarefas:'));
  console.log(chalk.white('   skill planejar-tasks [diretório da feature]'));
  console.log(chalk.gray('   Aprove o plano e abra uma nova sessão para cada etapa seguinte.'));
  console.log(chalk.yellow('6. Elaboração de Tarefas:'));
  console.log(chalk.white('   skill gerar-tasks [diretório da feature]'));
  console.log(chalk.gray('   Prepara rascunhos com o plano aprovado.'));
  console.log(chalk.yellow('7. Certificação de Tarefas:'));
  console.log(chalk.white('   skill certificar-tasks [diretório da feature]'));
  console.log(chalk.gray('   Revisa de forma independente e publica após aprovação.'));
  console.log('');
  console.log(chalk.yellow('8. Execução de Tarefas:'));
  console.log(chalk.white('   skill executar-task [caminho da task]'));
  console.log(chalk.gray('   Implementa cada tarefa individualmente seguindo a especificação.'));
  console.log(chalk.white('   $ specifica-br executar-tasks [diretório da feature]'));
  console.log(chalk.gray('     --context-strategy shared|directed|authored|selected|hybrid'));
  console.log(chalk.white('   $ specifica-br telemetria relatorio --feature minha-feature --comparar-contextos'));
  console.log(chalk.gray('   Executa em lote todos os task-*.md da feature, a partir de qualquer projeto.'));
  console.log('');
  console.log(chalk.white('   $ specifica-br rastrear [referência] [--revisao <valor>] [--json]'));
  console.log(chalk.yellow('9. Code Review:'));
  console.log(chalk.white('   skill realizar-codereview'));
  console.log(chalk.gray('   Realiza code review do código implementado.'));
  console.log('');
  console.log(chalk.cyan.bold('Ferramentas de IA suportadas:'));
  console.log('');
  console.log(chalk.white('  • ClaudeCode'));
  console.log(chalk.white('  • Cursor'));
  console.log(chalk.white('  • Gemini CLI'));
  console.log(chalk.white('  • Kiro'));
  console.log(chalk.white('  • OpenCode'));
  console.log(chalk.white('  • Codex'));
  console.log('');
  console.log(chalk.gray('  Com contrato de execução validado em executar-tasks: ClaudeCode, OpenCode e Codex.'));
  console.log('');
  console.log(chalk.cyan.bold('Benefícios do SDD:'));
  console.log('');
  console.log(chalk.white('  • Documentação antes do código'));
  console.log(chalk.white('  • Redução de retrabalho'));
  console.log(chalk.white('  • Comunicação alinhada entre vezes'));
  console.log('');
}

/**
 * Função principal do comando help.
 * Exibe ajuda simplificada ou completa baseada na flag --completo.
 */
function runHelpCommand(options: { completo?: boolean }): void {
  if (options.completo) {
    showCompleteHelp();
  } else {
    console.log('');
    console.log(chalk.cyan.bold('Usage:'));
    console.log(chalk.white('  specifica-br [options] [command]'));
    console.log('');
    console.log(chalk.cyan.bold('Options:'));
    console.log(chalk.white('  -V, --version     output version number'));
    console.log(chalk.white('  -h, --help        display help for command'));
    console.log('');
    console.log(chalk.cyan.bold('Commands:'));
    console.log(chalk.white('  init              Instala skills SDD no diretório global (--local para o projeto, --templates para copiar templates)'));
    console.log(chalk.white('  executar-tasks    Executa em lote os task-*.md de uma feature'));
    console.log(chalk.white('  telemetria        Consolida localmente consumo, tentativas e cobertura do ciclo SDD'));
    console.log(chalk.white('  config            Exibe e altera o layout e a ferramenta de IA'));
    console.log(chalk.white('  help [command]    display help for command'));
    console.log(chalk.white('  upgrade           Atualiza a CLI para a versão mais recente do npm'));
    console.log('');
    console.log(chalk.cyan.bold('Ferramentas de IA suportadas:'));
    console.log(chalk.white('  OpenCode, ClaudeCode, Cursor, Gemini CLI, Kiro, Codex'));
    console.log('');
    console.log(chalk.gray('Para ajuda detalhada, use: specifica-br help --completo'));
    console.log('');
  }
}

async function wrappedRunHelpCommand(options: { completo?: boolean }): Promise<void> {
  await updateNotifierMiddleware.wrap('help', async () => { runHelpCommand(options); });
}

/**
 * Exporta o comando help configurado para uso no Commander.js.
 */
export const helpCommand = new Command('help')
  .description('Exibe ajuda dos comandos disponíveis')
  .option('--completo', 'Exibe ajuda detalhada com workflow completo')
  .action(wrappedRunHelpCommand);
