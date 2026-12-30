import { identificador, objeto } from './comum.js';

export function turnosClaude(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

function temConsumo(uso: Record<string, unknown>, campos: string[]): boolean {
  return campos.some(campo => {
    const valor = uso[campo];
    return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
  });
}

export function passoOpenCode(passo: Record<string, unknown>): string | null {
  const tokens = objeto(passo.tokens);
  return temConsumo(tokens, ['input', 'output', 'reasoning', 'total']) || temConsumo(objeto(tokens.cache), ['read', 'write'])
    ? identificador(passo.id) : null;
}

export function mensagemClaude(dado: Record<string, unknown>): string | null {
  const mensagem = objeto(dado.message);
  const uso = objeto(mensagem.usage ?? dado.usage);
  return dado.type === 'assistant' && temConsumo(uso, ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'])
    ? identificador(mensagem.id) : null;
}

export function respostaCodex(payload: Record<string, unknown>, sessao: string, turnos?: Set<string>): string | null {
  const turno = identificador(payload.turn_id);
  if (!turno || (turnos && !turnos.has(turno)) || (payload.thread_id ?? payload.session_id) !== sessao ||
      (payload.session_id !== undefined && payload.session_id !== sessao)) {
    return null;
  }
  return identificador(payload.response_id);
}
