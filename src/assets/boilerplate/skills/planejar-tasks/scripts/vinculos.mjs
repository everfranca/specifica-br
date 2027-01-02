import { adaptadorDeSchema, camadas, hash, regras } from '../../gerar-techspec/scripts/contratos.mjs';

const texto = valor => typeof valor === 'string' && Boolean(valor.trim());

export function validarVinculos(itens, tasks, ancestrais, interfaces, verificar, anteriores = {}, fontes = {}) {
  const grupos = new Map(Object.keys(itens).map(id => [id, { tasks: [], interfaces: [] }]));
  for (const t of tasks) {
    for (const id of new Set([...t.entradas, ...t.saidas])) {
      grupos.get(id)?.tasks.push([t.id, t.camada, t.entradas.includes(id), t.saidas.includes(id),
        t.papeis?.[id], [...(ancestrais.get(t.id) ?? [])]]);
    }
  }
  for (const i of interfaces) {
    grupos.get(i.contrato)?.interfaces.push(i);
  }
  const origem = hash(JSON.stringify([regras, fontes]));
  const chaves = {};
  const reutilizados = new Set();
  for (const [id, grupo] of grupos) {
    chaves[id] = hash(JSON.stringify([origem, itens[id], grupo]));
    if (anteriores[id] === chaves[id]) {
      reutilizados.add(id);
    }
  }
  const papeis = new Map();
  const vinculos = new Set();
  const assinaturas = new Set();
  const chave = (id, papel, produtora, consumidora) => JSON.stringify([id, papel, produtora, consumidora]);
  for (const t of tasks) {
    for (const id of Object.keys(t.papeis ?? {})) {
      verificar(itens[id] && (t.entradas.includes(id) || t.saidas.includes(id)), 'Papel sem contrato ' + id + ' em ' + t.id);
    }
    for (const id of new Set([...t.entradas, ...t.saidas])) {
      const item = itens[id];
      const matriz = item && camadas(item.fronteira);
      if (!matriz || reutilizados.has(id)) {
        continue;
      }
      const banco = matriz.produtoras[0] === 'Database';
      const entrada = t.entradas.includes(id);
      const saida = t.saidas.includes(id);
      const adaptador = adaptadorDeSchema(item, entrada, saida) && t.camada === 'Infraestrutura';
      const base = banco ? 'schema' : 'contrato';
      const recebe = entrada && (t.papeis?.[id]?.entrada ?? base);
      const entrega = saida && (t.papeis?.[id]?.saida ?? (adaptador ? 'adaptador' : base));
      const contexto = id + ' em ' + t.id;
      verificar(!entrada || texto(recebe) && matriz.consumidoras.includes(t.camada), 'Consumo incompatível de ' + contexto);
      const derivado = banco && t.camada === 'Backend' && entrada && !['schema', 'adaptador'].includes(entrega);
      const produz = matriz.produtoras.includes(t.camada) && (!banco || entrega === base) && item.tipo === 'feature';
      verificar(!saida || texto(entrega) && (adaptador ? recebe === base && entrega === 'adaptador' : produz || derivado),
        'Produção incompatível de ' + contexto);
      if (!papeis.has(id)) {
        papeis.set(id, []);
      }
      papeis.get(id).push({ task: t.id, recebe, entrega });
    }
  }
  for (const i of interfaces) {
    const { produtora, consumidora, contrato, assinatura, garantia, precondicoes } = i;
    const contexto = [contrato ?? 'interna', produtora, consumidora].join(' ');
    verificar(ancestrais.get(consumidora)?.has(produtora) && texto(assinatura) && texto(garantia) &&
      (precondicoes === undefined || texto(precondicoes)), 'Interface sem dependência, assinatura ou garantia ' + contexto);
    const identificador = JSON.stringify([contrato, produtora, consumidora, assinatura]);
    verificar(!assinaturas.has(identificador), 'Interface duplicada ' + contexto);
    assinaturas.add(identificador);
    if (contrato === undefined || reutilizados.has(contrato)) {
      continue;
    }
    const grupo = papeis.get(contrato) ?? [];
    const papel = grupo.find(p => p.task === produtora)?.entrega;
    verificar(papel && grupo.some(p => p.task === consumidora && p.recebe === papel) &&
      (!i.papel || i.papel === papel), 'Interface sem papéis correspondentes ' + contexto);
    const item = itens[contrato];
    for (const campo of ['garantia', 'precondicoes']) {
      verificar(!item?.[campo] || i[campo] === item[campo], 'Interface diverge em ' + campo + ' ' + contexto);
    }
    const chaveAtual = chave(contrato, papel, produtora, consumidora);
    vinculos.add(chaveAtual);
  }
  for (const { id, tipo, fronteira } of Object.values(itens)) {
    if (reutilizados.has(id)) {
      continue;
    }
    const grupo = papeis.get(id) ?? [];
    const base = camadas(fronteira)?.produtoras[0] === 'Database' ? 'schema' : 'contrato';
    const produtoras = new Map();
    for (const { task, entrega } of grupo) {
      if (entrega) {
        verificar(!produtoras.has(entrega), 'Produção duplicada de ' + id + ' ' + entrega + ' em ' + task);
        produtoras.set(entrega, task);
      }
    }
    verificar(tipo !== 'feature' || produtoras.has(base), id + ' sem produtora de ' + base);
    for (const { task, recebe } of grupo) {
      if (!recebe || tipo !== 'feature' && recebe === base) {
        continue;
      }
      const produtora = produtoras.get(recebe);
      verificar(ancestrais.get(task)?.has(produtora), id + ' exige dependência de ' + recebe + ' em ' + task);
      verificar(vinculos.has(chave(id, recebe, produtora, task)), id + ' sem interface de ' + recebe + ' para ' + task);
    }
  }
  return chaves;
}
