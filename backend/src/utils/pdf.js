
/**
 * TenantOS Premium PDF Engine
 * ---------------------------------------------------------
 * Dependency-free A4 PDF generator.
 *
 * Features:
 * - Accurate standard Helvetica and Helvetica-Bold widths
 * - Safer automatic text wrapping
 * - Long-word splitting
 * - Multiline paragraphs
 * - Left, center and right alignment
 * - Character spacing
 * - Rectangles, rounded rectangles, circles and lines
 * - Existing buildPdf([ops]) API preserved
 *
 * A4: 595 x 842 points
 */

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

const DEFAULT_COLOR = [0, 0, 0];
const DEFAULT_LINE_HEIGHT = 1.45;

const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, value));

const number = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const fmt = (value) =>
  Number(number(value).toFixed(3)).toString();

const normalizeColor = (color, fallback = DEFAULT_COLOR) => {
  const source = Array.isArray(color) ? color : fallback;

  return [
    clamp(number(source[0], 0), 0, 1),
    clamp(number(source[1], 0), 0, 1),
    clamp(number(source[2], 0), 0, 1)
  ];
};

const colorString = (color) =>
  normalizeColor(color).map(fmt).join(' ');

/**
 * Convert common Unicode punctuation into characters
 * supported by standard PDF Helvetica fonts.
 */
const normalizeText = (value) => {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\u20B9/g, 'INR ')
    .replace(/\u00A9/g, '(c)')
    .replace(/\u00AE/g, '(R)')
    .replace(/[^\x20-\x7E\n\t]/g, '?');
};

const escapePdfText = (value) =>
  normalizeText(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\n/g, ' ')
    .replace(/\t/g, ' ');

/**
 * Standard Helvetica AFM character widths.
 *
 * Each entry represents one character from ASCII 32 to 126.
 * Values are in 1/1000 of the font size.
 *
 * Using actual font metrics prevents the text-width
 * underestimation that caused right-side clipping.
 */

const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191,
  333, 333, 389, 584, 278, 333, 278, 278,

  556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 278, 278, 584, 584, 584, 556,

  1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944,
  667, 667, 611, 278, 278, 278, 469, 556,
  222,

  556, 556, 500, 556, 556, 278, 556, 556,
  222, 222, 500, 222, 833, 556, 556, 556,
  556, 333, 500, 278, 556, 500, 722, 500,
  500, 500, 334, 260, 334, 584
];

const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238,
  333, 333, 389, 584, 278, 333, 278, 278,

  556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 333, 333, 584, 584, 584, 611,

  975, 722, 667, 722, 722, 667, 611, 778,
  722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944,
  667, 667, 611, 333, 278, 333, 584, 556,
  333,

  556, 611, 556, 611, 556, 333, 611, 611,
  278, 278, 556, 278, 889, 611, 611, 611,
  611, 389, 556, 333, 611, 556, 778, 556,
  556, 500, 389, 280, 389, 584
];

/**
 * Get the actual standard font width for a character.
 */
const characterWidth = (char, bold = false) => {
  const code = char.charCodeAt(0);

  // All text is normalized to printable ASCII.
  if (code < 32 || code > 126) {
    return 0.556;
  }

  const widths = bold
    ? HELVETICA_BOLD_WIDTHS
    : HELVETICA_WIDTHS;

  return (widths[code - 32] || 556) / 1000;
};

/**
 * Calculate text width using standard Helvetica metrics.
 *
 * Character spacing is included because PDF Tc affects
 * the rendered width of the text.
 */
const measureText = (
  text,
  size,
  bold = false,
  spacing = 0
) => {
  const value = normalizeText(text);

  let width = 0;

  for (const char of value) {
    width += characterWidth(char, bold) * size;
  }

  if (value.length > 1) {
    width += (value.length - 1) * spacing;
  }

  return Math.max(0, width);
};

/**
 * Split an exceptionally long word into safe chunks.
 *
 * This also handles cases where a word is longer than
 * the available line width.
 */
const splitLongWord = (
  word,
  maxWidth,
  size,
  bold,
  spacing
) => {
  const chunks = [];
  let current = '';

  for (const char of word) {
    const candidate = current + char;

    if (
      current &&
      measureText(candidate, size, bold, spacing) > maxWidth
    ) {
      chunks.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.length ? chunks : [''];
};

/**
 * Wrap text according to the available width.
 *
 * Improvements:
 * - Preserves blank paragraphs.
 * - Never silently loses words.
 * - Handles long words correctly.
 * - Uses the same font metrics as drawText.
 */
const wrapText = (
  value,
  maxWidth,
  size,
  bold = false,
  spacing = 0
) => {
  const normalized = normalizeText(value);
  const paragraphs = normalized.split('\n');

  const result = [];

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      result.push('');
      continue;
    }

    const words = paragraph.trim().split(/\s+/);

    let current = '';

    const pushCurrent = () => {
      if (current) {
        result.push(current);
        current = '';
      }
    };

    for (const word of words) {
      const candidate = current
        ? `${current} ${word}`
        : word;

      // The complete word fits on the current line.
      if (
        measureText(candidate, size, bold, spacing) <= maxWidth
      ) {
        current = candidate;
        continue;
      }

      // Start a new line before processing the word.
      pushCurrent();

      // The word itself fits on a fresh line.
      if (
        measureText(word, size, bold, spacing) <= maxWidth
      ) {
        current = word;
        continue;
      }

      // The word is too long, so split it safely.
      const chunks = splitLongWord(
        word,
        maxWidth,
        size,
        bold,
        spacing
      );

      for (let i = 0; i < chunks.length - 1; i++) {
        result.push(chunks[i]);
      }

      current = chunks[chunks.length - 1] || '';
    }

    pushCurrent();
  }

  return result.length ? result : [''];
};

/**
 * Draw text with optional automatic wrapping.
 *
 * x:
 * - Left alignment: left edge
 * - Center alignment: center point
 * - Right alignment: right edge
 *
 * maxWidth:
 * - Enables automatic wrapping.
 *
 * lineHeight:
 * - Controls vertical distance between lines.
 */
const drawText = (parts, op) => {
  const rawText = normalizeText(op.s);

  const x = number(op.x);
  const y = number(op.y);

  const size = clamp(
    number(op.size, 10),
    1,
    200
  );

  const spacing = number(op.charSpacing, 0);

  const bold = Boolean(op.bold);
  const font = bold ? 'F2' : 'F1';

  const color = colorString(op.color);

  const maxWidth = number(op.maxWidth, 0);

  const lines = maxWidth > 0
    ? wrapText(
        rawText,
        maxWidth,
        size,
        bold,
        spacing
      )
    : rawText.split('\n');

  const lineHeight = Math.max(
    1,
    number(
      op.lineHeight,
      size * DEFAULT_LINE_HEIGHT
    )
  );

  lines.forEach((line, index) => {
    const escaped = escapePdfText(line);

    // Use exactly the same width calculation as wrapping.
    const renderedWidth = measureText(
      line,
      size,
      bold,
      spacing
    );

    let drawX = x;

    if (op.align === 'center') {
      drawX = x - renderedWidth / 2;
    } else if (op.align === 'right') {
      drawX = x - renderedWidth;
    }

    const drawY = y - index * lineHeight;

    parts.push(
      `BT ${color} rg ` +
      `/${font} ${fmt(size)} Tf ` +
      `${fmt(spacing)} Tc ` +
      `1 0 0 1 ${fmt(drawX)} ${fmt(drawY)} Tm ` +
      `(${escaped}) Tj ET\n`
    );
  });

  return {
    lines,
    height: lines.length * lineHeight,
    nextY: y - lines.length * lineHeight
  };
};

/**
 * Draw a straight line.
 */
const drawLine = (parts, op) => {
  parts.push(
    `${fmt(number(op.w, 0.5))} w ` +
    `${colorString(op.color)} RG ` +
    `${fmt(op.x1)} ${fmt(op.y1)} m ` +
    `${fmt(op.x2)} ${fmt(op.y2)} l S\n`
  );
};

/**
 * Draw a rectangle with fill and/or border.
 */
const drawRect = (parts, op) => {
  const x = number(op.x);
  const y = number(op.y);

  const w = Math.max(0, number(op.w));
  const h = Math.max(0, number(op.h));

  const hasFill = Array.isArray(op.fill);
  const hasStroke = Array.isArray(op.stroke);

  if (!hasFill && !hasStroke) return;

  if (hasFill) {
    parts.push(`${colorString(op.fill)} rg `);
  }

  if (hasStroke) {
    parts.push(
      `${colorString(op.stroke)} RG ` +
      `${fmt(number(op.lineWidth, 0.5))} w `
    );
  }

  parts.push(
    `${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re `
  );

  if (hasFill && hasStroke) {
    parts.push('B\n');
  } else if (hasFill) {
    parts.push('f\n');
  } else {
    parts.push('S\n');
  }
};

/**
 * Draw a rounded rectangle.
 */
const drawRoundRect = (parts, op) => {
  const x = number(op.x);
  const y = number(op.y);

  const w = Math.max(0, number(op.w));
  const h = Math.max(0, number(op.h));

  const r = clamp(
    number(op.r, 8),
    0,
    Math.min(w / 2, h / 2)
  );

  const k = 0.5522847498 * r;

  const path = [
    `${fmt(x + r)} ${fmt(y)} m`,
    `${fmt(x + w - r)} ${fmt(y)} l`,

    `${fmt(x + w - r + k)} ${fmt(y)} ` +
    `${fmt(x + w)} ${fmt(y + r - k)} ` +
    `${fmt(x + w)} ${fmt(y + r)} c`,

    `${fmt(x + w)} ${fmt(y + h - r)} l`,

    `${fmt(x + w)} ${fmt(y + h - r + k)} ` +
    `${fmt(x + w - r + k)} ${fmt(y + h)} ` +
    `${fmt(x + w - r)} ${fmt(y + h)} c`,

    `${fmt(x + r)} ${fmt(y + h)} l`,

    `${fmt(x + r - k)} ${fmt(y + h)} ` +
    `${fmt(x)} ${fmt(y + h - r + k)} ` +
    `${fmt(x)} ${fmt(y + h - r)} c`,

    `${fmt(x)} ${fmt(y + r)} l`,

    `${fmt(x)} ${fmt(y + r - k)} ` +
    `${fmt(x + r - k)} ${fmt(y)} ` +
    `${fmt(x + r)} ${fmt(y)} c h`
  ];

  const hasFill = Array.isArray(op.fill);
  const hasStroke = Array.isArray(op.stroke);

  if (!hasFill && !hasStroke) return;

  if (hasFill) {
    parts.push(`${colorString(op.fill)} rg `);
  }

  if (hasStroke) {
    parts.push(
      `${colorString(op.stroke)} RG ` +
      `${fmt(number(op.lineWidth, 0.5))} w `
    );
  }

  parts.push(path.join('\n'));

  if (hasFill && hasStroke) {
    parts.push('\nB\n');
  } else if (hasFill) {
    parts.push('\nf\n');
  } else {
    parts.push('\nS\n');
  }
};

/**
 * Draw a circle.
 */
const drawCircle = (parts, op) => {
  const x = number(op.x);
  const y = number(op.y);
  const r = Math.max(0, number(op.r));

  if (!r) return;

  const k = 0.5522847498 * r;

  const path = [
    `${fmt(x + r)} ${fmt(y)} m`,

    `${fmt(x + r)} ${fmt(y + k)} ` +
    `${fmt(x + k)} ${fmt(y + r)} ` +
    `${fmt(x)} ${fmt(y + r)} c`,

    `${fmt(x - k)} ${fmt(y + r)} ` +
    `${fmt(x - r)} ${fmt(y + k)} ` +
    `${fmt(x - r)} ${fmt(y)} c`,

    `${fmt(x - r)} ${fmt(y - k)} ` +
    `${fmt(x - k)} ${fmt(y - r)} ` +
    `${fmt(x)} ${fmt(y - r)} c`,

    `${fmt(x + k)} ${fmt(y - r)} ` +
    `${fmt(x + r)} ${fmt(y - k)} ` +
    `${fmt(x + r)} ${fmt(y)} c h`
  ];

  const hasFill = Array.isArray(op.fill);
  const hasStroke = Array.isArray(op.stroke);

  if (!hasFill && !hasStroke) return;

  if (hasFill) {
    parts.push(`${colorString(op.fill)} rg `);
  }

  if (hasStroke) {
    parts.push(
      `${colorString(op.stroke)} RG ` +
      `${fmt(number(op.lineWidth, 0.5))} w `
    );
  }

  parts.push(path.join('\n'));

  if (hasFill && hasStroke) {
    parts.push('\nB\n');
  } else if (hasFill) {
    parts.push('\nf\n');
  } else {
    parts.push('\nS\n');
  }
};

/**
 * Build one PDF page's drawing instructions.
 */
const buildPageContent = (operations) => {
  const parts = [];

  for (const op of operations || []) {
    if (!op || typeof op !== 'object') continue;

    switch (op.t) {
      case 'text':
        drawText(parts, op);
        break;

      case 'line':
        drawLine(parts, op);
        break;

      case 'rect':
        drawRect(parts, op);
        break;

      case 'roundRect':
        drawRoundRect(parts, op);
        break;

      case 'circle':
        drawCircle(parts, op);
        break;

      default:
        break;
    }
  }

  return parts.join('');
};

/**
 * Generate a PDF Buffer.
 *
 * Existing usage:
 *
 * const pdf = buildPdf([ops]);
 *
 * Multiple pages:
 *
 * const pdf = buildPdf([pageOneOps, pageTwoOps]);
 *
 * Wrapped text:
 *
 * {
 *   t: 'text',
 *   x: 48,
 *   y: 600,
 *   s: 'Your long paragraph...',
 *   size: 10,
 *   maxWidth: 499,
 *   lineHeight: 15
 * }
 */
module.exports = function buildPdf(pages = []) {
  if (!Array.isArray(pages)) {
    throw new TypeError('PDF pages must be an array.');
  }

  const objects = [];

  const addObject = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalog = addObject('');
  const pagesObject = addObject('');

  const regularFont = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  );

  const boldFont = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  );

  const pageKids = [];

  for (const pageOperations of pages) {
    const content = buildPageContent(pageOperations);

    const contentObject = addObject(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\n` +
      `stream\n${content}endstream`
    );

    const pageObject = addObject(
      `<< /Type /Page ` +
      `/Parent ${pagesObject} 0 R ` +
      `/MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << ` +
      `/F1 ${regularFont} 0 R ` +
      `/F2 ${boldFont} 0 R ` +
      `>> >> ` +
      `/Contents ${contentObject} 0 R >>`
    );

    pageKids.push(pageObject);
  }

  objects[catalog - 1] =
    `<< /Type /Catalog /Pages ${pagesObject} 0 R >>`;

  objects[pagesObject - 1] =
    `<< /Type /Pages ` +
    `/Kids [${pageKids.map((id) => `${id} 0 R`).join(' ')}] ` +
    `/Count ${pageKids.length} >>`;

  let output = '%PDF-1.4\n';

  const offsets = [];

  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(output, 'latin1'));

    output +=
      `${index + 1} 0 obj\n` +
      `${body}\n` +
      `endobj\n`;
  });

  const xrefOffset = Buffer.byteLength(output, 'latin1');

  output += `xref\n0 ${objects.length + 1}\n`;
  output += '0000000000 65535 f \n';

  for (const offset of offsets) {
    output +=
      `${String(offset).padStart(10, '0')} 00000 n \n`;
  }

  output +=
    `trailer\n` +
    `<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\n` +
    `startxref\n` +
    `${xrefOffset}\n` +
    `%%EOF`;

  return Buffer.from(output, 'latin1');
};
