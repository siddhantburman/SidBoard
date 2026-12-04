import {generateStrokeId} from './drawingUtils.js';
import {createTextElement, getTextElementBounds} from './textUtils.js';

export const SELECTION_ACCENT = '#4f46e5';
export const SELECTION_FILL = 'rgba(79, 70, 229, 0.08)';
export const SELECTION_PADDING = 6;
export const HANDLE_SIZE = 8;
export const HANDLE_HIT_RADIUS = 8;
export const DEFAULT_HIT_TOLERANCE = 8;

function resolveZoom(zoom = 1) {
  const numeric = Number(zoom);
  if (Number.isNaN(numeric) || !Number.isFinite(numeric) || numeric <= 0) {
    return 1;
  }
  return Math.max(0.1, Math.min(5, numeric));
}

function distanceToSegmentSquared(point, segA, segB) {
  const dx = segB.x - segA.x;
  const dy = segB.y - segA.y;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) {
    const px = point.x - segA.x;
    const py = point.y - segA.y;
    return px * px + py * py;
  }

  let t = ((point.x - segA.x) * dx + (point.y - segA.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));

  const projX = segA.x + t * dx;
  const projY = segA.y + t * dy;
  const distX = point.x - projX;
  const distY = point.y - projY;
  return distX * distX + distY * distY;
}

export function normalizeRect(startPoint, endPoint) {
  const x = Math.min(startPoint.x, endPoint.x);
  const y = Math.min(startPoint.y, endPoint.y);
  const width = Math.abs(endPoint.x - startPoint.x);
  const height = Math.abs(endPoint.y - startPoint.y);
  return {
    x,
    y,
    width,
    height,
    minX: x,
    minY: y,
    maxX: x + width,
    maxY: y + height,
  };
}

/**
 * Computes geometric bounding box { minX, minY, maxX, maxY, width, height } for any element.
 */
export function getElementBounds(element, ctx = null) {
  if (!element) return null;

  switch (element.type) {
    case 'pencil': {
      const points = element.points || [];
      if (points.length === 0) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
      };
    }

    case 'line':
    case 'arrow': {
      const minX = Math.min(element.x1, element.x2);
      const minY = Math.min(element.y1, element.y2);
      const maxX = Math.max(element.x1, element.x2);
      const maxY = Math.max(element.y1, element.y2);
      return {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
      };
    }

    case 'rectangle':
    case 'ellipse':
    case 'diamond': {
      const x = Number(element.x) || 0;
      const y = Number(element.y) || 0;
      const width = Math.max(0, Number(element.width) || 0);
      const height = Math.max(0, Number(element.height) || 0);
      return {
        minX: x,
        minY: y,
        maxX: x + width,
        maxY: y + height,
        width,
        height,
      };
    }

    case 'text': {
      return getTextElementBounds(element, ctx);
    }

    default:
      return null;
  }
}

export function getSelectionBounds(elements = [], selectedIds = [], ctx = null) {
  if (!elements.length || !selectedIds.length) return null;
  const selectedSet = new Set(selectedIds);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (!el || !selectedSet.has(el.id)) continue;
    const b = getElementBounds(el, ctx);
    if (!b) continue;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
    count += 1;
  }

  if (count === 0) return null;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function isPointInPencil(element, point, tolerance) {
  const points = element.points || [];
  if (points.length === 0) return false;

  const radius = tolerance + (element.width || 2) / 2;
  const radiusSq = radius * radius;
  const bounds = getElementBounds(element);
  if (
    !bounds ||
    point.x < bounds.minX - radius ||
    point.x > bounds.maxX + radius ||
    point.y < bounds.minY - radius ||
    point.y > bounds.maxY + radius
  ) {
    return false;
  }

  if (points.length === 1) {
    const dx = point.x - points[0].x;
    const dy = point.y - points[0].y;
    return dx * dx + dy * dy <= radiusSq;
  }

  for (let i = 0; i < points.length - 1; i += 1) {
    if (distanceToSegmentSquared(point, points[i], points[i + 1]) <= radiusSq) {
      return true;
    }
  }
  return false;
}

function isPointInRectangle(element, point, tolerance) {
  const {x, y, width, height, fill, strokeWidth = 2} = element;
  const tol = tolerance + strokeWidth / 2;
  const hasFill = Boolean(fill && fill !== 'transparent');

  if (hasFill) {
    return (
      point.x >= x - tol &&
      point.x <= x + width + tol &&
      point.y >= y - tol &&
      point.y <= y + height + tol
    );
  }

  const corners = [
    {x, y},
    {x: x + width, y},
    {x: x + width, y: y + height},
    {x, y: y + height},
  ];
  const tolSq = tol * tol;

  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    if (distanceToSegmentSquared(point, a, b) <= tolSq) {
      return true;
    }
  }
  return false;
}

export function getEllipseSignedDistance(element, point) {
  const {x, y, width, height} = element;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);
  const cx = x + width / 2;
  const cy = y + height / 2;
  const dx = point.x - cx;
  const dy = point.y - cy;
  const normDist = Math.hypot(dx / rx, dy / ry);
  if (normDist === 0) {
    return -Math.min(rx, ry);
  }
  const grad = Math.hypot(dx / (rx * rx), dy / (ry * ry));
  if (grad === 0) {
    return -Math.min(rx, ry);
  }
  return ((normDist - 1) * normDist) / grad;
}

function isPointInEllipse(element, point, tolerance) {
  const {fill, strokeWidth = 2} = element;
  const tol = tolerance + strokeWidth / 2;
  const pixelDelta = getEllipseSignedDistance(element, point);
  const hasFill = Boolean(fill && fill !== 'transparent');

  if (hasFill) {
    return pixelDelta <= tol;
  }
  return Math.abs(pixelDelta) <= tol;
}

function isPointInDiamond(element, point, tolerance) {
  const {x, y, width, height, fill, strokeWidth = 2} = element;
  const tol = tolerance + strokeWidth / 2;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);
  const hasFill = Boolean(fill && fill !== 'transparent');

  if (hasFill) {
    const diamondNorm = Math.abs(point.x - cx) / rx + Math.abs(point.y - cy) / ry;
    if (diamondNorm <= 1) return true;
  }

  const vertices = [
    {x: cx, y},
    {x: x + width, y: cy},
    {x: cx, y: y + height},
    {x, y: cy},
  ];
  const tolSq = tol * tol;

  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    if (distanceToSegmentSquared(point, a, b) <= tolSq) {
      return true;
    }
  }
  return false;
}

function isPointInLineOrArrow(element, point, tolerance) {
  const {x1, y1, x2, y2, strokeWidth = 2, type} = element;
  const tol = tolerance + strokeWidth / 2;
  const tolSq = tol * tol;
  const a = {x: x1, y: y1};
  const b = {x: x2, y: y2};

  if (distanceToSegmentSquared(point, a, b) <= tolSq) {
    return true;
  }

  if (type === 'arrow') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length >= 2) {
      const angle = Math.atan2(dy, dx);
      const headLength = Math.min(
        Math.max(10, strokeWidth * 3 + 6),
        Math.max(6, length * 0.45)
      );
      const spreadAngle = Math.PI / 6;
      const wing1 = {
        x: x2 - headLength * Math.cos(angle - spreadAngle),
        y: y2 - headLength * Math.sin(angle - spreadAngle),
      };
      const wing2 = {
        x: x2 - headLength * Math.cos(angle + spreadAngle),
        y: y2 - headLength * Math.sin(angle + spreadAngle),
      };
      if (
        distanceToSegmentSquared(point, wing1, b) <= tolSq ||
        distanceToSegmentSquared(point, wing2, b) <= tolSq
      ) {
        return true;
      }
    }
  }

  return false;
}

function isPointInText(element, point, tolerance, ctx) {
  const bounds = getTextElementBounds(element, ctx);
  return (
    point.x >= bounds.minX - tolerance &&
    point.x <= bounds.maxX + tolerance &&
    point.y >= bounds.minY - tolerance &&
    point.y <= bounds.maxY + tolerance
  );
}

/**
 * Reusable element hit-testing supporting pencil, rectangle, ellipse, diamond, line, arrow, and text.
 */
export function hitTestElement(
  element,
  point,
  ctx = null,
  tolerance = DEFAULT_HIT_TOLERANCE
) {
  if (!element || !point) return false;

  switch (element.type) {
    case 'pencil':
      return isPointInPencil(element, point, tolerance);
    case 'rectangle':
      return isPointInRectangle(element, point, tolerance);
    case 'ellipse':
      return isPointInEllipse(element, point, tolerance);
    case 'diamond':
      return isPointInDiamond(element, point, tolerance);
    case 'line':
    case 'arrow':
      return isPointInLineOrArrow(element, point, tolerance);
    case 'text':
      return isPointInText(element, point, tolerance, ctx);
    default:
      return false;
  }
}

export function findTopElementAtPoint(
  elements = [],
  point,
  ctx = null,
  zoom = 1,
  baseTolerance = DEFAULT_HIT_TOLERANCE
) {
  if (!point || !elements || elements.length === 0) return null;

  const safeZoom = resolveZoom(zoom);
  const worldTolerance = Math.max(4, Number(baseTolerance) || DEFAULT_HIT_TOLERANCE) / safeZoom;

  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const el = elements[i];
    if (hitTestElement(el, point, ctx, worldTolerance)) {
      return el;
    }
  }
  return null;
}

export function findElementsInMarquee(elements = [], marqueeRect, ctx = null) {
  if (!marqueeRect || !elements.length) return [];

  const rect = {
    minX: marqueeRect.x,
    minY: marqueeRect.y,
    maxX: marqueeRect.x + marqueeRect.width,
    maxY: marqueeRect.y + marqueeRect.height,
  };

  const matchedIds = [];
  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    const bounds = getElementBounds(el, ctx);
    if (!bounds) continue;

    const overlaps =
      bounds.maxX >= rect.minX &&
      bounds.minX <= rect.maxX &&
      bounds.maxY >= rect.minY &&
      bounds.minY <= rect.maxY;

    if (overlaps) {
      matchedIds.push(el.id);
    }
  }
  return matchedIds;
}

export function getSelectionHandlePositions(
  selectedElements = [],
  bounds,
  zoom = 1
) {
  if (!selectedElements.length || !bounds) return [];

  if (
    selectedElements.length === 1 &&
    (selectedElements[0].type === 'line' || selectedElements[0].type === 'arrow')
  ) {
    const line = selectedElements[0];
    return [
      {id: 'start', x: line.x1, y: line.y1, cursor: 'grab'},
      {id: 'end', x: line.x2, y: line.y2, cursor: 'grab'},
    ];
  }

  const safeZoom = resolveZoom(zoom);
  const padding = SELECTION_PADDING / safeZoom;
  const left = bounds.minX - padding;
  const top = bounds.minY - padding;
  const right = bounds.maxX + padding;
  const bottom = bounds.maxY + padding;
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;

  return [
    {id: 'nw', x: left, y: top, cursor: 'nwse-resize'},
    {id: 'n', x: midX, y: top, cursor: 'ns-resize'},
    {id: 'ne', x: right, y: top, cursor: 'nesw-resize'},
    {id: 'e', x: right, y: midY, cursor: 'ew-resize'},
    {id: 'se', x: right, y: bottom, cursor: 'nwse-resize'},
    {id: 's', x: midX, y: bottom, cursor: 'ns-resize'},
    {id: 'sw', x: left, y: bottom, cursor: 'nesw-resize'},
    {id: 'w', x: left, y: midY, cursor: 'ew-resize'},
  ];
}

export function hitTestSelectionHandle(
  selectedElements = [],
  bounds,
  point,
  zoom = 1,
  baseHitRadius = HANDLE_HIT_RADIUS
) {
  if (!point || !bounds || !selectedElements.length) return null;

  const safeZoom = resolveZoom(zoom);
  const handles = getSelectionHandlePositions(
    selectedElements,
    bounds,
    safeZoom
  );
  const hitRadius = Math.max(4, Number(baseHitRadius) || HANDLE_HIT_RADIUS) / safeZoom;
  const rSq = hitRadius * hitRadius;

  for (let i = handles.length - 1; i >= 0; i -= 1) {
    const h = handles[i];
    const dx = point.x - h.x;
    const dy = point.y - h.y;
    if (dx * dx + dy * dy <= rSq) {
      return h;
    }
  }
  return null;
}

export function moveElement(element, dx, dy) {
  if (!element || (dx === 0 && dy === 0)) return element;

  switch (element.type) {
    case 'pencil':
      return {
        ...element,
        points: (element.points || []).map((p) => ({
          x: p.x + dx,
          y: p.y + dy,
        })),
      };

    case 'line':
    case 'arrow':
      return {
        ...element,
        x1: element.x1 + dx,
        y1: element.y1 + dy,
        x2: element.x2 + dx,
        y2: element.y2 + dy,
      };

    case 'rectangle':
    case 'ellipse':
    case 'diamond':
    case 'text':
      return {
        ...element,
        x: element.x + dx,
        y: element.y + dy,
      };

    default:
      return element;
  }
}

export function moveElementsByIds(elements = [], selectedIds = [], dx, dy) {
  if (!elements.length || !selectedIds.length || (dx === 0 && dy === 0)) {
    return elements;
  }
  const selectedSet =
    selectedIds instanceof Set ? selectedIds : new Set(selectedIds);
  let changed = false;
  const next = elements.map((el) => {
    if (selectedSet.has(el.id) && !el.locked) {
      changed = true;
      return moveElement(el, dx, dy);
    }
    return el;
  });
  return changed ? next : elements;
}

function snapLinePoint45(anchor, moving) {
  const dx = moving.x - anchor.x;
  const dy = moving.y - anchor.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return moving;
  const angle = Math.atan2(dy, dx);
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: anchor.x + Math.cos(snapped) * length,
    y: anchor.y + Math.sin(snapped) * length,
  };
}

export function resizeLineEndpoint(element, handleId, point, shiftKey = false) {
  if (!element || (element.type !== 'line' && element.type !== 'arrow')) {
    return element;
  }

  if (handleId === 'start') {
    const anchor = {x: element.x2, y: element.y2};
    const nextStart = shiftKey ? snapLinePoint45(anchor, point) : point;
    return {
      ...element,
      x1: nextStart.x,
      y1: nextStart.y,
    };
  }

  const anchor = {x: element.x1, y: element.y1};
  const nextEnd = shiftKey ? snapLinePoint45(anchor, point) : point;
  return {
    ...element,
    x2: nextEnd.x,
    y2: nextEnd.y,
  };
}

export function resizeBoxBounds(
  initialBounds,
  handleId,
  dx,
  dy,
  shiftKey = false,
  minSize = 10
) {
  let {minX, minY, maxX, maxY} = initialBounds;

  if (handleId.includes('w')) minX += dx;
  if (handleId.includes('e')) maxX += dx;
  if (handleId.includes('n')) minY += dy;
  if (handleId.includes('s')) maxY += dy;

  if (maxX - minX < minSize) {
    if (handleId.includes('w')) minX = maxX - minSize;
    else maxX = minX + minSize;
  }
  if (maxY - minY < minSize) {
    if (handleId.includes('n')) minY = maxY - minSize;
    else maxY = minY + minSize;
  }

  if (shiftKey && initialBounds.width > 0 && initialBounds.height > 0) {
    const aspect = initialBounds.width / initialBounds.height;
    const isHorizontalOnly = handleId === 'e' || handleId === 'w';
    const isVerticalOnly = handleId === 'n' || handleId === 's';

    let nextWidth = maxX - minX;
    let nextHeight = maxY - minY;

    if (isHorizontalOnly) {
      nextHeight = Math.max(minSize, nextWidth / aspect);
      const centerY = (initialBounds.minY + initialBounds.maxY) / 2;
      minY = centerY - nextHeight / 2;
      maxY = centerY + nextHeight / 2;
    } else if (isVerticalOnly) {
      nextWidth = Math.max(minSize, nextHeight * aspect);
      const centerX = (initialBounds.minX + initialBounds.maxX) / 2;
      minX = centerX - nextWidth / 2;
      maxX = centerX + nextWidth / 2;
    } else {
      const scaleX = nextWidth / initialBounds.width;
      const scaleY = nextHeight / initialBounds.height;
      const uniform = Math.max(scaleX, scaleY);
      nextWidth = Math.max(minSize, initialBounds.width * uniform);
      nextHeight = Math.max(minSize, initialBounds.height * uniform);

      if (handleId.includes('w')) {
        minX = maxX - nextWidth;
      } else {
        maxX = minX + nextWidth;
      }

      if (handleId.includes('n')) {
        minY = maxY - nextHeight;
      } else {
        maxY = minY + nextHeight;
      }
    }
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function scaleElementToBounds(element, oldBounds, newBounds, ctx = null) {
  if (!element || !oldBounds || !newBounds) return element;

  const oldW = Math.max(1, oldBounds.width);
  const oldH = Math.max(1, oldBounds.height);
  const scaleX = newBounds.width / oldW;
  const scaleY = newBounds.height / oldH;

  const mapX = (px) => newBounds.minX + (px - oldBounds.minX) * scaleX;
  const mapY = (py) => newBounds.minY + (py - oldBounds.minY) * scaleY;

  switch (element.type) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
      return {
        ...element,
        x: mapX(element.x),
        y: mapY(element.y),
        width: Math.max(2, (element.width || 0) * scaleX),
        height: Math.max(2, (element.height || 0) * scaleY),
      };

    case 'line':
    case 'arrow':
      return {
        ...element,
        x1: mapX(element.x1),
        y1: mapY(element.y1),
        x2: mapX(element.x2),
        y2: mapY(element.y2),
      };

    case 'text': {
      const baseFontSize = Number(element.fontSize) || 20;
      const uniformScale =
        Math.abs(scaleY - 1) >= Math.abs(scaleX - 1) ? scaleY : scaleX;
      const nextFontSize = Math.max(
        8,
        Math.min(144, Math.round(baseFontSize * uniformScale))
      );
      return createTextElement(
        {
          ...element,
          x: mapX(element.x),
          y: mapY(element.y),
          fontSize: nextFontSize,
        },
        ctx
      );
    }

    case 'pencil': {
      // Preserve pencil stroke proportions without uneven stretching
      const uniform = Math.min(scaleX, scaleY);
      const offsetX =
        newBounds.minX + (newBounds.width - oldBounds.width * uniform) / 2;
      const offsetY =
        newBounds.minY + (newBounds.height - oldBounds.height * uniform) / 2;
      return {
        ...element,
        points: (element.points || []).map((p) => ({
          x: offsetX + (p.x - oldBounds.minX) * uniform,
          y: offsetY + (p.y - oldBounds.minY) * uniform,
        })),
      };
    }

    default:
      return element;
  }
}

export function resizeElementsByHandle(
  snapshotElements = [],
  selectedIds = [],
  initialBounds,
  handleId,
  startPoint,
  currentPoint,
  shiftKey = false,
  ctx = null
) {
  if (!snapshotElements.length || !selectedIds.length || !initialBounds) {
    return snapshotElements;
  }

  const selectedSet = new Set(selectedIds);
  const selectedElements = snapshotElements.filter((el) =>
    selectedSet.has(el.id)
  );
  if (selectedElements.some((el) => Boolean(el.locked))) {
    return snapshotElements;
  }

  // Single line or arrow resizes via its endpoint handle directly
  if (
    selectedElements.length === 1 &&
    (selectedElements[0].type === 'line' ||
      selectedElements[0].type === 'arrow') &&
    (handleId === 'start' || handleId === 'end')
  ) {
    return snapshotElements.map((el) =>
      el.id === selectedElements[0].id
        ? resizeLineEndpoint(el, handleId, currentPoint, shiftKey)
        : el
    );
  }

  const dx = currentPoint.x - startPoint.x;
  const dy = currentPoint.y - startPoint.y;

  // Keep pencil proportions locked automatically so freehand strokes do not distort
  const shouldLockAspect =
    shiftKey ||
    (selectedElements.length === 1 &&
      (selectedElements[0].type === 'pencil' ||
        selectedElements[0].type === 'text'));

  const nextBounds = resizeBoxBounds(
    initialBounds,
    handleId,
    dx,
    dy,
    shouldLockAspect,
    10
  );

  return snapshotElements.map((el) =>
    selectedSet.has(el.id)
      ? scaleElementToBounds(el, initialBounds, nextBounds, ctx)
      : el
  );
}

export function cloneElementsWithNewIds(
  elements = [],
  offset = {x: 20, y: 20}
) {
  const groupIdMap = new Map();
  const clones = elements.map((el) => {
    const newId = generateStrokeId();
    let nextGroupId = null;
    if (el.groupId) {
      if (!groupIdMap.has(el.groupId)) {
        groupIdMap.set(el.groupId, `group_${generateStrokeId()}`);
      }
      nextGroupId = groupIdMap.get(el.groupId);
    }

    const cloned = {
      ...el,
      id: newId,
      locked: false,
      groupId: nextGroupId,
      ...(el.points ? {points: el.points.map((p) => ({...p}))} : {}),
    };
    return moveElement(cloned, offset.x, offset.y);
  });

  return {
    clones,
    newIds: clones.map((el) => el.id),
  };
}

/**
 * Renders selection bounding box, resize handles, and marquee rectangle on the canvas
 * as a transient UI overlay separate from permanent drawing data.
 */
export function drawSelectionOverlay(
  ctx,
  elements = [],
  selectedIds = [],
  marqueeRect = null,
  zoom = 1
) {
  if (!ctx) return;

  const safeZoom = resolveZoom(zoom);

  if (marqueeRect && (marqueeRect.width > 0 || marqueeRect.height > 0)) {
    ctx.save();
    ctx.fillStyle = SELECTION_FILL;
    ctx.strokeStyle = SELECTION_ACCENT;
    ctx.lineWidth = 1 / safeZoom;
    ctx.setLineDash([]);
    ctx.fillRect(
      marqueeRect.x,
      marqueeRect.y,
      marqueeRect.width,
      marqueeRect.height
    );
    ctx.strokeRect(
      marqueeRect.x,
      marqueeRect.y,
      marqueeRect.width,
      marqueeRect.height
    );
    ctx.restore();
  }

  if (!selectedIds || selectedIds.length === 0) return;

  const selectedSet = new Set(selectedIds);
  const selectedElements = elements.filter((el) => el && selectedSet.has(el.id));
  if (selectedElements.length === 0) return;

  const bounds = getSelectionBounds(elements, selectedIds, ctx);
  if (!bounds) return;

  ctx.save();

  // Subtle individual bounds when multiple items are selected
  if (selectedElements.length > 1) {
    const subPad = 2 / safeZoom;
    ctx.strokeStyle = 'rgba(79, 70, 229, 0.35)';
    ctx.lineWidth = 1 / safeZoom;
    ctx.setLineDash([3 / safeZoom, 3 / safeZoom]);
    for (let i = 0; i < selectedElements.length; i += 1) {
      const b = getElementBounds(selectedElements[i], ctx);
      if (!b) continue;
      ctx.strokeRect(
        b.minX - subPad,
        b.minY - subPad,
        b.width + subPad * 2,
        b.height + subPad * 2
      );
    }
  }

  const hasLocked = selectedElements.some((el) => Boolean(el.locked));
  const outlineColor = hasLocked ? '#d97706' : SELECTION_ACCENT;

  const isSingleLine =
    selectedElements.length === 1 &&
    (selectedElements[0].type === 'line' ||
      selectedElements[0].type === 'arrow');

  // Primary dashed bounding rectangle (omitted for single unlocked line/arrow which uses endpoint handles)
  const padding = SELECTION_PADDING / safeZoom;
  if (!isSingleLine || hasLocked) {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.25 / safeZoom;
    ctx.setLineDash([5 / safeZoom, 4 / safeZoom]);
    ctx.strokeRect(
      bounds.minX - padding,
      bounds.minY - padding,
      bounds.width + padding * 2,
      bounds.height + padding * 2
    );
  }

  if (hasLocked) {
    // Draw crisp lock badge at top-right corner of selection bounds
    const badgeSize = 18 / safeZoom;
    const badgeX = bounds.maxX + padding - badgeSize / 2;
    const badgeY = bounds.minY - padding - badgeSize / 2;
    const r = 4 / safeZoom;

    ctx.setLineDash([]);
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.25 / safeZoom;

    ctx.beginPath();
    ctx.moveTo(badgeX + r, badgeY);
    ctx.lineTo(badgeX + badgeSize - r, badgeY);
    ctx.quadraticCurveTo(badgeX + badgeSize, badgeY, badgeX + badgeSize, badgeY + r);
    ctx.lineTo(badgeX + badgeSize, badgeY + badgeSize - r);
    ctx.quadraticCurveTo(badgeX + badgeSize, badgeY + badgeSize, badgeX + badgeSize - r, badgeY + badgeSize);
    ctx.lineTo(badgeX + r, badgeY + badgeSize);
    ctx.quadraticCurveTo(badgeX, badgeY + badgeSize, badgeX, badgeY + badgeSize - r);
    ctx.lineTo(badgeX, badgeY + r);
    ctx.quadraticCurveTo(badgeX, badgeY, badgeX + r, badgeY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Padlock icon geometry scaled inversely to zoom
    const cx = badgeX + badgeSize / 2;
    const cy = badgeY + badgeSize / 2;
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.4 / safeZoom;
    ctx.beginPath();
    ctx.arc(cx, cy - 1.5 / safeZoom, 2.6 / safeZoom, Math.PI, 0, false);
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(
      cx - 3.6 / safeZoom,
      cy - 0.5 / safeZoom,
      7.2 / safeZoom,
      5.2 / safeZoom
    );
  } else {
    // Resize handles (hidden when selection contains locked objects)
    const handles = getSelectionHandlePositions(
      selectedElements,
      bounds,
      safeZoom
    );
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = SELECTION_ACCENT;
    ctx.lineWidth = 1.5 / safeZoom;

    const handleSize = HANDLE_SIZE / safeZoom;
    const half = handleSize / 2;
    for (let i = 0; i < handles.length; i += 1) {
      const h = handles[i];
      if (isSingleLine) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, half + 0.5 / safeZoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(h.x - half, h.y - half, handleSize, handleSize);
        ctx.strokeRect(h.x - half, h.y - half, handleSize, handleSize);
      }
    }
  }

  ctx.restore();
}
