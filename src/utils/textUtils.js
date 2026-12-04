import {DEFAULT_TEXT_SETTINGS, TEXT_FONT_FAMILIES} from '../constants/app.js';
import {generateStrokeId} from './drawingUtils.js';

export const TEXT_PADDING_X = 8;
export const TEXT_PADDING_Y = 6;

export function getFontFamilyCss(fontFamily = DEFAULT_TEXT_SETTINGS.fontFamily) {
  const matched = TEXT_FONT_FAMILIES.find(
    (item) => item.id.toLowerCase() === String(fontFamily).toLowerCase()
  );
  return matched ? matched.css : TEXT_FONT_FAMILIES[0].css;
}

export function buildCanvasFont({
  fontSize = DEFAULT_TEXT_SETTINGS.fontSize,
  fontFamily = DEFAULT_TEXT_SETTINGS.fontFamily,
  bold = DEFAULT_TEXT_SETTINGS.bold,
  italic = DEFAULT_TEXT_SETTINGS.italic,
} = {}) {
  const size = Math.max(8, Number(fontSize) || DEFAULT_TEXT_SETTINGS.fontSize);
  const weight = bold ? 'bold ' : '';
  const style = italic ? 'italic ' : '';
  return `${style}${weight}${size}px ${getFontFamilyCss(fontFamily)}`;
}

let cachedMeasureCtx = null;

function getMeasurementContext(ctx) {
  if (ctx && typeof ctx.measureText === 'function') {
    return ctx;
  }
  if (!cachedMeasureCtx && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    cachedMeasureCtx = canvas.getContext('2d');
  }
  return cachedMeasureCtx;
}

export function measureTextBox(ctx, element = {}) {
  const rawText = element.text ?? '';
  const lines = String(rawText).split(/\r?\n/);
  const fontSize = Math.max(
    8,
    Number(element.fontSize) || DEFAULT_TEXT_SETTINGS.fontSize
  );
  const lineSpacing = Math.max(
    1,
    Number(element.lineSpacing) || DEFAULT_TEXT_SETTINGS.lineSpacing
  );
  const lineHeight = fontSize * lineSpacing;

  let maxLineWidth = 0;
  const measureCtx = getMeasurementContext(ctx);

  if (measureCtx && typeof measureCtx.measureText === 'function') {
    measureCtx.save();
    measureCtx.font = buildCanvasFont({
      fontSize,
      fontFamily: element.fontFamily,
      bold: element.bold,
      italic: element.italic,
    });
    for (let i = 0; i < lines.length; i += 1) {
      const measured = measureCtx.measureText(lines[i] || ' ');
      const width =
        lines[i].length === 0 ? fontSize * 0.5 : measured.width || 0;
      if (width > maxLineWidth) {
        maxLineWidth = width;
      }
    }
    measureCtx.restore();
  } else {
    for (let i = 0; i < lines.length; i += 1) {
      const approxWidth = Math.max(fontSize * 0.5, lines[i].length * fontSize * 0.58);
      if (approxWidth > maxLineWidth) {
        maxLineWidth = approxWidth;
      }
    }
  }

  const contentWidth = Math.max(24, maxLineWidth);
  const contentHeight = Math.max(lineHeight, lines.length * lineHeight);
  const x = Number(element.x) || 0;
  const y = Number(element.y) || 0;

  return {
    lines,
    fontSize,
    lineSpacing,
    lineHeight,
    contentWidth,
    contentHeight,
    boxX: x - TEXT_PADDING_X,
    boxY: y - TEXT_PADDING_Y,
    boxWidth: contentWidth + TEXT_PADDING_X * 2,
    boxHeight: contentHeight + TEXT_PADDING_Y * 2,
  };
}

export function createTextElement(
  {
    id,
    x = 0,
    y = 0,
    text = '',
    fontSize = DEFAULT_TEXT_SETTINGS.fontSize,
    fontFamily = DEFAULT_TEXT_SETTINGS.fontFamily,
    color = DEFAULT_TEXT_SETTINGS.color,
    bold = DEFAULT_TEXT_SETTINGS.bold,
    italic = DEFAULT_TEXT_SETTINGS.italic,
    align = DEFAULT_TEXT_SETTINGS.align,
    lineSpacing = DEFAULT_TEXT_SETTINGS.lineSpacing,
    background = DEFAULT_TEXT_SETTINGS.background,
    opacity = 1,
    locked = false,
    groupId = null,
  } = {},
  ctx = null
) {
  const normalized = {
    id: id || generateStrokeId(),
    type: 'text',
    x: Math.round(x),
    y: Math.round(y),
    text: String(text ?? ''),
    fontSize: Math.max(8, Number(fontSize) || DEFAULT_TEXT_SETTINGS.fontSize),
    fontFamily: fontFamily || DEFAULT_TEXT_SETTINGS.fontFamily,
    color: color || DEFAULT_TEXT_SETTINGS.color,
    bold: Boolean(bold),
    italic: Boolean(italic),
    align: ['left', 'center', 'right'].includes(align) ? align : 'left',
    lineSpacing: Math.max(
      1,
      Number(lineSpacing) || DEFAULT_TEXT_SETTINGS.lineSpacing
    ),
    background: background || 'transparent',
    opacity: Math.max(0, Math.min(1, Number(opacity) ?? 1)),
    locked: Boolean(locked),
    groupId: groupId ?? null,
  };

  const metrics = measureTextBox(ctx, normalized);
  return {
    ...normalized,
    width: Math.ceil(metrics.contentWidth),
    height: Math.ceil(metrics.contentHeight),
  };
}

function traceRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawText(ctx, element) {
  if (!ctx || !element || element.type !== 'text') return;

  const textValue = String(element.text ?? '');
  if (textValue.trim().length === 0) return;

  const {
    x = 0,
    y = 0,
    color = DEFAULT_TEXT_SETTINGS.color,
    align = DEFAULT_TEXT_SETTINGS.align,
    background = DEFAULT_TEXT_SETTINGS.background,
    opacity = 1,
  } = element;

  const metrics = measureTextBox(ctx, element);
  const {
    lines,
    fontSize,
    lineHeight,
    contentWidth,
    boxX,
    boxY,
    boxWidth,
    boxHeight,
  } = metrics;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity ?? 1));

  if (background && background !== 'transparent') {
    ctx.fillStyle = background;
    traceRoundedRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
    ctx.fill();
  }

  ctx.font = buildCanvasFont(element);
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = ['left', 'center', 'right'].includes(align) ? align : 'left';

  let anchorX = x;
  if (ctx.textAlign === 'center') {
    anchorX = x + contentWidth / 2;
  } else if (ctx.textAlign === 'right') {
    anchorX = x + contentWidth;
  }

  const verticalOffset = Math.max(0, (lineHeight - fontSize) / 2);

  for (let i = 0; i < lines.length; i += 1) {
    const lineY = y + i * lineHeight + verticalOffset;
    ctx.fillText(lines[i], anchorX, lineY);
  }

  ctx.restore();
}

export function getTextElementBounds(element, ctx = null) {
  const metrics = measureTextBox(ctx, element);
  return {
    minX: metrics.boxX,
    minY: metrics.boxY,
    maxX: metrics.boxX + metrics.boxWidth,
    maxY: metrics.boxY + metrics.boxHeight,
    width: metrics.boxWidth,
    height: metrics.boxHeight,
  };
}

export function findTextElementAtPoint(
  elements = [],
  point,
  ctx = null,
  tolerance = 6
) {
  if (!point || !elements || elements.length === 0) return null;

  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const el = elements[i];
    if (!el || el.type !== 'text') continue;

    const bounds = getTextElementBounds(el, ctx);
    if (
      point.x >= bounds.minX - tolerance &&
      point.x <= bounds.maxX + tolerance &&
      point.y >= bounds.minY - tolerance &&
      point.y <= bounds.maxY + tolerance
    ) {
      return el;
    }
  }

  return null;
}
