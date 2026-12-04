import {drawShape, getStrokeDashPattern, isShapeTool} from './shapeUtils.js';
import {drawText, getTextElementBounds} from './textUtils.js';

/**
 * Generates a unique identifier for a drawing element.
 */
export function generateStrokeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `stroke_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Checks whether a new pointer point is far enough from the previous point
 * to avoid redundant zero-distance points while keeping curves smooth.
 */
export function shouldAddPoint(points, nextPoint, minDistance = 1.5) {
  if (!points || points.length === 0) return true;
  const last = points[points.length - 1];
  const dx = nextPoint.x - last.x;
  const dy = nextPoint.y - last.y;
  return dx * dx + dy * dy >= minDistance * minDistance;
}

/**
 * Renders a single smooth freehand pencil stroke onto a 2D canvas context
 * using quadratic Bezier midpoint interpolation.
 */
export function drawPencilStroke(ctx, stroke) {
  if (!ctx || !stroke || !stroke.points || stroke.points.length === 0) {
    return;
  }

  const {
    points,
    color = '#1e1e1e',
    width = 2,
    strokeStyle = 'solid',
    opacity = 1,
  } = stroke;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(getStrokeDashPattern(strokeStyle, width));

  ctx.beginPath();

  if (points.length === 1) {
    const point = points[0];
    ctx.arc(point.x, point.y, Math.max(0.5, width / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (points.length === 2) {
    ctx.moveTo(points[0].x, points[0].y);
    ctx.lineTo(points[1].x, points[1].y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i];
    const next = points[i + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    ctx.quadraticCurveTo(current.x, current.y, midX, midY);
  }

  const lastPoint = points[points.length - 1];
  ctx.lineTo(lastPoint.x, lastPoint.y);
  ctx.stroke();
  ctx.restore();
}

export function renderElement(ctx, element) {
  if (!ctx || !element) return;
  if (element.type === 'pencil') {
    drawPencilStroke(ctx, element);
  } else if (element.type === 'text') {
    drawText(ctx, element);
  } else if (isShapeTool(element.type)) {
    drawShape(ctx, element);
  }
}

function isElementVisibleInViewport(element, viewportBounds, ctx) {
  if (!element || !viewportBounds) return true;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let margin = 8;

  if (element.type === 'pencil') {
    const points = element.points || [];
    if (points.length === 0) return false;
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    margin = Math.max(8, (Number(element.width) || 2) / 2 + 4);
  } else if (element.type === 'line' || element.type === 'arrow') {
    minX = Math.min(element.x1, element.x2);
    minY = Math.min(element.y1, element.y2);
    maxX = Math.max(element.x1, element.x2);
    maxY = Math.max(element.y1, element.y2);
    const sw = Number(element.strokeWidth) || 2;
    margin =
      element.type === 'arrow'
        ? Math.max(24, sw * 4 + 12)
        : Math.max(8, sw / 2 + 4);
  } else if (
    element.type === 'rectangle' ||
    element.type === 'ellipse' ||
    element.type === 'diamond'
  ) {
    const x = Number(element.x) || 0;
    const y = Number(element.y) || 0;
    const w = Math.max(0, Number(element.width) || 0);
    const h = Math.max(0, Number(element.height) || 0);
    minX = x;
    minY = y;
    maxX = x + w;
    maxY = y + h;
    margin = Math.max(8, (Number(element.strokeWidth) || 2) / 2 + 4);
  } else if (element.type === 'text') {
    const bounds = getTextElementBounds(element, ctx);
    minX = bounds.minX;
    minY = bounds.minY;
    maxX = bounds.maxX;
    maxY = bounds.maxY;
    margin = 8;
  } else {
    return true;
  }

  return !(
    maxX + margin < viewportBounds.minX ||
    minX - margin > viewportBounds.maxX ||
    maxY + margin < viewportBounds.minY ||
    minY - margin > viewportBounds.maxY
  );
}

/**
 * Renders all committed world-space elements plus an optional active preview element
 * onto the current (already transformed) 2D context.
 */
export function renderWorldElements(
  ctx,
  elements = [],
  activeElement = null,
  hiddenElementId = null,
  viewportBounds = null
) {
  if (!ctx) return;

  for (let i = 0; i < elements.length; i += 1) {
    const element = elements[i];
    if (hiddenElementId && element?.id === hiddenElementId) {
      continue;
    }
    if (viewportBounds && !isElementVisibleInViewport(element, viewportBounds, ctx)) {
      continue;
    }
    renderElement(ctx, element);
  }

  if (activeElement) {
    renderElement(ctx, activeElement);
  }
}

/**
 * Clears the canvas and redraws all committed elements plus any active preview element.
 */
export function renderScene(
  ctx,
  width,
  height,
  elements = [],
  activeElement = null,
  hiddenElementId = null
) {
  if (!ctx || width <= 0 || height <= 0) return;

  ctx.clearRect(0, 0, width, height);
  renderWorldElements(ctx, elements, activeElement, hiddenElementId);
}
