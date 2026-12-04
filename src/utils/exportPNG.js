import {renderWorldElements} from './drawingUtils.js';
import {
  DEFAULT_EXPORT_PADDING,
  buildExportFilename,
  computeExportBoundingBox,
  resolveExportBackground,
  resolveExportElements,
  triggerBlobDownload,
  validateCanvasPixelBudget,
} from './exportUtils.js';

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('PNG export is not supported in this browser.'));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to generate PNG image data.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

/**
 * Renders committed board elements (or selected subset) onto an offscreen canvas
 * completely independent of viewport zoom, pan, grid, selection overlays, or previews.
 */
export async function renderElementsToPNGBlob({
  elements = [],
  selectedIds = [],
  scope = 'board',
  scale = 2,
  padding = DEFAULT_EXPORT_PADDING,
  backgroundOption = 'white',
  boardBackground = '#ffffff',
  theme = 'light',
} = {}) {
  if (typeof document === 'undefined') {
    throw new Error('PNG rendering requires a browser canvas context.');
  }

  const {elements: targetElements, skippedUnsupported} = resolveExportElements({
    elements,
    selectedIds,
    scope,
  });

  const resolvedScale = [1, 2, 3].includes(Number(scale)) ? Number(scale) : 1;

  // Use a temporary 2D context for accurate text measurement when computing bounds
  const measureCanvas = document.createElement('canvas');
  let exportCanvas = null;

  try {
    const measureCtx = measureCanvas.getContext('2d');

    const bounds = computeExportBoundingBox(targetElements, padding, measureCtx);
    if (!bounds) {
      throw new Error('Could not calculate bounding box for export.');
    }

    const {pixelWidth, pixelHeight} = validateCanvasPixelBudget(
      bounds.width,
      bounds.height,
      resolvedScale
    );

    exportCanvas = document.createElement('canvas');
    exportCanvas.width = pixelWidth;
    exportCanvas.height = pixelHeight;

    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to acquire 2D rendering context for PNG export.');
    }

    const resolvedBg = resolveExportBackground({
      backgroundOption,
      boardBackground,
      theme,
    });

    if (resolvedBg) {
      ctx.fillStyle = resolvedBg;
      ctx.fillRect(0, 0, pixelWidth, pixelHeight);
    } else {
      ctx.clearRect(0, 0, pixelWidth, pixelHeight);
    }

    ctx.save();
    ctx.scale(resolvedScale, resolvedScale);
    ctx.translate(-bounds.minX, -bounds.minY);
    renderWorldElements(ctx, targetElements);
    ctx.restore();

    const blob = await canvasToPngBlob(exportCanvas);

    return {
      blob,
      width: pixelWidth,
      height: pixelHeight,
      logicalWidth: bounds.width,
      logicalHeight: bounds.height,
      scale: resolvedScale,
      elementCount: targetElements.length,
      skippedUnsupported,
    };
  } finally {
    measureCanvas.width = 0;
    measureCanvas.height = 0;
    if (exportCanvas) {
      exportCanvas.width = 0;
      exportCanvas.height = 0;
    }
  }
}

export async function exportToPNG({
  filename = 'SidBoard-Board',
  elements = [],
  selectedIds = [],
  scope = 'board',
  scale = 2,
  padding = DEFAULT_EXPORT_PADDING,
  backgroundOption = 'white',
  boardBackground = '#ffffff',
  theme = 'light',
} = {}) {
  const finalFilename = buildExportFilename(filename, 'png');
  const result = await renderElementsToPNGBlob({
    elements,
    selectedIds,
    scope,
    scale,
    padding,
    backgroundOption,
    boardBackground,
    theme,
  });

  triggerBlobDownload(result.blob, finalFilename);

  return {
    filename: finalFilename,
    ...result,
  };
}
