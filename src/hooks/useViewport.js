import {useCallback, useRef, useState} from 'react';
import {
  DEFAULT_VIEWPORT,
  clampZoom,
  computeFitToScreenViewport,
  getNextSteppedZoom,
  zoomAtPoint,
} from '../utils/viewportUtils.js';

export default function useViewport(initialViewport = DEFAULT_VIEWPORT) {
  const [viewport, setViewportState] = useState(() => ({
    zoom: clampZoom(initialViewport?.zoom ?? DEFAULT_VIEWPORT.zoom),
    offsetX: Number(initialViewport?.offsetX) || 0,
    offsetY: Number(initialViewport?.offsetY) || 0,
  }));

  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const setViewport = useCallback((nextViewportOrUpdater) => {
    setViewportState((prev) => {
      const candidate =
        typeof nextViewportOrUpdater === 'function'
          ? nextViewportOrUpdater(prev)
          : nextViewportOrUpdater;
      if (!candidate) return prev;

      const resolved = {
        zoom: clampZoom(candidate.zoom),
        offsetX: Number(candidate.offsetX) || 0,
        offsetY: Number(candidate.offsetY) || 0,
      };
      viewportRef.current = resolved;
      return resolved;
    });
  }, []);

  const zoomIn = useCallback(
    (anchorScreenPoint = {x: 0, y: 0}) => {
      setViewport((prev) => {
        const nextZoom = getNextSteppedZoom(prev.zoom, 1);
        return zoomAtPoint(prev, nextZoom, anchorScreenPoint);
      });
    },
    [setViewport]
  );

  const zoomOut = useCallback(
    (anchorScreenPoint = {x: 0, y: 0}) => {
      setViewport((prev) => {
        const nextZoom = getNextSteppedZoom(prev.zoom, -1);
        return zoomAtPoint(prev, nextZoom, anchorScreenPoint);
      });
    },
    [setViewport]
  );

  const setZoomPercent = useCallback(
    (percent, anchorScreenPoint = {x: 0, y: 0}) => {
      const targetZoom = clampZoom((Number(percent) || 100) / 100);
      setViewport((prev) => zoomAtPoint(prev, targetZoom, anchorScreenPoint));
    },
    [setViewport]
  );

  const resetZoom = useCallback(() => {
    setViewport({...DEFAULT_VIEWPORT});
  }, [setViewport]);

  const fitToScreen = useCallback(
    (elements = [], canvasWidth = 0, canvasHeight = 0, ctx = null) => {
      const next = computeFitToScreenViewport(
        elements,
        canvasWidth,
        canvasHeight,
        56,
        ctx
      );
      setViewport(next);
      return next;
    },
    [setViewport]
  );

  const zoomPercent = Math.round(clampZoom(viewport.zoom) * 100);

  return {
    viewport,
    viewportRef,
    zoomPercent,
    setViewport,
    zoomIn,
    zoomOut,
    setZoomPercent,
    resetZoom,
    fitToScreen,
  };
}
