import { turnosClaude } from './contagens.js';
import type { TaskResult } from '../../types/tool-adapter.js';
import type { Metricas, NomeMetrica } from '../../types/telemetria.js';
import { linhasJson, numero, objeto } from './comum.js';

export function consumoDaTentativa(resultado: TaskResult, ferramenta: string): Partial<Record<NomeMetrica, number | null>> {
  if (resultado.metricasTelemetria) {
    return { interacoesModelo: resultado.modelInteractions, ...resultado.metricasTelemetria };
  }
  const disponiveis: Partial<Record<NomeMetrica, number | null>> = { interacoesModelo: resultado.modelInteractions };
  if (['claude-code', 'claudecode'].includes(ferramenta)) {
    let dado: Record<string, unknown>;
    try {
      dado = objeto(JSON.parse(resultado.rawStdout));
    } catch {
      return disponiveis;
    }
    const modelos = Object.values(objeto(dado.modelUsage)).map(objeto);
    const uso = objeto(dado.usage);
    for (const [nome, snake, camel] of [
      ['entrada', 'input_tokens', 'inputTokens'], ['saida', 'output_tokens', 'outputTokens'],
      ['cacheCriacao', 'cache_creation_input_tokens', 'cacheCreationInputTokens'],
      ['cacheLeitura', 'cache_read_input_tokens', 'cacheReadInputTokens'],
    ] as const) {
      const valores = modelos.map((m) => numero(m[camel]));
      disponiveis[nome] = modelos.length ? valores.every((v) => v !== null) ? valores.reduce<number>((s, v) => s + v!, 0) : null : numero(uso[snake]);
    }
    disponiveis.custoUsd = numero(dado.total_cost_usd);
    disponiveis.turnos = turnosClaude(dado.num_turns);
    disponiveis.duracaoMs = numero(dado.duration_ms);
  } else if (ferramenta === 'opencode') {
    const leitura = linhasJson(resultado.rawStdout);
    const finais = leitura.linhas.filter(({ dado }) => dado.type === 'step_finish').map(({ dado }) => objeto(dado.part));
    const extratores: Partial<Record<keyof Metricas, (d: Record<string, unknown>) => unknown>> = {
      entrada: (d) => objeto(d.tokens).input, saida: (d) => objeto(d.tokens).output,
      raciocinio: (d) => objeto(d.tokens).reasoning,
      cacheCriacao: (d) => objeto(objeto(d.tokens).cache).write,
      cacheLeitura: (d) => objeto(objeto(d.tokens).cache).read,
      custoUsd: (d) => d.cost,
    };
    for (const [nome, extrair] of Object.entries(extratores)) {
      const valores = finais.map((d) => numero(extrair!(d)));
      disponiveis[nome as NomeMetrica] = finais.length && valores.every((v) => v !== null) ? valores.reduce<number>((s, v) => s + v!, 0) : null;
    }
    disponiveis.turnos = finais.length || null;
    if (leitura.linhas.length > 1 && leitura.linhas.every(({ dado }) => numero(dado.timestamp) !== null)) {
      disponiveis.duracaoMs = numero(Number(leitura.linhas[leitura.linhas.length - 1].dado.timestamp) - Number(leitura.linhas[0].dado.timestamp));
    }
  }
  return disponiveis;
}
