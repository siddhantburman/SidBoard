import {generateStrokeId} from './drawingUtils.js';

export const SHAPE_TOOL_IDS = ['rectangle', 'ellipse', 'diamond', 'line', 'arrow'];

export function isShapeTool(toolId) {
  return SHAPE_TOOL_IDS.includes(toolId);
}

export function getStrokeDashPattern(strokeStyle, strokeWidth) {
  const width = Math.max(1, strokeWidth || 2);
  if (strokeStyle === 'dashed') {
    return [width * 3.5, width * 2.2];
  }
  if (strokeStyle === 'dotted') {
    return [Math.max(1, width * 0.4), width * 2];
  }
  return [];
}

function applyShapeStyles(ctx, shape) {
  const strokeWidth = shape.strokeWidth ?? 2;
  ctx.globalAlpha = Math.max(0, Math.min(1, shape.opacity ?? 1));
  ctx.strokeStyle = shape.stroke || '#1e1e1e';
  ctx.fillStyle =
    shape.fill && shape.fill !== 'transparent' ? shape.fill : 'transparent';
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(getStrokeDashPattern(shape.strokeStyle, strokeWidth));
}

function snapEndpointTo45Degrees(start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return end;

  const angle = Math.atan2(dy, dx);
  const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);

  return {
    x: start.x + Math.cos(snappedAngle) * length,
    y: start.y + Math.sin(snappedAngle) * length,
  };
}

/**
 * Builds a normalized shape object from start/end drag points and active styles.
 */
export function createShapeElement({
  id,
  type,
  startPoint,
  endPoint,
  shiftKey = false,
  stroke = '#1e1e1e',
  fill = 'transparent',
  strokeWidth = 2,
  strokeStyle = 'solid',
  opacity = 1,
  locked = false,
  groupId = null,
}) {
  const shapeId = id || generateStrokeId();

  if (type === 'line' || type === 'arrow') {
    const resolvedEnd = shiftKey
      ? snapEndpointTo45Degrees(startPoint, endPoint)
      : endPoint;

    return {
      id: shapeId,
      type,
      x1: startPoint.x,
      y1: startPoint.y,
      x2: resolvedEnd.x,
      y2: resolvedEnd.y,
      stroke,
      fill: 'transparent',
      strokeWidth,
      strokeStyle,
      opacity,
      locked: Boolean(locked),
      groupId: groupId ?? null,
    };
  }

  let dx = endPoint.x - startPoint.x;
  let dy = endPoint.y - startPoint.y;

  if (shiftKey) {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx >= 0 ? 1 : -1) * size;
    dy = (dy >= 0 ? 1 : -1) * size;
  }

  const resolvedEndX = startPoint.x + dx;
  const resolvedEndY = startPoint.y + dy;

  return {
    id: shapeId,
    type,
    x: Math.min(startPoint.x, resolvedEndX),
    y: Math.min(startPoint.y, resolvedEndY),
    width: Math.abs(dx),
    height: Math.abs(dy),
    stroke,
    fill,
    strokeWidth,
    strokeStyle,
    opacity,
    locked: Boolean(locked),
    groupId: groupId ?? null,
  };
}

export function isShapeSignificant(shape, minSize = 2) {
  if (!shape) return false;
  if (shape.type === 'line' || shape.type === 'arrow') {
    return Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) >= minSize;
  }
  return shape.width >= minSize || shape.height >= minSize;
}

export function drawRectangle(ctx, shape) {
  if (!ctx || !shape) return;
  const {x, y, width, height, fill, strokeWidth = 2} = shape;

  ctx.save();
  applyShapeStyles(ctx, shape);
  ctx.beginPath();
  ctx.rect(x, y, width, height);

  if (fill && fill !== 'transparent') {
    ctx.fill();
  }
  if (strokeWidth > 0) {
    ctx.stroke();
  }
  ctx.restore();
}

export function drawEllipse(ctx, shape) {
  if (!ctx || !shape) return;
  const {x, y, width, height, fill, strokeWidth = 2} = shape;
  const rx = Math.max(0.5, width / 2);
  const ry = Math.max(0.5, height / 2);
  const cx = x + width / 2;
  const cy = y + height / 2;

  ctx.save();
  applyShapeStyles(ctx, shape);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);

  if (fill && fill !== 'transparent') {
    ctx.fill();
  }
  if (strokeWidth > 0) {
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDiamond(ctx, shape) {
  if (!ctx || !shape) return;
  const {x, y, width, height, fill, strokeWidth = 2} = shape;
  const cx = x + width / 2;
  const cy = y + height / 2;

  ctx.save();
  applyShapeStyles(ctx, shape);
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(x + width, cy);
  ctx.lineTo(cx, y + height);
  ctx.lineTo(x, cy);
  ctx.closePath();

  if (fill && fill !== 'transparent') {
    ctx.fill();
  }
  if (strokeWidth > 0) {
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLine(ctx, shape) {
  if (!ctx || !shape) return;
  const {x1, y1, x2, y2} = shape;

  ctx.save();
  applyShapeStyles(ctx, shape);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function drawArrow(ctx, shape) {
  if (!ctx || !shape) return;
  const {x1, y1, x2, y2, strokeWidth = 2} = shape;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);

  ctx.save();
  applyShapeStyles(ctx, shape);

  // Draw shaft
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Draw arrowhead with solid lines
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

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(wing1X, wing1Y);
    ctx.lineTo(x2, y2);
    ctx.lineTo(wing2X, wing2Y);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawShape(ctx, shape) {
  if (!ctx || !shape) return;
  switch (shape.type) {
    case 'rectangle':
      drawRectangle(ctx, shape);
      break;
    case 'ellipse':
      drawEllipse(ctx, shape);
      break;
    case 'diamond':
      drawDiamond(ctx, shape);
      break;
    case 'line':
      drawLine(ctx, shape);
      break;
    case 'arrow':
      drawArrow(ctx, shape);
      break;
    default:
      break;
  }
}
