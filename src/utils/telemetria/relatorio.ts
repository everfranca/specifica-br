import { METRICAS, type Metricas, type NomeMetrica, type RegistroTelemetria } from '../../types/telemetria.js';
import { metricas } from './comum.js';

export interface ParcelaTelemetria {
  registro: RegistroTelemetria;
  tentativa: string | null;
  pendencia: string | null;
  contada: boolean;
  candidatos?: string[];
}

export function atribuir(registros: RegistroTelemetria[]): ParcelaTelemetria[] {
  const inicios = new Map(registros.filter((r) => r.tipo === 'inicio').map((r) => [r.tentativa, r]));
  const vinculos = registros.filter((r) => r.tipo === 'vinculo');
  const encerramentos = new Map(registros.filter((r) => r.tipo === 'reconciliacao' && r.tentativa).map((r) => [r.tentativa, r]));
  const execucoes = registros.filter((r) => r.tipo === 'consumo' && r.harness === 'executor');
  const detalhes = new Map<string, RegistroTelemetria[]>();
  const sessoes = new Map<string, number>();
  for (const r of registros) {
    if (!r.sessao || r.tipo !== 'consumo') {
      continue;
    }
    if (r.harness === 'executor') {
      sessoes.set(r.sessao, (sessoes.get(r.sessao) ?? 0) + 1);
    } else if (r.metricas.interacoesModelo.valor !== null) {
      const lista = detalhes.get(r.sessao) ?? [];
      lista.push(r);
      detalhes.set(r.sessao, lista);
    }
  }
  return registros.filter((r) => r.tipo === 'consumo').map((registro) => {
    if (registro.harness === 'executor') {
      const fim = encerramentos.get(registro.tentativa);
      const observado = registro.metricas.janela.valor === null && fim && fim.run === registro.run && fim.metricas.janela.valor !== null
        ? { ...registro, metricas: { ...registro.metricas, janela: fim.metricas.janela } } : registro;
      if (registro.sessao && observado.metricas.interacoesModelo.valor === null) {
        const ferramenta = registro.ferramenta === 'claudecode' ? 'claude-code' : registro.ferramenta;
        const turnos = new Set(registro.assinaturasTurnos);
        const fontes = (detalhes.get(registro.sessao) ?? []).filter(r => r.harness === ferramenta &&
          (!turnos.size || r.assinaturasTurnos?.some(id => turnos.has(id))));
        const unica = sessoes.get(registro.sessao) === 1;
        const turnosDaFonte = new Set(fontes.flatMap(r => r.assinaturasTurnos ?? []));
        const compativel = ferramenta !== 'codex' || turnosDaFonte.size === registro.metricas.turnos.valor;
        if (fontes.length && (turnos.size || (unica && compativel))) {
          const interacoesModelo = metricas('sessao-detalhada:' + registro.sessao, { interacoesModelo: new Set(fontes.map(r => r.id)).size }).interacoesModelo;
          return { registro: { ...observado, metricas: { ...observado.metricas, interacoesModelo } },
            tentativa: registro.tentativa, pendencia: null, contada: !registro.simulado };
        }
      }
      return { registro: observado, tentativa: registro.tentativa, pendencia: null, contada: !registro.simulado };
    }
    const candidatos = vinculos.filter((v) => v.harness === registro.harness && v.sessao === registro.sessao &&
      (registro.fontes ?? [{ origem: registro.origem, posicao: registro.posicao }]).some((fonte) =>
        fonte.origem.includes(`:${v.referencia}:`) && fonte.posicao !== null && v.intervalo &&
        fonte.posicao >= v.intervalo.inicio && fonte.posicao <= v.intervalo.fim));
    const vinculo = candidatos[0];
    let pendencia: string | null = null;
    const ids = [...new Set(candidatos.flatMap((v) => v.tentativa ? [v.tentativa] : []))];
    if (ids.length !== 1) {
      pendencia = candidatos.length ? 'vinculos-ambiguos' : 'sem-vinculo';
    } else if (vinculos.some((v) => v.id !== vinculo.id && v.harness === vinculo.harness && v.sessao === vinculo.sessao &&
      v.referencia === vinculo.referencia && v.intervalo && vinculo.intervalo &&
      v.intervalo.inicio <= vinculo.intervalo.fim && vinculo.intervalo.inicio <= v.intervalo.fim)) {
      pendencia = 'intervalos-sobrepostos';
    } else if (!inicios.has(vinculo.tentativa)) {
      pendencia = 'tentativa-ausente';
    } else if (execucoes.some((r) => r.sessao && r.sessao === registro.sessao)) {
      pendencia = 'sessao-ja-observada-pelo-executor-sem-limites-para-reconciliar';
    }
    const inicio = ids.length === 1 ? inicios.get(vinculo.tentativa) : undefined;
    const enriquecido = inicio ? { ...registro, feature: inicio.feature, etapa: inicio.etapa, task: inicio.task,
      tentativa: inicio.tentativa, simulado: inicio.simulado } : registro;
    return { registro: enriquecido, candidatos: ids, tentativa: inicio?.tentativa ?? null, pendencia,
      contada: !pendencia && !inicio?.simulado };
  });
}

export function somar(registros: RegistroTelemetria[]): { metricas: Metricas; ausencias: Record<NomeMetrica, number>; tokensObservados: number | null; parcial: boolean } {
  const resultado = metricas('consolidacao');
  const ausencias = Object.fromEntries(METRICAS.map((nome) => [nome, 0])) as Record<NomeMetrica, number>;
  for (const nome of METRICAS) {
    const observadas = registros.map((r) => r.metricas[nome]).filter((m) => m.valor !== null);
    ausencias[nome] = registros.length - observadas.length;
    if (observadas.length) {
      resultado[nome] = { valor: observadas.reduce((soma, m) => soma + m.valor!, 0), origem: 'soma-das-parcelas',
        condicao: observadas.some((m) => m.condicao === 'estimada') ? 'estimada' : 'observada' };
    }
  }
  const nomesTokens: NomeMetrica[] = ['entrada', 'saida', 'cacheCriacao', 'cacheLeitura', 'raciocinio'];
  const valoresTokens = nomesTokens.map((nome) => resultado[nome].valor).filter((v): v is number => v !== null);
  return { metricas: resultado, ausencias, tokensObservados: valoresTokens.length ? valoresTokens.reduce((s, v) => s + v, 0) : null, parcial: !registros.length || registros.some((r) => r.parcial) || Object.values(ausencias).some((v) => v > 0) };
}

export function gerarRelatorio(registros: RegistroTelemetria[], feature?: string, revisao?: string) {
  const parcelas = atribuir(registros);
  const todosInicios = registros.filter((r) => r.tipo === 'inicio');
  const inicios = todosInicios.filter((r) => (!feature || r.feature === feature) && (!revisao || r.revisao?.assinatura === revisao));
  const filtrado = Boolean(feature || revisao);
  const escopo = new Set(inicios.map((r) => r.tentativa));
  const selecionadas = parcelas.filter((p) => !filtrado || escopo.has(p.tentativa) ||
    p.candidatos?.some((id) => escopo.has(id)) || (!revisao && p.registro.feature === feature));
  const consumos = selecionadas.filter((p) => p.contada).map((p) => p.registro);
  const todosConsumos = parcelas.filter((p) => p.contada).map((p) => p.registro);
  const ids = new Set([...inicios.map((r) => r.tentativa), ...consumos.map((r) => r.tentativa)]);
  const tentativas = [...ids].filter((id): id is string => !!id).map((id) => {
    const inicio = inicios.find((r) => r.tentativa === id);
    const partes = consumos.filter((r) => r.tentativa === id);
    const fim = registros.find((r) => r.tipo === 'fim' && r.tentativa === id);
    const dados = inicio ?? partes[0];
    return { id, feature: dados.feature, etapa: dados.etapa, task: dados.task, revisao: inicio?.revisao ?? dados.revisao ?? null, revisaoSaida: fim?.revisao ?? null,
      skills: inicio?.skills ?? {}, ferramenta: inicio?.ferramenta ?? partes[0]?.ferramenta ?? partes[0]?.harness ?? null,
      ferramentaVersao: inicio?.ferramentaVersao ?? partes[0]?.ferramentaVersao ?? null,
      modeloSolicitado: inicio?.modelo ?? null, modelosObservados: [...new Set(partes.map((p) => p.modelo).filter(Boolean))],
      esforco: inicio?.esforco ?? partes[0]?.esforco ?? null, sessoes: [...new Set(partes.map((p) => p.sessao).filter(Boolean))],
      anterior: inicio?.anterior ?? dados.anterior ?? null, desfecho: fim?.desfecho ?? partes[0]?.desfecho ?? dados.desfecho ?? 'aberta',
      simulado: dados.simulado === true, ...somar(partes), parcelas: partes.map((r) => r.id) };
  });
  const marcos = registros.filter((r) => {
    if (r.tipo !== 'marco' && r.tipo !== 'reconciliacao') {
      return false;
    }
    if (r.tentativa) {
      return !filtrado || ids.has(r.tentativa);
    }
    if (r.harness !== 'executor' && r.sessao) {
      return !filtrado || consumos.some((c) => c.harness === r.harness && c.sessao === r.sessao);
    }
    return (!feature || r.feature === feature) && (!revisao || consumos.some((c) => c.run && c.run === r.run));
  });
  const agregado = somar(consumos);
  const totaisDeEspera = marcos.filter((r) => r.marco === 'run_end' && !r.simulado && r.metricas.esperaMs.valor !== null &&
    todosConsumos.filter((c) => c.run && c.run === r.run).every((c) => consumos.some((s) => s.id === c.id)));
  if (totaisDeEspera.length) {
    agregado.metricas.esperaMs = somar(totaisDeEspera).metricas.esperaMs;
  }
  const pendentes = selecionadas.filter((p) => p.pendencia);
  const fontes = new Set(registros.filter((r) => r.tipo === 'vinculo' && escopo.has(r.tentativa)).map((r) => r.referencia));
  for (const p of selecionadas) {
    for (const f of p.registro.fontes ?? [p.registro]) {
      fontes.add(f.origem.split(':')[1]);
    }
  }
  const vinculosPendentes = avaliarVinculos(registros).filter((v) => !filtrado || escopo.has(v.tentativa));
  const avisos = registros.filter((r) => r.tipo === 'aviso' && (!filtrado || r.origem === 'armazenamento-local' ||
    (r.feature ? (!feature || r.feature === feature) && (!revisao || consumos.some((c) => c.run && c.run === r.run))
      : fontes.has(r.origem.split(':')[1])))).map((r) => r.marco);
  if (tentativas.some((t) => t.desfecho === 'aberta')) {
    avisos.push('Há tentativas abertas; consumo posterior ao último registro pode estar ausente.');
  }
  if (inicios.some((i) => !consumos.some((c) => c.tentativa === i.tentativa))) {
    avisos.push('Há tentativas sem consumo atribuído.');
  }
  const etapasTasks = ['planejar-tasks', 'tasks', 'certificar-tasks'];
  const parcelasTasks = consumos.filter(c => etapasTasks.includes(c.etapa ?? ''));
  const certificacoes = marcos.filter(m => m.etapa === 'certificar-tasks');
  const primeiras = new Map<string, string>();
  for (const m of certificacoes) {
    if (m.feature && !primeiras.has(m.feature) && ['certificacao-aprovada', 'certificacao-falha'].includes(m.marco ?? '')) {
      primeiras.set(m.feature, m.marco!);
    }
  }
  const ciclosTasks = {
    ...somar(parcelasTasks),
    rodadas: certificacoes.filter(m => m.marco === 'certificacao-inicio').length,
    bloqueiosPlanejamento: certificacoes.filter(m => m.marco === 'bloqueio-planejamento').length,
    bloqueiosElaboracao: certificacoes.filter(m => m.marco === 'bloqueio-elaboracao').length,
    taxaPrimeiraAprovacao: primeiras.size ? [...primeiras.values()].filter(m => m === 'certificacao-aprovada').length / primeiras.size : null,
    sessoes: [...new Set(parcelasTasks.map(c => c.sessao).filter(Boolean))].map(sessao => {
      const valores = parcelasTasks.filter(c => c.sessao === sessao).map(c => c.metricas.janela).filter(m => m.valor !== null);
      const pico = valores.reduce((maior, m) => m.valor! > maior.valor! ? m : maior, valores[0]);
      return { sessao, pico: pico ?? metricas('sessao').janela };
    }),
    tentativas: inicios.filter(i => etapasTasks.includes(i.etapa ?? '') && !i.simulado).map(i => {
      const eventos = marcos.filter(m => m.tentativa === i.tentativa);
      const fim = registros.find(r => r.tipo === 'fim' && r.tentativa === i.tentativa);
      const intervalo = (ts?: string | null): number | null => ts && i.ts ? Date.parse(ts) - Date.parse(i.ts) : null;
      return { etapa: i.etapa, tentativa: i.tentativa, duracaoMs: intervalo(fim?.ts),
        checkpointMs: intervalo(eventos.find(m => m.marco === 'aprovacao-solicitada')?.ts),
        consultas: eventos.filter(m => m.marco?.startsWith('consulta-')).length };
    }),
  };
  return { ciclosTasks, versao: 1, feature: feature ?? null, revisao: revisao ?? null,
    total: { ...agregado, parcial: agregado.parcial || pendentes.length > 0 || vinculosPendentes.length > 0 || avisos.length > 0 || inicios.some((i) => !consumos.some((c) => c.tentativa === i.tentativa)) },
    cobertura: { observadas: consumos.length, importadas: selecionadas.length, pendentes: pendentes.length,
      simuladas: selecionadas.filter((p) => p.registro.simulado).length },
    semVinculoNoProjeto: parcelas.filter((p) => p.pendencia === 'sem-vinculo').length,
    etapas: [...new Set(tentativas.map((t) => t.etapa))].map((etapa) => ({ etapa, ...somar(consumos.filter((c) => c.etapa === etapa)) })),
    tasks: [...new Set(consumos.map((c) => JSON.stringify([c.feature, c.task])))].map((chave) => {
      const [featureTask, task] = JSON.parse(chave) as [string | null, string | null];
      return { feature: featureTask, task, ...somar(consumos.filter((c) => c.feature === featureTask && c.task === task)) };
    }),
    features: [...new Set(tentativas.map((t) => t.feature))].map((featureAtual) => ({ feature: featureAtual, ...somar(consumos.filter((c) => c.feature === featureAtual)) })),
    revisoes: [...new Set(inicios.map((i) => i.revisao?.assinatura ?? null))].map((assinatura) => {
      const tentativasDaRevisao = new Set(inicios.filter((i) => (i.revisao?.assinatura ?? null) === assinatura).map((i) => i.tentativa));
      return { assinatura, ...somar(consumos.filter((c) => tentativasDaRevisao.has(c.tentativa))) };
    }),
    reconciliacoes: reconciliar(marcos, todosConsumos),
    lacunas: ['Consumo isolado das consultas indisponível quando incluído na tentativa.',
      'Consumo isolado de certificação indisponível quando incluído na tentativa.',
      'Consultas e marcos internos sem exposição pela fonte têm granularidade indisponível.'],
    tentativas, parcelas: selecionadas, pendentes, vinculosPendentes, marcos, avisos: [...new Set(avisos)],
    espera: marcos.filter((r) => r.marco === 'run_end').map((r) => ({ origem: r.origem, metrica: r.metricas.esperaMs, escopo: 'execucao-completa', incluidaNoTotal: totaisDeEspera.some((t) => t.id === r.id) })),
    consistenciaCore: marcos.filter(r => r.marco === 'consistencia-core'),
    consultas: marcos.filter((r) => r.marco?.startsWith('consulta-')),
    contexto: marcos.filter((r) => r.marco?.startsWith('contexto-') || r.marco?.startsWith('pack_')),
    certificacao: marcos.filter((r) => r.marco?.startsWith('certificacao-')),
  };
}

export function formatarRelatorio(relatorio: ReturnType<typeof gerarRelatorio>): string {
  const valor = (n: number | null): string => n === null ? 'indisponível' : String(n);
  const linhas = [`Telemetria local: ${relatorio.feature ?? 'todas as features'}`,
    `Total observado ${relatorio.total.parcial ? 'parcial' : 'completo'}: ${valor(relatorio.total.tokensObservados)} tokens`,
    `Cobertura: ${relatorio.cobertura.observadas}/${relatorio.cobertura.importadas} parcelas; ${relatorio.cobertura.pendentes} pendentes; ${relatorio.cobertura.simuladas} simuladas.`];
  const ciclo = relatorio.ciclosTasks;
  if (ciclo.tentativas.length) {
    linhas.push(`Tasks nas três etapas: ${valor(ciclo.tokensObservados)} tokens, USD ${valor(ciclo.metricas.custoUsd.valor)}`,
      `Certificação: ${ciclo.rodadas} rodadas, taxa de aprovação na primeira ${valor(ciclo.taxaPrimeiraAprovacao)}`,
      `Bloqueios de planejamento ${ciclo.bloqueiosPlanejamento}, de elaboração ${ciclo.bloqueiosElaboracao}`);
    for (const t of ciclo.tentativas) {
      linhas.push(`${t.etapa} ${t.tentativa} duração ${valor(t.duracaoMs)} ms, primeiro checkpoint ${valor(t.checkpointMs)} ms, consultas registradas ${t.consultas}`);
    }
    for (const s of ciclo.sessoes) {
      linhas.push(`Sessão ${s.sessao} pico de contexto ${valor(s.pico.valor)} (${s.pico.condicao})`);
    }
  }
  if (relatorio.semVinculoNoProjeto) {
    linhas.push('Parcelas sem vínculo no projeto inteiro: ' + relatorio.semVinculoNoProjeto);
  }
  const rotulos = { entrada: 'Entrada inédita', cacheCriacao: 'Criação de cache', cacheLeitura: 'Leitura de cache', saida: 'Saída',
    raciocinio: 'Raciocínio', turnos: 'Turnos nativos', interacoesModelo: 'Interações com o modelo', duracaoMs: 'Duração em ms', esperaMs: 'Espera em ms', custoUsd: 'Custo em USD', janela: 'Consumo de janela' };
  for (const nome of METRICAS) {
    const medida = relatorio.total.metricas[nome].valor;
    const exibicao = medida === null && ['turnos', 'interacoesModelo'].includes(nome) ? 'n/d' : valor(medida);
    linhas.push(`${rotulos[nome]}: ${exibicao}; parcelas ausentes: ${relatorio.total.ausencias[nome]}`);
  }
  for (const etapa of relatorio.etapas) {
    linhas.push(`Etapa ${etapa.etapa}: ${valor(etapa.tokensObservados)} tokens observados; custo USD: ${valor(etapa.metricas.custoUsd.valor)}`);
  }
  for (const tentativa of relatorio.tentativas) {
    linhas.push(`${tentativa.feature} | ${tentativa.etapa} | ${tentativa.task ?? '-'} | ${tentativa.id} | ${tentativa.desfecho} | retomada: ${tentativa.anterior ?? '-'} | tokens observados: ${valor(tentativa.tokensObservados)} | custo USD: ${valor(tentativa.metricas.custoUsd.valor)} | Turnos nativos ${tentativa.metricas.turnos.valor ?? 'n/d'} | Interações com o modelo ${tentativa.metricas.interacoesModelo.valor ?? 'n/d'}`);
  }
  for (const marco of relatorio.marcos) {
    if (marco.core) {
      linhas.push('Contadores documentais CORE ' + JSON.stringify(marco.core));
    }
    const custoAgregado = marco.tipo === 'reconciliacao' && marco.harness !== 'executor' ? `; custo agregado da sessão não atribuído em USD: ${valor(marco.metricas.custoUsd.valor)}` : '';
    linhas.push(`Marco: ${marco.marco}${custoAgregado}; tentativa: ${marco.tentativa ?? '-'}${marco.incluidoNaTentativa ? '; consumo incluído na tentativa; parcela isolada indisponível' : ''}`);
  }
  linhas.push(`Consultas: ${relatorio.consultas.length}; contexto: ${relatorio.contexto.length}; certificação: ${relatorio.certificacao.length}.`);
  for (const pendente of relatorio.pendentes) {
    linhas.push(`Pendente: ${pendente.registro.id} (${pendente.pendencia})`);
  }
  for (const reconciliacao of relatorio.reconciliacoes) {
    linhas.push(`Reconciliação ${reconciliacao.origem}: ${reconciliacao.estado}; total registrado: ${valor(reconciliacao.registrado)}; consumo observado: ${valor(reconciliacao.observado)}.`);
  }
  for (const vinculo of relatorio.vinculosPendentes) {
    linhas.push(`Vínculo pendente: ${vinculo.id} (${vinculo.motivo})`);
  }
  linhas.push(...relatorio.lacunas);
  linhas.push(...relatorio.avisos.filter((v): v is string => !!v));
  return linhas.join('\n');
}

function reconciliar(marcos: RegistroTelemetria[], consumos: RegistroTelemetria[]) {
  return marcos.filter((m) => m.marco === 'run_end').map((total) => {
    const parcelas = consumos.filter((c) => c.run && c.run === total.run);
    const orcamento = parcelas.filter((c) => c.contabilizadoNoOrcamento);
    const agregado = somar(parcelas);
    const previsto = somar(orcamento);
    const registrado = total.totalTokens ?? null;
    const completo = parcelas.length > 0 && ['entrada', 'saida', 'cacheCriacao', 'cacheLeitura', 'raciocinio'].every((nome) =>
      orcamento.every((c) => c.metricas[nome as NomeMetrica].valor !== null));
    const diferenca = completo && registrado !== null && previsto.tokensObservados !== null ? registrado - previsto.tokensObservados : null;
    return { origem: total.origem, escopo: 'execucao-completa', registrado, observado: agregado.tokensObservados,
      contabilizadoNoOrcamento: previsto.tokensObservados, diferenca,
      estado: diferenca === null ? 'limites-ou-metricas-insuficientes' : Math.abs(diferenca) < 0.000001 ? 'reconciliado' : 'divergente',
      interrompidas: parcelas.filter((c) => c.desfecho === 'interrompida').map((c) => c.id) };
  });
}

function avaliarVinculos(registros: RegistroTelemetria[]) {
  const vinculos = registros.filter((r) => r.tipo === 'vinculo');
  return vinculos.flatMap((vinculo) => {
    const sobreposto = vinculos.some((v) => v.id !== vinculo.id && v.harness === vinculo.harness && v.sessao === vinculo.sessao &&
      v.referencia === vinculo.referencia && v.intervalo && vinculo.intervalo && v.intervalo.inicio <= vinculo.intervalo.fim && vinculo.intervalo.inicio <= v.intervalo.fim);
    const presente = registros.some((r) => r.tipo === 'consumo' && r.harness === vinculo.harness && r.sessao === vinculo.sessao &&
      (r.fontes ?? [{ origem: r.origem, posicao: r.posicao }]).some((f) => f.origem.includes(`:${vinculo.referencia}:`) &&
        f.posicao !== null && vinculo.intervalo && f.posicao >= vinculo.intervalo.inicio && f.posicao <= vinculo.intervalo.fim));
    const motivo = sobreposto ? 'intervalos-sobrepostos' : !presente ? 'sem-consumo-observado-no-intervalo' : null;
    return motivo ? [{ id: vinculo.id, tentativa: vinculo.tentativa, motivo }] : [];
  });
}
