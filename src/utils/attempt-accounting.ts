import { randomUUID } from 'node:crypto';
import type { RunEventAttemptEnd } from '../types/executar-tasks.js';
import type { TaskResult } from '../types/tool-adapter.js';

export function dadosDaTentativa(resultado: TaskResult): Pick<RunEventAttemptEnd,
  'attempt_id' | 'input_tokens' | 'output_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens' |
  'reasoning_tokens' | 'num_turns' | 'duration_ms' | 'duration_api_ms' | 'custo_usd' |
  'exit_code' | 'subtype' | 'is_error' | 'contabilidade_parcial' | 'modelos_reportados'> {
  return {
    attempt_id: randomUUID(),
    input_tokens: resultado.inputTokens,
    output_tokens: resultado.outputTokens,
    cache_creation_input_tokens: resultado.cacheCreationInputTokens,
    cache_read_input_tokens: resultado.cacheReadInputTokens,
    reasoning_tokens: resultado.reasoningTokens,
    num_turns: resultado.numTurns,
    duration_ms: resultado.durationMs,
    duration_api_ms: resultado.durationApiMs,
    custo_usd: resultado.costUsd,
    exit_code: resultado.exitCode,
    subtype: resultado.subtype,
    is_error: resultado.isError,
    contabilidade_parcial: resultado.contabilidadeParcial || Boolean(resultado.aborted || resultado.timedOut || resultado.signal),
    modelos_reportados: resultado.modelosReportados,
  };
}
