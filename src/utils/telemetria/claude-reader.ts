import { mensagemClaude, turnosClaude } from './contagens.js';
import type { LeituraTelemetria } from '../../types/telemetria.js';
import { assinatura, consumo, horario, identificador, linhasJson, metricas, numero, objeto } from './comum.js';

export function lerClaude(conteudo: string, fonte: string): LeituraTelemetria {
  let leitura = linhasJson(conteudo);
  try {
    const raiz = objeto(JSON.parse(conteudo));
    if (typeof raiz.type === 'string') {
      leitura = { linhas: [{ dado: raiz, posicao: 1 }], invalidas: 0 };
    }
  } catch {}
  const { linhas, invalidas } = leitura;
  const avisos = invalidas ? ['Claude Code: linhas inválidas ou truncadas ignoradas.'] : [];
  const mensagens = new Map<string, LeituraTelemetria['registros'][number]>();
  const totais: LeituraTelemetria['registros'] = [];
  let sessaoAtual: string | null = null;
  let versao: string | null = null;
  for (const { dado, posicao } of linhas) {
    if (dado.sessionId !== undefined || dado.session_id !== undefined) {
      sessaoAtual = identificador(dado.sessionId ?? dado.session_id);
    }
    versao = identificador(dado.version) ?? versao;
    const mensagem = objeto(dado.message);
    if (dado.type !== 'assistant' && dado.type !== 'result') {
      continue;
    }
    if (!sessaoAtual) {
      avisos.push('Claude Code: registro sem sessão; atribuição indisponível.');
      continue;
    }
    const id = identificador(mensagem.id ?? dado.uuid) ?? `fonte-${fonte}-linha-${posicao}`;
    const evento = consumo('claude-code', fonte, sessaoAtual, id, posicao);
    evento.id = assinatura(`claude-code:${sessaoAtual}:${id}`);
    evento.ts = horario(dado.timestamp);
    evento.modelo = identificador(mensagem.model);
    evento.ferramentaVersao = versao;
    const uso = objeto(mensagem.usage ?? dado.usage);
    evento.metricas = metricas(evento.origem, {
      entrada: uso.input_tokens, cacheCriacao: uso.cache_creation_input_tokens,
      cacheLeitura: uso.cache_read_input_tokens, saida: uso.output_tokens,
      custoUsd: dado.total_cost_usd, duracaoMs: dado.duration_ms, turnos: turnosClaude(dado.num_turns),
      interacoesModelo: mensagemClaude(dado) ? 1 : null,
    });
    if (dado.type === 'result') {
      const modelos = Object.values(objeto(dado.modelUsage)).map(objeto);
      if (modelos.length) {
        for (const [nome, campo] of [['entrada', 'inputTokens'], ['saida', 'outputTokens'], ['cacheCriacao', 'cacheCreationInputTokens'], ['cacheLeitura', 'cacheReadInputTokens']] as const) {
          const valores = modelos.map((m) => numero(m[campo]));
          const soma = valores.every((v) => v !== null) ? valores.reduce<number>((s, v) => s + v!, 0) : null;
          evento.metricas[nome] = metricas(evento.origem, { [nome]: soma })[nome];
        }
      }
      totais.push(evento);
    } else {
      const anterior = mensagens.get(`${sessaoAtual}:${id}`);
      if (anterior?.metricas.interacoesModelo.valor === 1) {
        evento.metricas.interacoesModelo = anterior.metricas.interacoesModelo;
      }
      evento.fontes = [...(anterior?.fontes ?? []), { origem: evento.origem, posicao }];
      mensagens.set(`${sessaoAtual}:${id}`, evento);
    }
  }
  const registros = [...mensagens.values()];
  for (const total of totais) {
    if (registros.some((evento) => evento.sessao === total.sessao)) {
      total.tipo = 'reconciliacao';
      total.marco = 'total-sessao';
      avisos.push('Claude Code: total da sessão usado somente para reconciliação; custo agregado não atribuído às mensagens.');
    }
    registros.push(total);
  }
  return { registros, avisos, formato: 'claude-session-jsonl' };
}
