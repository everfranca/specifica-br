import type { LeituraTelemetria, RegistroTelemetria } from '../../types/telemetria.js';
import { ESTRATEGIAS } from '../../types/executar-tasks.js';
import { numero, assinatura, base, horario, identificador, linhasJson, metricas, objeto } from './comum.js';

export function lerExecutor(conteudo: string, fonte: string): LeituraTelemetria {
  const leitura = linhasJson(conteudo);
  let inicio: Record<string, unknown> = {};
  const registros: RegistroTelemetria[] = [];
  const avisos = leitura.invalidas ? ['Executor: linhas inválidas ou truncadas ignoradas.'] : [];
  const comTentativas = new Set<unknown>();
  const anteriores = new Map<string, string>();
  let taskAtual: Record<string, unknown> = {};
  const primeiroId = new Map<number, string>();
  let lote = 0;
  for (const { dado, posicao } of leitura.linhas) {
    if (dado.event === 'run_start') {
      lote = posicao;
    }
    const id = identificador(dado.attempt_id);
    if (id && !primeiroId.has(lote)) {
      primeiroId.set(lote, id);
    }
  }
  for (const { dado, posicao } of leitura.linhas) {
    if (dado.event === 'run_start') {
      inicio = { ...dado, posicao, primeiroId: primeiroId.get(posicao) };
      taskAtual = {};
      anteriores.clear();
      comTentativas.clear();
    }
    if (dado.event === 'attempt_end') {
      taskAtual = { ...(taskAtual.task === dado.task ? taskAtual : {}), task: dado.task, attempt_id: dado.attempt_id };
      comTentativas.add(dado.task);
    }
    if (dado.event === 'start' || dado.event === 'attempt_start') {
      taskAtual = dado;
    }
    const evento = normalizarExecutor(dado, fonte, posicao, inicio, taskAtual);
    if (!evento) {
      continue;
    }

    if (dado.event === 'end' || dado.event === 'pack_build') {
      if (!comTentativas.has(dado.task ?? 'contexto-execucao.md')) {
        evento.marco = 'historico-sem-tentativas';
        const mensagem = 'Histórico sem identificadores de tentativa: total preservado apenas para reconciliação; consumo não atribuído.';
        avisos.push(mensagem);
        registros.push({ ...base('aviso', evento.origem), ts: evento.ts, feature: evento.feature, run: evento.run,
          id: assinatura(evento.id + ':aviso'), marco: mensagem });
      }
    }
    if (evento.tipo === 'inicio' && evento.task && evento.tentativa) {
      evento.anterior = anteriores.get(evento.task) ?? null;
      anteriores.set(evento.task, evento.tentativa);
    }
    registros.push(evento, ...marcosExecutor(dado, evento));
  }
  return { registros, avisos, formato: 'executor-jsonl' };
}

export function normalizarExecutor(dado: Record<string, unknown>, fonte: string, posicao: number,
  inicio: Record<string, unknown>, taskAtual: Record<string, unknown> = {}): RegistroTelemetria | null {
  const nome = identificador(dado.event);
  if (!nome || !['marco_sdd', 'preflight', 'confirmacao_execucao', 'start', 'attempt_start', 'attempt_end', 'end', 'pack_build', 'pack_reused', 'pack_build_failed', 'pack_build_interrompido',
    'run_end', 'retomada', 'interrompido', 'aguardando_limite', 'run_start'].includes(nome)) {
    return null;
  }
  if (['start', 'attempt_start'].includes(nome) && !identificador(dado.attempt_id)) {
    return null;
  }
  const origem = `executor:${fonte}:${posicao}`;
  const evento = base(['start', 'attempt_start'].includes(nome) ? 'inicio' : nome === 'attempt_end' ? 'consumo' : ['end', 'run_end', 'pack_build'].includes(nome) ? 'reconciliacao' : 'marco', origem);
  evento.run = assinatura(JSON.stringify([horario(inicio.ts) ?? inicio.primeiroId ?? fonte, inicio.feature, inicio.posicao]));
  evento.id = assinatura(evento.run + ':' + nome + ':' + posicao);
  evento.registro = `linha-${posicao}`;
  evento.posicao = posicao;
  evento.ts = horario(dado.ts);
  evento.feature = typeof inicio.feature === 'string' ? inicio.feature : null;
  evento.estrategia = ESTRATEGIAS.find(e => e === inicio.context_strategy);
  if (typeof inicio.revisao_inicial === 'string' && /^[a-f0-9]{64}$/.test(inicio.revisao_inicial)) {
    evento.revisaoInicial = inicio.revisao_inicial;
  }
  evento.etapa = 'execucao';
  evento.harness = 'executor';
  evento.tentativa = identificador(dado.attempt_id ?? (nome === 'end' && taskAtual.task === dado.task ? taskAtual.attempt_id : null));
  if (evento.tentativa) {
    evento.id = assinatura('executor:' + nome + ':' + evento.tentativa);
  }
  evento.task = typeof dado.task === 'string' ? identificador(dado.task.replace(/^.*[/\\]/, '')) : null;
  evento.sessao = identificador(dado.session_id);
  evento.modelo = identificador(dado.modelos_reportados) ?? identificador(dado.model_solicitado ?? dado.model ?? taskAtual.model ?? inicio.model);
  evento.esforco = identificador(dado.effort ?? taskAtual.effort ?? inicio.effort);
  evento.ferramenta = identificador(dado.tool ?? inicio.tool);
  evento.ferramentaVersao = identificador(objeto(inicio.tool_versions)[evento.ferramenta ?? '']) ??
    (!dado.tool || dado.tool === inicio.tool ? identificador(inicio.cli_version) : null);
  evento.simulado = inicio.dry_run === true || dado.dry_run === true;
  evento.parcial = dado.contabilidade_parcial === true;
  evento.marco = nome;
  if (nome === 'marco_sdd') {
    const marco = identificador(dado.marco);
    if (!marco || !['validacao-inicio', 'aprovacao-solicitada', 'certificacao-inicio', 'consulta-arquivo'].includes(marco)) {
      return null;
    }
    evento.id = assinatura(evento.id + ':' + marco);
    evento.marco = marco;
    if (marco === 'consulta-arquivo') {
      evento.referencia = assinatura(JSON.stringify([evento.feature, evento.task]));
      evento.entrega = 'leitura-local';
      evento.volume = typeof dado.bytes === 'number' && dado.bytes >= 0 ? dado.bytes : null;
    }
    evento.incluidoNaTentativa = Boolean(evento.tentativa);
  } else if (nome === 'preflight') {
    evento.marco = dado.erros === 0 ? 'validacao-aprovada' : 'validacao-falha';
  } else if (nome === 'confirmacao_execucao') {
    evento.marco = dado.decisao === 'confirmado' ? 'aprovacao-concedida'
      : dado.decisao === 'recusado' ? 'aprovacao-recusada'
        : dado.decisao === 'pulado' ? 'aprovacao-dispensada' : 'aprovacao-interrompida';
  } else if (nome === 'start' || nome === 'attempt_start') {
    evento.marco = nome === 'attempt_start' ? 'contexto-construcao' : 'execucao-inicio';
  } else if (nome === 'attempt_end') {
    if (!evento.tentativa) {
      evento.tentativa = assinatura(origem);
      evento.parcial = true;
    }
    if (typeof dado.contexto_assinatura === 'string' && /^[a-f0-9]{64}$/.test(dado.contexto_assinatura)) {
      evento.assinaturaContexto = dado.contexto_assinatura;
    }
    if (Array.isArray(dado.turn_signatures) && dado.turn_signatures.every(id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id))) {
      evento.assinaturasTurnos = dado.turn_signatures;
    }
    evento.preparadoBytes = numero(dado.contexto_preparado_bytes);
    evento.enviadoBytes = numero(dado.contexto_enviado_bytes);
    evento.preparoMs = numero(dado.contexto_preparo_ms);
    evento.expansoes = numero(dado.contexto_expansoes);
    evento.lacunas = numero(dado.contexto_lacunas);
    evento.referencias = numero(dado.contexto_referencias);
    evento.reconstruido = dado.contexto_reconstruido === true;
    evento.contabilizadoNoOrcamento = dado.consumo_contabilizado === true;
    evento.desfecho = dado.consumo_contabilizado === false || dado.subtype === 'interrompido' ? 'interrompida'
      : dado.is_error === true || (typeof dado.exit_code === 'number' && dado.exit_code !== 0) ? 'falha' : 'sucesso';
    evento.metricas = metricas(origem, {
      entrada: dado.input_tokens, cacheCriacao: dado.cache_creation_input_tokens,
      cacheLeitura: dado.cache_read_input_tokens, saida: dado.output_tokens, raciocinio: dado.reasoning_tokens,
      custoUsd: dado.custo_usd, duracaoMs: dado.duration_ms, turnos: dado.num_turns, interacoesModelo: dado.model_interactions,
    });
    if (dado.metricas_telemetria) {
      evento.metricas = metricas(origem, { turnos: dado.num_turns || null, interacoesModelo: dado.model_interactions, ...objeto(dado.metricas_telemetria) });
    } else {
      evento.parcial = true;
      if (typeof dado.custo_usd !== 'number' || dado.custo_usd === 0) {
        evento.metricas.custoUsd = metricas(origem).custoUsd;
      }
      for (const metrica of Object.values(evento.metricas)) {
        if (metrica.valor === 0 && dado.contabilidade_parcial === true) {
          metrica.valor = null;
          metrica.condicao = 'indisponivel';
        }
      }
    }
    const janela = dado.consumo_contabilizado === false ? null : dado.tokens_janela ?? evento.metricas.janela.valor;
    evento.metricas.janela = metricas(origem, { janela }).janela;
    if (dado.contexto === 'context_pack') {
      evento.marco = 'contexto-construcao';
    }
  } else if (nome === 'end') {
    evento.testesAprovados = numero(dado.testes_aprovados);
    evento.consultasFontes = numero(dado.consultas_fontes);
    evento.expansoesFontes = numero(dado.expansoes_fontes);
    const falhou = dado.is_error === true || Boolean(dado.falha_certificacao) ||
      (typeof dado.exit_code === 'number' && dado.exit_code !== 0);
    const aprovado = dado.is_error === false && dado.exit_code === 0 && dado.sem_certificacao === false;
    evento.marco = evento.simulado ? 'simulacao'
      : falhou ? 'certificacao-falha'
        : aprovado ? 'certificacao-aprovada'
          : dado.sem_certificacao === true ? 'certificacao-ausente' : 'certificacao-indisponivel';
    evento.incluidoNaTentativa = !evento.simulado;
    evento.totalTokens = typeof dado.tokens_gastos_task === 'number' ? dado.tokens_gastos_task : null;
    if (taskAtual.task === dado.task && typeof taskAtual.tokens_disponiveis_antes === 'number' &&
        typeof dado.tokens_disponiveis_depois === 'number') {
      evento.metricas = metricas(origem, { janela: taskAtual.tokens_disponiveis_antes - dado.tokens_disponiveis_depois });
    }
  } else if (nome === 'run_end') {
    evento.metricas = metricas(origem, { esperaMs: typeof dado.tempo_em_espera_segundos === 'number' ? dado.tempo_em_espera_segundos * 1000 : null,
      custoUsd: numeroTexto(dado.custo_total_usd) });
    evento.totalTokens = typeof dado.tokens_gastos_total === 'number' ? dado.tokens_gastos_total : null;
  }
  if (nome === 'end' || nome === 'pack_build') {
    const contagens = metricas(origem, { turnos: dado.num_turns, interacoesModelo: dado.model_interactions });
    evento.metricas.turnos = contagens.turnos;
    evento.metricas.interacoesModelo = contagens.interacoesModelo;
  }
  return evento;
}

function numeroTexto(valor: unknown): unknown {
  return typeof valor === 'string' && /^\d+(\.\d+)?$/.test(valor) ? Number(valor) : valor;
}

export function marcosExecutor(dado: Record<string, unknown>, evento: RegistroTelemetria): RegistroTelemetria[] {
  const marcos: RegistroTelemetria[] = [];
  if (evento.simulado) {
    return marcos;
  }
  if (dado.event === 'attempt_end') {
    if (typeof dado.contexto_enviado_bytes === 'number' && dado.contexto_enviado_bytes > 0) {
      marcos.push({ ...evento, tipo: 'marco', id: assinatura(evento.id + ':envio'), marco: 'contexto-enviado',
        entrega: 'enviado', volume: dado.contexto_enviado_bytes, metricas: metricas(evento.origem), incluidoNaTentativa: true });
    }
    if (Array.isArray(dado.skills_enviadas)) {
      for (const referencia of dado.skills_enviadas) {
        if (typeof referencia === 'string' && /^[a-f0-9]{64}$/.test(referencia)) {
          marcos.push({ ...evento, tipo: 'marco', id: assinatura(evento.id + ':skill:' + referencia), marco: 'consulta-skill',
            entrega: 'enviado', referencia, metricas: metricas(evento.origem), incluidoNaTentativa: true });
        }
      }
    }
  }
  if (dado.event === 'end' && Array.isArray(dado.chamadas_mcp)) {
    dado.chamadas_mcp.forEach((valor, indice) => {
      const chamada = objeto(valor);
      const servidor = identificador(chamada.servidor);
      const ferramenta = identificador(chamada.ferramenta);
      if (servidor && ferramenta) {
        const marco = { ...evento, id: assinatura(`${evento.id}:mcp:${indice}`), tipo: 'marco' as const,
          marco: 'consulta-mcp', referencia: assinatura(`${servidor}:${ferramenta}`), secao: null, volume: null,
          entrega: chamada.resultado === 'sucesso' ? 'recuperado' as const : undefined, incluidoNaTentativa: true, metricas: metricas(evento.origem),
          resultado: chamada.resultado === 'sucesso' ? 'sucesso' as const : chamada.resultado === 'falha' ? 'falha' as const : 'indisponivel' as const };
        marcos.push(marco);
      }
    });
  }
  if (dado.event === 'start' && dado.usou_contexto_execucao === true) {
    marcos.push({ ...evento, tipo: 'marco', id: assinatura(`${evento.id}:contexto`), marco: 'contexto-preparado',
      entrega: 'preparado', metricas: metricas(evento.origem), incluidoNaTentativa: true });
  }
  if (dado.event === 'run_start' && typeof dado.total_tasks_feature === 'number') {
    marcos.push({ ...evento, id: assinatura(evento.id + ':descoberta'), marco: 'descoberta-fim' });
  }
  if (dado.event === 'end' && !evento.simulado && evento.tentativa) {
    marcos.push({ ...evento, tipo: 'marco', id: assinatura(evento.id + ':validacao'),
      marco: 'validacao-status-task', metricas: metricas(evento.origem),
      resultado: evento.marco === 'certificacao-aprovada' ? 'sucesso'
        : evento.marco === 'certificacao-indisponivel' ? 'indisponivel' : 'falha' });
  }
  return marcos;
}
