import { hash, regras } from './contratos.mjs';

export function diagnosticos(erros, responsavel, tasks = []) {
  const estrutural = responsavel !== 'gerar-tasks';
  const porId = new Map();
  for (const problema of erros) {
    const regra = problema.split(/, encontrado | encontrados \[| divergente da §4, esperado /)[0];
    const identidade = regra
      .replace(/( divergência em [^(]+) \(.*\)$/, '$1')
      .replace(/( §2\.3 (?:CT|ENV|SEC)-\d+) esperado .+$/, '$1')
      .replace(/ esperados \[.*$/, '')
      .replace(/ L\d+:/, ':');
    const id = 'VAL-' + hash(JSON.stringify([responsavel, identidade])).slice(0, 16);
    const nomes = new Set(problema.match(/\btask-\d+\.md\b/g) ?? []);
    const referencias = new Set(problema.match(/\b(?:RF|RNF|CT|ENV|SEC)-\d+\b/g) ?? []);
    const afetadas = tasks.filter(t => nomes.size ? nomes.has(t.id) :
      [...t.entradas, ...t.saidas, ...t.requisitos].some(ref => referencias.has(ref)));
    const fonte = responsavel === 'gerar-techspec' ? 'techspec.md §4' :
      estrutural ? 'plano-tasks.md / techspec.md' : 'tasks.md / plano-tasks.md';
    if (porId.has(id)) {
      const atual = porId.get(id);
      if (atual.evidencia !== problema) {
        atual.evidencia += '\n' + problema;
      }
      continue;
    }
    porId.set(id, { automatico: true, id, regra, responsavel,
      classificacao: estrutural ? 'estrutural' : 'elaboração', tasks: (afetadas.length ? afetadas : tasks).map(t => t.id),
      fonte, evidencia: problema, problema, impacto: estrutural ? 'Impede aprovação' : 'Impede autoria',
      esperado: regra.includes('esperado') ? regra : 'Corrigir em ' + fonte + ' a violação ' + regra,
      condicao: 'Reexecutar ' + responsavel + ' sem a violação ' + regra, situacao: 'aberto', regras });
  }
  return [...porId.values()];
}

export function falhar(bloqueios) {
  if (bloqueios.length) {
    throw Object.assign(new Error(JSON.stringify({ bloqueios })), { bloqueios });
  }
}
