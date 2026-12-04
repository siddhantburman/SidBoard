import {useRef, useState} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronRight,
  CopyPlus,
  Eraser,
  Italic,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  ERASER_SIZES,
  FILL_COLORS,
  STROKE_COLORS,
  STROKE_STYLES,
  STROKE_WIDTHS,
  TEXT_ALIGNMENTS,
  TEXT_BACKGROUNDS,
  TEXT_FONT_FAMILIES,
} from '../constants/app.js';
import ColorPicker from './ColorPicker.jsx';
import LayerControls from './LayerControls.jsx';
import Tooltip from './Tooltip.jsx';

export default function PropertiesPanel({
  activeTool,
  isOpen,
  onToggleOpen,
  strokeColor,
  isMixedStrokeColor = false,
  onPreviewStrokeColor,
  onCommitStrokeColor,
  fillColor,
  isMixedFillColor = false,
  onPreviewFillColor,
  onCommitFillColor,
  strokeWidth,
  isMixedStrokeWidth = false,
  onPreviewStrokeWidth,
  onCommitStrokeWidth,
  strokeStyle,
  isMixedStrokeStyle = false,
  onChangeStrokeStyle,
  opacity,
  isMixedOpacity = false,
  onPreviewOpacity,
  onCommitOpacity,
  recentColors = [],
  onBeginBatch,
  onFinishBatch,
  eraserSize,
  onChangeEraserSize,
  textSettings,
  mixedTextKeys = {},
  onChangeTextSetting,
  onPreviewTextSetting,
  onCommitTextSetting,
  isEditingText,
  selectedElements = [],
  layerCapabilities = {},
  onBringToFront,
  onBringForward,
  onSendBackward,
  onSendToBack,
  onLockSelected,
  onUnlockSelected,
  onGroupSelected,
  onUngroupSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onResetProperties,
}) {
  const [swipeOffsetY, setSwipeOffsetY] = useState(0);
  const swipeStartYRef = useRef(null);

  const hasSelection = selectedElements.length > 0;
  const isSingleTextSelection =
    hasSelection &&
    selectedElements.length === 1 &&
    selectedElements[0].type === 'text';
  const isAllTextSelection =
    hasSelection && selectedElements.every((el) => el.type === 'text');

  const isEraser = activeTool === 'eraser';
  const isTextMode =
    activeTool === 'text' || Boolean(isEditingText) || isAllTextSelection;

  const hasStrokedSelection = hasSelection
    ? selectedElements.some((el) => el.type !== 'text')
    : !['eraser', 'text', 'hand', 'select'].includes(activeTool) ||
      activeTool === 'select';
  const hasFillableSelection = hasSelection
    ? selectedElements.some((el) =>
        ['rectangle', 'ellipse', 'diamond'].includes(el.type)
      )
    : ['rectangle', 'ellipse', 'diamond', 'select'].includes(activeTool);
  const hasStrokeStyleSelection = hasSelection
    ? selectedElements.some((el) => el.type !== 'text')
    : !['eraser', 'text', 'hand'].includes(activeTool);

  const hasLocked = Boolean(layerCapabilities.hasLocked);
  const hasUnlocked = Boolean(layerCapabilities.hasUnlocked);

  const singleSelectedLabel =
    selectedElements.length === 1
      ? selectedElements[0].type === 'pencil'
        ? 'Stroke'
        : selectedElements[0].type.charAt(0).toUpperCase() +
          selectedElements[0].type.slice(1)
      : '';

  const panelTitle = isEraser
    ? 'Eraser Settings'
    : Boolean(isEditingText) || activeTool === 'text'
      ? 'Text Properties'
      : isSingleTextSelection
        ? 'Text Selected'
        : hasSelection
          ? selectedElements.length === 1
            ? `${singleSelectedLabel} Selected`
            : `${selectedElements.length} Selected`
          : activeTool === 'pencil'
            ? 'Pencil Properties'
            : ['rectangle', 'ellipse', 'diamond', 'line', 'arrow'].includes(
                  activeTool
                )
              ? `${activeTool.charAt(0).toUpperCase() + activeTool.slice(1)} Properties`
              : 'Properties';

  const handleSheetTouchStart = (event) => {
    const touch = event.touches?.[0];
    if (!touch) return;
    swipeStartYRef.current = touch.clientY;
  };

  const handleSheetTouchMove = (event) => {
    if (swipeStartYRef.current === null) return;
    const touch = event.touches?.[0];
    if (!touch) return;
    const deltaY = Math.max(0, touch.clientY - swipeStartYRef.current);
    setSwipeOffsetY(deltaY);
  };

  const handleSheetTouchEnd = () => {
    if (swipeStartYRef.current === null) return;
    const shouldClose = swipeOffsetY >= 56;
    swipeStartYRef.current = null;
    setSwipeOffsetY(0);
    if (shouldClose) {
      onToggleOpen?.();
    }
  };

  if (!isOpen) {
    return (
      <div
        data-keep-text-editor="true"
        className="absolute top-3 right-3 md:top-4 md:right-4 z-20"
      >
        <Tooltip label="Open properties" position="left">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Open properties panel"
            className="inline-flex h-11 min-w-[44px] md:h-10 items-center justify-center gap-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {isEraser ? (
              <Eraser className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            ) : isTextMode ? (
              <Type className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            ) : (
              <SlidersHorizontal className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            )}
            <span className="hidden sm:inline">
              {isEraser ? 'Eraser' : isTextMode ? 'Text' : 'Properties'}
            </span>
          </button>
        </Tooltip>
      </div>
    );
  }

  return (
    <aside
      aria-label="Properties panel"
      data-keep-text-editor="true"
      style={
        swipeOffsetY > 0
          ? {transform: `translateY(${swipeOffsetY}px)`}
          : undefined
      }
      className="fixed inset-x-0 bottom-0 z-30 max-h-[58dvh] short-landscape:max-h-[76dvh] rounded-t-2xl md:rounded-xl md:inset-x-auto md:bottom-auto md:absolute md:top-4 md:right-4 md:w-60 lg:w-64 md:max-h-[calc(100%-5.5rem)] flex flex-col bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 shadow-2xl md:shadow-sm overflow-hidden transition-transform duration-150"
    >
      {/* Mobile Bottom Sheet Drag Handle */}
      <div
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        onTouchCancel={handleSheetTouchEnd}
        className="md:hidden flex justify-center pt-2 pb-1 touch-none cursor-grab shrink-0"
        aria-hidden="true"
      >
        <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
      </div>

      {/* Panel Header */}
      <div
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        onTouchCancel={handleSheetTouchEnd}
        className="flex items-center justify-between px-3.5 py-2 md:py-2.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          {isEraser ? (
            <Eraser className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
          ) : isTextMode ? (
            <Type className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
          ) : (
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
          )}
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {panelTitle}
          </h2>
          {hasLocked && !isEditingText && (
            <span
              title="Locked selection"
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 shrink-0"
            >
              <Lock className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Tooltip
            label={
              isEraser
                ? 'Reset eraser size'
                : isTextMode
                  ? 'Reset text formatting'
                  : 'Reset properties'
            }
            position="bottom"
          >
            <button
              type="button"
              onClick={onResetProperties}
              aria-label={
                isEraser
                  ? 'Reset eraser size'
                  : isTextMode
                    ? 'Reset text formatting'
                    : 'Reset properties'
              }
              className="inline-flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Close properties" position="left">
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Close properties panel"
              className="inline-flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="h-4 w-4 md:hidden" />
              <ChevronRight className="hidden md:block h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Scrollable Controls */}
      <div className="p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-3.5 space-y-4 overflow-y-auto">
        {isEraser ? (
          <>
            {/* Eraser Size Preview & Slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="eraser-size-slider"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Eraser size
                </label>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  {eraserSize}px
                </span>
              </div>

              <div className="mb-3 flex h-20 items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <div
                  aria-hidden="true"
                  className="rounded-full border border-slate-700/80 dark:border-slate-200/80 bg-slate-900/5 dark:bg-white/10 flex items-center justify-center transition-all duration-100"
                  style={{width: `${eraserSize}px`, height: `${eraserSize}px`}}
                >
                  <span className="h-1 w-1 rounded-full bg-rose-500/80 dark:bg-rose-400" />
                </div>
              </div>

              <input
                id="eraser-size-slider"
                type="range"
                min={6}
                max={80}
                step={2}
                value={eraserSize}
                onChange={(e) => onChangeEraserSize(Number(e.target.value))}
                className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700 accent-indigo-600 dark:accent-indigo-400"
              />
            </div>

            {/* Eraser Size Presets */}
            <div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Size presets
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ERASER_SIZES.map((preset) => {
                  const isSelected = eraserSize === preset.value;
                  const previewDotSize = Math.max(6, Math.round(preset.value / 3));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeEraserSize(preset.value)}
                      aria-label={`${preset.label} eraser (${preset.value}px)`}
                      aria-pressed={isSelected}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="inline-flex h-5 w-5 items-center justify-center shrink-0"
                          aria-hidden="true"
                        >
                          <span
                            className="rounded-full border border-current bg-current/15"
                            style={{
                              width: `${previewDotSize}px`,
                              height: `${previewDotSize}px`,
                            }}
                          />
                        </span>
                        <span className="truncate">{preset.label}</span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75 shrink-0 ml-1">
                        {preset.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : isTextMode && textSettings ? (
          <>
            {/* Text Color */}
            <ColorPicker
              label="Color"
              value={textSettings.color}
              isMixed={Boolean(mixedTextKeys.color)}
              presets={STROKE_COLORS}
              recentColors={recentColors}
              allowTransparent={false}
              onBeginBatch={onBeginBatch}
              onPreviewColor={(val) => onPreviewTextSetting?.('color', val)}
              onCommitColor={(val) => onCommitTextSetting?.('color', val)}
              onFinishBatch={() => onFinishBatch?.('Change text color')}
            />

            {/* Font Family & Font Size */}
            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-3">
                <label
                  htmlFor="text-font-family"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Font family
                </label>
                <select
                  id="text-font-family"
                  value={textSettings.fontFamily}
                  onChange={(e) =>
                    onChangeTextSetting('fontFamily', e.target.value)
                  }
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {TEXT_FONT_FAMILIES.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label
                  htmlFor="text-font-size"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Size
                </label>
                <div className="relative flex items-center">
                  <input
                    id="text-font-size"
                    type="number"
                    min={8}
                    max={144}
                    step={1}
                    value={textSettings.fontSize}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      if (!Number.isNaN(next)) {
                        onChangeTextSetting(
                          'fontSize',
                          Math.max(8, Math.min(144, next))
                        );
                      }
                    }}
                    aria-label="Font size in pixels"
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-2 pr-6 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <span className="pointer-events-none absolute right-2 text-[10px] font-mono text-slate-400 dark:text-slate-500">
                    px
                  </span>
                </div>
              </div>
            </div>

            {/* Bold, Italic & Alignment */}
            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Style
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeTextSetting('bold', !textSettings.bold)
                    }
                    aria-label="Toggle bold"
                    aria-pressed={textSettings.bold}
                    title="Bold (Ctrl+B)"
                    className={`flex h-8 items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      textSettings.bold
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bold className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeTextSetting('italic', !textSettings.italic)
                    }
                    aria-label="Toggle italic"
                    aria-pressed={textSettings.italic}
                    title="Italic (Ctrl+I)"
                    className={`flex h-8 items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      textSettings.italic
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Italic className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              <div className="col-span-3">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Align
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {TEXT_ALIGNMENTS.map((item) => {
                    const isSelected =
                      !mixedTextKeys.align && textSettings.align === item.id;
                    const AlignIcon =
                      item.id === 'center'
                        ? AlignCenter
                        : item.id === 'right'
                          ? AlignRight
                          : AlignLeft;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChangeTextSetting('align', item.id)}
                        aria-label={`Align ${item.label}`}
                        aria-pressed={isSelected}
                        title={`Align ${item.label}`}
                        className={`flex h-8 items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <AlignIcon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Text Background */}
            <ColorPicker
              label="Background"
              value={textSettings.background}
              isMixed={Boolean(mixedTextKeys.background)}
              presets={TEXT_BACKGROUNDS}
              recentColors={recentColors}
              allowTransparent
              onBeginBatch={onBeginBatch}
              onPreviewColor={(val) =>
                onPreviewTextSetting?.('background', val)
              }
              onCommitColor={(val) =>
                onCommitTextSetting?.('background', val)
              }
              onFinishBatch={() => onFinishBatch?.('Change text background')}
            />

            {/* Line Spacing Slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="text-line-spacing"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Line spacing
                </label>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  {Number(textSettings.lineSpacing).toFixed(1)}
                </span>
              </div>
              <input
                id="text-line-spacing"
                type="range"
                min={1.0}
                max={2.4}
                step={0.1}
                value={textSettings.lineSpacing}
                onPointerDown={() => onBeginBatch?.()}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (onPreviewTextSetting) {
                    onPreviewTextSetting('lineSpacing', val);
                  } else {
                    onChangeTextSetting('lineSpacing', val);
                  }
                }}
                onPointerUp={() => onFinishBatch?.('Change line spacing')}
                onBlur={() => onFinishBatch?.('Change line spacing')}
                className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700 accent-indigo-600 dark:accent-indigo-400"
              />
            </div>

            {/* Opacity Slider (0% - 100%) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="text-opacity-slider"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Opacity
                </label>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  {isMixedOpacity ? 'Mixed' : `${opacity}%`}
                </span>
              </div>
              <input
                id="text-opacity-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={opacity}
                onPointerDown={() => onBeginBatch?.()}
                onChange={(e) => onPreviewOpacity(Number(e.target.value))}
                onPointerUp={() => onFinishBatch?.('Change opacity')}
                onBlur={() => onFinishBatch?.('Change opacity')}
                className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700 accent-indigo-600 dark:accent-indigo-400"
              />
            </div>
          </>
        ) : (
          <>
            {/* Stroke Color */}
            {hasStrokedSelection && (
              <ColorPicker
                label="Stroke"
                value={strokeColor}
                isMixed={isMixedStrokeColor}
                presets={STROKE_COLORS}
                recentColors={recentColors}
                allowTransparent={false}
                onBeginBatch={onBeginBatch}
                onPreviewColor={onPreviewStrokeColor}
                onCommitColor={onCommitStrokeColor}
                onFinishBatch={() => onFinishBatch?.('Change stroke color')}
              />
            )}

            {/* Fill Color */}
            {hasFillableSelection && (
              <ColorPicker
                label="Fill"
                value={fillColor}
                isMixed={isMixedFillColor}
                presets={FILL_COLORS}
                recentColors={recentColors}
                allowTransparent
                onBeginBatch={onBeginBatch}
                onPreviewColor={onPreviewFillColor}
                onCommitColor={onCommitFillColor}
                onFinishBatch={() => onFinishBatch?.('Change fill color')}
              />
            )}

            {/* Stroke Width (Presets + Slider + Numeric Input) */}
            {hasStrokedSelection && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Stroke width
                    </span>
                    {isMixedStrokeWidth && (
                      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
                        Mixed
                      </span>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={1}
                      max={32}
                      step={1}
                      value={strokeWidth}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (!Number.isNaN(next)) {
                          onCommitStrokeWidth(
                            Math.max(1, Math.min(32, Math.round(next)))
                          );
                        }
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label="Stroke width in pixels"
                      className="w-14 h-6 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-1.5 pr-5 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      px
                    </span>
                  </div>
                </div>

                <input
                  type="range"
                  min={1}
                  max={24}
                  step={1}
                  value={Math.min(24, strokeWidth)}
                  onPointerDown={() => onBeginBatch?.()}
                  onChange={(e) => onPreviewStrokeWidth(Number(e.target.value))}
                  onPointerUp={() => onFinishBatch?.('Change stroke width')}
                  onBlur={() => onFinishBatch?.('Change stroke width')}
                  aria-label="Stroke width slider"
                  className="w-full h-1.5 mb-2.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700 accent-indigo-600 dark:accent-indigo-400"
                />

                <div className="grid grid-cols-3 gap-1.5">
                  {STROKE_WIDTHS.map((option) => {
                    const isSelected =
                      !isMixedStrokeWidth && strokeWidth === option.value;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => onCommitStrokeWidth(option.value)}
                        aria-label={`${option.label} stroke width`}
                        aria-pressed={isSelected}
                        className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-1.5 px-2 text-[11px] font-mono transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className="w-6 rounded-full bg-current"
                          style={{
                            height: `${Math.min(8, Math.max(1, option.value))}px`,
                          }}
                          aria-hidden="true"
                        />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stroke Style */}
            {hasStrokeStyleSelection && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Stroke style
                  </span>
                  {isMixedStrokeStyle && (
                    <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
                      Mixed
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {STROKE_STYLES.map((styleOption) => {
                    const isSelected =
                      !isMixedStrokeStyle && strokeStyle === styleOption.id;
                    return (
                      <button
                        key={styleOption.id}
                        type="button"
                        onClick={() => onChangeStrokeStyle(styleOption.id)}
                        aria-label={`${styleOption.label} stroke style`}
                        aria-pressed={isSelected}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <svg
                          viewBox="0 0 28 4"
                          className="w-7 h-1 text-current"
                          aria-hidden="true"
                        >
                          <line
                            x1="1"
                            y1="2"
                            x2="27"
                            y2="2"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeDasharray={
                              styleOption.id === 'dashed'
                                ? '6 4'
                                : styleOption.id === 'dotted'
                                  ? '1 5'
                                  : undefined
                            }
                          />
                        </svg>
                        <span>{styleOption.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Opacity Slider (0% - 100%) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="opacity-slider"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Opacity
                </label>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  {isMixedOpacity ? 'Mixed' : `${opacity}%`}
                </span>
              </div>
              <input
                id="opacity-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={opacity}
                onPointerDown={() => onBeginBatch?.()}
                onChange={(e) => onPreviewOpacity(Number(e.target.value))}
                onPointerUp={() => onFinishBatch?.('Change opacity')}
                onBlur={() => onFinishBatch?.('Change opacity')}
                className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700 accent-indigo-600 dark:accent-indigo-400"
              />
            </div>
          </>
        )}

        {/* Layer Management, Lock & Group Controls */}
        {hasSelection && !isEditingText && (
          <LayerControls
            canBringForward={layerCapabilities.canBringForward}
            canSendBackward={layerCapabilities.canSendBackward}
            hasLocked={hasLocked}
            hasUnlocked={hasUnlocked}
            canGroup={layerCapabilities.canGroup}
            canUngroup={layerCapabilities.canUngroup}
            onBringToFront={onBringToFront}
            onBringForward={onBringForward}
            onSendBackward={onSendBackward}
            onSendToBack={onSendToBack}
            onLock={onLockSelected}
            onUnlock={onUnlockSelected}
            onGroup={onGroupSelected}
            onUngroup={onUngroupSelected}
          />
        )}

        {/* Quick Actions when objects are selected */}
        {hasSelection && !isEditingText && (
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onDuplicateSelected}
              aria-label="Duplicate selected"
              title="Duplicate (Ctrl+D)"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <CopyPlus className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              disabled={!hasUnlocked}
              aria-label="Delete selected"
              title={
                hasUnlocked
                  ? 'Delete (Del / Backspace)'
                  : 'Unlock objects before deleting'
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
