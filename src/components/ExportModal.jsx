import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileCode2,
  FileImage,
  Loader2,
  X,
} from 'lucide-react';
import {exportToPNG} from '../utils/exportPNG.js';
import {exportToSVG} from '../utils/exportSVG.js';
import {
  DEFAULT_EXPORT_PADDING,
  computeExportBoundingBox,
  resolveExportBackground,
  resolveExportElements,
  sanitizeExportBaseName,
  validateCanvasPixelBudget,
  validateExportFilename,
} from '../utils/exportUtils.js';

const PADDING_OPTIONS = [0, 16, 24, 48];
const SCALE_OPTIONS = [
  {value: 1, label: '1x', hint: 'Standard'},
  {value: 2, label: '2x', hint: 'Retina'},
  {value: 3, label: '3x', hint: 'Ultra HD'},
];

export default function ExportModal({
  isOpen,
  initialFormat = 'png',
  boardTitle = 'Untitled Board',
  boardBackground = '#ffffff',
  theme = 'light',
  elements = [],
  selectedIds = [],
  onClose,
  onExportSuccess,
  onExportError,
}) {
  const [format, setFormat] = useState(initialFormat);
  const [scope, setScope] = useState('board'); // 'board' | 'selected'
  const [filename, setFilename] = useState('');
  const [backgroundOption, setBackgroundOption] = useState('white'); // 'transparent' | 'white' | 'board'
  const [scale, setScale] = useState(2);
  const [padding, setPadding] = useState(DEFAULT_EXPORT_PADDING);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const filenameInputRef = useRef(null);
  const hasSelection = Array.isArray(selectedIds) && selectedIds.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    setFormat(initialFormat === 'svg' ? 'svg' : 'png');
    setScope(hasSelection ? 'selected' : 'board');
    setFilename(sanitizeExportBaseName(boardTitle) || 'SidBoard-Board');
    setErrorMessage('');
    setIsExporting(false);
  }, [boardTitle, hasSelection, initialFormat, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const timer = setTimeout(() => {
      filenameInputRef.current?.focus();
      filenameInputRef.current?.select();
    }, 20);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isExporting) {
        event.preventDefault();
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExporting, isOpen, onClose]);

  const filenameValidation = useMemo(
    () => validateExportFilename(filename),
    [filename]
  );

  const exportPreviewInfo = useMemo(() => {
    try {
      const {elements: resolved, skippedUnsupported} = resolveExportElements({
        elements,
        selectedIds,
        scope,
      });
      const bounds = computeExportBoundingBox(resolved, padding, null);
      if (!bounds) {
        return {
          ready: false,
          reason: 'Unable to determine content bounds.',
          skippedUnsupported,
        };
      }

      if (format === 'png') {
        const budget = validateCanvasPixelBudget(
          bounds.width,
          bounds.height,
          scale
        );
        return {
          ready: true,
          elementCount: resolved.length,
          width: budget.pixelWidth,
          height: budget.pixelHeight,
          logicalWidth: bounds.width,
          logicalHeight: bounds.height,
          skippedUnsupported,
        };
      }

      return {
        ready: true,
        elementCount: resolved.length,
        width: bounds.width,
        height: bounds.height,
        logicalWidth: bounds.width,
        logicalHeight: bounds.height,
        skippedUnsupported,
      };
    } catch (error) {
      return {
        ready: false,
        reason: error instanceof Error ? error.message : 'Nothing to export.',
        skippedUnsupported: [],
      };
    }
  }, [elements, format, padding, scale, scope, selectedIds]);

  const activeBoardBgColor = resolveExportBackground({
    backgroundOption: 'board',
    boardBackground,
    theme,
  });

  if (!isOpen) return null;

  const canDownload =
    !isExporting && exportPreviewInfo.ready && filenameValidation.valid;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isExporting) return;

    if (!filenameValidation.valid) {
      setErrorMessage(filenameValidation.error);
      filenameInputRef.current?.focus();
      return;
    }

    if (!exportPreviewInfo.ready) {
      setErrorMessage(exportPreviewInfo.reason || 'Nothing available to export.');
      return;
    }

    setErrorMessage('');
    setIsExporting(true);

    try {
      let result;
      if (format === 'svg') {
        result = exportToSVG({
          filename,
          elements,
          selectedIds,
          scope,
          padding,
          backgroundOption,
          boardBackground,
          theme,
        });
      } else {
        result = await exportToPNG({
          filename,
          elements,
          selectedIds,
          scope,
          scale,
          padding,
          backgroundOption,
          boardBackground,
          theme,
        });
      }

      const skippedNotice =
        result.skippedUnsupported?.length > 0
          ? ` (skipped unsupported: ${result.skippedUnsupported.join(', ')})`
          : '';
      onExportSuccess?.(
        `Downloaded ${result.filename}${skippedNotice}`
      );
      onClose?.();
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'Export failed. Please try again.';
      setErrorMessage(msg);
      onExportError?.(msg);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isExporting) {
          onClose?.();
        }
      }}
    >
      <div className="my-auto w-full max-w-lg max-h-[calc(100dvh-20px)] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Download className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="export-modal-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                Export Whiteboard
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Download high-resolution PNG or scalable SVG graphics
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close export modal"
            className="inline-flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 sm:space-y-4"
        >
          {/* Format Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Format
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('png')}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  format === 'png'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-900 dark:text-indigo-100'
                    : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                <FileImage
                  className={`h-4 w-4 shrink-0 ${
                    format === 'png'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold">PNG Image</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    High-res raster
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('svg')}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  format === 'svg'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-900 dark:text-indigo-100'
                    : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                <FileCode2
                  className={`h-4 w-4 shrink-0 ${
                    format === 'svg'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold">SVG Vector</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Infinite crisp paths
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Filename Input */}
          <div>
            <label
              htmlFor="export-filename-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Filename
            </label>
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500/30 overflow-hidden">
              <input
                ref={filenameInputRef}
                id="export-filename-input"
                type="text"
                disabled={isExporting}
                value={filename}
                onChange={(e) => {
                  setFilename(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="My-Brainstorm"
                maxLength={100}
                className="h-9 flex-1 bg-transparent px-3 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <span className="border-l border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                .{format}
              </span>
            </div>
            {!filenameValidation.valid ? (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                {filenameValidation.error}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Saves as{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {filenameValidation.baseName}.{format}
                </span>
              </p>
            )}
          </div>

          {/* Export Scope */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Export scope
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setScope('board')}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  scope === 'board'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>Entire board</span>
                <span className="text-[11px] opacity-75">
                  {elements.length}
                </span>
              </button>

              <button
                type="button"
                disabled={isExporting || !hasSelection}
                onClick={() => setScope('selected')}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  scope === 'selected'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>Selected objects</span>
                <span className="text-[11px] opacity-75">
                  {hasSelection ? selectedIds.length : 'None'}
                </span>
              </button>
            </div>
          </div>

          {/* Background Options */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Background
            </span>
            <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setBackgroundOption('transparent')}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                  backgroundOption === 'transparent'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded border border-slate-300 dark:border-slate-600 bg-[linear-gradient(45deg,#cbd5e1_25%,transparent_25%,transparent_75%,#cbd5e1_75%,#cbd5e1),linear-gradient(45deg,#cbd5e1_25%,transparent_25%,transparent_75%,#cbd5e1_75%,#cbd5e1)] [background-position:0_0,4px_4px] [background-size:8px_8px]"
                  aria-hidden="true"
                />
                <span className="truncate">Transparent</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setBackgroundOption('white')}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                  backgroundOption === 'white'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded border border-slate-300 dark:border-slate-600 bg-white"
                  aria-hidden="true"
                />
                <span className="truncate">White</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setBackgroundOption('board')}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                  backgroundOption === 'board'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded border border-slate-300 dark:border-slate-600"
                  style={{backgroundColor: activeBoardBgColor}}
                  aria-hidden="true"
                />
                <span className="truncate">Board</span>
              </button>
            </div>
          </div>

          {/* Resolution & Padding Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {format === 'png' && (
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Resolution
                </span>
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  {SCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setScale(opt.value)}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                        scale === opt.value
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={format === 'svg' ? 'sm:col-span-2' : ''}>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Padding
              </span>
              <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                {PADDING_OPTIONS.map((pad) => (
                  <button
                    key={pad}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setPadding(pad)}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      padding === pad
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {pad}px
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Output Summary or Validation Warning */}
          {errorMessage || !exportPreviewInfo.ready ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage || exportPreviewInfo.reason}</span>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {exportPreviewInfo.elementCount} object
                  {exportPreviewInfo.elementCount === 1 ? '' : 's'} ready
                </span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {exportPreviewInfo.width} × {exportPreviewInfo.height}
                {format === 'png' ? ` px (${scale}x)` : ' viewBox'}
              </span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="inline-flex h-10 sm:h-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!canDownload}
              className="inline-flex h-10 sm:h-9 items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 px-4 text-xs font-medium text-white shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
