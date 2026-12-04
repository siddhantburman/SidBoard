import {useEffect, useState} from 'react';
import {Palette} from 'lucide-react';
import {normalizeHexColor} from '../utils/propertyUtils.js';

export default function ColorPicker({
  label,
  value = '#1e1e1e',
  isMixed = false,
  presets = [],
  recentColors = [],
  allowTransparent = false,
  onPreviewColor,
  onCommitColor,
  onBeginBatch,
  onFinishBatch,
}) {
  const normalizedCurrent =
    value === 'transparent'
      ? 'transparent'
      : normalizeHexColor(value) || '#1e1e1e';

  const [hexDraft, setHexDraft] = useState(
    normalizedCurrent === 'transparent'
      ? ''
      : normalizedCurrent.toUpperCase()
  );
  const [isEditingHex, setIsEditingHex] = useState(false);

  useEffect(() => {
    if (!isEditingHex) {
      setHexDraft(
        normalizedCurrent === 'transparent'
          ? ''
          : normalizedCurrent.toUpperCase()
      );
    }
  }, [isEditingHex, normalizedCurrent]);

  const handleHexInputChange = (event) => {
    const raw = event.target.value;
    setHexDraft(raw);

    const parsed = normalizeHexColor(raw);
    if (parsed && (allowTransparent || parsed !== 'transparent')) {
      onCommitColor?.(parsed);
    }
  };

  const commitHexDraft = () => {
    setIsEditingHex(false);
    const parsed = normalizeHexColor(hexDraft);
    if (parsed && (allowTransparent || parsed !== 'transparent')) {
      onCommitColor?.(parsed);
      setHexDraft(parsed === 'transparent' ? '' : parsed.toUpperCase());
    } else {
      setHexDraft(
        normalizedCurrent === 'transparent'
          ? ''
          : normalizedCurrent.toUpperCase()
      );
    }
  };

  const pickerInputValue =
    normalizedCurrent === 'transparent' ? '#ffffff' : normalizedCurrent;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {label}
          </span>
          {isMixed && (
            <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
              Mixed
            </span>
          )}
        </div>

        {/* Editable Hex Color Input */}
        <input
          type="text"
          value={hexDraft}
          placeholder={
            isMixed
              ? 'Mixed'
              : normalizedCurrent === 'transparent'
                ? 'None'
                : '#1E1E1E'
          }
          onFocus={(e) => {
            setIsEditingHex(true);
            e.target.select();
          }}
          onChange={handleHexInputChange}
          onBlur={commitHexDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitHexDraft();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              setIsEditingHex(false);
              setHexDraft(
                normalizedCurrent === 'transparent'
                  ? ''
                  : normalizedCurrent.toUpperCase()
              );
              e.currentTarget.blur();
            } else {
              e.stopPropagation();
            }
          }}
          aria-label={`${label} hex value`}
          spellCheck={false}
          maxLength={11}
          className="w-[4.75rem] h-6 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-1.5 font-mono text-[11px] uppercase text-slate-700 dark:text-slate-200 placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      {/* Preset Color Swatches + Custom Color Picker */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {presets.map((color) => {
          const isTransparent = color.value === 'transparent';
          const isSelected =
            !isMixed && normalizedCurrent.toLowerCase() === color.value;
          const isWhite = color.value.toLowerCase() === '#ffffff';
          return (
            <button
              key={color.id}
              type="button"
              onClick={() => onCommitColor?.(color.value)}
              title={color.label}
              aria-label={`${label} color ${color.label}`}
              aria-pressed={isSelected}
              className={`relative h-6 w-6 rounded-md border transition-transform duration-150 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isSelected
                  ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-105 border-slate-300 dark:border-slate-600'
                  : isWhite
                    ? 'border-slate-300 dark:border-slate-600 hover:scale-105'
                    : 'border-slate-200 dark:border-slate-700 hover:scale-105'
              }`}
              style={
                isTransparent ? undefined : {backgroundColor: color.value}
              }
            >
              {isTransparent && (
                <span
                  className="absolute inset-0 bg-white dark:bg-slate-800 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="h-px w-8 -rotate-45 bg-rose-400/85" />
                </span>
              )}
            </button>
          );
        })}

        {/* Native Custom Color Picker */}
        <label
          title={`Custom ${label.toLowerCase()} color`}
          className="relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
        >
          <Palette className="h-3.5 w-3.5" />
          <input
            type="color"
            value={pickerInputValue}
            onPointerDown={() => onBeginBatch?.()}
            onFocus={() => onBeginBatch?.()}
            onChange={(e) => {
              if (onPreviewColor) {
                onPreviewColor(e.target.value);
              } else {
                onCommitColor?.(e.target.value);
              }
            }}
            onBlur={(e) => {
              if (onFinishBatch) {
                onFinishBatch(e.target.value);
              } else {
                onCommitColor?.(e.target.value);
              }
            }}
            aria-label={`Custom ${label.toLowerCase()} color`}
            className="sr-only"
          />
        </label>
      </div>

      {/* Recently Used Colors */}
      {recentColors.length > 0 && (
        <div className="mt-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
            Recent
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {recentColors.map((hex) => {
              const isSelected =
                !isMixed && normalizedCurrent.toLowerCase() === hex.toLowerCase();
              const isWhite = hex.toLowerCase() === '#ffffff';
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onCommitColor?.(hex)}
                  title={hex.toUpperCase()}
                  aria-label={`Recent ${label.toLowerCase()} color ${hex}`}
                  aria-pressed={isSelected}
                  className={`h-5 w-5 rounded border transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isSelected
                      ? 'ring-2 ring-indigo-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-900 scale-105 border-transparent'
                      : isWhite
                        ? 'border-slate-300 dark:border-slate-600 hover:scale-105'
                        : 'border-slate-200 dark:border-slate-700 hover:scale-105'
                  }`}
                  style={{backgroundColor: hex}}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
