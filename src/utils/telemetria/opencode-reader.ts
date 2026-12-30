import { passoOpenCode } from './contagens.js';
import type { LeituraTelemetria } from '../../types/telemetria.js';
import { assinatura, consumo, horario, identificador, linhasJson, metricas, objeto } from './comum.js';

export function lerOpenCode(conteudo: string, fonte: string): LeituraTelemetria {
  const registros: LeituraTelemetria['registros'] = [];
  const avisos: string[] = [];
  const itens: Array<{ dado: Record<string, unknown>; posicao: number; sessao: unknown; modelo?: unknown; duracao?: unknown; finalizado: boolean }> = [];
  let exportacao: Record<string, unknown> = {};
  try {
    exportacao = objeto(JSON.parse(conteudo));
  } catch {
    exportacao = {};
  }
  if (Array.isArray(exportacao.messages)) {
    let posicao = 0;
    for (const valor of exportacao.messages) {
      const mensagem = objeto(valor);
      const info = objeto(mensagem.info ?? mensagem);
      const parts = Array.isArray(mensagem.parts) ? mensagem.parts.map(objeto) : [];
      const finais = parts.filter((part) => part.type === 'step-finish');
      const tempo = objeto(info.time);
      const duracao = typeof tempo.completed === 'number' && typeof tempo.created === 'number' ? tempo.completed - tempo.created : undefined;
      for (const dado of finais.length ? finais : info.role === 'assistant' ? [info] : []) {
        itens.push({ dado, finalizado: finais.length > 0, posicao: ++posicao, sessao: info.sessionID ?? objeto(exportacao.info).id,
          modelo: info.modelID, duracao: finais.length > 1 ? undefined : duracao });
      }
    }
  } else {
    const leitura = linhasJson(conteudo);
    if (leitura.invalidas) {
      avisos.push('OpenCode: linhas inválidas ou truncadas ignoradas.');
    }
    for (const { dado, posicao } of leitura.linhas) {
      if (dado.type === 'step_finish' || dado.type === 'step-finish') {
        const part = objeto(dado.part ?? dado);
        itens.push({ dado: part, finalizado: true, posicao, sessao: dado.sessionID ?? part.sessionID });
      }
    }
  }
  const passos = new Set<string>();
  for (const { dado, posicao, sessao, modelo, duracao, finalizado } of itens) {
    const sessionId = identificador(sessao);
    if (!sessionId) {
      avisos.push('OpenCode: registro sem sessão; atribuição indisponível.');
      continue;
    }
    const id = identificador(dado.id) ?? `fonte-${fonte}-linha-${posicao}`;
    const evento = consumo('opencode', fonte, sessionId, id, posicao);
    evento.id = assinatura(`opencode:${sessionId}:${id}`);
    const interacao = finalizado && passoOpenCode(dado) && !passos.has(evento.id);
    if (interacao) {
      passos.add(evento.id);
    }
    const tokens = objeto(dado.tokens);
    const cache = objeto(tokens.cache);
    evento.metricas = metricas(evento.origem, { entrada: tokens.input, saida: tokens.output,
      raciocinio: tokens.reasoning, cacheLeitura: cache.read, cacheCriacao: cache.write,
      custoUsd: dado.cost, duracaoMs: duracao, turnos: finalizado ? 1 : null, interacoesModelo: interacao ? 1 : null });
    evento.modelo = identificador(modelo);
    evento.ts = horario(objeto(dado.time).end);
    registros.push(evento);
  }
  return { registros, avisos, formato: Array.isArray(exportacao.messages) ? 'opencode-export-json' : 'opencode-step-jsonl' };
}
