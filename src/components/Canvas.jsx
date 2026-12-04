import useCanvas from '../hooks/useCanvas.js';
import {getCursorClassForTool} from '../utils/canvasUtils.js';
import TextEditor from './TextEditor.jsx';

const CANVAS_BG_CLASS_MAP = {
  '#ffffff': 'bg-white dark:bg-slate-900',
  '#f8fafc': 'bg-slate-50 dark:bg-slate-900',
  '#fefce8': 'bg-[#fefce8] dark:bg-slate-900',
  '#f0fdf4': 'bg-[#f0fdf4] dark:bg-slate-900',
  '#eff6ff': 'bg-[#eff6ff] dark:bg-slate-900',
  '#0f172a': 'bg-slate-900 dark:bg-slate-950',
};

export default function Canvas({
  strokes,
  activeTool,
  strokeColor,
  fillColor,
  strokeWidth,
  strokeStyle,
  opacity,
  eraserSize,
  selectedIds,
  onSelectionChange,
  editingText,
  onTextClick,
  onChangeTextDraft,
  onFinishTextEdit,
  onToggleTextBold,
  onToggleTextItalic,
  viewport,
  onViewportChange,
  isSpacePanning,
  theme,
  boardBackground = '#ffffff',
  showGrid,
  gridVariant,
  onCommitStrokes,
  onCoordinatesChange,
  onDrawingActiveChange,
  onCanvasResize,
  onCanvasContextMenu,
  children,
}) {
  const {
    canvasRef,
    containerRef,
    eraserCursorRef,
    canvasMetrics,
    canvasHandlers,
  } = useCanvas({
    strokes,
    activeTool,
    strokeColor,
    fillColor,
    strokeWidth,
    strokeStyle,
    opacity,
    eraserSize,
    selectedIds,
    onSelectionChange,
    editingTextId: editingText?.id || null,
    onTextClick,
    viewport,
    onViewportChange,
    isSpacePanning,
    showGrid,
    gridVariant,
    isDark: theme === 'dark' || boardBackground === '#0f172a',
    onCommitStrokes,
    onCoordinatesChange,
    onDrawingActiveChange,
    onCanvasResize,
    onCanvasContextMenu,
  });

  const cursorClass = isSpacePanning
    ? 'cursor-grab'
    : getCursorClassForTool(activeTool);

  const canvasBgClass =
    CANVAS_BG_CLASS_MAP[boardBackground] || CANVAS_BG_CLASS_MAP['#ffffff'];

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full rounded-2xl ${canvasBgClass} border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-colors duration-150`}
    >
      {/* Interactive HTML5 Canvas Surface (renders world-aligned adaptive grid + drawings) */}
      <canvas
        ref={canvasRef}
        aria-label="SidBoard whiteboard canvas"
        className={`relative z-10 block h-full w-full touch-none ${cursorClass}`}
        {...canvasHandlers}
      />

      {/* Inline Multi-Line Canvas Text Editor */}
      {editingText && (
        <TextEditor
          editingText={editingText}
          viewport={viewport}
          containerWidth={canvasMetrics.width}
          containerHeight={canvasMetrics.height}
          onChangeText={onChangeTextDraft}
          onFinish={onFinishTextEdit}
          onToggleBold={onToggleTextBold}
          onToggleItalic={onToggleTextItalic}
        />
      )}

      {/* Dynamic Circular Eraser Cursor Overlay (updated via ref with zero re-renders) */}
      {activeTool === 'eraser' && !isSpacePanning && (
        <div
          ref={eraserCursorRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-20 flex items-center justify-center rounded-full border border-slate-700/85 dark:border-slate-200/85 bg-slate-900/5 dark:bg-white/10 shadow-[0_0_0_1px_rgba(255,255,255,0.65)] dark:shadow-[0_0_0_1px_rgba(15,23,42,0.75)] opacity-0 transition-opacity duration-75"
        >
          <span className="h-1 w-1 rounded-full bg-rose-500/80 dark:bg-rose-400/90" />
        </div>
      )}

      {/* Optional Non-Blocking Empty State / Overlay */}
      {children && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}
