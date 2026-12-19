# libs/ — Third-party JavaScript libraries

These files are downloaded by running:

```
npm run libs
```

or manually:

| File | Source URL | Purpose |
|---|---|---|
| `pdf.min.js` | https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.js | PDF parsing |
| `pdf.worker.min.js` | https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.js | PDF.js worker |
| `jszip.min.js` | https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js | DOCX/XLSX/PPTX |
| `turndown.min.js` | https://cdn.jsdelivr.net/npm/turndown@7.1.3/dist/turndown.browser.umd.min.js | HTML→Markdown |
| `turndown-plugin-gfm.min.js` | https://cdn.jsdelivr.net/npm/turndown-plugin-gfm@1.0.2/dist/turndown-plugin-gfm.browser.umd.min.js | GFM tables |

These files are intentionally excluded from git. Run `npm run libs` to populate them.
