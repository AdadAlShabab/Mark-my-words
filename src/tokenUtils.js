// src/tokenUtils.js — LLM Token Estimation, Cost Savings, and Smart Chunking

/**
 * Estimate BPE token count for English/code text without heavy WASM tokenizers.
 * Splits on whitespace & punctuation boundaries for realistic LLM token counts.
 */
export function estimateTokens(text) {
  if (!text) return 0;
  // Approximate BPE: words (~1.3 tokens avg for mixed prose/code) + punctuation runs
  const chunks = text.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g);
  if (!chunks) return 0;
  let tokens = 0;
  for (const c of chunks) {
    if (c.length <= 4) {
      tokens += 1;
    } else {
      tokens += Math.ceil(c.length / 3.8);
    }
  }
  return tokens;
}

/**
 * Estimate input cost savings across major LLM providers (per 1M input tokens, USD).
 * Raw non-text formats (HTML/PDF/Office) have ~2.5x–6x structural token bloat.
 */
export function estimateCostSavings(originalBytes, markdownText) {
  const mdTokens = estimateTokens(markdownText);
  // Conservative raw-token estimate (~1 token per 3.5 bytes for raw markup/XML/PDF streams)
  const estRawTokens = Math.max(mdTokens, Math.round(originalBytes / 3.5));
  const savedTokens = Math.max(0, estRawTokens - mdTokens);
  const reductionPct = estRawTokens > 0 ? Math.round((savedTokens / estRawTokens) * 100) : 0;

  // Indicative input pricing per 1M tokens (USD)
  const providers = {
    claude: +(savedTokens * 3.00 / 1_000_000).toFixed(4),  // ~$3/1M
    gpt:    +(savedTokens * 2.50 / 1_000_000).toFixed(4),  // ~$2.50/1M
    gemini: +(savedTokens * 1.25 / 1_000_000).toFixed(4),  // ~$1.25/1M
  };

  return { mdTokens, estRawTokens, savedTokens, reductionPct, providers };
}

/**
 * Split large Markdown into <= maxTokens chunks along section/paragraph boundaries.
 * Returns array of { index, total, tokens, content }.
 */
export function chunkMarkdown(markdown, maxTokens = 8000) {
  if (!markdown || maxTokens <= 0) return [];
  const totalTokens = estimateTokens(markdown);
  if (totalTokens <= maxTokens) {
    return [{ index: 1, total: 1, tokens: totalTokens, content: markdown }];
  }

  // Split into logical blocks (keep fenced code blocks intact where possible)
  const lines = markdown.split('\n');
  const blocks = [];
  let current = [];
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^`{3,}/.test(trimmed)) {
      inFence = !inFence;
    }
    if (!inFence && current.length > 0 && (/^#{1,3}\s+/.test(line) || trimmed === '')) {
      blocks.push(current.join('\n'));
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) blocks.push(current.join('\n'));

  const chunks = [];
  let buf = [];
  let bufTokens = 0;

  for (const block of blocks) {
    const bTokens = estimateTokens(block);
    if (bufTokens > 0 && bufTokens + bTokens > maxTokens) {
      const content = buf.join('\n').trim();
      chunks.push({ content, tokens: estimateTokens(content) });
      buf = [block];
      bufTokens = bTokens;
    } else {
      buf.push(block);
      bufTokens += bTokens;
    }
  }
  if (buf.length > 0) {
    const content = buf.join('\n').trim();
    chunks.push({ content, tokens: estimateTokens(content) });
  }

  const total = chunks.length;
  return chunks.map((c, idx) => ({
    index: idx + 1,
    total,
    tokens: c.tokens,
    content: `<!-- Chunk ${idx + 1}/${total} (~${c.tokens} tokens) -->\n\n${c.content}`,
  }));
}
