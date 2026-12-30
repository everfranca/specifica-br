import { Command } from 'commander';
import { TelemetriaService } from '../utils/telemetria/service.js';
import { compararContextos, formatarComparacao } from '../utils/telemetria/comparar-contextos.js';
import { formatarRelatorio } from '../utils/telemetria/relatorio.js';
import type { Etapa, Harness, RegistroTelemetria } from '../types/telemetria.js';

interface OpcoesTelemetria {
  anterior?: string;
  task?: string;
  modelo?: string;
  esforco?: string;
  ferramentaVersao?: string;
  simulado?: boolean;
  skill?: string;
  harness: Harness;
  sessao: string;
  arquivo: string;
  inicio: string;
  fim: string;
  referencia?: string;
  secao?: string;
  volume?: string;
  core?: string;
  entrega?: RegistroTelemetria['entrega'];
  feature?: string;
  compararContextos?: boolean;
  revisao?: string;
  json?: boolean;
  tentativa?: string;
  fonte?: string;
  todos?: boolean;
}

export function criarTelemetriaCommand(): Command {
  const comando = new Command('telemetria').description('Registros locais de consumo e cobertura do ciclo SDD');
  const executar = <T extends unknown[]>(acao: (...args: T) => Promise<void>) => async (...args: T): Promise<void> => {
    try {
      await acao(...args);
    } catch (erro) {
      console.error(`Telemetria: ${(erro as Error).message}`);
      process.exitCode = 1;
    }
  };
  comando.command('iniciar <feature> <etapa>')
    .description('Inicia tentativa de prd, techspec, planejar-tasks, tasks, certificar-tasks ou execucao e retorna seu identificador')
    .option('--anterior <id>', 'Tentativa anterior da retomada')
    .option('--task <id>', 'Identificador da task')
    .option('--modelo <id>', 'Modelo informado pelo harness')
    .option('--esforco <id>', 'Esforço informado pelo harness')
    .option('--ferramenta-versao <versao>', 'Versão informada da ferramenta')
    .option('--skill <arquivo>', 'Skill usada nesta etapa; somente versão e assinatura são preservadas')
    .option('--simulado', 'Exclui o consumo dos totais reais')
    .action(executar(async (feature: string, etapa: Etapa, opcoes: OpcoesTelemetria) => {
      console.log(await (await TelemetriaService.abrir()).iniciar(feature, etapa, opcoes));
    }));
  comando.command('encerrar <tentativa> <desfecho>')
    .description('Encerra com sucesso, falha ou interrompida')
    .action(executar(async (id: string, desfecho: NonNullable<RegistroTelemetria['desfecho']>) => {
      await (await TelemetriaService.abrir()).encerrar(id, desfecho);
      console.log('Tentativa encerrada.');
    }));
  comando.command('vincular <tentativa>')
    .description('Associa posições inclusivas de uma fonte; conflitos ficam pendentes')
    .requiredOption('--harness <nome>', 'codex, claude-code ou opencode')
    .requiredOption('--sessao <id>', 'Identificador da sessão')
    .requiredOption('--arquivo <caminho>', 'Fonte local da importação')
    .requiredOption('--inicio <posicao>', 'Primeira posição inclusiva')
    .requiredOption('--fim <posicao>', 'Última posição inclusiva')
    .action(executar(async (id: string, opcoes: OpcoesTelemetria) => {
      await (await TelemetriaService.abrir()).vincular(id, opcoes.harness as Harness, opcoes.sessao,
        opcoes.arquivo, Number(opcoes.inicio), Number(opcoes.fim));
      console.log('Vínculo registrado; consulte as pendências no relatório.');
    }));
  comando.command('importar <arquivo>')
    .description('Importa metadados de JSON/JSONL local sem copiar o conteúdo textual')
    .option('--harness <nome>', 'codex, claude-code, opencode ou executor; detectado quando possível')
    .action(executar(async (arquivo: string, opcoes: OpcoesTelemetria) => {
      console.log(JSON.stringify(await (await TelemetriaService.abrir()).importar(arquivo, opcoes.harness)));
    }));
  comando.command('registrar <tentativa> <marco>')
    .description('Registra descoberta, consulta, validação, aprovação, contexto ou certificação')
    .option('--referencia <fonte>', 'Referência que será armazenada somente como assinatura')
    .option('--secao <id>', 'Identificador da seção')
    .option('--core <json>', 'Contadores documentais da consistência CORE')
    .option('--volume <numero>', 'Volume observado em bytes')
    .option('--entrega <condicao>', 'preparado, enviado, recuperado ou leitura-local')
    .action(executar(async (id: string, marco: string, opcoes: OpcoesTelemetria) => {
      await (await TelemetriaService.abrir()).registrar(id, marco,
        { ...opcoes, volume: opcoes.volume === undefined ? undefined : Number(opcoes.volume) });
      console.log('Marco registrado.');
    }));
  comando.command('relatorio')
    .description('Consolida parcelas observadas, ausências e vínculos pendentes')
    .option('--feature <caminho>', 'Seleciona uma feature')
    .option('--revisao <assinatura>', 'Seleciona a assinatura da revisão de entrada')
    .option('--comparar-contextos', 'Compara qualidade e consumo por estratégia e revisão inicial do lote')
    .option('--json', 'Emite relatório JSON com origens e métricas anuláveis')
    .action(executar(async (opcoes: OpcoesTelemetria) => {
      const servico = await TelemetriaService.abrir();
      if (opcoes.compararContextos) {
        const registros = await servico.ler();
        let feature = opcoes.feature && servico.feature(opcoes.feature);
        if (feature && !feature.includes('/') && !registros.some(r => r.feature === feature)) {
          feature = 'specs/features/' + feature;
        }
        const comparacao = compararContextos(registros, feature, opcoes.revisao);
        console.log(opcoes.json ? JSON.stringify(comparacao, null, 2) : formatarComparacao(comparacao));
        return;
      }
      const resultado = await servico.relatorio(opcoes.feature, opcoes.revisao);
      console.log(opcoes.json ? JSON.stringify(resultado, null, 2) : formatarRelatorio(resultado));
    }));
  comando.command('excluir')
    .description('Remove somente os registros selecionados desta telemetria local')
    .option('--feature <caminho>', 'Seleciona uma feature')
    .option('--tentativa <id>', 'Seleciona uma tentativa')
    .option('--fonte <arquivo>', 'Seleciona registros importados e vínculos desta fonte, sem apagar a fonte')
    .option('--todos', 'Seleciona todos os registros desta telemetria na cópia atual')
    .action(executar(async (opcoes: OpcoesTelemetria) => {
      console.log(`Registros removidos: ${await (await TelemetriaService.abrir()).excluir(opcoes.feature, opcoes.tentativa, opcoes.fonte, opcoes.todos)}`);
    }));
  return comando;
}

export const telemetriaCommand = criarTelemetriaCommand();
