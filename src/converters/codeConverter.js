// src/converters/codeConverter.js
// Source code, config, scripts, notebooks → Markdown code blocks
// Preserves syntax highlighting hints and file metadata

const LANG_MAP = {
  py: 'python', js: 'javascript', ts: 'typescript', jsx: 'jsx', tsx: 'tsx',
  mjs: 'javascript', cjs: 'javascript', java: 'java', kt: 'kotlin', kts: 'kotlin',
  scala: 'scala', groovy: 'groovy', cs: 'csharp', cpp: 'cpp', cc: 'cpp',
  cxx: 'cpp', c: 'c', h: 'c', hpp: 'cpp', hxx: 'cpp', rs: 'rust', go: 'go',
  rb: 'ruby', php: 'php', swift: 'swift', m: 'objectivec', mm: 'objectivec',
  lua: 'lua', pl: 'perl', pm: 'perl', r: 'r', jl: 'julia', ex: 'elixir',
  exs: 'elixir', erl: 'erlang', hrl: 'erlang', hs: 'haskell', lhs: 'haskell',
  ml: 'ocaml', mli: 'ocaml', clj: 'clojure', cljs: 'clojurescript',
  cljc: 'clojure', dart: 'dart', zig: 'zig', nim: 'nim', cr: 'crystal',
  v: 'v', vhd: 'vhdl', vhdl: 'vhdl', f90: 'fortran', f95: 'fortran',
  f: 'fortran', pas: 'pascal', pp: 'pascal', asm: 'asm', s: 'asm',
  coffee: 'coffeescript', elm: 'elm', purs: 'purescript',
  sh: 'bash', bash: 'bash', zsh: 'bash', fish: 'fish', ksh: 'bash',
  bat: 'batch', cmd: 'batch', ps1: 'powershell', psm1: 'powershell', psd1: 'powershell',
  sql: 'sql', mysql: 'sql', pgsql: 'sql', graphql: 'graphql', gql: 'graphql',
  sparql: 'sparql', cypher: 'cypher',
  tf: 'hcl', tfvars: 'hcl', hcl: 'hcl',
  proto: 'protobuf', thrift: 'thrift',
  makefile: 'makefile', cmake: 'cmake', gradle: 'groovy', bzl: 'python',
  dockerfile: 'dockerfile',
  nix: 'nix', dhall: 'dhall',
};

export function convertCode(text, filename, options = {}) {
  const ext = filename?.split('.').pop()?.toLowerCase() ?? '';
  const lang = LANG_MAP[ext] ?? ext ?? '';
  const basename = filename?.split(/[\\/]/).pop() ?? 'file';
  const processed = options.stripComments ? stripCodeComments(text, lang) : text;
  const lineCount = processed.split('\n').length;
  const byteSize = new TextEncoder().encode(processed).length;

  const lines = [
    '---',
    `filename: ${JSON.stringify(basename)}`,
    `language: ${JSON.stringify(lang || 'text')}`,
    `lines: ${lineCount}`,
    `size_bytes: ${byteSize}`,
    `converted_at: ${JSON.stringify(new Date().toISOString())}`,
    'converter: mark-my-words',
    '---\n',
    `# \`${basename}\`\n`,
    '> [!NOTE]',
    `> **Language:** ${lang || ext || 'text'} | **Lines:** ${lineCount} | **Size:** ${formatBytes(byteSize)}`,
    '',
    wrapCodeBlock(processed, lang),
  ];
  return lines.join('\n');
}

/**
 * Strip comments and collapse excessive blank lines to reduce AI input tokens.
 * Preserves URLs (https://) and common string literals.
 */
export function stripCodeComments(code, lang = '') {
  const hashLanguages = new Set([
    'python', 'bash', 'ruby', 'perl', 'r', 'julia', 'elixir', 'yaml',
    'toml', 'dockerfile', 'makefile', 'cmake', 'powershell', 'nix',
  ]);
  const slashLanguages = new Set([
    'javascript', 'typescript', 'jsx', 'tsx', 'java', 'kotlin', 'scala',
    'groovy', 'csharp', 'cpp', 'c', 'rust', 'go', 'php', 'swift',
    'objectivec', 'dart', 'zig', 'protobuf', 'hcl',
  ]);

  let out = code.replace(/\r\n/g, '\n');

  if (slashLanguages.has(lang) || !hashLanguages.has(lang)) {
    out = stripSlashCommentsPreservingStrings(out);
  }

  if (hashLanguages.has(lang)) {
    // Remove full-line # comments (keep shebang #!/...)
    out = out.replace(/^\s*#(?!\!).*$/gm, '');
  }

  if (lang === 'sql') {
    out = out.replace(/^\s*--.*$/gm, '');
    out = out.replace(/\/\*[\s\S]*?\*\//g, '');
  }

  // Collapse 2+ consecutive blank lines into 1 and trim trailing spaces per line
  out = out
    .split('\n')
    .map(l => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return out;
}

/**
 * Character-level scanner that removes // and /* *\/ comments while preserving
 * single-quoted, double-quoted, and template string literals.
 */
function stripSlashCommentsPreservingStrings(code) {
  let result = '';
  let i = 0;
  let quote = null;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    if (quote) {
      result += ch;
      if (ch === '\\' && i + 1 < code.length) {
        result += code[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      result += ch;
      i++;
      continue;
    }

    // Line comment //
    if (ch === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    result += ch;
    i++;
  }
  return result;
}

/**
 * Wrap content in a Markdown fenced code block using a fence longer than
 * any backtick sequence inside `content` (prevents code-fence breakout).
 */
export function wrapCodeBlock(content, lang = '') {
  const str = String(content ?? '');
  const matches = str.match(/`+/g);
  const maxRun = matches ? Math.max(...matches.map(m => m.length)) : 0;
  const fence = '`'.repeat(Math.max(3, maxRun + 1));
  const safeLang = String(lang ?? '').replace(/[`\r\n]/g, '');
  return `${fence}${safeLang}\n${str}\n${fence}`;
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}
