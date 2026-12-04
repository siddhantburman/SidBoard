import {generateStrokeId} from './drawingUtils.js';
import {getTextElementBounds} from './textUtils.js';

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

export function sampleEraserPath(fromPoint, toPoint, stepSize = 4) {
  if (!fromPoint) return toPoint ? [toPoint] : [];
  if (!toPoint) return [fromPoint];

  const dx = toPoint.x - fromPoint.x;
  const dy = toPoint.y - fromPoint.y;
  const distance = Math.hypot(dx, dy);

  if (distance <= stepSize) {
    return [fromPoint, toPoint];
  }

  const steps = Math.ceil(distance / stepSize);
  const samples = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    samples.push({
      x: fromPoint.x + dx * t,
      y: fromPoint.y + dy * t,
    });
  }
  return samples;
}

function densifyPoints(points, maxSegmentLength = 4) {
  if (points.length <= 1) return points;

  const dense = [points[0]];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);

    if (distance > maxSegmentLength) {
      const steps = Math.ceil(distance / maxSegmentLength);
      for (let step = 1; step < steps; step += 1) {
        const t = step / steps;
        dense.push({
          x: a.x + dx * t,
          y: a.y + dy * t,
        });
      }
    }
    dense.push(b);
  }
  return dense;
}

function getPointsBounds(points) {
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

  return {minX, minY, maxX, maxY};
}

function boundsOverlap(a, b, padding = 0) {
  return (
    a.maxX + padding >= b.minX &&
    a.minX - padding <= b.maxX &&
    a.maxY + padding >= b.minY &&
    a.minY - padding <= b.maxY
  );
}

function isPointInsideEraserPath(point, eraserSamples, radiusSq) {
  if (eraserSamples.length === 1) {
    const e = eraserSamples[0];
    const dx = point.x - e.x;
    const dy = point.y - e.y;
    return dx * dx + dy * dy <= radiusSq;
  }

  for (let i = 0; i < eraserSamples.length - 1; i += 1) {
    if (
      distanceToSegmentSquared(point, eraserSamples[i], eraserSamples[i + 1]) <=
      radiusSq
    ) {
      return true;
    }
  }
  return false;
}

function doesPolylineIntersectEraser(points, eraserSamples, radiusSq) {
  if (points.length === 1) {
    return isPointInsideEraserPath(points[0], eraserSamples, radiusSq);
  }

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    for (let j = 0; j < eraserSamples.length; j += 1) {
      if (distanceToSegmentSquared(eraserSamples[j], a, b) <= radiusSq) {
        return true;
      }
    }
  }
  return false;
}

function erasePencilElement(element, eraserSamples, eraserBounds, eraserSize) {
  const points = element.points;
  if (!points || points.length === 0) {
    return {results: [], changed: false};
  }

  const effectiveRadius = eraserSize / 2 + (element.width || 2) / 2;
  const radiusSq = effectiveRadius * effectiveRadius;
  const strokeBounds = getPointsBounds(points);

  if (!boundsOverlap(strokeBounds, eraserBounds, effectiveRadius)) {
    return {results: [element], changed: false};
  }

  if (points.length === 1) {
    if (isPointInsideEraserPath(points[0], eraserSamples, radiusSq)) {
      return {results: [], changed: true};
    }
    return {results: [element], changed: false};
  }

  if (!doesPolylineIntersectEraser(points, eraserSamples, radiusSq)) {
    return {results: [element], changed: false};
  }

  const sampleStep = Math.max(0.5, Math.min(4, eraserSize / 4));
  const densePoints = densifyPoints(points, sampleStep);
  const segments = [];
  let currentSegment = [];

  for (let j = 0; j < densePoints.length; j += 1) {
    const pt = densePoints[j];
    if (isPointInsideEraserPath(pt, eraserSamples, radiusSq)) {
      if (currentSegment.length >= 2) {
        segments.push(currentSegment);
      }
      currentSegment = [];
    } else {
      currentSegment.push(pt);
    }
  }

  if (currentSegment.length >= 2) {
    segments.push(currentSegment);
  }

  const results = segments.map((segmentPoints, idx) => ({
    ...element,
    id: idx === 0 && segments.length === 1 ? element.id : generateStrokeId(),
    points: segmentPoints,
  }));

  return {results, changed: true};
}

function eraseLineLikeElement(element, eraserSamples, eraserSize) {
  const {x1, y1, x2, y2, strokeWidth = 2} = element;
  if (
    typeof x1 !== 'number' ||
    typeof y1 !== 'number' ||
    typeof x2 !== 'number' ||
    typeof y2 !== 'number'
  ) {
    return {results: [element], changed: false};
  }

  const radius = eraserSize / 2 + strokeWidth / 2;
  const radiusSq = radius * radius;
  const segA = {x: x1, y: y1};
  const segB = {x: x2, y: y2};

  for (let i = 0; i < eraserSamples.length; i += 1) {
    if (distanceToSegmentSquared(eraserSamples[i], segA, segB) <= radiusSq) {
      return {results: [], changed: true};
    }
  }

  return {results: [element], changed: false};
}

function eraseBoxShapeElement(element, eraserSamples, eraserSize) {
  const {x, y, width, height, fill, strokeWidth = 2} = element;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return {results: [element], changed: false};
  }

  const hasFill = Boolean(fill && fill !== 'transparent');
  const radius = eraserSize / 2 + strokeWidth / 2;
  const radiusSq = radius * radius;

  if (hasFill) {
    for (let i = 0; i < eraserSamples.length; i += 1) {
      const p = eraserSamples[i];
      if (
        p.x >= x - radius &&
        p.x <= x + width + radius &&
        p.y >= y - radius &&
        p.y <= y + height + radius
      ) {
        return {results: [], changed: true};
      }
    }
    return {results: [element], changed: false};
  }

  if (element.type === 'diamond') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const vertices = [
      {x: cx, y},
      {x: x + width, y: cy},
      {x: cx, y: y + height},
      {x, y: cy},
    ];
    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      for (let j = 0; j < eraserSamples.length; j += 1) {
        if (distanceToSegmentSquared(eraserSamples[j], a, b) <= radiusSq) {
          return {results: [], changed: true};
        }
      }
    }
    return {results: [element], changed: false};
  }

  if (element.type === 'ellipse') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const rx = Math.max(1, width / 2);
    const ry = Math.max(1, height / 2);
    for (let i = 0; i < eraserSamples.length; i += 1) {
      const p = eraserSamples[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const normDist = Math.hypot(dx / rx, dy / ry);
      if (normDist === 0) {
        if (Math.min(rx, ry) <= radius) {
          return {results: [], changed: true};
        }
        continue;
      }
      const grad = Math.hypot(dx / (rx * rx), dy / (ry * ry));
      const pixelDelta =
        grad > 0
          ? Math.abs(((normDist - 1) * normDist) / grad)
          : Math.min(rx, ry);
      if (pixelDelta <= radius) {
        return {results: [], changed: true};
      }
    }
    return {results: [element], changed: false};
  }

  // Rectangle perimeter
  const corners = [
    {x, y},
    {x: x + width, y},
    {x: x + width, y: y + height},
    {x, y: y + height},
  ];
  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    for (let j = 0; j < eraserSamples.length; j += 1) {
      if (distanceToSegmentSquared(eraserSamples[j], a, b) <= radiusSq) {
        return {results: [], changed: true};
      }
    }
  }

  return {results: [element], changed: false};
}

function eraseTextElement(element, eraserSamples, eraserSize) {
  const bounds = getTextElementBounds(element);
  const radius = eraserSize / 2;

  for (let i = 0; i < eraserSamples.length; i += 1) {
    const p = eraserSamples[i];
    if (
      p.x >= bounds.minX - radius &&
      p.x <= bounds.maxX + radius &&
      p.y >= bounds.minY - radius &&
      p.y <= bounds.maxY + radius
    ) {
      return {results: [], changed: true};
    }
  }

  return {results: [element], changed: false};
}

/**
 * Erases or segments canvas elements intersecting the eraser path between fromPoint and toPoint.
 * Supports pencil strokes, rectangle, ellipse, diamond, line, arrow, and text elements.
 */
export function eraseElementsAlongPath(
  elements,
  fromPoint,
  toPoint,
  eraserSize = 20
) {
  if (!elements || elements.length === 0 || !toPoint) {
    return {elements, changed: false};
  }

  const sampleStep = Math.max(0.5, Math.min(4, eraserSize / 4));
  const eraserSamples = sampleEraserPath(
    fromPoint || toPoint,
    toPoint,
    sampleStep
  );
  const eraserBounds = getPointsBounds(eraserSamples);

  let changed = false;
  const nextElements = [];

  for (let i = 0; i < elements.length; i += 1) {
    const element = elements[i];
    if (!element) continue;

    if (element.locked) {
      nextElements.push(element);
      continue;
    }

    let outcome;
    switch (element.type) {
      case 'pencil':
        outcome = erasePencilElement(
          element,
          eraserSamples,
          eraserBounds,
          eraserSize
        );
        break;
      case 'line':
      case 'arrow':
        outcome = eraseLineLikeElement(element, eraserSamples, eraserSize);
        break;
      case 'rectangle':
      case 'diamond':
      case 'ellipse':
        outcome = eraseBoxShapeElement(element, eraserSamples, eraserSize);
        break;
      case 'text':
        outcome = eraseTextElement(element, eraserSamples, eraserSize);
        break;
      default:
        outcome = {results: [element], changed: false};
        break;
    }

    if (outcome.changed) {
      changed = true;
    }
    for (let k = 0; k < outcome.results.length; k += 1) {
      nextElements.push(outcome.results[k]);
    }
  }

  return {
    elements: changed ? nextElements : elements,
    changed,
  };
}
