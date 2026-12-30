import { respostaCodex } from './contagens.js';
import type { LeituraTelemetria } from '../../types/telemetria.js';
import { assinatura, consumo, horario, identificador, linhasJson, metricas, numero, objeto } from './comum.js';

export function lerCodex(conteudo: string, fonte: string): LeituraTelemetria {
  const { linhas, invalidas } = linhasJson(conteudo);
  const registros: LeituraTelemetria['registros'] = [];
  const avisos: string[] = invalidas ? ['Codex: linhas inválidas ou truncadas ignoradas.'] : [];
  const respostas = new Set<string>();
  let sessao: string | null = null;
  let modelo: string | null = null;
  let esforco: string | null = null;
  let versao: string | null = null;
  let anterior: Record<string, unknown> | null = null;
  for (const { dado, posicao } of linhas) {
    const payload = objeto(dado.payload);
    if (dado.type === 'session_meta') {
      sessao = identificador(payload.id);
      anterior = null;
      modelo = null;
      esforco = null;
      versao = identificador(payload.cli_version);
    }
    if (dado.type === 'token_usage_record') {
      const origem = sessao ?? identificador(payload.thread_id ?? payload.session_id);
      const resposta = origem && respostaCodex(payload, origem);
      if (origem && resposta) {
        const id = assinatura('codex:resposta:' + origem + ':' + resposta);
        if (!respostas.has(id)) {
          respostas.add(id);
          const evento = consumo('codex', fonte, origem, id, posicao);
          evento.id = id;
          evento.assinaturasTurnos = [assinatura(String(payload.turn_id))];
          evento.ts = horario(dado.timestamp);
          evento.metricas = metricas(evento.origem, { interacoesModelo: 1 });
          registros.push(evento);
        }
      }
      continue;
    }
    if (dado.type === 'turn_context') {
      modelo = identificador(payload.model);
      esforco = identificador(payload.effort ?? payload.reasoning_effort);
    }
    if (dado.type !== 'event_msg' || payload.type !== 'token_count') {
      continue;
    }
    if (!sessao) {
      avisos.push('Codex: consumo sem identificador de sessão; atribuição indisponível.');
      continue;
    }
    const info = objeto(payload.info);
    const total = objeto(info.total_token_usage);
    const ultimo = objeto(info.last_token_usage);
    if (anterior && Object.keys(total).length && JSON.stringify(total) === JSON.stringify(anterior)) {
      continue;
    }
    let uso = ultimo;
    if (!Object.keys(ultimo).length) {
      uso = {};
      if (anterior && Object.keys(total).length) {
        for (const chave of Object.keys(total)) {
          const atual = numero(total[chave]);
          const antes = numero(anterior[chave]);
          uso[chave] = atual !== null && antes !== null && atual >= antes ? atual - antes : null;
        }
      }
      if (!anterior || Object.values(uso).some((valor) => valor === null)) {
        avisos.push('Codex: contador cumulativo sem limite confiável; parcela indisponível.');
      }
    }
    anterior = Object.keys(total).length ? total : null;
    const evento = consumo('codex', fonte, sessao, `linha-${posicao}`, posicao);
    evento.id = assinatura('codex:' + sessao + ':' + posicao);
    const entrada = numero(uso.input_tokens);
    const cache = numero(uso.cached_input_tokens);
    const criacao = numero(uso.cache_creation_input_tokens ?? uso.cache_write_input_tokens);
    const desconto = cache === null ? null : cache + (criacao ?? 0);
    const saida = numero(uso.output_tokens);
    const raciocinio = numero(uso.reasoning_output_tokens);
    evento.metricas = metricas(evento.origem, {
      entrada: entrada !== null && desconto !== null && entrada >= desconto ? entrada - desconto : null,
      cacheCriacao: criacao, janela: uso.total_tokens,
      cacheLeitura: cache, saida: saida !== null && raciocinio !== null && saida >= raciocinio ? saida - raciocinio : null,
      raciocinio,
    });
    evento.ts = horario(dado.timestamp);
    evento.modelo = modelo;
    evento.esforco = esforco;
    evento.ferramentaVersao = versao;
    evento.parcial = !Object.keys(uso).length;
    registros.push(evento);
  }
  return { registros, avisos, formato: 'codex-session-jsonl' };
}
