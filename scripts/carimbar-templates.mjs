import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const indiceRaiz = process.argv.indexOf('--raiz');
const RAIZ = indiceRaiz === -1
  ? path.join(__dirname, '..')
  : path.resolve(process.argv[indiceRaiz + 1]);

const BOILERPLATE = path.join(RAIZ, 'src', 'assets', 'boilerplate');
const DIRETORIO_SKILLS = path.join(BOILERPLATE, 'skills');
const DIRETORIO_TEMPLATES = path.join(BOILERPLATE, 'templates');

const TEMPLATES_POR_SKILL = {
  'gerar-prd': ['prd-template.md'],
  'realizar-codereview': ['codereview-template.md'],
  'gerar-techspec': ['techspec-template.md'],
  'planejar-tasks': ['plano-tasks-template.md'],
  'gerar-tasks': ['task-template.md', 'tasks-template.md'],
  'gerar-visao': ['architecture-template.md', 'product_vision-template.md'],
  'gerar-contexto': ['architecture-template.md', 'product_vision-template.md'],
};

function carimbarTemplates() {
  const carimbados = [];

  for (const [skill, templates] of Object.entries(TEMPLATES_POR_SKILL)) {
    for (const template of templates) {
      const origem = path.join(DIRETORIO_TEMPLATES, template);
      const destino = path.join(DIRETORIO_SKILLS, skill, 'assets', template);
      carimbados.push({ origem, destino });
    }
  }

  return carimbados.sort((a, b) => a.destino.localeCompare(b.destino));
}

function aplicar(carimbos, somenteVerificar) {
  const divergencias = [];

  for (const { origem, destino } of carimbos) {
    const atual = fs.existsSync(destino) ? fs.readFileSync(destino) : null;
    const alvo = fs.readFileSync(origem);

    if (atual !== null && atual.equals(alvo)) {
      continue;
    }

    if (somenteVerificar) {
      divergencias.push(destino);
      continue;
    }

    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(origem, destino);
    console.log(`template carimbado: ${path.relative(RAIZ, destino)}`);
  }

  return divergencias;
}

const somenteVerificar = process.argv.includes('--check');
const divergencias = aplicar(carimbarTemplates(), somenteVerificar);

if (divergencias.length > 0) {
  console.error('divergencia entre artefatos commitados e a fonte unica (templates):');
  for (const destino of divergencias) {
    console.error(`  ${path.relative(RAIZ, destino)}`);
  }
  console.error('rode "npm run build" para regenerar os artefatos derivados.');
  process.exit(1);
}
