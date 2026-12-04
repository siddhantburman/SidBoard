import {getElementBounds} from './selectionUtils.js';

export const SUPPORTED_EXPORT_TYPES = new Set([
  'pencil',
  'rectangle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
  'text',
]);

export const DEFAULT_EXPORT_PADDING = 24;
export const MAX_PNG_DIMENSION = 16000;
export const MAX_PNG_PIXELS = 120_000_000; // ~120MP safety guard for browser canvases

export function sanitizeExportBaseName(rawName, fallback = 'SidBoard-Board') {
  const input = typeof rawName === 'string' ? rawName.trim() : '';
  if (!input) return '';

  // Strip known export extensions if user typed them
  const withoutExt = input.replace(/\.(png|svg)$/i, '');

  const sanitized = withoutExt
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  if (!sanitized) return '';
  return sanitized.slice(0, 100) || fallback;
}

export function validateExportFilename(rawName) {
  const trimmed = typeof rawName === 'string' ? rawName.trim() : '';
  if (!trimmed) {
    return {
      valid: false,
      baseName: '',
      error: 'Please enter a valid filename.',
    };
  }
  const baseName = sanitizeExportBaseName(trimmed, '');
  if (!baseName) {
    return {
      valid: false,
      baseName: '',
      error:
        'Filename cannot contain only special characters (/ \\ ? % * : | " < >).',
    };
  }
  return {
    valid: true,
    baseName,
    error: null,
  };
}

export function buildExportFilename(rawName, extension = 'png') {
  const ext = String(extension || 'png')
    .replace(/^\./, '')
    .toLowerCase();
  const validation = validateExportFilename(rawName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  return `${validation.baseName}.${ext}`;
}

export function resolveExportElements({
  elements = [],
  selectedIds = [],
  scope = 'board',
} = {}) {
  const allElements = Array.isArray(elements) ? elements : [];
  let scoped = allElements;

  if (scope === 'selected') {
    const selectedSet = new Set(Array.isArray(selectedIds) ? selectedIds : []);
    if (selectedSet.size === 0) {
      throw new Error('No objects are currently selected to export.');
    }
    scoped = allElements.filter((el) => el && selectedSet.has(el.id));
    if (scoped.length === 0) {
      throw new Error('No selected objects were found on the board.');
    }
  } else if (allElements.length === 0) {
    throw new Error(
      'This board is empty. Add drawings, shapes, or text before exporting.'
    );
  }

  const supported = [];
  const unsupportedTypes = new Set();

  for (let i = 0; i < scoped.length; i += 1) {
    const el = scoped[i];
    if (!el || typeof el !== 'object') continue;
    if (!SUPPORTED_EXPORT_TYPES.has(el.type)) {
      unsupportedTypes.add(String(el.type || 'unknown'));
      continue;
    }
    if (el.type === 'text' && String(el.text ?? '').trim().length === 0) {
      continue;
    }
    if (
      el.type === 'pencil' &&
      (!Array.isArray(el.points) || el.points.length === 0)
    ) {
      continue;
    }
    supported.push(el);
  }

  if (supported.length === 0) {
    if (unsupportedTypes.size > 0) {
      throw new Error(
        `Unable to export unsupported element type(s): ${Array.from(unsupportedTypes).join(', ')}.`
      );
    }
    throw new Error('Nothing visible to export.');
  }

  return {
    elements: supported,
    skippedUnsupported: Array.from(unsupportedTypes),
  };
}

function getElementStrokeMargin(element) {
  if (!element) return 2;
  if (element.type === 'pencil') {
    return Math.max(2, (Number(element.width) || 2) / 2 + 2);
  }
  if (element.type === 'arrow') {
    const sw = Number(element.strokeWidth) || 2;
    const length = Math.hypot(
      (element.x2 || 0) - (element.x1 || 0),
      (element.y2 || 0) - (element.y1 || 0)
    );
    const headLength = Math.min(
      Math.max(10, sw * 3 + 6),
      Math.max(6, length * 0.45)
    );
    return Math.max(sw / 2 + 2, headLength * 0.6 + sw / 2);
  }
  if (
    element.type === 'rectangle' ||
    element.type === 'ellipse' ||
    element.type === 'diamond' ||
    element.type === 'line'
  ) {
    return Math.max(2, (Number(element.strokeWidth) || 2) / 2 + 2);
  }
  return 2;
}

export function computeExportBoundingBox(
  elements = [],
  padding = DEFAULT_EXPORT_PADDING,
  ctx = null
) {
  if (!Array.isArray(elements) || elements.length === 0) {
    return null;
  }

  const safePadding = Math.max(0, Math.min(200, Number(padding) || 0));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    const bounds = getElementBounds(el, ctx);
    if (!bounds) continue;

    const margin = getElementStrokeMargin(el);
    if (bounds.minX - margin < minX) minX = bounds.minX - margin;
    if (bounds.minY - margin < minY) minY = bounds.minY - margin;
    if (bounds.maxX + margin > maxX) maxX = bounds.maxX + margin;
    if (bounds.maxY + margin > maxY) maxY = bounds.maxY + margin;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  const paddedMinX = Math.floor(minX - safePadding);
  const paddedMinY = Math.floor(minY - safePadding);
  const paddedMaxX = Math.ceil(maxX + safePadding);
  const paddedMaxY = Math.ceil(maxY + safePadding);

  return {
    minX: paddedMinX,
    minY: paddedMinY,
    maxX: paddedMaxX,
    maxY: paddedMaxY,
    width: Math.max(1, paddedMaxX - paddedMinX),
    height: Math.max(1, paddedMaxY - paddedMinY),
  };
}

export function resolveExportBackground({
  backgroundOption = 'white',
  boardBackground = '#ffffff',
  theme = 'light',
} = {}) {
  if (backgroundOption === 'transparent') {
    return null;
  }
  if (backgroundOption === 'board') {
    return theme === 'dark' ? '#0f172a' : boardBackground || '#ffffff';
  }
  return '#ffffff';
}

export function validateCanvasPixelBudget(width, height, scale = 1) {
  const numericScale = Math.max(1, Number(scale) || 1);
  const pixelWidth = Math.round(width * numericScale);
  const pixelHeight = Math.round(height * numericScale);

  if (
    pixelWidth <= 0 ||
    pixelHeight <= 0 ||
    !Number.isFinite(pixelWidth) ||
    !Number.isFinite(pixelHeight)
  ) {
    throw new Error('Export dimensions are invalid.');
  }

  if (pixelWidth > MAX_PNG_DIMENSION || pixelHeight > MAX_PNG_DIMENSION) {
    throw new Error(
      `Export size (${pixelWidth}×${pixelHeight}px) exceeds the maximum ${MAX_PNG_DIMENSION}px canvas limit. Try lowering the resolution scale or exporting selected objects.`
    );
  }

  if (pixelWidth * pixelHeight > MAX_PNG_PIXELS) {
    throw new Error(
      `Export area (${pixelWidth}×${pixelHeight}px) is too large for browser memory. Try a lower scale (1x) or export selected objects.`
    );
  }

  return {pixelWidth, pixelHeight, scale: numericScale};
}

export function triggerBlobDownload(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('File downloads are only supported in a browser.');
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}
