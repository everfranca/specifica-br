import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  ToolMapping,
  CopyResult,
  CopyTarget,
  GlobalPath,
  InstallScope,
  ProjectCleanup,
  TargetKind
} from '../types/init.js';
import { resolveGlobalPath, shortenPath } from './path-resolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const GLOBAL_BASES = ['home', 'config'];

const TOKEN_SKILL_DIR = '{{SKILL_DIR}}';

export const COMANDOS_HISTORICOS = [
  'gerar-prd.md',
  'gerar-techspec.md',
  'gerar-tasks.md',
  'gerar-contexto.md',
  'gerar-visao.md',
  'realizar-codereview.md',
  'executar-task.md'
];

export const DIRETORIOS_GLOBAIS_COMANDOS_LEGADOS: GlobalPath[] = [
  { base: 'home', path: '.claude/commands/' },
  { base: 'home', path: '.cursor/commands/' },
  { base: 'home', path: '.gemini/commands/' },
  { base: 'home', path: '.kiro/commands/' },
  { base: 'config', path: 'opencode/command/' }
];

function isValidGlobalPath(value: unknown): value is GlobalPath {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const entry = value as Record<string, unknown>;

  if (typeof entry.base !== 'string' || !GLOBAL_BASES.includes(entry.base)) {
    return false;
  }

  return typeof entry.path === 'string' && entry.path.trim().length > 0;
}

export class FileService {
  private readonly boilerplateRoot = path.join(__dirname, '..', 'boilerplate');

  async loadToolsMapping(): Promise<ToolMapping[]> {
    const mappingPath = path.join(__dirname, '..', 'tools-mapping.json');

    try {
      await fs.access(mappingPath);
    } catch (error) {
      throw new Error('Erro: Arquivo de mapeamento de ferramentas (tools-mapping.json) não encontrado ou inválido.');
    }

    let mappingContent: string;
    try {
      mappingContent = await fs.readFile(mappingPath, 'utf-8');
    } catch (error) {
      throw new Error('Erro: Arquivo de mapeamento de ferramentas (tools-mapping.json) não encontrado ou inválido.');
    }

    let mappings: unknown;
    try {
      mappings = JSON.parse(mappingContent);
    } catch (error) {
      throw new Error('Erro: Arquivo tools-mapping.json contém JSON inválido.');
    }

    if (!Array.isArray(mappings)) {
      throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
    }

    if (mappings.length < 1) {
      throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
    }

    for (const mapping of mappings) {
      if (typeof mapping !== 'object' || mapping === null) {
        throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
      }

      const toolMapping = mapping as Record<string, unknown>;

      if (!toolMapping.name || typeof toolMapping.name !== 'string' || toolMapping.name.trim().length === 0) {
        throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
      }

      for (const field of ['skills', 'templates'] as const) {
        const value = toolMapping[field];

        if (value !== undefined && (typeof value !== 'string' || value.trim().length === 0)) {
          throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
        }
      }

      if (toolMapping.global !== undefined) {
        if (typeof toolMapping.global !== 'object' || toolMapping.global === null) {
          throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
        }

        const globalMapping = toolMapping.global as Record<string, unknown>;

        for (const field of ['skills'] as const) {
          const value = globalMapping[field];

          if (value !== undefined && !isValidGlobalPath(value)) {
            throw new Error('Erro: Arquivo tools-mapping.json com formato inválido.');
          }
        }
      }
    }

    return mappings as ToolMapping[];
  }

  /**
   * Monta a lista de destinos das ferramentas selecionadas, deduplicando por (kind, dir).
   * Ferramentas que compartilham diretorio -- Gemini CLI, OpenCode e Codex em
   * ~/.agents/skills/ -- geram um unico target creditado a todas elas.
   *
   * Templates so entram na lista quando `includeTemplates` e verdadeiro (flag
   * `--templates` do init): por padrao os templates vivem apenas dentro das skills.
   */
  resolveTargets(tools: ToolMapping[], scope: InstallScope, includeTemplates = false): CopyTarget[] {
    const targets = new Map<string, CopyTarget>();

    const add = (kind: TargetKind, dir: string, toolName: string): void => {
      const key = `${kind}:${dir}`;
      const existing = targets.get(key);

      if (existing) {
        if (!existing.tools.includes(toolName)) {
          existing.tools.push(toolName);
        }
        return;
      }

      targets.set(key, { kind, dir, tools: [toolName], files: [] });
    };

    for (const tool of tools) {
      const skillsDir = scope === 'global'
        ? this.resolveGlobalDir(tool)
        : this.resolveProjectDir(tool.skills);

      if (skillsDir) {
        add('skills', skillsDir, tool.name);
      }

      if (!includeTemplates) {
        continue;
      }

      // Templates sao artefato versionavel do projeto e nunca vao para o escopo global.
      const templatesDir = this.resolveProjectDir(tool.templates);

      if (templatesDir) {
        add('templates', templatesDir, tool.name);
      }
    }

    return Array.from(targets.values());
  }

  private resolveGlobalDir(tool: ToolMapping): string | undefined {
    const entry = tool.global?.skills;

    if (!entry) {
      return undefined;
    }

    return resolveGlobalPath(entry);
  }

  private resolveProjectDir(relative: string | undefined): string | undefined {
    return relative ? path.join(process.cwd(), relative) : undefined;
  }

  async createStructure(tools: ToolMapping[], scope: InstallScope, includeTemplates = false): Promise<CopyResult> {
    const targets = this.resolveTargets(tools, scope, includeTemplates);

    for (const target of targets) {
      const sourceDir = path.join(this.boilerplateRoot, target.kind);

      if (!(await fs.pathExists(sourceDir))) {
        throw new Error(`Erro: Diretorio de ${target.kind} não encontrado no boilerplate.`);
      }

      try {
        await fs.ensureDir(target.dir);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
          throw new Error('Erro: Sem permissão para criar diretorios.');
        }
        throw error;
      }

      const files = target.kind === 'skills'
        ? await this.copySkillsRecursively(sourceDir, target.dir)
        : await this.copyDirectoryContents(sourceDir, target.dir);

      target.files.push(...files);
    }

    // A instalacao distribui exclusivamente skills; nao ha artefatos legados a limpar.
    const projectCleanup: ProjectCleanup = { removed: [], keptDirs: [] };

    return { scope, targets, projectCleanup };
  }

  /**
   * Nomes de arquivos e diretorios que o boilerplate gera -- a base para decidir
   * o que pode ser removido de uma instalacao antiga sem tocar em arquivos de terceiros.
   */
  private async ownedEntries(kind: 'skills'): Promise<Set<string>> {
    const sourceDir = path.join(this.boilerplateRoot, kind);

    if (!(await fs.pathExists(sourceDir))) {
      return new Set();
    }

    return new Set(await fs.readdir(sourceDir));
  }

  /**
   * Procura instalacoes do specifica-br dentro do projeto atual, varrendo os diretorios
   * de TODAS as ferramentas -- nao apenas as selecionadas -- para que a migracao para o
   * escopo global limpe tambem restos de ferramentas usadas no passado.
   * Templates (specs/) e .specifica-br/ ficam de fora por serem artefatos do projeto.
   * Apenas diretorios de skills sao varridos: o produto nao distribui comandos.
   */
  async scanProjectArtifacts(
    toolsMapping: ToolMapping[]
  ): Promise<Array<{ dir: string; entries: string[] }>> {
    const ownedSkills = await this.ownedEntries('skills');

    const candidates = new Map<string, Set<string>>();

    for (const tool of toolsMapping) {
      if (tool.skills) {
        candidates.set(path.join(process.cwd(), tool.skills), ownedSkills);
      }
    }

    const found: Array<{ dir: string; entries: string[] }> = [];

    for (const [dir, owned] of candidates) {
      if (!(await fs.pathExists(dir))) {
        continue;
      }

      let existing: string[];
      try {
        existing = await fs.readdir(dir);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
          continue;
        }
        throw error;
      }

      const entries = existing.filter(entry => owned.has(entry));

      if (entries.length > 0) {
        found.push({ dir, entries });
      }
    }

    return found;
  }

  async cleanProjectArtifacts(
    artifacts: Array<{ dir: string; entries: string[] }>
  ): Promise<ProjectCleanup> {
    const cleanup: ProjectCleanup = { removed: [], keptDirs: [] };

    for (const artifact of artifacts) {
      const result = await this.removeOwnedEntries(artifact.dir, new Set(artifact.entries));

      cleanup.removed.push(...result.removed.map(entry => path.join(artifact.dir, entry)));

      if (result.kept) {
        cleanup.keptDirs.push(artifact.dir);
      }
    }

    return cleanup;
  }

  /**
   * Apaga de `dir` apenas as entradas presentes em `owned` -- diretorios de skill.
   * Se sobrar qualquer coisa de terceiros o diretorio e preservado
   * e devolvemos `kept: true` para que o usuario decida o que fazer.
   */
  async removeOwnedEntries(dir: string, owned: Set<string>): Promise<{ removed: string[]; kept: boolean }> {
    const removed: string[] = [];

    if (!(await fs.pathExists(dir))) {
      return { removed, kept: false };
    }

    try {
      const existing = await fs.readdir(dir);

      for (const entry of existing) {
        if (!owned.has(entry)) {
          continue;
        }

        await fs.remove(path.join(dir, entry));
        removed.push(entry);
        console.log(`✓ Removido do projeto: ${path.join(dir, entry)}`);
      }

      const remaining = await fs.readdir(dir);

      if (remaining.length === 0) {
        await fs.remove(dir);
        return { removed, kept: false };
      }

      return { removed, kept: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
        throw new Error('Erro: Sem permissão para remover a instalação antiga de comandos.');
      }
      throw error;
    }
  }

  /**
   * Varre os diretorios globais de comandos das ferramentas (primeiro nivel apenas)
   * em busca dos nomes historicos que o produto distribuia antes da versao 2.0.
   * A decisao e exclusivamente por nome; nenhum conteudo de arquivo e lido.
   * Diretorios inexistentes ou ilegiveis sao pulados sem abortar o init.
   */
  async scanGlobalLegacyCommands(): Promise<Array<{ dir: string; arquivos: string[] }>> {
    const historicos = new Set(COMANDOS_HISTORICOS);
    const encontrados: Array<{ dir: string; arquivos: string[] }> = [];

    for (const entry of DIRETORIOS_GLOBAIS_COMANDOS_LEGADOS) {
      const dir = path.resolve(resolveGlobalPath(entry));

      if (!(await fs.pathExists(dir))) {
        continue;
      }

      let existing: string[];
      try {
        existing = await fs.readdir(dir);
      } catch (error) {
        if (error instanceof Error && 'code' in error && (error.code === 'EACCES' || error.code === 'EPERM')) {
          continue;
        }
        throw error;
      }

      const arquivos = existing.filter(nome => historicos.has(nome));

      if (arquivos.length > 0) {
        encontrados.push({ dir, arquivos });
      }
    }

    return encontrados;
  }

  /**
   * Remove apenas os arquivos de comando legados detectados por `scanGlobalLegacyCommands`.
   * Arquivos de terceiros nunca sao tocados; o diretorio so e removido quando fica vazio.
   * Falha de permissao em qualquer exclusao aborta com a mensagem nominal do contrato.
   */
  async removeGlobalLegacyCommands(
    legados: Array<{ dir: string; arquivos: string[] }>
  ): Promise<string[]> {
    const historicos = new Set(COMANDOS_HISTORICOS);
    const removidos: string[] = [];

    for (const legado of legados) {
      for (const arquivo of legado.arquivos) {
        if (!historicos.has(arquivo)) {
          continue;
        }

        const alvo = path.join(legado.dir, arquivo);

        try {
          await fs.remove(alvo);
        } catch (error) {
          if (error instanceof Error && 'code' in error && (error.code === 'EACCES' || error.code === 'EPERM')) {
            throw new Error('Erro: Sem permissão para remover os comandos legados.');
          }
          throw error;
        }

        removidos.push(alvo);
        console.log(`Removido: ${shortenPath(alvo)}`);
      }

      let restantes: string[];
      try {
        restantes = await fs.readdir(legado.dir);
      } catch (error) {
        if (
          error instanceof Error &&
          'code' in error &&
          (error.code === 'ENOENT' || error.code === 'EACCES' || error.code === 'EPERM')
        ) {
          continue;
        }
        throw error;
      }

      if (restantes.length === 0) {
        try {
          await fs.remove(legado.dir);
        } catch (error) {
          if (error instanceof Error && 'code' in error && (error.code === 'EACCES' || error.code === 'EPERM')) {
            throw new Error('Erro: Sem permissão para remover os comandos legados.');
          }
          throw error;
        }
      }
    }

    return removidos;
  }

  async copyDirectoryContents(sourceDir: string, destDir: string): Promise<string[]> {
    const copiedFiles: string[] = [];

    try {
      const files = await fs.readdir(sourceDir);

      for (const file of files) {
        const sourcePath = path.join(sourceDir, file);
        const destPath = path.join(destDir, file);

        const stat = await fs.stat(sourcePath);

        if (stat.isFile()) {
          try {
            await fs.copy(sourcePath, destPath, { overwrite: true });
            copiedFiles.push(file);
            console.log(`✓ Arquivo copiado: ${file}`);
          } catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
              throw new Error('Erro: Sem permissão para copiar arquivos.');
            }
            throw error;
          }
        }
      }
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
        throw new Error('Erro: Sem permissão para copiar arquivos.');
      }
      throw error;
    }

    return copiedFiles;
  }

  async copySkillsRecursively(sourceDir: string, destDir: string): Promise<string[]> {
    const copiedFiles: string[] = [];

    try {
      await fs.copy(sourceDir, destDir, { overwrite: true });
      await this.carimbarCaminhoAbsolutoSkills(destDir);

      // Enumeramos a ORIGEM, nao o destino: diretorios globais compartilhados
      // (ex.: ~/.agents/skills/) costumam ter skills de terceiros que nao foram copiadas.
      const collectFiles = async (dir: string, baseDir: string): Promise<void> => {
        const items = await fs.readdir(dir);

        for (const item of items) {
          const itemPath = path.join(dir, item);
          const stat = await fs.stat(itemPath);
          const relativePath = path.relative(baseDir, itemPath);

          if (stat.isFile()) {
            copiedFiles.push(relativePath);
            console.log(`✓ Arquivo copiado: ${relativePath}`);
          } else if (stat.isDirectory()) {
            await collectFiles(itemPath, baseDir);
          }
        }
      };

      await collectFiles(sourceDir, sourceDir);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
        throw new Error('Erro: Sem permissão para copiar arquivos.');
      }
      throw error;
    }

    return copiedFiles;
  }

  /**
   * Substitui o token {{SKILL_DIR}} pelos caminhos absolutos de instalacao em
   * todos os arquivos Markdown de cada skill copiada. Modelos de qualquer
   * capacidade resolvem um caminho absoluto literal; o token so existe na
   * fonte commitada, nunca no artefato instalado.
   */
  private async carimbarCaminhoAbsolutoSkills(destDir: string): Promise<void> {
    const entries = await fs.readdir(destDir);

    for (const entry of entries) {
      const destSkillDir = path.join(destDir, entry);
      const stat = await fs.stat(destSkillDir);

      if (stat.isDirectory()) {
        await this.substituirTokenSkillDir(destSkillDir, destSkillDir);
      }
    }
  }

  private async substituirTokenSkillDir(diretorio: string, diretorioSkill: string): Promise<void> {
    const items = await fs.readdir(diretorio);

    for (const item of items) {
      const itemPath = path.join(diretorio, item);
      const stat = await fs.stat(itemPath);

      if (stat.isDirectory()) {
        await this.substituirTokenSkillDir(itemPath, diretorioSkill);
        continue;
      }

      if (!item.endsWith('.md')) {
        continue;
      }

      const conteudo = await fs.readFile(itemPath, 'utf-8');

      if (!conteudo.includes(TOKEN_SKILL_DIR)) {
        continue;
      }

      const caminhoAbsoluto = diretorioSkill.split(path.sep).join('/');
      await fs.writeFile(itemPath, conteudo.split(TOKEN_SKILL_DIR).join(caminhoAbsoluto), 'utf-8');
      console.log(`✓ Caminho absoluto carimbado: ${path.relative(diretorioSkill, itemPath)}`);
    }
  }

  /**
   * Verdadeiro quando alguma skill do boilerplate existe nos diretorios globais ou
   * do projeto corrente. Base do aviso de onboarding: sem skills, o init ainda nao
   * foi executado nesta maquina/projeto.
   */
  async existeInstalacaoEmQualquerEscopo(tools: ToolMapping[]): Promise<boolean> {
    const ownedSkills = await this.ownedEntries('skills');
    const candidates = new Set<string>();

    for (const tool of tools) {
      const globalDir = this.resolveGlobalDir(tool);

      if (globalDir) {
        candidates.add(globalDir);
      }

      const projectDir = this.resolveProjectDir(tool.skills);

      if (projectDir) {
        candidates.add(projectDir);
      }
    }

    for (const dir of candidates) {
      if (!(await fs.pathExists(dir))) {
        continue;
      }

      let existing: string[];
      try {
        existing = await fs.readdir(dir);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'EACCES') {
          continue;
        }
        throw error;
      }

      if (existing.some(entry => ownedSkills.has(entry))) {
        return true;
      }
    }

    return false;
  }
}
