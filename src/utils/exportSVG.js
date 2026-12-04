import {DEFAULT_TEXT_SETTINGS} from '../constants/app.js';
import {
  DEFAULT_EXPORT_PADDING,
  buildExportFilename,
  computeExportBoundingBox,
  resolveExportBackground,
  resolveExportElements,
  triggerBlobDownload,
} from './exportUtils.js';
import {getStrokeDashPattern} from './shapeUtils.js';
import {getFontFamilyCss, measureTextBox} from './textUtils.js';

function fmt(value) {
  const num = Number(value) || 0;
  return Number(num.toFixed(2));
}

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildOpacityAttr(opacity) {
  const clamped = Math.max(0, Math.min(1, Number(opacity ?? 1)));
  return clamped < 1 ? ` opacity="${fmt(clamped)}"` : '';
}

function buildDashArrayAttr(strokeStyle, strokeWidth) {
  const pattern = getStrokeDashPattern(strokeStyle, strokeWidth);
  if (!pattern || pattern.length === 0) return '';
  return ` stroke-dasharray="${pattern.map(fmt).join(' ')}"`;
}

function buildPencilSvgPath(points) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
  }
  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)}`;
  }

  const segments = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i];
    const next = points[i + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    segments.push(
      `Q ${fmt(current.x)} ${fmt(current.y)} ${fmt(midX)} ${fmt(midY)}`
    );
  }
  const last = points[points.length - 1];
  segments.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return segments.join(' ');
}

function renderPencilToSvg(stroke) {
  const {
    points = [],
    color = '#1e1e1e',
    width = 2,
    strokeStyle = 'solid',
    opacity = 1,
  } = stroke;
  if (!points.length) return '';

  const opacityAttr = buildOpacityAttr(opacity);

  if (points.length === 1) {
    const p = points[0];
    const r = Math.max(0.5, width / 2);
    return `  <circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(r)}" fill="${escapeXml(color)}"${opacityAttr} />`;
  }

  const pathData = buildPencilSvgPath(points);
  const dashAttr = buildDashArrayAttr(strokeStyle, width);
  return `  <path d="${pathData}" fill="none" stroke="${escapeXml(color)}" stroke-width="${fmt(width)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}${opacityAttr} />`;
}

function renderShapeToSvg(shape) {
  const stroke = shape.stroke || '#1e1e1e';
  const fill =
    shape.fill && shape.fill !== 'transparent' ? shape.fill : 'none';
  const strokeWidth = shape.strokeWidth ?? 2;
  const opacityAttr = buildOpacityAttr(shape.opacity);
  const dashAttr = buildDashArrayAttr(shape.strokeStyle, strokeWidth);
  const strokeAttr =
    strokeWidth > 0
      ? `stroke="${escapeXml(stroke)}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}`
      : 'stroke="none"';

  switch (shape.type) {
    case 'rectangle':
      return `  <rect x="${fmt(shape.x)}" y="${fmt(shape.y)}" width="${fmt(shape.width)}" height="${fmt(shape.height)}" fill="${escapeXml(fill)}" ${strokeAttr}${opacityAttr} />`;

    case 'ellipse': {
      const rx = Math.max(0.5, (Number(shape.width) || 0) / 2);
      const ry = Math.max(0.5, (Number(shape.height) || 0) / 2);
      const cx = (Number(shape.x) || 0) + (Number(shape.width) || 0) / 2;
      const cy = (Number(shape.y) || 0) + (Number(shape.height) || 0) / 2;
      return `  <ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="${escapeXml(fill)}" ${strokeAttr}${opacityAttr} />`;
    }

    case 'diamond': {
      const x = Number(shape.x) || 0;
      const y = Number(shape.y) || 0;
      const w = Number(shape.width) || 0;
      const h = Number(shape.height) || 0;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const points = `${fmt(cx)},${fmt(y)} ${fmt(x + w)},${fmt(cy)} ${fmt(cx)},${fmt(y + h)} ${fmt(x)},${fmt(cy)}`;
      return `  <polygon points="${points}" fill="${escapeXml(fill)}" ${strokeAttr}${opacityAttr} />`;
    }

    case 'line':
      return `  <line x1="${fmt(shape.x1)}" y1="${fmt(shape.y1)}" x2="${fmt(shape.x2)}" y2="${fmt(shape.y2)}" fill="none" ${strokeAttr}${opacityAttr} />`;

    case 'arrow': {
      const x1 = Number(shape.x1) || 0;
      const y1 = Number(shape.y1) || 0;
      const x2 = Number(shape.x2) || 0;
      const y2 = Number(shape.y2) || 0;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const length = Math.hypot(dx, dy);

      const shaft = `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" fill="none" ${strokeAttr} />`;
      let head = '';
      if (length >= 2) {
        const angle = Math.atan2(dy, dx);
        const headLength = Math.min(
          Math.max(10, strokeWidth * 3 + 6),
          Math.max(6, length * 0.45)
        );
        const spreadAngle = Math.PI / 6;
        const wing1X = x2 - headLength * Math.cos(angle - spreadAngle);
        const wing1Y = y2 - headLength * Math.sin(angle - spreadAngle);
        const wing2X = x2 - headLength * Math.cos(angle + spreadAngle);
        const wing2Y = y2 - headLength * Math.sin(angle + spreadAngle);
        head = `\n    <path d="M ${fmt(wing1X)} ${fmt(wing1Y)} L ${fmt(x2)} ${fmt(y2)} L ${fmt(wing2X)} ${fmt(wing2Y)}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round" />`;
      }

      return `  <g${opacityAttr}>\n    ${shaft}${head}\n  </g>`;
    }

    default:
      return '';
  }
}

function renderTextToSvg(element) {
  const textValue = String(element.text ?? '');
  if (textValue.trim().length === 0) return '';

  const x = Number(element.x) || 0;
  const y = Number(element.y) || 0;
  const color = element.color || DEFAULT_TEXT_SETTINGS.color;
  const align = ['left', 'center', 'right'].includes(element.align)
    ? element.align
    : 'left';
  const background = element.background || DEFAULT_TEXT_SETTINGS.background;
  const opacityAttr = buildOpacityAttr(element.opacity);

  const metrics = measureTextBox(null, element);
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

  let anchorX = x;
  let textAnchor = 'start';
  if (align === 'center') {
    anchorX = x + contentWidth / 2;
    textAnchor = 'middle';
  } else if (align === 'right') {
    anchorX = x + contentWidth;
    textAnchor = 'end';
  }

  const fontFamilyCss = getFontFamilyCss(element.fontFamily);
  const fontWeight = element.bold ? 'bold' : 'normal';
  const fontStyle = element.italic ? 'italic' : 'normal';
  const verticalOffset = Math.max(0, (lineHeight - fontSize) / 2);

  const tspans = lines
    .map((line, index) => {
      const lineTop = y + index * lineHeight + verticalOffset;
      const baselineY = lineTop + fontSize * 0.84;
      const content = line.length > 0 ? escapeXml(line) : ' ';
      return `<tspan x="${fmt(anchorX)}" y="${fmt(baselineY)}">${content}</tspan>`;
    })
    .join('');

  const textNode = `<text xml:space="preserve" font-family="${escapeXml(fontFamilyCss)}" font-size="${fmt(fontSize)}" font-weight="${fontWeight}" font-style="${fontStyle}" text-anchor="${textAnchor}" fill="${escapeXml(color)}">${tspans}</text>`;

  if (background && background !== 'transparent') {
    const bgRect = `<rect x="${fmt(boxX)}" y="${fmt(boxY)}" width="${fmt(boxWidth)}" height="${fmt(boxHeight)}" rx="6" ry="6" fill="${escapeXml(background)}" />`;
    return `  <g${opacityAttr}>\n    ${bgRect}\n    ${textNode}\n  </g>`;
  }

  if (opacityAttr) {
    return `  <g${opacityAttr}>\n    ${textNode}\n  </g>`;
  }
  return `  ${textNode}`;
}

function renderElementToSvg(element) {
  if (!element) return '';
  if (element.type === 'pencil') {
    return renderPencilToSvg(element);
  }
  if (element.type === 'text') {
    return renderTextToSvg(element);
  }
  return renderShapeToSvg(element);
}

/**
 * Generates a standalone SVG string from committed board elements (or selected subset),
 * completely independent of viewport zoom, pan, grid, selection overlays, or previews.
 */
export function generateSVGContent({
  elements = [],
  selectedIds = [],
  scope = 'board',
  padding = DEFAULT_EXPORT_PADDING,
  backgroundOption = 'white',
  boardBackground = '#ffffff',
  theme = 'light',
} = {}) {
  const {elements: targetElements, skippedUnsupported} = resolveExportElements({
    elements,
    selectedIds,
    scope,
  });

  const bounds = computeExportBoundingBox(targetElements, padding, null);
  if (!bounds) {
    throw new Error('Could not calculate bounding box for SVG export.');
  }

  const resolvedBg = resolveExportBackground({
    backgroundOption,
    boardBackground,
    theme,
  });

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(bounds.width)}" height="${fmt(bounds.height)}" viewBox="${fmt(bounds.minX)} ${fmt(bounds.minY)} ${fmt(bounds.width)} ${fmt(bounds.height)}">`,
  ];

  if (resolvedBg) {
    lines.push(
      `  <rect x="${fmt(bounds.minX)}" y="${fmt(bounds.minY)}" width="${fmt(bounds.width)}" height="${fmt(bounds.height)}" fill="${escapeXml(resolvedBg)}" />`
    );
  }

  for (let i = 0; i < targetElements.length; i += 1) {
    const svgFragment = renderElementToSvg(targetElements[i]);
    if (svgFragment) {
      lines.push(svgFragment);
    }
  }

  lines.push('</svg>');

  return {
    svgString: lines.join('\n'),
    width: bounds.width,
    height: bounds.height,
    elementCount: targetElements.length,
    skippedUnsupported,
  };
}

export function exportToSVG({
  filename = 'SidBoard-Board',
  elements = [],
  selectedIds = [],
  scope = 'board',
  padding = DEFAULT_EXPORT_PADDING,
  backgroundOption = 'white',
  boardBackground = '#ffffff',
  theme = 'light',
} = {}) {
  const finalFilename = buildExportFilename(filename, 'svg');
  const result = generateSVGContent({
    elements,
    selectedIds,
    scope,
    padding,
    backgroundOption,
    boardBackground,
    theme,
  });

  const blob = new Blob([result.svgString], {
    type: 'image/svg+xml;charset=utf-8',
  });
  triggerBlobDownload(blob, finalFilename);

  return {
    filename: finalFilename,
    blob,
    ...result,
  };
}
