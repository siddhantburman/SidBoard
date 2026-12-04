import {getElementBounds} from './selectionUtils.js';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 5.0;
export const DEFAULT_ZOOM = 1.0;

export const ZOOM_PRESETS = [25, 50, 75, 100, 125, 150, 200];

const ZOOM_STEPS_PERCENT = [
  10, 15, 20, 25, 35, 50, 65, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300,
  400, 500,
];

export const DEFAULT_VIEWPORT = {
  zoom: DEFAULT_ZOOM,
  offsetX: 0,
  offsetY: 0,
};

export function clampZoom(zoom) {
  const numeric = Number(zoom);
  if (Number.isNaN(numeric) || !Number.isFinite(numeric)) {
    return DEFAULT_ZOOM;
  }
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, numeric));
}

export function getCanvasTransform(viewport = DEFAULT_VIEWPORT) {
  const zoom = clampZoom(viewport?.zoom ?? DEFAULT_ZOOM);
  const offsetX = Number(viewport?.offsetX) || 0;
  const offsetY = Number(viewport?.offsetY) || 0;
  return {
    zoom,
    scale: zoom,
    offsetX,
    offsetY,
    translateX: offsetX,
    translateY: offsetY,
  };
}

export function screenToWorld(screenPoint, viewport = DEFAULT_VIEWPORT) {
  if (!screenPoint) return null;
  const {zoom, offsetX, offsetY} = getCanvasTransform(viewport);
  return {
    x: (screenPoint.x - offsetX) / zoom,
    y: (screenPoint.y - offsetY) / zoom,
  };
}

export function worldToScreen(worldPoint, viewport = DEFAULT_VIEWPORT) {
  if (!worldPoint) return null;
  const {zoom, offsetX, offsetY} = getCanvasTransform(viewport);
  return {
    x: worldPoint.x * zoom + offsetX,
    y: worldPoint.y * zoom + offsetY,
  };
}

/**
 * Adjusts zoom to nextZoom while keeping the world point under screenPoint anchored
 * at the same screen coordinates.
 */
export function zoomAtPoint(
  viewport = DEFAULT_VIEWPORT,
  nextZoom,
  screenPoint = {x: 0, y: 0}
) {
  const current = getCanvasTransform(viewport);
  const resolvedZoom = clampZoom(nextZoom);

  if (resolvedZoom === current.zoom) {
    return {
      zoom: current.zoom,
      offsetX: current.offsetX,
      offsetY: current.offsetY,
    };
  }

  const anchor = screenPoint || {x: 0, y: 0};
  const worldX = (anchor.x - current.offsetX) / current.zoom;
  const worldY = (anchor.y - current.offsetY) / current.zoom;

  return {
    zoom: resolvedZoom,
    offsetX: anchor.x - worldX * resolvedZoom,
    offsetY: anchor.y - worldY * resolvedZoom,
  };
}

export function panViewport(viewport = DEFAULT_VIEWPORT, dx = 0, dy = 0) {
  const current = getCanvasTransform(viewport);
  return {
    zoom: current.zoom,
    offsetX: current.offsetX + dx,
    offsetY: current.offsetY + dy,
  };
}

export function getNextSteppedZoom(currentZoom, direction = 1) {
  const currentPercent = clampZoom(currentZoom) * 100;

  if (direction > 0) {
    for (let i = 0; i < ZOOM_STEPS_PERCENT.length; i += 1) {
      if (ZOOM_STEPS_PERCENT[i] > currentPercent + 0.5) {
        return ZOOM_STEPS_PERCENT[i] / 100;
      }
    }
    return MAX_ZOOM;
  }

  for (let i = ZOOM_STEPS_PERCENT.length - 1; i >= 0; i -= 1) {
    if (ZOOM_STEPS_PERCENT[i] < currentPercent - 0.5) {
      return ZOOM_STEPS_PERCENT[i] / 100;
    }
  }
  return MIN_ZOOM;
}

/**
 * Computes a centered viewport that fits all existing drawing elements inside the visible canvas.
 */
export function computeFitToScreenViewport(
  elements = [],
  canvasWidth = 0,
  canvasHeight = 0,
  padding = 56,
  ctx = null
) {
  if (
    !elements ||
    elements.length === 0 ||
    canvasWidth <= 0 ||
    canvasHeight <= 0
  ) {
    return {...DEFAULT_VIEWPORT};
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (let i = 0; i < elements.length; i += 1) {
    const b = getElementBounds(elements[i], ctx);
    if (!b) continue;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
    count += 1;
  }

  if (count === 0) {
    return {...DEFAULT_VIEWPORT};
  }

  const contentWidth = Math.max(1, maxX - minX);
  const contentHeight = Math.max(1, maxY - minY);
  const availWidth = Math.max(40, canvasWidth - padding * 2);
  const availHeight = Math.max(40, canvasHeight - padding * 2);

  const rawScale = Math.min(availWidth / contentWidth, availHeight / contentHeight);
  const zoom = clampZoom(Math.min(rawScale, 2.0));

  const centerWorldX = minX + contentWidth / 2;
  const centerWorldY = minY + contentHeight / 2;

  return {
    zoom,
    offsetX: canvasWidth / 2 - centerWorldX * zoom,
    offsetY: canvasHeight / 2 - centerWorldY * zoom,
  };
}

/**
 * Calculates an adaptive world-unit grid spacing so the grid stays aligned with world (0,0)
 * without becoming overly dense at low zoom or overly sparse at high zoom.
 */
export function getAdaptiveGridStep(zoom = 1, variant = 'dots') {
  const baseStep = variant === 'lines' ? 24 : 20;
  let step = baseStep;
  const safeZoom = clampZoom(zoom);

  while (step * safeZoom < 14) {
    step *= 2;
  }
  while (step * safeZoom > 56) {
    step /= 2;
  }

  return step;
}

/**
 * Renders the adaptive world-aligned dot or line grid directly onto the canvas context.
 */
export function drawAdaptiveGrid(
  ctx,
  width,
  height,
  viewport = DEFAULT_VIEWPORT,
  {showGrid = true, gridVariant = 'dots', isDark = false} = {}
) {
  if (!ctx || !showGrid || width <= 0 || height <= 0) return;

  const {zoom, offsetX, offsetY} = getCanvasTransform(viewport);
  const stepWorld = getAdaptiveGridStep(zoom, gridVariant);

  const startWorldX = Math.floor(-offsetX / zoom / stepWorld) * stepWorld;
  const endWorldX = Math.ceil((width - offsetX) / zoom / stepWorld) * stepWorld;
  const startWorldY = Math.floor(-offsetY / zoom / stepWorld) * stepWorld;
  const endWorldY =
    Math.ceil((height - offsetY) / zoom / stepWorld) * stepWorld;

  ctx.save();

  if (gridVariant === 'lines') {
    ctx.strokeStyle = isDark
      ? 'rgba(148, 163, 184, 0.11)'
      : 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let wx = startWorldX; wx <= endWorldX; wx += stepWorld) {
      const sx = Math.round(wx * zoom + offsetX) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }

    for (let wy = startWorldY; wy <= endWorldY; wy += stepWorld) {
      const sy = Math.round(wy * zoom + offsetY) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }

    ctx.stroke();
  } else {
    ctx.fillStyle = isDark
      ? 'rgba(148, 163, 184, 0.24)'
      : 'rgba(148, 163, 184, 0.48)';
    const dotRadius = zoom >= 1.5 ? 1.25 : 1;

    ctx.beginPath();
    for (let wx = startWorldX; wx <= endWorldX; wx += stepWorld) {
      const sx = wx * zoom + offsetX;
      for (let wy = startWorldY; wy <= endWorldY; wy += stepWorld) {
        const sy = wy * zoom + offsetY;
        ctx.moveTo(sx + dotRadius, sy);
        ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  ctx.restore();
}
