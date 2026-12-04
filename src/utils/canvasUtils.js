export function getDevicePixelRatio() {
  if (typeof window === 'undefined') return 1;
  return window.devicePixelRatio || 1;
}

/**
 * Synchronizes an HTML5 canvas backing store with its container's CSS dimensions
 * scaled by devicePixelRatio to prevent stretching and blurry rendering.
 */
export function syncCanvasResolution(canvas, container) {
  if (!canvas || !container) return null;

  const rect = container.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const dpr = getDevicePixelRatio();

  const targetPixelWidth = Math.floor(width * dpr);
  const targetPixelHeight = Math.floor(height * dpr);

  if (
    canvas.width !== targetPixelWidth ||
    canvas.height !== targetPixelHeight
  ) {
    canvas.width = targetPixelWidth;
    canvas.height = targetPixelHeight;
  }

  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return {width, height, dpr, ctx};
}

/**
 * Computes pointer coordinates relative to the canvas element in CSS pixels.
 */
export function getCanvasPointerCoordinates(event, canvas) {
  if (!canvas || !event) return null;

  const touch = event.touches?.[0] || event.changedTouches?.[0];
  const clientX = touch ? touch.clientX : event.clientX;
  const clientY = touch ? touch.clientY : event.clientY;

  if (typeof clientX !== 'number' || typeof clientY !== 'number') {
    return null;
  }

  const rect = canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

  return {x, y};
}

/**
 * Maps the active tool to an appropriate CSS cursor class.
 */
export function getCursorClassForTool(toolId) {
  switch (toolId) {
    case 'hand':
      return 'cursor-grab active:cursor-grabbing';
    case 'eraser':
      return 'cursor-none';
    case 'text':
      return 'cursor-text';
    case 'select':
      return 'cursor-default';
    default:
      return 'cursor-crosshair';
  }
}
