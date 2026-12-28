import type { RegistroTelemetria } from '../../types/telemetria.js';
import { gerarRelatorio, somar } from './relatorio.js';

function total(valores: (number | null | undefined)[]): number | null {
  return valores.length && valores.every((v): v is number => typeof v === 'number')
    ? valores.reduce((a, b) => a + b, 0) : null;
}

export function compararContextos(registros: RegistroTelemetria[], feature?: string, revisao?: string) {
  const unicos = [...new Map(registros.map(r => [r.id, r])).values()];
  const escopo = unicos.filter(r => r.harness === 'executor' && (!revisao || r.revisaoInicial === revisao) &&
    (!feature || r.feature === feature));
  const simuladas = escopo.filter(r => r.tipo === 'consumo' && r.simulado).length;
  const relatorio = gerarRelatorio(escopo.filter(r => !r.simulado), feature);
  const inicios = new Map(relatorio.tentativas.map(t => [t.id, t]));
  const grupos = new Map<string, RegistroTelemetria[]>();
  for (const { registro: r, contada } of relatorio.parcelas) {
    if (!contada || r.etapa !== 'execucao') {
      continue;
    }
    const chave = JSON.stringify([r.feature, r.estrategia, r.revisaoInicial, r.ferramenta, r.modelo, r.esforco]);
    const grupo = grupos.get(chave) ?? [];
    grupo.push(r);
    grupos.set(chave, grupo);
  }
  const resultados = Array.from(grupos.values(), parcelas => {
    const r = parcelas[0];
    const construcoes = parcelas.filter(p => p.marco === 'contexto-construcao');
    const tasks = parcelas.filter(p => p.marco !== 'contexto-construcao');
    const ids = new Set(tasks.map(p => p.tentativa));
    const marcos = relatorio.marcos.filter(m => !m.simulado && m.tentativa && ids.has(m.tentativa));
    const finais = marcos.filter(m => m.tipo === 'reconciliacao');
    const distintas = (lista: RegistroTelemetria[]) => new Set(lista.filter(p => p.task).map(p => JSON.stringify([p.run, p.task]))).size;
    const certificadas = distintas(finais.filter(m => m.marco === 'certificacao-aprovada'));
    const { metricas, ausencias, tokensObservados } = somar(parcelas);
    const tokensCompletos = !ausencias.entrada && !ausencias.saida && !ausencias.cacheCriacao &&
      !ausencias.cacheLeitura && !ausencias.raciocinio && !parcelas.some(p => p.parcial);
    const custo = metricas.custoUsd.valor;
    const preparado = total(tasks.map(p => p.preparadoBytes));
    const campanhas = new Set(parcelas.map(p => p.run));
    const reutilizacoes = relatorio.marcos.filter(m => campanhas.has(m.run) && m.marco === 'pack_reused' &&
      m.ferramenta === r.ferramenta && m.esforco === r.esforco && m.modelo === r.modelo).length;
    return {
      feature: r.feature, estrategia: r.estrategia ?? null, revisaoInicial: r.revisaoInicial ?? null,
      ferramenta: r.ferramenta, modelo: r.modelo, esforco: r.esforco,
      assinaturasContexto: [...new Set(tasks.flatMap(p => p.assinaturaContexto ? [p.assinaturaContexto] : []))],
      qualidade: { tasks: distintas(tasks), certificadas, tentativasComDesfecho: finais.length,
        taxaCertificacao: distintas(tasks) ? certificadas / distintas(tasks) : null,
        testesAprovadosDeclarados: total(finais.map(m => m.testesAprovados)),
        referencias: total(tasks.map(p => p.referencias)), lacunas: total(tasks.map(p => p.lacunas)) },
      tentativas: tasks.length, retomadas: tasks.filter(p => p.tentativa && inicios.get(p.tentativa)?.anterior).length,
      construcoes: construcoes.length, reutilizacoes,
      reconstrucoes: tasks.filter(p => p.reconstruido).length + construcoes.filter(p => p.tentativa && inicios.get(p.tentativa)?.anterior).length,
      preparoMs: total(tasks.map(p => p.preparoMs)), consumoConstrucao: somar(construcoes).metricas,
      preparadoBytes: preparado, enviadoBytes: total(tasks.map(p => p.enviadoBytes)),
      tokensPreparadosEstimados: preparado === null ? null : Math.ceil(preparado / 4),
      consultasLocais: marcos.filter(m => m.marco === 'consulta-arquivo').length,
      expansoesAutomaticas: total(tasks.map(p => p.expansoes)),
      consultasDeclaradas: total(finais.map(m => m.consultasFontes)),
      expansoesDeclaradas: total(finais.map(m => m.expansoesFontes)),
      metricas, ausencias,
      tokensPorTaskCertificada: certificadas && tokensCompletos && tokensObservados !== null ? tokensObservados / certificadas : null,
      custoPorTaskCertificadaUsd: certificadas && custo !== null && !ausencias.custoUsd &&
        !parcelas.some(p => p.parcial) && metricas.custoUsd.condicao === 'observada' ? custo / certificadas : null
    };
  });
  const cobertura = { ...relatorio.cobertura, simuladas, importadas: relatorio.cobertura.importadas + simuladas };
  return { grupos: resultados, cobertura, avisos: relatorio.avisos,
    reconciliacoes: relatorio.reconciliacoes };
}

export function formatarComparacao(relatorio: ReturnType<typeof compararContextos>): string {
  const linhas = ['Comparação de contextos em execuções reais'];
  const valor = (v: unknown) => v ?? 'indisponível';
  for (const g of relatorio.grupos) {
    linhas.push([g.feature, g.estrategia, g.revisaoInicial, g.ferramenta, g.modelo, g.esforco].map(valor).join(' | '),
      `Certificadas ${g.qualidade.certificadas}/${g.qualidade.tasks} | testes aprovados declarados ${valor(g.qualidade.testesAprovadosDeclarados)} | referências ${valor(g.qualidade.referencias)} | lacunas ${valor(g.qualidade.lacunas)}`,
      `Tentativas ${g.tentativas} | retomadas ${g.retomadas} | construções ${g.construcoes} | reconstruções ${g.reconstrucoes} | reutilizações ${g.reutilizacoes} | preparo ms ${valor(g.preparoMs)}`,
      `Bytes preparados ${valor(g.preparadoBytes)} | enviados ${valor(g.enviadoBytes)} | tokens estimados ${valor(g.tokensPreparadosEstimados)}`,
      `Consultas locais ${g.consultasLocais} | expansões automáticas ${valor(g.expansoesAutomaticas)} | consultas declaradas ${valor(g.consultasDeclaradas)} | expansões declaradas ${valor(g.expansoesDeclaradas)}`,
      Object.entries(g.metricas).map(([k, m]) => k + ' ' + valor(m.valor) + ' (' + m.condicao + ')').join(' | '),
      'Custo de construção USD ' + valor(g.consumoConstrucao.custoUsd.valor),
      'Tokens por task certificada ' + valor(g.tokensPorTaskCertificada),
      'USD por task certificada ' + valor(g.custoPorTaskCertificadaUsd));
  }
  if (!relatorio.grupos.length) {
    linhas.push('Nenhuma tentativa real do executor no escopo.');
  }
  linhas.push(`Cobertura de consumo ${relatorio.cobertura.observadas} parcelas reais e ${relatorio.cobertura.simuladas} simuladas`);
  for (const lote of relatorio.reconciliacoes) {
    linhas.push('Reconciliação ' + lote.estado + ' | diferença ' + valor(lote.diferenca));
  }
  return [...linhas, ...relatorio.avisos].join('\n');
}
