import {useEffect, useRef} from 'react';
import {
  TEXT_PADDING_X,
  TEXT_PADDING_Y,
  getFontFamilyCss,
} from '../utils/textUtils.js';
import {
  DEFAULT_VIEWPORT,
  getCanvasTransform,
  worldToScreen,
} from '../utils/viewportUtils.js';

export default function TextEditor({
  editingText,
  viewport = DEFAULT_VIEWPORT,
  containerWidth = 0,
  containerHeight = 0,
  onChangeText,
  onFinish,
  onToggleBold,
  onToggleItalic,
}) {
  const wrapperRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-focus and place cursor at end when opening a text element
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const frameId = requestAnimationFrame(() => {
      textarea.focus();
      const length = textarea.value.length;
      textarea.setSelectionRange(length, length);
    });

    return () => cancelAnimationFrame(frameId);
  }, [editingText?.id]);

  // Finish editing when clicking outside the editor and outside Properties Panel controls
  useEffect(() => {
    const handleOutsidePointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (wrapperRef.current && wrapperRef.current.contains(target)) {
        return;
      }

      if (target.closest('[data-keep-text-editor="true"]')) {
        // Keep editor open when adjusting text formatting in Properties Panel.
        // Refocus textarea after button clicks so typing can continue seamlessly.
        const isButton = Boolean(target.closest('button, label'));
        if (isButton) {
          requestAnimationFrame(() => {
            textareaRef.current?.focus();
          });
        }
        return;
      }

      onFinish();
    };

    window.addEventListener('mousedown', handleOutsidePointerDown, true);
    window.addEventListener('touchstart', handleOutsidePointerDown, true);

    return () => {
      window.removeEventListener('mousedown', handleOutsidePointerDown, true);
      window.removeEventListener('touchstart', handleOutsidePointerDown, true);
    };
  }, [onFinish]);

  if (!editingText) return null;

  const {
    x = 0,
    y = 0,
    text = '',
    fontSize = 20,
    fontFamily = 'Arial',
    color = '#1e1e1e',
    bold = false,
    italic = false,
    align = 'left',
    lineSpacing = 1.4,
    background = 'transparent',
    opacity = 1,
  } = editingText;

  const {zoom} = getCanvasTransform(viewport);
  const screenOrigin = worldToScreen({x, y}, viewport);
  const left = screenOrigin.x - TEXT_PADDING_X * zoom;
  const top = screenOrigin.y - TEXT_PADDING_Y * zoom;
  const maxWidth =
    containerWidth > 0
      ? Math.max(120, (containerWidth - Math.max(0, left) - 8) / zoom)
      : undefined;
  const maxHeight =
    containerHeight > 0
      ? Math.max(60, (containerHeight - Math.max(0, top) - 8) / zoom)
      : undefined;

  const fontCss = getFontFamilyCss(fontFamily);
  const lineHeightPx = Math.round(fontSize * lineSpacing * 100) / 100;
  const hasBackground = background && background !== 'transparent';

  const sharedTypographyStyle = {
    fontFamily: fontCss,
    fontSize: `${fontSize}px`,
    fontWeight: bold ? 700 : 400,
    fontStyle: italic ? 'italic' : 'normal',
    lineHeight: `${lineHeightPx}px`,
    textAlign: align,
    padding: `${TEXT_PADDING_Y}px ${TEXT_PADDING_X}px`,
  };

  const handleKeyDown = (event) => {
    const key = event.key.toLowerCase();
    const hasModifier = event.ctrlKey || event.metaKey;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onFinish();
      return;
    }

    if (hasModifier && !event.altKey) {
      if (key === 'b') {
        event.preventDefault();
        event.stopPropagation();
        onToggleBold?.();
        return;
      }
      if (key === 'i') {
        event.preventDefault();
        event.stopPropagation();
        onToggleItalic?.();
        return;
      }
      if (key === 'a') {
        event.stopPropagation();
        return;
      }
    }

    // Stop single-key global tool shortcuts while typing inside the editor
    event.stopPropagation();
  };

  // Mirror trailing newline so the auto-sizing container grows vertically immediately on Enter
  const mirrorText =
    text.length === 0
      ? ' '
      : text.endsWith('\n')
        ? `${text}\u200b`
        : text;

  return (
    <div
      ref={wrapperRef}
      data-text-editor-ui="true"
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      className="absolute z-30 rounded-md ring-1 ring-indigo-500/80 shadow-xs"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        transform: `scale(${zoom})`,
        transformOrigin: 'top left',
        maxWidth: maxWidth ? `${maxWidth}px` : undefined,
        maxHeight: maxHeight ? `${maxHeight}px` : undefined,
        backgroundColor: hasBackground ? background : 'transparent',
        opacity,
      }}
    >
      {/* Hidden mirror to size the editor cleanly in both width and height */}
      <div
        aria-hidden="true"
        className="invisible whitespace-pre-wrap break-words min-w-[48px]"
        style={{
          ...sharedTypographyStyle,
          minHeight: `${lineHeightPx + TEXT_PADDING_Y * 2}px`,
        }}
      >
        {mirrorText}
      </div>

      <textarea
        ref={textareaRef}
        aria-label="Canvas text editor"
        value={text}
        onChange={(event) => onChangeText(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type text..."
        spellCheck={false}
        className="absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent outline-none border-0 m-0 placeholder:text-slate-400/75 dark:placeholder:text-slate-500/75"
        style={{
          ...sharedTypographyStyle,
          color,
          caretColor: color,
        }}
      />
    </div>
  );
}
