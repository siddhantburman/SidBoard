import {useEffect, useRef, useState} from 'react';
import {Check, ChevronDown, Grid3x3, Maximize2, Minus, Plus} from 'lucide-react';
import {ZOOM_PRESETS} from '../utils/viewportUtils.js';
import Tooltip from './Tooltip.jsx';

export default function BottomToolbar({
  zoom,
  onZoomIn,
  onZoomOut,
  onSelectZoomPercent,
  onResetZoom,
  onFitToScreen,
  showGrid,
  onToggleGrid,
}) {
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isPresetMenuOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsPresetMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsPresetMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPresetMenuOpen]);

  return (
    <div
      role="toolbar"
      aria-label="Canvas view controls"
      className="fixed md:absolute z-20 bottom-2.5 md:bottom-4 left-1/2 -translate-x-1/2 short-landscape:left-auto short-landscape:right-3 short-landscape:translate-x-0 max-w-[calc(100vw-16px)]"
    >
      <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 shadow-sm p-1">
        <Tooltip label="Zoom out" shortcut="-" position="top">
          <button
            type="button"
            onClick={onZoomOut}
            disabled={zoom <= 10}
            aria-label="Zoom out"
            className="inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Minus className="h-4 w-4" />
          </button>
        </Tooltip>

        <div ref={dropdownRef} className="relative">
          <Tooltip label="Zoom presets & reset" position="top">
            <button
              type="button"
              onClick={() => setIsPresetMenuOpen((prev) => !prev)}
              aria-label={`Current zoom ${zoom}%, open zoom presets`}
              aria-haspopup="menu"
              aria-expanded={isPresetMenuOpen}
              className="inline-flex h-10 md:h-8 min-w-[3.5rem] sm:min-w-[3.75rem] items-center justify-center gap-0.5 rounded-lg px-2 font-mono text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span>{zoom}%</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
          </Tooltip>

          {isPresetMenuOpen && (
            <div
              role="menu"
              aria-label="Zoom presets"
              className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-40 max-w-[calc(100vw-24px)] max-h-[60dvh] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1 z-30"
            >
              {ZOOM_PRESETS.map((preset) => {
                const isCurrent = zoom === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectZoomPercent?.(preset);
                      setIsPresetMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2 sm:py-1.5 font-mono text-xs transition-colors ${
                      isCurrent
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{preset}%</span>
                    {isCurrent && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}

              <div className="my-1 h-px bg-slate-200 dark:bg-slate-800" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onResetZoom();
                  setIsPresetMenuOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span>Reset zoom</span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  Ctrl+0
                </span>
              </button>
            </div>
          )}
        </div>

        <Tooltip label="Zoom in" shortcut="+" position="top">
          <button
            type="button"
            onClick={onZoomIn}
            disabled={zoom >= 500}
            aria-label="Zoom in"
            className="inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Plus className="h-4 w-4" />
          </button>
        </Tooltip>

        <div
          className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5"
          aria-hidden="true"
        />

        <Tooltip label="Fit to screen" shortcut="Shift+1" position="top">
          <button
            type="button"
            onClick={onFitToScreen}
            aria-label="Fit to screen"
            className="inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <Tooltip
          label={showGrid ? 'Hide grid' : 'Show grid'}
          shortcut="G"
          position="top"
        >
          <button
            type="button"
            onClick={onToggleGrid}
            aria-label={showGrid ? 'Hide grid' : 'Show grid'}
            aria-pressed={showGrid}
            className={`inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              showGrid
                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Grid3x3 className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
