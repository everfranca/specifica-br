import { Command } from 'commander';
import { rastrear } from '../utils/rastreabilidade.js';

export const rastrearCommand = new Command('rastrear')
  .description('Consulta impacto ou lista diagnósticos de rastreabilidade')
  .argument('[referência]')
  .option('--revisao <valor>', 'Revisão exata')
  .option('--json', 'Exibe JSON')
  .action(async (ref: string | undefined, opcoes: { revisao?: string; json?: boolean }) => {
    try {
      const dados = await rastrear(ref, opcoes.revisao);
      if (ref && !dados.item) {
        process.exitCode = 1;
      }
      if (opcoes.json) {
        console.log(JSON.stringify(dados, null, 2));
        return;
      }
      console.log('Cobertura ' + dados.cobertura, ...dados.legados);
      if (!ref) {
        for (const artefato of dados.artefatosTasks) {
          console.log(artefato.estado, artefato.arquivo);
        }
      }
      for (const aviso of dados.diagnosticos) {
        console.log(aviso);
      }
      if (dados.item) {
        console.log(dados.item.referencia, dados.item.revisao, dados.item.titulo, dados.item.status);
      }
      const mostrar = (v: typeof dados.vinculos[number]): string =>
        `${v.origem.original}@${v.origem.revisao} ${v.relacao} ${v.declarado.original} resolvido para ${v.destino.referencia}@${v.destino.revisao} (${v.declarado.arquivo}:${v.declarado.linha})`;
      for (const v of dados.entradas) {
        console.log('Entrada', mostrar(v));
      }
      for (const v of dados.saidas) {
        console.log('Saída', mostrar(v));
      }
      for (const resultado of [...dados.impactos, ...dados.candidatos]) {
        const classe = dados.candidatos.includes(resultado) ? 'Revisão humana' :
          resultado.distancia === 1 ? 'Impacto direto' : 'Impacto indireto';
        console.log(classe, resultado.distancia, resultado.item.referencia, resultado.item.titulo,
          resultado.item.status, resultado.cadeia.map(mostrar).join(' -> '));
        for (const alternativa of resultado.alternativas) {
          console.log('Caminho alternativo', alternativa.length, alternativa.map(mostrar).join(' -> '));
        }
      }
      for (const ciclo of dados.ciclos) {
        console.log('Ciclo', ciclo.map(mostrar).join(' -> '));
      }
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error(opcoes.json ? JSON.stringify({ erro: mensagem }) : mensagem);
      process.exitCode = 1;
    }
  });
