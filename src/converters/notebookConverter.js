// src/converters/notebookConverter.js
// Jupyter Notebook (.ipynb) → Markdown
// Renders code cells with output, markdown cells as-is

import { wrapCodeBlock } from './codeConverter.js';

export function convertJupyter(text, filename) {
  let nb;
  try {
    nb = JSON.parse(text);
  } catch {
    return `# Error\n\nCould not parse notebook: invalid JSON`;
  }

  const kernelName = nb.metadata?.kernelspec?.display_name ?? nb.metadata?.kernelspec?.name ?? 'Unknown Kernel';
  const nbFormat = `${nb.nbformat}.${nb.nbformat_minor}`;
  const lines = [
    '---',
    `filename: "${filename?.split(/[\\/]/).pop() ?? 'notebook.ipynb'}"`,
    `kernel: "${kernelName}"`,
    `format: "nbformat ${nbFormat}"`,
    `cells: ${nb.cells?.length ?? 0}`,
    `converted_at: "${new Date().toISOString()}"`,
    'converter: mark-my-words',
    '---\n',
    `# ${filename?.split(/[\\/]/).pop()?.replace('.ipynb', '') ?? 'Jupyter Notebook'}\n`,
    `> **Kernel:** ${kernelName} | **Cells:** ${nb.cells?.length ?? 0}\n`,
  ];

  for (let i = 0; i < (nb.cells ?? []).length; i++) {
    const cell = nb.cells[i];
    const source = Array.isArray(cell.source) ? cell.source.join('') : (cell.source ?? '');

    if (cell.cell_type === 'markdown') {
      lines.push('\n' + source + '\n');
    } else if (cell.cell_type === 'code') {
      lines.push(`\n**Cell [${i + 1}]:**\n`);
      lines.push(wrapCodeBlock(source, 'python') + '\n');

      // Render outputs
      const outputs = cell.outputs ?? [];
      for (const out of outputs) {
        if (out.output_type === 'stream') {
          const text = Array.isArray(out.text) ? out.text.join('') : (out.text ?? '');
          if (text.trim()) {
            lines.push('**Output:**');
            lines.push(wrapCodeBlock(text.trim()) + '\n');
          }
        } else if (out.output_type === 'execute_result' || out.output_type === 'display_data') {
          const textPlain = out.data?.['text/plain'];
          if (textPlain) {
            const t = Array.isArray(textPlain) ? textPlain.join('') : textPlain;
            lines.push('**Result:**');
            lines.push(wrapCodeBlock(t.trim()) + '\n');
          }
        } else if (out.output_type === 'error') {
          lines.push('**Error:**');
          lines.push(wrapCodeBlock(`${out.ename}: ${out.evalue}`) + '\n');
        }
      }
    } else if (cell.cell_type === 'raw') {
      lines.push('\n' + wrapCodeBlock(source) + '\n');
    }
  }

  return lines.join('\n');
}
