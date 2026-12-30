import { randomUUID } from 'node:crypto';
import { assinatura } from './telemetria/comum.js';
import { consumoDaTentativa } from './telemetria/tentativa.js';
import type { RunEventAttemptEnd } from '../types/executar-tasks.js';
import type { TaskResult } from '../types/tool-adapter.js';

export function dadosDaTentativa(resultado: TaskResult, ferramenta = '', attemptId = randomUUID()): Pick<RunEventAttemptEnd,
  'skills_enviadas' | 'contexto_enviado_bytes' | 'tokens_janela' | 'metricas_telemetria' | 'session_id' | 'attempt_id' | 'input_tokens' | 'output_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens' |
  'reasoning_tokens' | 'turn_signatures' | 'num_turns' | 'model_interactions' | 'duration_ms' | 'duration_api_ms' | 'custo_usd' |
  'exit_code' | 'subtype' | 'is_error' | 'contabilidade_parcial' | 'modelos_reportados'> {
  const tokens = resultado.inputTokens + resultado.outputTokens + resultado.cacheCreationInputTokens +
    resultado.cacheReadInputTokens + (resultado.reasoningTokens ?? 0);
  return {
    contexto_enviado_bytes: resultado.contextoEnviadoBytes,
    skills_enviadas: resultado.skillsEnviadas,
    tokens_janela: tokens > 0 ? tokens : null,
    attempt_id: attemptId,
    session_id: resultado.sessionId,
    metricas_telemetria: consumoDaTentativa(resultado, ferramenta),
    input_tokens: resultado.inputTokens,
    output_tokens: resultado.outputTokens,
    cache_creation_input_tokens: resultado.cacheCreationInputTokens,
    cache_read_input_tokens: resultado.cacheReadInputTokens,
    reasoning_tokens: resultado.reasoningTokens,
    num_turns: resultado.numTurns,
    turn_signatures: resultado.turnIds?.map(assinatura),
    model_interactions: resultado.modelInteractions,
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
