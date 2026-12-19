// src/fileTypes.js
// Comprehensive file-type registry for AI-efficiency Markdown conversion
// Covers every major format used in LLM/RAG pipelines

// ── Extension → handler category mapping ─────────────────────────────────────
export const FILE_TYPE_MAP = {

  // ── Documents & Office ───────────────────────────────────────────────────
  'pdf':   'pdf',
  'docx':  'docx',
  'doc':   'docx',
  'odt':   'odt',
  'ott':   'odt',
  'rtf':   'rtf',
  'txt':   'text',
  'text':  'text',
  'pages': 'pages',
  'epub':  'epub',
  'mobi':  'epub',
  'fb2':   'epub',
  'hwp':   'hwp',
  'wps':   'text',

  // ── Spreadsheets & Tabular ───────────────────────────────────────────────
  'xlsx':  'xlsx',
  'xls':   'xlsx',
  'ods':   'ods',
  'csv':   'csv',
  'tsv':   'csv',
  'tab':   'csv',

  // ── Presentations ────────────────────────────────────────────────────────
  'pptx':  'pptx',
  'ppt':   'pptx',
  'odp':   'odp',
  'key':   'keynote',

  // ── Web & Markup ─────────────────────────────────────────────────────────
  'html':  'html',
  'htm':   'html',
  'xhtml': 'html',
  'xml':   'xml',
  'svg':   'svg',
  'rss':   'xml',
  'atom':  'xml',
  'md':    'markdown',
  'mdx':   'markdown',
  'markdown': 'markdown',
  'rst':   'rst',
  'adoc':  'asciidoc',
  'asciidoc': 'asciidoc',
  'tex':   'latex',
  'latex': 'latex',

  // ── Code & Programming Languages ─────────────────────────────────────────
  'py':    'code',
  'js':    'code',
  'ts':    'code',
  'jsx':   'code',
  'tsx':   'code',
  'mjs':   'code',
  'cjs':   'code',
  'java':  'code',
  'kt':    'code',  // Kotlin
  'kts':   'code',
  'scala': 'code',
  'groovy':'code',
  'cs':    'code',  // C#
  'cpp':   'code',
  'cc':    'code',
  'cxx':   'code',
  'c':     'code',
  'h':     'code',
  'hpp':   'code',
  'hxx':   'code',
  'rs':    'code',  // Rust
  'go':    'code',
  'rb':    'code',  // Ruby
  'php':   'code',
  'swift': 'code',
  'objc':  'code',
  'm':     'code',
  'mm':    'code',
  'lua':   'code',
  'pl':    'code',  // Perl
  'pm':    'code',
  'r':     'code',  // R
  'jl':    'code',  // Julia
  'ex':    'code',  // Elixir
  'exs':   'code',
  'erl':   'code',  // Erlang
  'hrl':   'code',
  'hs':    'code',  // Haskell
  'lhs':   'code',
  'ml':    'code',  // OCaml
  'mli':   'code',
  'clj':   'code',  // Clojure
  'cljs':  'code',
  'cljc':  'code',
  'dart':  'code',
  'zig':   'code',
  'nim':   'code',
  'cr':    'code',  // Crystal
  'v':     'code',  // V / Verilog
  'vhd':   'code',  // VHDL
  'vhdl':  'code',
  'f90':   'code',  // Fortran
  'f95':   'code',
  'f03':   'code',
  'f':     'code',
  'pas':   'code',  // Pascal
  'pp':    'code',
  'asm':   'code',  // Assembly
  's':     'code',
  'nasm':  'code',
  'wasm':  'binary-info',
  'coffee':'code',  // CoffeeScript
  'litcoffee': 'code',
  'elm':   'code',
  'purs':  'code',  // PureScript

  // ── Notebooks ────────────────────────────────────────────────────────────
  'ipynb': 'jupyter',

  // ── Config & Data ─────────────────────────────────────────────────────────
  'json':  'json',
  'jsonc': 'json',
  'json5': 'json',
  'yaml':  'yaml',
  'yml':   'yaml',
  'toml':  'toml',
  'ini':   'ini',
  'cfg':   'ini',
  'conf':  'ini',
  'env':   'env',
  'dotenv':'env',
  'properties': 'properties',
  'lock':  'text',
  'nix':   'code',  // Nix config
  'dhall': 'code',

  // ── Shell & Scripts ───────────────────────────────────────────────────────
  'sh':    'code',
  'bash':  'code',
  'zsh':   'code',
  'fish':  'code',
  'ksh':   'code',
  'bat':   'code',
  'cmd':   'code',
  'ps1':   'code',  // PowerShell
  'psm1':  'code',
  'psd1':  'code',

  // ── Database & Query ──────────────────────────────────────────────────────
  'sql':   'code',
  'mysql': 'code',
  'pgsql': 'code',
  'sqlite':'code',
  'graphql': 'code',
  'gql':   'code',
  'sparql':'code',
  'cypher':'code',

  // ── Infrastructure & DevOps ───────────────────────────────────────────────
  'dockerfile': 'code',
  'dockerignore': 'text',
  'tf':    'code',  // Terraform
  'tfvars':'code',
  'hcl':   'code',  // HCL (HashiCorp)
  'k8s':   'yaml',
  'helm':  'yaml',
  'proto':  'code', // Protocol Buffers
  'thrift': 'code',
  'avro':  'json',
  'capnp': 'code',  // Cap'n Proto

  // ── API Specs & Documentation ─────────────────────────────────────────────
  'swagger': 'json',
  'oas':   'yaml',
  'raml':  'yaml',
  'wadl':  'xml',
  'wsdl':  'xml',

  // ── Build & Project ───────────────────────────────────────────────────────
  'makefile': 'code',
  'cmake': 'code',
  'gradle': 'code',
  'maven': 'xml',  // pom.xml
  'bazel': 'code',
  'bzl':   'code',
  'cargo': 'toml', // Cargo.toml (Rust)
  'gemspec': 'code',
  'podspec': 'code',
  'csproj':'xml',
  'vcxproj': 'xml',
  'sln':   'text',
  'xcconfig': 'ini',

  // ── Images (OCR / Vision description) ───────────────────────────────────
  'png':   'image',
  'jpg':   'image',
  'jpeg':  'image',
  'gif':   'image',
  'webp':  'image',
  'bmp':   'image',
  'tiff':  'image',
  'tif':   'image',
  'ico':   'image',
  'svg':   'svg',
  'heic':  'image',
  'heif':  'image',
  'avif':  'image',

  // ── Log & Output Files ────────────────────────────────────────────────────
  'log':   'log',
  'out':   'log',
  'err':   'log',
  'trace': 'log',
  'diff':  'diff',
  'patch': 'diff',

  // ── eBook & Reference ─────────────────────────────────────────────────────
  'epub':  'epub',
  'djvu':  'binary-info',

  // ── Archives (extract & convert contents) ────────────────────────────────
  'zip':   'archive',
  'tar':   'archive',
  'gz':    'archive',
  'bz2':   'archive',
  '7z':    'archive',
  'rar':   'archive',

  // ── Misc / Fallback ───────────────────────────────────────────────────────
  'msg':   'email',   // Outlook email
  'eml':   'email',
  'mbox':  'email',
  'ics':   'ical',    // Calendar
  'vcf':   'vcard',   // Contact
  'ndjson': 'json',
  'jsonl': 'json',
  'parquet': 'binary-info',
  'arrow': 'binary-info',
  'feather': 'binary-info',
};

// ── MIME type to extension hints ──────────────────────────────────────────────
export const MIME_TO_EXT = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'text/tab-separated-values': 'tsv',
  'text/html': 'html',
  'application/xhtml+xml': 'xhtml',
  'application/xml': 'xml',
  'text/xml': 'xml',
  'application/json': 'json',
  'application/x-yaml': 'yaml',
  'text/yaml': 'yaml',
  'application/toml': 'toml',
  'application/x-ipynb+json': 'ipynb',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/svg+xml': 'svg',
  'application/epub+zip': 'epub',
  'application/x-sh': 'sh',
  'application/x-python': 'py',
  'text/x-python': 'py',
  'text/javascript': 'js',
  'application/javascript': 'js',
  'message/rfc822': 'eml',
  'text/calendar': 'ics',
  'text/vcard': 'vcf',
};

export const SUPPORTED_EXTENSIONS = new Set(Object.keys(FILE_TYPE_MAP));
export const SUPPORTED_MIMES = new Set(Object.keys(MIME_TO_EXT));

export function getFileCategory(filename, mime) {
  const base = filename?.split(/[\\/]/).pop()?.toLowerCase() ?? '';
  if (base === '.env' || base.startsWith('.env.') || base.endsWith('.env')) {
    return 'env';
  }
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) {
    return 'code';
  }
  if (base === 'makefile' || base.startsWith('makefile.')) {
    return 'code';
  }

  const ext = base.includes('.') ? base.split('.').pop() : '';
  if (ext && FILE_TYPE_MAP[ext]) return FILE_TYPE_MAP[ext];
  if (mime && MIME_TO_EXT[mime]) return FILE_TYPE_MAP[MIME_TO_EXT[mime]] ?? 'text';
  return null;
}

export const CATEGORY_LABELS = {
  'pdf': '📄 PDF',
  'docx': '📝 Word Document',
  'odt': '📝 OpenDocument Text',
  'rtf': '📝 Rich Text',
  'text': '📄 Plain Text',
  'pages': '📝 Apple Pages',
  'epub': '📚 eBook',
  'hwp': '📝 Hangul Word',
  'xlsx': '📊 Excel Spreadsheet',
  'ods': '📊 OpenDocument Sheet',
  'csv': '📊 CSV / TSV',
  'pptx': '📽️ PowerPoint',
  'odp': '📽️ OpenDocument Presentation',
  'keynote': '📽️ Keynote',
  'html': '🌐 HTML / Web Page',
  'xml': '🏷️ XML',
  'svg': '🖼️ SVG',
  'markdown': '✍️ Markdown',
  'rst': '📄 reStructuredText',
  'asciidoc': '📄 AsciiDoc',
  'latex': '🔬 LaTeX',
  'code': '💻 Source Code',
  'jupyter': '🔬 Jupyter Notebook',
  'json': '📋 JSON',
  'yaml': '📋 YAML',
  'toml': '📋 TOML',
  'ini': '📋 Config / INI',
  'env': '🔐 Environment File',
  'properties': '📋 Properties',
  'image': '🖼️ Image (OCR)',
  'log': '📋 Log File',
  'diff': '🔄 Diff / Patch',
  'archive': '📦 Archive',
  'email': '📧 Email',
  'ical': '📅 Calendar',
  'vcard': '👤 vCard',
  'binary-info': '🔢 Binary (metadata only)',
};
