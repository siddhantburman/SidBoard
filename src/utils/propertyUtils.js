import {DEFAULT_TEXT_SETTINGS} from '../constants/app.js';
import {createTextElement} from './textUtils.js';

export const RECENT_COLORS_STORAGE_KEY = 'sidboard_recent_colors';
export const MAX_RECENT_COLORS = 8;

export const FILLABLE_ELEMENT_TYPES = new Set([
  'rectangle',
  'ellipse',
  'diamond',
]);

export const STROKED_ELEMENT_TYPES = new Set([
  'pencil',
  'rectangle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
]);

export function normalizeHexColor(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toLowerCase();
  if (trimmed === 'transparent' || trimmed === 'none') {
    return 'transparent';
  }

  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-f]{6}$/.test(withHash)) {
    return withHash;
  }

  if (/^#[0-9a-f]{3}$/.test(withHash)) {
    const r = withHash[1];
    const g = withHash[2];
    const b = withHash[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  return null;
}

export function isValidColorValue(value) {
  return normalizeHexColor(value) !== null;
}

export function loadRecentColors() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const normalized = normalizeHexColor(parsed[i]);
      if (normalized && normalized !== 'transparent' && !unique.includes(normalized)) {
        unique.push(normalized);
      }
    }
    return unique.slice(0, MAX_RECENT_COLORS);
  } catch {
    return [];
  }
}

export function saveRecentColors(colors = []) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      RECENT_COLORS_STORAGE_KEY,
      JSON.stringify(colors.slice(0, MAX_RECENT_COLORS))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function recordRecentColor(color, currentColors = []) {
  const normalized = normalizeHexColor(color);
  if (!normalized || normalized === 'transparent') {
    return currentColors;
  }
  const next = [
    normalized,
    ...currentColors.filter((item) => item.toLowerCase() !== normalized),
  ].slice(0, MAX_RECENT_COLORS);
  saveRecentColors(next);
  return next;
}

export function clampStrokeWidth(value) {
  const num = Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num)) return 2;
  return Math.max(1, Math.min(32, Math.round(num)));
}

export function clampOpacityPercent(value) {
  const num = Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num)) return 100;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function getElementStrokeColor(el) {
  if (!el) return null;
  if (el.type === 'pencil') return el.color || '#1e1e1e';
  if (el.type === 'text') return el.color || DEFAULT_TEXT_SETTINGS.color;
  return el.stroke || '#1e1e1e';
}

export function getElementFillColor(el) {
  if (!el) return null;
  if (FILLABLE_ELEMENT_TYPES.has(el.type)) {
    return el.fill || 'transparent';
  }
  if (el.type === 'text') {
    return el.background || 'transparent';
  }
  return null;
}

export function getElementStrokeWidth(el) {
  if (!el || el.type === 'text') return null;
  if (el.type === 'pencil') return el.width ?? 2;
  return el.strokeWidth ?? 2;
}

export function getElementStrokeStyle(el) {
  if (!el || !STROKED_ELEMENT_TYPES.has(el.type)) return null;
  return el.strokeStyle || 'solid';
}

export function getElementOpacityPercent(el) {
  if (!el) return null;
  return Math.round((el.opacity ?? 1) * 100);
}

function resolveSharedValue(values) {
  if (!values || values.length === 0) {
    return {value: undefined, isMixed: false};
  }
  const first = values[0];
  const normalizedFirst =
    typeof first === 'string' ? first.toLowerCase() : first;
  for (let i = 1; i < values.length; i += 1) {
    const cur = values[i];
    const normalizedCur = typeof cur === 'string' ? cur.toLowerCase() : cur;
    if (normalizedCur !== normalizedFirst) {
      return {value: first, isMixed: true};
    }
  }
  return {value: first, isMixed: false};
}

/**
 * Extracts shared/mixed properties across 1 or more selected elements
 * so the Properties Panel reflects single and multi-selection state accurately.
 */
export function getSharedSelectionProperties(
  selectedElements = [],
  defaults = {}
) {
  if (!selectedElements || selectedElements.length === 0) {
    return {
      hasSelection: false,
      strokeColor: defaults.strokeColor ?? '#1e1e1e',
      isMixedStrokeColor: false,
      fillColor: defaults.fillColor ?? 'transparent',
      isMixedFillColor: false,
      strokeWidth: defaults.strokeWidth ?? 2,
      isMixedStrokeWidth: false,
      strokeStyle: defaults.strokeStyle ?? 'solid',
      isMixedStrokeStyle: false,
      opacity: defaults.opacity ?? 100,
      isMixedOpacity: false,
      textSettings: defaults.textSettings ?? {...DEFAULT_TEXT_SETTINGS},
      mixedTextKeys: {},
    };
  }

  const strokedEls = selectedElements.filter((el) =>
    STROKED_ELEMENT_TYPES.has(el.type)
  );
  const fillableEls = selectedElements.filter(
    (el) => FILLABLE_ELEMENT_TYPES.has(el.type) || el.type === 'text'
  );
  const textEls = selectedElements.filter((el) => el.type === 'text');

  const strokeRes = resolveSharedValue(strokedEls.map(getElementStrokeColor));
  const fillRes = resolveSharedValue(fillableEls.map(getElementFillColor));
  const widthRes = resolveSharedValue(strokedEls.map(getElementStrokeWidth));
  const styleRes = resolveSharedValue(strokedEls.map(getElementStrokeStyle));
  const opacityRes = resolveSharedValue(
    selectedElements.map(getElementOpacityPercent)
  );

  const fallbackText = defaults.textSettings ?? DEFAULT_TEXT_SETTINGS;
  const fontSizeRes = resolveSharedValue(
    textEls.map((el) => el.fontSize ?? fallbackText.fontSize)
  );
  const fontFamilyRes = resolveSharedValue(
    textEls.map((el) => el.fontFamily ?? fallbackText.fontFamily)
  );
  const textColorRes = resolveSharedValue(
    textEls.map((el) => el.color ?? fallbackText.color)
  );
  const boldRes = resolveSharedValue(textEls.map((el) => Boolean(el.bold)));
  const italicRes = resolveSharedValue(textEls.map((el) => Boolean(el.italic)));
  const alignRes = resolveSharedValue(
    textEls.map((el) => el.align ?? fallbackText.align)
  );
  const lineSpacingRes = resolveSharedValue(
    textEls.map((el) => el.lineSpacing ?? fallbackText.lineSpacing)
  );
  const backgroundRes = resolveSharedValue(
    textEls.map((el) => el.background ?? fallbackText.background)
  );

  return {
    hasSelection: true,
    strokeColor: strokeRes.value ?? defaults.strokeColor ?? '#1e1e1e',
    isMixedStrokeColor: strokeRes.isMixed,
    fillColor: fillRes.value ?? defaults.fillColor ?? 'transparent',
    isMixedFillColor: fillRes.isMixed,
    strokeWidth: widthRes.value ?? defaults.strokeWidth ?? 2,
    isMixedStrokeWidth: widthRes.isMixed,
    strokeStyle: styleRes.value ?? defaults.strokeStyle ?? 'solid',
    isMixedStrokeStyle: styleRes.isMixed,
    opacity: opacityRes.value ?? defaults.opacity ?? 100,
    isMixedOpacity: opacityRes.isMixed,
    textSettings: {
      fontSize: fontSizeRes.value ?? fallbackText.fontSize,
      fontFamily: fontFamilyRes.value ?? fallbackText.fontFamily,
      color: textColorRes.value ?? fallbackText.color,
      bold: boldRes.value ?? fallbackText.bold,
      italic: italicRes.value ?? fallbackText.italic,
      align: alignRes.value ?? fallbackText.align,
      lineSpacing: lineSpacingRes.value ?? fallbackText.lineSpacing,
      background: backgroundRes.value ?? fallbackText.background,
    },
    mixedTextKeys: {
      fontSize: fontSizeRes.isMixed,
      fontFamily: fontFamilyRes.isMixed,
      color: textColorRes.isMixed,
      bold: boldRes.isMixed,
      italic: italicRes.isMixed,
      align: alignRes.isMixed,
      lineSpacing: lineSpacingRes.isMixed,
      background: backgroundRes.isMixed,
    },
  };
}

export function applyPropertyToElements(elements = [], selectedIds = [], updater) {
  if (!elements.length || !selectedIds.length || typeof updater !== 'function') {
    return elements;
  }
  const selectedSet = new Set(selectedIds);
  let changed = false;

  const nextElements = elements.map((el) => {
    if (!el || !selectedSet.has(el.id)) return el;
    const updated = updater(el);
    if (updated && updated !== el) {
      changed = true;
      return updated;
    }
    return el;
  });

  return changed ? nextElements : elements;
}

export function updateStrokeColorOnElement(el, nextColor) {
  if (!el) return el;
  if (el.type === 'pencil') {
    return el.color === nextColor ? el : {...el, color: nextColor};
  }
  if (el.type !== 'text') {
    return el.stroke === nextColor ? el : {...el, stroke: nextColor};
  }
  return el;
}

export function updateFillColorOnElement(el, nextFill) {
  if (!el) return el;
  if (FILLABLE_ELEMENT_TYPES.has(el.type)) {
    return el.fill === nextFill ? el : {...el, fill: nextFill};
  }
  if (el.type === 'text') {
    return el.background === nextFill
      ? el
      : createTextElement({...el, background: nextFill});
  }
  return el;
}

export function updateStrokeWidthOnElement(el, nextWidth) {
  if (!el || el.type === 'text') return el;
  const clamped = clampStrokeWidth(nextWidth);
  if (el.type === 'pencil') {
    return el.width === clamped ? el : {...el, width: clamped};
  }
  return el.strokeWidth === clamped ? el : {...el, strokeWidth: clamped};
}

export function updateStrokeStyleOnElement(el, nextStyle) {
  if (!el || !STROKED_ELEMENT_TYPES.has(el.type)) return el;
  return el.strokeStyle === nextStyle ? el : {...el, strokeStyle: nextStyle};
}

export function updateOpacityOnElement(el, nextOpacityPercent) {
  if (!el) return el;
  const normalized = clampOpacityPercent(nextOpacityPercent) / 100;
  return (el.opacity ?? 1) === normalized ? el : {...el, opacity: normalized};
}
