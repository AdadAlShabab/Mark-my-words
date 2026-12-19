# Mark My Words 🖊️ — Universal File → Markdown Converter

> **Convert ANY file type to clean, AI-ready Markdown — directly in Chrome, 100% locally.**
> No data ever leaves your browser. Cuts LLM input token costs by **65–90%**.

---

## ✨ Features

| Feature | Details |
|---|---|
| **150+ file formats** | Documents, code, data, notebooks, emails, and more |
| **100% Local** | All processing in-browser. Zero external servers, zero uploads |
| **AI-optimized output** | YAML frontmatter + clean Markdown = minimum token footprint |
| **Token savings display** | Shows estimated % reduction after each conversion |
| **Auto-intercept** | Optionally converts files automatically on download |
| **Context menus** | Right-click any link or page → Convert to Markdown |
| **Drag & Drop** | Drop files directly onto the popup |
| **Page converter** | Convert the current page or any URL |

---

## 🗂️ Supported File Formats

### Documents & Office
| Category | Formats |
|---|---|
| PDF | `.pdf` (text, scanned, complex layouts) |
| Word | `.docx`, `.doc` |
| OpenDocument | `.odt`, `.ott`, `.ods`, `.odp` |
| Rich Text | `.rtf` |
| Plain Text | `.txt`, `.text` |
| eBooks | `.epub`, `.mobi`, `.fb2` |
| Presentations | `.pptx`, `.ppt`, `.odp` |
| Spreadsheets | `.xlsx`, `.xls`, `.ods`, `.csv`, `.tsv` |

### Web & Markup
| Category | Formats |
|---|---|
| HTML | `.html`, `.htm`, `.xhtml` |
| XML/SVG | `.xml`, `.svg`, `.rss`, `.atom` |
| Markdown | `.md`, `.mdx`, `.markdown` |
| RST | `.rst` |
| AsciiDoc | `.adoc`, `.asciidoc` |
| LaTeX | `.tex`, `.latex` |

### Source Code (40+ languages)
Python, JavaScript, TypeScript, Rust, Go, Java, Kotlin, Scala, C/C++, C#, Swift, Ruby, PHP, Lua, Perl, R, Julia, Elixir, Erlang, Haskell, OCaml, Clojure, Dart, Zig, Nim, Crystal, Pascal, Assembly, CoffeeScript, Elm, PureScript, Bash, PowerShell, SQL, GraphQL, Terraform, Protobuf, and more.

### Data & Config
JSON, YAML, TOML, INI/CFG, `.env`, `.properties`, CSV, TSV, JSONL, NDJSON

### Notebooks & Science
`.ipynb` (Jupyter) — renders code cells, outputs, markdown cells, and errors

### Misc
Email (`.eml`, `.msg`), Calendar (`.ics`), vCard (`.vcf`), Log files, Diffs/Patches, Image stubs, Archive stubs

---

## 🚀 Installation

### Development (Unpacked)

1. **Clone / download** this folder
2. **Install deps & setup:**
   ```bash
   npm install
   npm run setup     # downloads libs/ and generates icons
   ```
3. **Load in Chrome:**
   - Go to `chrome://extensions`
   - Enable **Developer Mode** (top-right toggle)
   - Click **Load unpacked**
   - Select this folder (`mark my words/`)

### Production (Zip for Web Store)
```bash
npm run package
# Output: mark-my-words.zip
```

---

## 🏗️ Project Structure

```
mark my words/
├── manifest.json              # MV3 extension manifest
├── background.js              # Service worker: routing, intercepts, context menus
├── content/
│   └── content.js             # Minimal content script (page HTML extraction)
├── offscreen/
│   ├── offscreen.html         # Offscreen document (loads libs, has DOM access)
│   └── offscreen.js           # Conversion worker (receives buffer → returns markdown)
├── popup/
│   ├── popup.html             # Extension popup UI
│   ├── popup.css              # Dark theme UI styling
│   └── popup.js               # Popup controller
├── src/
│   ├── fileTypes.js           # 150+ extension→category registry
│   ├── converter.js           # Master dispatcher
│   └── converters/
│       ├── htmlConverter.js   # HTML→Markdown (Turndown + content extraction)
│       ├── pdfConverter.js    # PDF→Markdown (PDF.js)
│       ├── officeConverter.js # DOCX/XLSX/PPTX→Markdown (JSZip + XML parsing)
│       ├── codeConverter.js   # Source code→Markdown code blocks
│       ├── dataConverter.js   # JSON/YAML/TOML/CSV/INI/ENV→Markdown
│       ├── notebookConverter.js # Jupyter .ipynb→Markdown
│       └── miscConverter.js   # RTF, RST, AsciiDoc, LaTeX, Email, ICS, VCF, etc.
├── libs/                      # Third-party JS (run `npm run libs` to populate)
│   ├── pdf.min.js
│   ├── pdf.worker.min.js
│   ├── jszip.min.js
│   ├── turndown.min.js
│   └── turndown-plugin-gfm.min.js
├── icons/                     # Extension icons (16, 32, 48, 128 px)
└── scripts/
    ├── downloadLibs.js        # Fetches all third-party libs
    ├── generateIcons.js       # Generates PNG icon placeholders
    └── package.js             # Packages extension as .zip
```

---

## 🔒 Privacy

- **Zero network calls** for file conversion — everything runs in-browser
- `.env` files redact values before display
- No analytics, no telemetry, no accounts

---

## 💰 Why Markdown for AI?

| Format | Avg Token Usage | After Markdown | Savings |
|---|---|---|---|
| Raw HTML page | 100% | ~15% | **~85%** |
| PDF document | 100% | ~35% | **~65%** |
| Excel spreadsheet | 100% | ~40% | **~60%** |
| PowerPoint deck | 100% | ~30% | **~70%** |

Markdown preserves **all semantic structure** (headings, lists, tables, code) that LLMs need, while discarding all layout noise that inflates token counts.

---

## 📚 Libraries Used

| Library | License | Purpose |
|---|---|---|
| [PDF.js](https://mozilla.github.io/pdf.js/) | Apache 2.0 | PDF parsing |
| [JSZip](https://stuk.github.io/jszip/) | MIT | Office format ZIP extraction |
| [Turndown](https://github.com/mixmark-io/turndown) | MIT | HTML→Markdown |
| [Turndown GFM](https://github.com/mixmark-io/turndown-plugin-gfm) | MIT | Tables + GFM |

---

## 🛣️ Roadmap

- [ ] OCR for image files via WebAssembly Tesseract
- [ ] Archive (.zip/.tar) content extraction
- [ ] Token counter overlay (GPT-4 / Claude tokenizers)
- [ ] Batch URL conversion
- [ ] Copy-to-clipboard shortcut
- [ ] Export history
