import {useCallback, useEffect, useRef, useState} from 'react';
import {DEFAULT_ERASER_SIZE} from '../constants/app.js';
import {
  getCanvasPointerCoordinates,
  syncCanvasResolution,
} from '../utils/canvasUtils.js';
import {
  generateStrokeId,
  renderWorldElements,
  shouldAddPoint,
} from '../utils/drawingUtils.js';
import {eraseElementsAlongPath} from '../utils/eraserUtils.js';
import {
  createShapeElement,
  isShapeSignificant,
  isShapeTool,
} from '../utils/shapeUtils.js';
import {
  drawSelectionOverlay,
  findElementsInMarquee,
  findTopElementAtPoint,
  getSelectionBounds,
  hitTestSelectionHandle,
  moveElementsByIds,
  normalizeRect,
  resizeElementsByHandle,
} from '../utils/selectionUtils.js';
import {expandSelectionWithGroups} from '../utils/layerUtils.js';
import {findTextElementAtPoint} from '../utils/textUtils.js';
import {
  DEFAULT_VIEWPORT,
  clampZoom,
  drawAdaptiveGrid,
  getCanvasTransform,
  panViewport,
  screenToWorld,
  zoomAtPoint,
} from '../utils/viewportUtils.js';

function isSameViewport(a, b) {
  if (!a || !b) return false;
  return (
    Math.abs((a.zoom ?? 1) - (b.zoom ?? 1)) < 1e-9 &&
    Math.abs((a.offsetX ?? 0) - (b.offsetX ?? 0)) < 1e-9 &&
    Math.abs((a.offsetY ?? 0) - (b.offsetY ?? 0)) < 1e-9
  );
}

function getTouchPairMetrics(touches, canvas) {
  if (!touches || touches.length < 2 || !canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const t1 = touches[0];
  const t2 = touches[1];

  const x1 = t1.clientX - rect.left;
  const y1 = t1.clientY - rect.top;
  const x2 = t2.clientX - rect.left;
  const y2 = t2.clientY - rect.top;

  return {
    distance: Math.max(1, Math.hypot(x2 - x1, y2 - y1)),
    center: {
      x: (x1 + x2) / 2,
      y: (y1 + y2) / 2,
    },
  };
}

export default function useCanvas({
  strokes = [],
  activeTool = 'select',
  strokeColor = '#1e1e1e',
  fillColor = 'transparent',
  strokeWidth = 2,
  strokeStyle = 'solid',
  opacity = 100,
  eraserSize = DEFAULT_ERASER_SIZE,
  selectedIds = [],
  onSelectionChange,
  editingTextId = null,
  onTextClick,
  viewport = DEFAULT_VIEWPORT,
  onViewportChange,
  isSpacePanning = false,
  showGrid = true,
  gridVariant = 'dots',
  isDark = false,
  onCommitStrokes,
  onCoordinatesChange,
  onDrawingActiveChange,
  onCanvasResize,
  onCanvasContextMenu,
} = {}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const eraserCursorRef = useRef(null);
  const ctxRef = useRef(null);

  const strokesRef = useRef(strokes);
  const activeElementRef = useRef(null);
  const isDrawingRef = useRef(false);
  const isDrawingShapeRef = useRef(false);
  const isErasingRef = useRef(false);
  const didEraseChangeRef = useRef(false);
  const lastEraserPointRef = useRef(null);
  const lastPointerPosRef = useRef(null); // Always in canvas CSS pixels (screen coords)
  const shapeStartPointRef = useRef(null); // World coords
  const shapeEndPointRef = useRef(null); // World coords
  const shiftKeyRef = useRef(false);
  const rafIdRef = useRef(null);
  const sizeRef = useRef({width: 0, height: 0, dpr: 1});

  const viewportRef = useRef(getCanvasTransform(viewport));
  const showGridRef = useRef(showGrid);
  const gridVariantRef = useRef(gridVariant);
  const isDarkRef = useRef(isDark);
  const isSpacePanningRef = useRef(isSpacePanning);

  const panStateRef = useRef({
    active: false,
    lastScreenPoint: null,
    mode: null,
  });
  const pinchStateRef = useRef(null);
  const ignoreSingleTouchUntilReleaseRef = useRef(false);
  const lastTouchTapRef = useRef({time: 0, screenPoint: null});
  const resizeTimerRef = useRef(null);

  const toolRef = useRef(activeTool);
  const eraserSizeRef = useRef(eraserSize);
  const selectedIdsRef = useRef(selectedIds);
  const editingTextIdRef = useRef(editingTextId);
  const selectionModeRef = useRef(null);
  const dragSnapshotRef = useRef(null);
  const dragStartPointRef = useRef(null); // World coords
  const dragLastPointRef = useRef(null); // World coords
  const resizeInitialBoundsRef = useRef(null);
  const resizeHandleRef = useRef(null);
  const marqueeRectRef = useRef(null);
  const marqueeShiftRef = useRef(false);
  const didTransformRef = useRef(false);
  const styleRef = useRef({
    color: strokeColor,
    fill: fillColor,
    width: strokeWidth,
    strokeStyle,
    opacity: Math.max(0, Math.min(1, opacity / 100)),
  });

  const onViewportChangeRef = useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;
  const onCanvasResizeRef = useRef(onCanvasResize);
  onCanvasResizeRef.current = onCanvasResize;
  const onCanvasContextMenuRef = useRef(onCanvasContextMenu);
  onCanvasContextMenuRef.current = onCanvasContextMenu;

  const [canvasMetrics, setCanvasMetrics] = useState({
    width: 0,
    height: 0,
    dpr: 1,
  });

  const updateEraserCursor = useCallback((screenPoint) => {
    const el = eraserCursorRef.current;
    if (!el) return;

    if (
      toolRef.current !== 'eraser' ||
      isSpacePanningRef.current ||
      panStateRef.current.active ||
      !screenPoint
    ) {
      el.style.opacity = '0';
      return;
    }

    const {width, height} = sizeRef.current;
    if (width <= 0 || height <= 0) {
      el.style.opacity = '0';
      return;
    }

    const size = eraserSizeRef.current;
    const radius = size / 2;
    const maxLeft = Math.max(0, width - size);
    const maxTop = Math.max(0, height - size);
    const left = Math.max(0, Math.min(maxLeft, screenPoint.x - radius));
    const top = Math.max(0, Math.min(maxTop, screenPoint.y - radius));

    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    el.style.opacity = '1';
  }, []);

  const drawFrame = useCallback(() => {
    const ctx = ctxRef.current;
    const {width, height} = sizeRef.current;
    if (!ctx || width <= 0 || height <= 0) return;

    ctx.clearRect(0, 0, width, height);

    const currentViewport = getCanvasTransform(viewportRef.current);
    drawAdaptiveGrid(ctx, width, height, currentViewport, {
      showGrid: showGridRef.current,
      gridVariant: gridVariantRef.current,
      isDark: isDarkRef.current,
    });

    ctx.save();
    ctx.translate(currentViewport.offsetX, currentViewport.offsetY);
    ctx.scale(currentViewport.zoom, currentViewport.zoom);

    const viewportBounds = {
      minX: -currentViewport.offsetX / currentViewport.zoom,
      minY: -currentViewport.offsetY / currentViewport.zoom,
      maxX: (width - currentViewport.offsetX) / currentViewport.zoom,
      maxY: (height - currentViewport.offsetY) / currentViewport.zoom,
    };

    renderWorldElements(
      ctx,
      strokesRef.current,
      activeElementRef.current,
      editingTextIdRef.current,
      viewportBounds
    );

    if (
      toolRef.current === 'select' &&
      !editingTextIdRef.current &&
      (selectedIdsRef.current.length > 0 || marqueeRectRef.current)
    ) {
      drawSelectionOverlay(
        ctx,
        strokesRef.current,
        selectedIdsRef.current,
        marqueeRectRef.current,
        currentViewport.zoom
      );
    }

    ctx.restore();
  }, []);

  const redrawNow = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    drawFrame();
  }, [drawFrame]);

  const scheduleRedraw = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      drawFrame();
    });
  }, [drawFrame]);

  const applyViewportUpdate = useCallback(
    (nextViewport, immediate = false) => {
      const normalized = getCanvasTransform(nextViewport);
      viewportRef.current = normalized;
      if (immediate) {
        redrawNow();
      } else {
        scheduleRedraw();
      }
      onViewportChangeRef.current?.({
        zoom: normalized.zoom,
        offsetX: normalized.offsetX,
        offsetY: normalized.offsetY,
      });
    },
    [redrawNow, scheduleRedraw]
  );

  // Sync external viewport changes (Zoom buttons, Presets, Reset, Fit to Screen)
  useEffect(() => {
    const normalized = getCanvasTransform(viewport);
    if (!isSameViewport(normalized, viewportRef.current)) {
      viewportRef.current = normalized;
      redrawNow();
    }
  }, [redrawNow, viewport]);

  // Sync grid/theme changes cleanly without clearing viewport
  useEffect(() => {
    showGridRef.current = showGrid;
    gridVariantRef.current = gridVariant;
    isDarkRef.current = isDark;
    redrawNow();
  }, [gridVariant, isDark, redrawNow, showGrid]);

  // Sync temporary Spacebar pan cursor state
  useEffect(() => {
    isSpacePanningRef.current = isSpacePanning;
    const canvas = canvasRef.current;
    if (canvas) {
      if (panStateRef.current.active) {
        canvas.style.cursor = 'grabbing';
      } else if (isSpacePanning) {
        canvas.style.cursor = 'grab';
      } else if (toolRef.current !== 'select') {
        canvas.style.cursor = '';
      }
    }
    updateEraserCursor(lastPointerPosRef.current);
  }, [isSpacePanning, updateEraserCursor]);

  // Sync external stroke/shape/text history changes (e.g. Undo / Redo) without altering viewport
  useEffect(() => {
    if (strokes !== strokesRef.current) {
      strokesRef.current = strokes;
      activeElementRef.current = null;
      isDrawingRef.current = false;
      isDrawingShapeRef.current = false;
      isErasingRef.current = false;
      didEraseChangeRef.current = false;
      selectionModeRef.current = null;
      dragSnapshotRef.current = null;
      marqueeRectRef.current = null;
      didTransformRef.current = false;
      redrawNow();
    }
  }, [redrawNow, strokes]);

  // Sync selection state changes to canvas overlay
  useEffect(() => {
    selectedIdsRef.current = selectedIds;
    redrawNow();
  }, [redrawNow, selectedIds]);

  // Hide active text element on canvas while the inline TextEditor overlay is open
  useEffect(() => {
    editingTextIdRef.current = editingTextId;
    redrawNow();
  }, [editingTextId, redrawNow]);

  const finishDrawing = useCallback(() => {
    if (!isDrawingRef.current) return;

    isDrawingRef.current = false;
    const completed = activeElementRef.current;
    activeElementRef.current = null;

    if (onDrawingActiveChange) {
      onDrawingActiveChange(false);
    }

    if (completed && completed.type === 'pencil' && completed.points.length > 0) {
      const nextElements = [...strokesRef.current, completed];
      strokesRef.current = nextElements;
      redrawNow();
      if (onCommitStrokes) {
        onCommitStrokes(nextElements, 'Draw stroke');
      }
    } else {
      redrawNow();
    }
  }, [onCommitStrokes, onDrawingActiveChange, redrawNow]);

  const finishShape = useCallback(() => {
    if (!isDrawingShapeRef.current) return;

    isDrawingShapeRef.current = false;
    const completed = activeElementRef.current;
    activeElementRef.current = null;
    shapeStartPointRef.current = null;
    shapeEndPointRef.current = null;

    if (onDrawingActiveChange) {
      onDrawingActiveChange(false);
    }

    if (completed && isShapeSignificant(completed)) {
      const nextElements = [...strokesRef.current, completed];
      strokesRef.current = nextElements;
      redrawNow();
      if (onCommitStrokes) {
        const label =
          completed.type.charAt(0).toUpperCase() + completed.type.slice(1);
        onCommitStrokes(nextElements, `Draw ${label}`);
      }
    } else {
      redrawNow();
    }
  }, [onCommitStrokes, onDrawingActiveChange, redrawNow]);

  const finishErasing = useCallback(() => {
    if (!isErasingRef.current) return;

    isErasingRef.current = false;
    lastEraserPointRef.current = null;

    if (didEraseChangeRef.current) {
      didEraseChangeRef.current = false;
      if (onCommitStrokes) {
        onCommitStrokes(strokesRef.current, 'Erase');
      }
    }
  }, [onCommitStrokes]);

  const finishSelectionInteraction = useCallback(() => {
    const mode = selectionModeRef.current;
    if (!mode) return;

    selectionModeRef.current = null;

    if (mode === 'marquee') {
      const rect = marqueeRectRef.current;
      const useShift = marqueeShiftRef.current;
      marqueeRectRef.current = null;
      marqueeShiftRef.current = false;
      dragStartPointRef.current = null;

      if (rect && (rect.width >= 4 || rect.height >= 4)) {
        const rawMatchedIds = findElementsInMarquee(
          strokesRef.current,
          rect,
          ctxRef.current
        );
        const matchedIds = expandSelectionWithGroups(
          strokesRef.current,
          rawMatchedIds
        );
        if (onSelectionChange) {
          if (useShift) {
            const merged = Array.from(
              new Set([...selectedIdsRef.current, ...matchedIds])
            );
            onSelectionChange(merged);
          } else {
            onSelectionChange(matchedIds);
          }
        }
      }
      redrawNow();
      return;
    }

    const snapshot = dragSnapshotRef.current;
    const didTransform = didTransformRef.current;

    dragSnapshotRef.current = null;
    dragStartPointRef.current = null;
    dragLastPointRef.current = null;
    resizeInitialBoundsRef.current = null;
    resizeHandleRef.current = null;
    didTransformRef.current = false;

    if (didTransform) {
      redrawNow();
      if (onCommitStrokes) {
        onCommitStrokes(
          strokesRef.current,
          mode === 'resizing' ? 'Resize' : 'Move'
        );
      }
    } else if (snapshot) {
      strokesRef.current = snapshot;
      redrawNow();
    }
  }, [onCommitStrokes, onSelectionChange, redrawNow]);

  const stopPanning = useCallback(() => {
    if (!panStateRef.current.active) return;
    panStateRef.current = {
      active: false,
      lastScreenPoint: null,
      mode: null,
    };
    const canvas = canvasRef.current;
    if (canvas) {
      if (isSpacePanningRef.current) {
        canvas.style.cursor = 'grab';
      } else if (toolRef.current !== 'select') {
        canvas.style.cursor = '';
      }
    }
    updateEraserCursor(lastPointerPosRef.current);
  }, [updateEraserCursor]);

  const cancelUncommittedDrawings = useCallback(() => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      activeElementRef.current = null;
      onDrawingActiveChange?.(false);
    }
    if (isDrawingShapeRef.current) {
      isDrawingShapeRef.current = false;
      activeElementRef.current = null;
      shapeStartPointRef.current = null;
      shapeEndPointRef.current = null;
      onDrawingActiveChange?.(false);
    }
    if (isErasingRef.current) {
      isErasingRef.current = false;
      lastEraserPointRef.current = null;
      didEraseChangeRef.current = false;
    }
    if (selectionModeRef.current) {
      if (dragSnapshotRef.current) {
        strokesRef.current = dragSnapshotRef.current;
      }
      selectionModeRef.current = null;
      dragSnapshotRef.current = null;
      dragStartPointRef.current = null;
      dragLastPointRef.current = null;
      resizeInitialBoundsRef.current = null;
      resizeHandleRef.current = null;
      marqueeRectRef.current = null;
      didTransformRef.current = false;
    }
    redrawNow();
  }, [onDrawingActiveChange, redrawNow]);

  const stopActiveInteraction = useCallback(() => {
    stopPanning();
    finishDrawing();
    finishShape();
    finishErasing();
    finishSelectionInteraction();
  }, [
    finishDrawing,
    finishErasing,
    finishSelectionInteraction,
    finishShape,
    stopPanning,
  ]);

  useEffect(() => {
    const prevTool = toolRef.current;
    toolRef.current = activeTool;
    if (activeTool !== 'pencil' && isDrawingRef.current) {
      finishDrawing();
    }
    if (
      (!isShapeTool(activeTool) || prevTool !== activeTool) &&
      isDrawingShapeRef.current
    ) {
      finishShape();
    }
    if (activeTool !== 'eraser' && isErasingRef.current) {
      finishErasing();
    }
    if (activeTool !== 'select' && selectionModeRef.current) {
      finishSelectionInteraction();
    }
    if (canvasRef.current && !panStateRef.current.active) {
      if (isSpacePanningRef.current) {
        canvasRef.current.style.cursor = 'grab';
      } else if (activeTool !== 'select') {
        canvasRef.current.style.cursor = '';
      }
    }
    updateEraserCursor(lastPointerPosRef.current);
    redrawNow();
  }, [
    activeTool,
    finishDrawing,
    finishErasing,
    finishSelectionInteraction,
    finishShape,
    redrawNow,
    updateEraserCursor,
  ]);

  useEffect(() => {
    eraserSizeRef.current = eraserSize;
    updateEraserCursor(lastPointerPosRef.current);
  }, [eraserSize, updateEraserCursor]);

  useEffect(() => {
    styleRef.current = {
      color: strokeColor,
      fill: fillColor,
      width: strokeWidth,
      strokeStyle,
      opacity: Math.max(0, Math.min(1, opacity / 100)),
    };
  }, [fillColor, opacity, strokeColor, strokeStyle, strokeWidth]);

  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const synced = syncCanvasResolution(canvas, container);
    if (!synced) return;

    ctxRef.current = synced.ctx;
    sizeRef.current = {
      width: synced.width,
      height: synced.height,
      dpr: synced.dpr,
    };

    redrawNow();
    updateEraserCursor(lastPointerPosRef.current);

    const nextMetrics = {
      width: synced.width,
      height: synced.height,
      dpr: synced.dpr,
    };
    onCanvasResizeRef.current?.(nextMetrics);

    setCanvasMetrics((prev) => {
      if (
        prev.width === nextMetrics.width &&
        prev.height === nextMetrics.height &&
        prev.dpr === nextMetrics.dpr
      ) {
        return prev;
      }
      return nextMetrics;
    });
  }, [redrawNow, updateEraserCursor]);

  const emitCoordinates = useCallback(
    (event) => {
      const screenPoint = getCanvasPointerCoordinates(event, canvasRef.current);
      lastPointerPosRef.current = screenPoint;
      if (!screenPoint) {
        return {screenPoint: null, worldPoint: null};
      }

      const worldPoint = screenToWorld(screenPoint, viewportRef.current);
      if (worldPoint && onCoordinatesChange) {
        onCoordinatesChange({
          x: Math.round(worldPoint.x),
          y: Math.round(worldPoint.y),
        });
      }
      return {screenPoint, worldPoint};
    },
    [onCoordinatesChange]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    ctxRef.current = canvas.getContext('2d');
    updateCanvasSize();

    const debouncedUpdateCanvasSize = () => {
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
      }
      resizeTimerRef.current = setTimeout(() => {
        resizeTimerRef.current = null;
        updateCanvasSize();
      }, 80);
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateCanvasSize();
      });
      resizeObserver.observe(container);
    }

    const handleWheel = (event) => {
      event.preventDefault();

      if (event.deltaY === 0 && event.deltaX === 0) return;

      const screenPoint =
        getCanvasPointerCoordinates(event, canvas) ||
        lastPointerPosRef.current || {
          x: sizeRef.current.width / 2,
          y: sizeRef.current.height / 2,
        };

      let deltaY = event.deltaY;
      if (event.deltaMode === 1) {
        deltaY *= 16;
      } else if (event.deltaMode === 2) {
        deltaY *= 400;
      }
      const clampedDelta = Math.max(-140, Math.min(140, deltaY));
      const sensitivity = event.ctrlKey ? 0.008 : 0.0018;
      const factor = Math.exp(-clampedDelta * sensitivity);

      const current = getCanvasTransform(viewportRef.current);
      const nextZoom = clampZoom(current.zoom * factor);
      const nextViewport = zoomAtPoint(current, nextZoom, screenPoint);

      applyViewportUpdate(nextViewport);
      lastPointerPosRef.current = screenPoint;
      const worldPoint = screenToWorld(screenPoint, nextViewport);
      if (worldPoint && onCoordinatesChange) {
        onCoordinatesChange({
          x: Math.round(worldPoint.x),
          y: Math.round(worldPoint.y),
        });
      }
    };

    const preventTouchScroll = (event) => {
      if (event.cancelable && event.touches?.length >= 1) {
        event.preventDefault();
      }
    };

    const handleShiftChange = (event) => {
      if (event.key !== 'Shift') return;
      shiftKeyRef.current = event.shiftKey;

      if (
        isDrawingShapeRef.current &&
        isShapeTool(toolRef.current) &&
        shapeStartPointRef.current &&
        shapeEndPointRef.current
      ) {
        activeElementRef.current = createShapeElement({
          id: activeElementRef.current?.id,
          type: toolRef.current,
          startPoint: shapeStartPointRef.current,
          endPoint: shapeEndPointRef.current,
          shiftKey: shiftKeyRef.current,
          stroke: styleRef.current.color,
          fill: styleRef.current.fill,
          strokeWidth: styleRef.current.width,
          strokeStyle: styleRef.current.strokeStyle,
          opacity: styleRef.current.opacity,
        });
        scheduleRedraw();
      } else if (
        selectionModeRef.current === 'resizing' &&
        dragSnapshotRef.current &&
        dragStartPointRef.current &&
        dragLastPointRef.current &&
        resizeInitialBoundsRef.current &&
        resizeHandleRef.current
      ) {
        strokesRef.current = resizeElementsByHandle(
          dragSnapshotRef.current,
          selectedIdsRef.current,
          resizeInitialBoundsRef.current,
          resizeHandleRef.current,
          dragStartPointRef.current,
          dragLastPointRef.current,
          shiftKeyRef.current,
          ctxRef.current
        );
        scheduleRedraw();
      }
    };

    canvas.addEventListener('wheel', handleWheel, {passive: false});
    canvas.addEventListener('touchstart', preventTouchScroll, {passive: false});
    canvas.addEventListener('touchmove', preventTouchScroll, {passive: false});
    window.addEventListener('resize', debouncedUpdateCanvasSize);
    window.addEventListener('orientationchange', debouncedUpdateCanvasSize);
    window.visualViewport?.addEventListener('resize', debouncedUpdateCanvasSize);
    window.addEventListener('blur', stopActiveInteraction);
    window.addEventListener('keydown', handleShiftChange);
    window.addEventListener('keyup', handleShiftChange);

    return () => {
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('touchstart', preventTouchScroll);
      canvas.removeEventListener('touchmove', preventTouchScroll);
      window.removeEventListener('resize', debouncedUpdateCanvasSize);
      window.removeEventListener('orientationchange', debouncedUpdateCanvasSize);
      window.visualViewport?.removeEventListener(
        'resize',
        debouncedUpdateCanvasSize
      );
      window.removeEventListener('blur', stopActiveInteraction);
      window.removeEventListener('keydown', handleShiftChange);
      window.removeEventListener('keyup', handleShiftChange);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [
    applyViewportUpdate,
    onCoordinatesChange,
    scheduleRedraw,
    stopActiveInteraction,
    updateCanvasSize,
  ]);

  const startDrawingAt = useCallback(
    (worldPoint) => {
      if (toolRef.current !== 'pencil' || !worldPoint) return;

      isDrawingRef.current = true;
      activeElementRef.current = {
        id: generateStrokeId(),
        type: 'pencil',
        points: [worldPoint],
        color: styleRef.current.color,
        width: styleRef.current.width,
        strokeStyle: styleRef.current.strokeStyle,
        opacity: styleRef.current.opacity,
        locked: false,
        groupId: null,
      };

      scheduleRedraw();

      if (onDrawingActiveChange) {
        onDrawingActiveChange(true);
      }
    },
    [onDrawingActiveChange, scheduleRedraw]
  );

  const continueDrawingAt = useCallback(
    (worldPoint) => {
      if (
        !isDrawingRef.current ||
        toolRef.current !== 'pencil' ||
        !activeElementRef.current ||
        !worldPoint
      ) {
        return;
      }

      const minWorldDistance = 1.5 / viewportRef.current.zoom;
      if (
        shouldAddPoint(
          activeElementRef.current.points,
          worldPoint,
          minWorldDistance
        )
      ) {
        activeElementRef.current.points.push(worldPoint);
        scheduleRedraw();
      }
    },
    [scheduleRedraw]
  );

  const startShapeAt = useCallback(
    (worldPoint, shiftKey) => {
      if (!isShapeTool(toolRef.current) || !worldPoint) return;

      isDrawingShapeRef.current = true;
      shapeStartPointRef.current = worldPoint;
      shapeEndPointRef.current = worldPoint;
      shiftKeyRef.current = Boolean(shiftKey);

      activeElementRef.current = createShapeElement({
        type: toolRef.current,
        startPoint: worldPoint,
        endPoint: worldPoint,
        shiftKey: shiftKeyRef.current,
        stroke: styleRef.current.color,
        fill: styleRef.current.fill,
        strokeWidth: styleRef.current.width,
        strokeStyle: styleRef.current.strokeStyle,
        opacity: styleRef.current.opacity,
      });

      scheduleRedraw();

      if (onDrawingActiveChange) {
        onDrawingActiveChange(true);
      }
    },
    [onDrawingActiveChange, scheduleRedraw]
  );

  const continueShapeAt = useCallback(
    (worldPoint, shiftKey) => {
      if (
        !isDrawingShapeRef.current ||
        !isShapeTool(toolRef.current) ||
        !shapeStartPointRef.current ||
        !worldPoint
      ) {
        return;
      }

      shapeEndPointRef.current = worldPoint;
      shiftKeyRef.current = Boolean(shiftKey);

      activeElementRef.current = createShapeElement({
        id: activeElementRef.current?.id,
        type: toolRef.current,
        startPoint: shapeStartPointRef.current,
        endPoint: worldPoint,
        shiftKey: shiftKeyRef.current,
        stroke: styleRef.current.color,
        fill: styleRef.current.fill,
        strokeWidth: styleRef.current.width,
        strokeStyle: styleRef.current.strokeStyle,
        opacity: styleRef.current.opacity,
      });

      scheduleRedraw();
    },
    [scheduleRedraw]
  );

  const applyEraseBetween = useCallback(
    (fromWorldPoint, toWorldPoint) => {
      if (!toWorldPoint || strokesRef.current.length === 0) return;

      const worldEraserSize =
        eraserSizeRef.current / Math.max(0.1, viewportRef.current.zoom);
      const {elements: nextElements, changed} = eraseElementsAlongPath(
        strokesRef.current,
        fromWorldPoint,
        toWorldPoint,
        worldEraserSize
      );

      if (changed) {
        didEraseChangeRef.current = true;
        strokesRef.current = nextElements;
        scheduleRedraw();
      }
    },
    [scheduleRedraw]
  );

  const startErasingAt = useCallback(
    (worldPoint) => {
      if (toolRef.current !== 'eraser' || !worldPoint) return;

      isErasingRef.current = true;
      didEraseChangeRef.current = false;
      lastEraserPointRef.current = worldPoint;
      applyEraseBetween(worldPoint, worldPoint);
    },
    [applyEraseBetween]
  );

  const continueErasingAt = useCallback(
    (worldPoint) => {
      if (!isErasingRef.current || toolRef.current !== 'eraser' || !worldPoint) {
        return;
      }

      const prevPoint = lastEraserPointRef.current || worldPoint;
      lastEraserPointRef.current = worldPoint;
      applyEraseBetween(prevPoint, worldPoint);
    },
    [applyEraseBetween]
  );

  const updateSelectHoverCursor = useCallback((worldPoint) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (isSpacePanningRef.current || panStateRef.current.active) {
      canvas.style.cursor = panStateRef.current.active ? 'grabbing' : 'grab';
      return;
    }
    if (toolRef.current !== 'select' || !worldPoint) {
      canvas.style.cursor = '';
      return;
    }

    if (selectionModeRef.current === 'moving') {
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (selectionModeRef.current === 'marquee') {
      canvas.style.cursor = 'crosshair';
      return;
    }

    const currentZoom = viewportRef.current.zoom;
    const currentSelectedIds = selectedIdsRef.current;
    if (currentSelectedIds.length > 0) {
      const selectedSet = new Set(currentSelectedIds);
      const selectedElements = strokesRef.current.filter((el) =>
        selectedSet.has(el.id)
      );
      const hasLocked = selectedElements.some((el) => Boolean(el.locked));
      if (!hasLocked) {
        const bounds = getSelectionBounds(
          strokesRef.current,
          currentSelectedIds,
          ctxRef.current
        );
        const handleHit = hitTestSelectionHandle(
          selectedElements,
          bounds,
          worldPoint,
          currentZoom
        );
        if (handleHit) {
          canvas.style.cursor = handleHit.cursor;
          return;
        }
      }
    }

    const topHit = findTopElementAtPoint(
      strokesRef.current,
      worldPoint,
      ctxRef.current,
      currentZoom
    );
    canvas.style.cursor = topHit ? (topHit.locked ? 'default' : 'move') : '';
  }, []);

  const startSelectionAt = useCallback(
    (worldPoint, shiftKey, isTouch = false) => {
      if (toolRef.current !== 'select' || !worldPoint) return;

      const touchHitRadius = isTouch ? 18 : undefined;
      const touchElementTolerance = isTouch ? 16 : undefined;
      const currentZoom = viewportRef.current.zoom;
      const currentSelectedIds = selectedIdsRef.current;
      if (currentSelectedIds.length > 0) {
        const selectedSet = new Set(currentSelectedIds);
        const selectedElements = strokesRef.current.filter((el) =>
          selectedSet.has(el.id)
        );
        const hasLocked = selectedElements.some((el) => Boolean(el.locked));
        if (!hasLocked) {
          const bounds = getSelectionBounds(
            strokesRef.current,
            currentSelectedIds,
            ctxRef.current
          );
          const handleHit = hitTestSelectionHandle(
            selectedElements,
            bounds,
            worldPoint,
            currentZoom,
            touchHitRadius
          );

          if (handleHit && bounds) {
            selectionModeRef.current = 'resizing';
            dragSnapshotRef.current = strokesRef.current;
            dragStartPointRef.current = worldPoint;
            dragLastPointRef.current = worldPoint;
            resizeInitialBoundsRef.current = bounds;
            resizeHandleRef.current = handleHit.id;
            didTransformRef.current = false;
            shiftKeyRef.current = Boolean(shiftKey);
            return;
          }
        }
      }

      const hitElement = findTopElementAtPoint(
        strokesRef.current,
        worldPoint,
        ctxRef.current,
        currentZoom,
        touchElementTolerance
      );

      if (hitElement) {
        const expandedHitIds = expandSelectionWithGroups(strokesRef.current, [
          hitElement.id,
        ]);
        let nextSelectedIds = currentSelectedIds;

        if (shiftKey) {
          if (currentSelectedIds.includes(hitElement.id)) {
            const removeSet = new Set(expandedHitIds);
            nextSelectedIds = currentSelectedIds.filter(
              (id) => !removeSet.has(id)
            );
            selectedIdsRef.current = nextSelectedIds;
            onSelectionChange?.(nextSelectedIds);
            redrawNow();
            return;
          }
          nextSelectedIds = Array.from(
            new Set([...currentSelectedIds, ...expandedHitIds])
          );
          selectedIdsRef.current = nextSelectedIds;
          onSelectionChange?.(nextSelectedIds);
        } else if (!currentSelectedIds.includes(hitElement.id)) {
          nextSelectedIds = expandedHitIds;
          selectedIdsRef.current = nextSelectedIds;
          onSelectionChange?.(nextSelectedIds);
        }

        const nextSelectedSet = new Set(nextSelectedIds);
        const nextSelectedElements = strokesRef.current.filter((el) =>
          nextSelectedSet.has(el.id)
        );
        const allLocked =
          nextSelectedElements.length > 0 &&
          nextSelectedElements.every((el) => Boolean(el.locked));

        if (allLocked) {
          if (canvasRef.current) {
            canvasRef.current.style.cursor = 'default';
          }
          redrawNow();
          return;
        }

        selectionModeRef.current = 'moving';
        dragSnapshotRef.current = strokesRef.current;
        dragStartPointRef.current = worldPoint;
        dragLastPointRef.current = worldPoint;
        didTransformRef.current = false;
        if (canvasRef.current) {
          canvasRef.current.style.cursor = 'grabbing';
        }
        redrawNow();
        return;
      }

      // Empty canvas click: deselect unless Shift is held, then start marquee selection
      if (!shiftKey && currentSelectedIds.length > 0) {
        selectedIdsRef.current = [];
        onSelectionChange?.([]);
      }

      selectionModeRef.current = 'marquee';
      dragStartPointRef.current = worldPoint;
      marqueeShiftRef.current = Boolean(shiftKey);
      marqueeRectRef.current = {
        x: worldPoint.x,
        y: worldPoint.y,
        width: 0,
        height: 0,
      };
      redrawNow();
    },
    [onSelectionChange, redrawNow]
  );

  const continueSelectionAt = useCallback(
    (worldPoint, shiftKey) => {
      if (toolRef.current !== 'select' || !worldPoint) return;

      const mode = selectionModeRef.current;
      if (!mode) {
        updateSelectHoverCursor(worldPoint);
        return;
      }

      const currentZoom = viewportRef.current.zoom;

      if (mode === 'moving' && dragSnapshotRef.current && dragStartPointRef.current) {
        const dx = worldPoint.x - dragStartPointRef.current.x;
        const dy = worldPoint.y - dragStartPointRef.current.y;
        if (Math.hypot(dx, dy) * currentZoom >= 1) {
          didTransformRef.current = true;
        }
        dragLastPointRef.current = worldPoint;
        strokesRef.current = moveElementsByIds(
          dragSnapshotRef.current,
          selectedIdsRef.current,
          dx,
          dy
        );
        scheduleRedraw();
        return;
      }

      if (
        mode === 'resizing' &&
        dragSnapshotRef.current &&
        dragStartPointRef.current &&
        resizeInitialBoundsRef.current &&
        resizeHandleRef.current
      ) {
        if (
          Math.hypot(
            worldPoint.x - dragStartPointRef.current.x,
            worldPoint.y - dragStartPointRef.current.y
          ) *
            currentZoom >=
          1
        ) {
          didTransformRef.current = true;
        }
        dragLastPointRef.current = worldPoint;
        shiftKeyRef.current = Boolean(shiftKey);
        strokesRef.current = resizeElementsByHandle(
          dragSnapshotRef.current,
          selectedIdsRef.current,
          resizeInitialBoundsRef.current,
          resizeHandleRef.current,
          dragStartPointRef.current,
          worldPoint,
          shiftKeyRef.current,
          ctxRef.current
        );
        scheduleRedraw();
        return;
      }

      if (mode === 'marquee' && dragStartPointRef.current) {
        marqueeRectRef.current = normalizeRect(
          dragStartPointRef.current,
          worldPoint
        );
        scheduleRedraw();
      }
    },
    [scheduleRedraw, updateSelectHoverCursor]
  );

  const startPanningAt = useCallback(
    (screenPoint, mode) => {
      if (!screenPoint) return;
      panStateRef.current = {
        active: true,
        lastScreenPoint: screenPoint,
        mode,
      };
      if (canvasRef.current) {
        canvasRef.current.style.cursor = 'grabbing';
      }
      updateEraserCursor(null);
    },
    [updateEraserCursor]
  );

  const continuePanningAt = useCallback(
    (screenPoint) => {
      if (!panStateRef.current.active || !screenPoint) return false;
      const last = panStateRef.current.lastScreenPoint || screenPoint;
      const dx = screenPoint.x - last.x;
      const dy = screenPoint.y - last.y;
      panStateRef.current.lastScreenPoint = screenPoint;

      if (dx !== 0 || dy !== 0) {
        applyViewportUpdate(panViewport(viewportRef.current, dx, dy));
      }
      return true;
    },
    [applyViewportUpdate]
  );

  const handleMouseDown = useCallback(
    (event) => {
      const {screenPoint, worldPoint} = emitCoordinates(event);

      // Middle mouse button pan works regardless of active tool
      if (event.button === 1) {
        event.preventDefault();
        startPanningAt(screenPoint, 'middle');
        return;
      }

      if (event.button !== 0) return;

      // Temporary Space + Drag pan or dedicated Hand tool
      if (isSpacePanningRef.current || toolRef.current === 'hand') {
        event.preventDefault();
        startPanningAt(
          screenPoint,
          isSpacePanningRef.current ? 'space' : 'hand'
        );
        return;
      }

      updateEraserCursor(screenPoint);

      // If an inline text editor was active, outside click just closes it without starting a new action
      if (editingTextIdRef.current) {
        return;
      }

      if (toolRef.current === 'select') {
        startSelectionAt(worldPoint, event.shiftKey);
        return;
      }

      if (toolRef.current === 'text') {
        event.preventDefault();
        if (worldPoint && onTextClick) {
          const textTolerance = 6 / Math.max(0.1, viewportRef.current.zoom);
          const existing = findTextElementAtPoint(
            strokesRef.current,
            worldPoint,
            ctxRef.current,
            textTolerance
          );
          onTextClick(worldPoint, existing, sizeRef.current);
        }
        return;
      }

      if (toolRef.current === 'pencil') {
        startDrawingAt(worldPoint);
      } else if (isShapeTool(toolRef.current)) {
        startShapeAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'eraser') {
        startErasingAt(worldPoint);
      }
    },
    [
      emitCoordinates,
      onTextClick,
      startDrawingAt,
      startErasingAt,
      startPanningAt,
      startSelectionAt,
      startShapeAt,
      updateEraserCursor,
    ]
  );

  const handleMouseMove = useCallback(
    (event) => {
      const {screenPoint, worldPoint} = emitCoordinates(event);

      if (continuePanningAt(screenPoint)) {
        return;
      }

      updateEraserCursor(screenPoint);

      if (isSpacePanningRef.current) {
        if (canvasRef.current) {
          canvasRef.current.style.cursor = 'grab';
        }
        return;
      }

      if (toolRef.current === 'select') {
        continueSelectionAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'pencil') {
        continueDrawingAt(worldPoint);
      } else if (isShapeTool(toolRef.current)) {
        continueShapeAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'eraser') {
        continueErasingAt(worldPoint);
      }
    },
    [
      continueDrawingAt,
      continueErasingAt,
      continuePanningAt,
      continueSelectionAt,
      continueShapeAt,
      emitCoordinates,
      updateEraserCursor,
    ]
  );

  const handleMouseUp = useCallback(
    (event) => {
      const {screenPoint, worldPoint} = emitCoordinates(event);

      if (panStateRef.current.active) {
        stopPanning();
        if (toolRef.current === 'select') {
          updateSelectHoverCursor(worldPoint);
        }
        return;
      }

      if (isDrawingShapeRef.current && worldPoint) {
        continueShapeAt(worldPoint, event.shiftKey);
      }
      updateEraserCursor(screenPoint);
      stopActiveInteraction();
      if (toolRef.current === 'select') {
        updateSelectHoverCursor(worldPoint);
      }
    },
    [
      continueShapeAt,
      emitCoordinates,
      stopActiveInteraction,
      stopPanning,
      updateEraserCursor,
      updateSelectHoverCursor,
    ]
  );

  const handleMouseLeave = useCallback(() => {
    lastPointerPosRef.current = null;
    updateEraserCursor(null);
    stopActiveInteraction();
    if (canvasRef.current) {
      canvasRef.current.style.cursor = isSpacePanningRef.current ? 'grab' : '';
    }
    if (onCoordinatesChange) {
      onCoordinatesChange(null);
    }
  }, [onCoordinatesChange, stopActiveInteraction, updateEraserCursor]);

  const handleDoubleClick = useCallback(
    (event) => {
      if (
        toolRef.current !== 'select' ||
        editingTextIdRef.current ||
        isSpacePanningRef.current
      ) {
        return;
      }
      const {worldPoint} = emitCoordinates(event);
      if (!worldPoint || !onTextClick) return;
      const textTolerance = 6 / Math.max(0.1, viewportRef.current.zoom);
      const existingText = findTextElementAtPoint(
        strokesRef.current,
        worldPoint,
        ctxRef.current,
        textTolerance
      );
      if (existingText) {
        onSelectionChange?.([existingText.id]);
        onTextClick(worldPoint, existingText, sizeRef.current);
      }
    },
    [emitCoordinates, onSelectionChange, onTextClick]
  );

  const handleTouchStart = useCallback(
    (event) => {
      // 2-finger pinch zoom + simultaneous pan
      if (event.touches?.length >= 2) {
        cancelUncommittedDrawings();
        stopPanning();
        ignoreSingleTouchUntilReleaseRef.current = true;
        pinchStateRef.current = getTouchPairMetrics(
          event.touches,
          canvasRef.current
        );
        updateEraserCursor(null);
        return;
      }

      if (ignoreSingleTouchUntilReleaseRef.current) {
        return;
      }

      const {screenPoint, worldPoint} = emitCoordinates(event);

      if (toolRef.current === 'hand' || isSpacePanningRef.current) {
        startPanningAt(screenPoint, 'touch');
        return;
      }

      updateEraserCursor(screenPoint);

      if (editingTextIdRef.current) {
        return;
      }

      if (toolRef.current === 'select') {
        const now = Date.now();
        const prevTap = lastTouchTapRef.current;
        const isDoubleTap =
          screenPoint &&
          prevTap.screenPoint &&
          now - prevTap.time <= 320 &&
          Math.hypot(
            screenPoint.x - prevTap.screenPoint.x,
            screenPoint.y - prevTap.screenPoint.y
          ) <= 24;

        lastTouchTapRef.current = {time: now, screenPoint};

        if (isDoubleTap && worldPoint && onTextClick) {
          const textTolerance = 14 / Math.max(0.1, viewportRef.current.zoom);
          const existingText = findTextElementAtPoint(
            strokesRef.current,
            worldPoint,
            ctxRef.current,
            textTolerance
          );
          if (existingText) {
            lastTouchTapRef.current = {time: 0, screenPoint: null};
            onSelectionChange?.([existingText.id]);
            onTextClick(worldPoint, existingText, sizeRef.current);
            return;
          }
        }

        startSelectionAt(worldPoint, event.shiftKey, true);
        return;
      }

      if (toolRef.current === 'text') {
        if (worldPoint && onTextClick) {
          const textTolerance = 14 / Math.max(0.1, viewportRef.current.zoom);
          const existing = findTextElementAtPoint(
            strokesRef.current,
            worldPoint,
            ctxRef.current,
            textTolerance
          );
          onTextClick(worldPoint, existing, sizeRef.current);
        }
        return;
      }

      if (toolRef.current === 'pencil') {
        startDrawingAt(worldPoint);
      } else if (isShapeTool(toolRef.current)) {
        startShapeAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'eraser') {
        startErasingAt(worldPoint);
      }
    },
    [
      cancelUncommittedDrawings,
      emitCoordinates,
      onSelectionChange,
      onTextClick,
      startDrawingAt,
      startErasingAt,
      startPanningAt,
      startSelectionAt,
      startShapeAt,
      stopPanning,
      updateEraserCursor,
    ]
  );

  const handleTouchMove = useCallback(
    (event) => {
      if (event.touches?.length >= 2) {
        const nextPinch = getTouchPairMetrics(event.touches, canvasRef.current);
        if (!nextPinch) return;

        if (!pinchStateRef.current) {
          pinchStateRef.current = nextPinch;
          return;
        }

        const prevPinch = pinchStateRef.current;
        const dx = nextPinch.center.x - prevPinch.center.x;
        const dy = nextPinch.center.y - prevPinch.center.y;
        const scaleRatio = nextPinch.distance / Math.max(1, prevPinch.distance);

        const panned = panViewport(viewportRef.current, dx, dy);
        const zoomed = zoomAtPoint(
          panned,
          clampZoom(panned.zoom * scaleRatio),
          nextPinch.center
        );

        pinchStateRef.current = nextPinch;
        applyViewportUpdate(zoomed);
        return;
      }

      if (ignoreSingleTouchUntilReleaseRef.current) {
        return;
      }

      const {screenPoint, worldPoint} = emitCoordinates(event);

      if (continuePanningAt(screenPoint)) {
        return;
      }

      updateEraserCursor(screenPoint);
      if (toolRef.current === 'select') {
        continueSelectionAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'pencil') {
        continueDrawingAt(worldPoint);
      } else if (isShapeTool(toolRef.current)) {
        continueShapeAt(worldPoint, event.shiftKey);
      } else if (toolRef.current === 'eraser') {
        continueErasingAt(worldPoint);
      }
    },
    [
      applyViewportUpdate,
      continueDrawingAt,
      continueErasingAt,
      continuePanningAt,
      continueSelectionAt,
      continueShapeAt,
      emitCoordinates,
      updateEraserCursor,
    ]
  );

  const handleTouchEnd = useCallback(
    (event) => {
      if (event.touches && event.touches.length > 0) {
        if (event.touches.length < 2) {
          pinchStateRef.current = null;
        }
        return;
      }

      pinchStateRef.current = null;
      ignoreSingleTouchUntilReleaseRef.current = false;
      lastPointerPosRef.current = null;
      updateEraserCursor(null);
      stopActiveInteraction();
      if (onCoordinatesChange) {
        onCoordinatesChange(null);
      }
    },
    [onCoordinatesChange, stopActiveInteraction, updateEraserCursor]
  );

  const handleContextMenu = useCallback(
    (event) => {
      event.preventDefault();
      if (editingTextIdRef.current) return;

      const {worldPoint} = emitCoordinates(event);
      if (worldPoint) {
        const hitElement = findTopElementAtPoint(
          strokesRef.current,
          worldPoint,
          ctxRef.current,
          viewportRef.current.zoom
        );
        if (hitElement && !selectedIdsRef.current.includes(hitElement.id)) {
          const expandedIds = expandSelectionWithGroups(strokesRef.current, [
            hitElement.id,
          ]);
          selectedIdsRef.current = expandedIds;
          onSelectionChange?.(expandedIds);
          redrawNow();
        }
      }

      onCanvasContextMenuRef.current?.({
        x: event.clientX,
        y: event.clientY,
        worldPoint,
      });
    },
    [emitCoordinates, onSelectionChange, redrawNow]
  );

  return {
    canvasRef,
    containerRef,
    eraserCursorRef,
    ctxRef,
    canvasMetrics,
    canvasHandlers: {
      onMouseDown: handleMouseDown,
      onMouseMove: handleMouseMove,
      onMouseUp: handleMouseUp,
      onMouseLeave: handleMouseLeave,
      onContextMenu: handleContextMenu,
      onAuxClick: (event) => {
        if (event.button === 1) event.preventDefault();
      },
      onDoubleClick: handleDoubleClick,
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchEnd,
    },
  };
}
