export const APP_NAME = 'SidBoard';
export const APP_TAGLINE = 'Think it. Draw it. Build it.';
export const DEFAULT_BOARD_TITLE = 'Untitled Board';

export const STROKE_COLORS = [
  {id: 'black', label: 'Black', value: '#1e1e1e', darkPreview: '#e2e8f0'},
  {id: 'white', label: 'White', value: '#ffffff'},
  {id: 'red', label: 'Red', value: '#ef4444'},
  {id: 'orange', label: 'Orange', value: '#f97316'},
  {id: 'yellow', label: 'Yellow', value: '#eab308'},
  {id: 'green', label: 'Green', value: '#22c55e'},
  {id: 'blue', label: 'Blue', value: '#3b82f6'},
  {id: 'purple', label: 'Purple', value: '#8b5cf6'},
  {id: 'pink', label: 'Pink', value: '#ec4899'},
  {id: 'gray', label: 'Gray', value: '#64748b'},
];

export const FILL_COLORS = [
  {id: 'transparent', label: 'Transparent', value: 'transparent'},
  {id: 'white', label: 'White', value: '#ffffff'},
  {id: 'gray', label: 'Soft Gray', value: '#f1f5f9'},
  {id: 'red', label: 'Soft Red', value: '#fee2e2'},
  {id: 'orange', label: 'Soft Orange', value: '#ffedd5'},
  {id: 'yellow', label: 'Soft Yellow', value: '#fef3c7'},
  {id: 'green', label: 'Soft Green', value: '#dcfce7'},
  {id: 'blue', label: 'Soft Blue', value: '#dbeafe'},
  {id: 'purple', label: 'Soft Purple', value: '#ede9fe'},
  {id: 'pink', label: 'Soft Pink', value: '#fce7f3'},
];

export const STROKE_WIDTHS = [
  {id: '1', label: '1px', value: 1},
  {id: '2', label: '2px', value: 2},
  {id: '4', label: '4px', value: 4},
  {id: '6', label: '6px', value: 6},
  {id: '8', label: '8px', value: 8},
  {id: '12', label: '12px', value: 12},
];

export const STROKE_STYLES = [
  {id: 'solid', label: 'Solid'},
  {id: 'dashed', label: 'Dashed'},
  {id: 'dotted', label: 'Dotted'},
];

export const DEFAULT_ERASER_SIZE = 20;

export const ERASER_SIZES = [
  {id: 'small', label: 'Small', value: 10},
  {id: 'medium', label: 'Medium', value: 20},
  {id: 'large', label: 'Large', value: 40},
  {id: 'xl', label: 'Extra Large', value: 60},
];

export const TEXT_FONT_FAMILIES = [
  {id: 'Arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif'},
  {
    id: 'Inter',
    label: 'Inter',
    css: "'Inter', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {id: 'Helvetica', label: 'Helvetica', css: 'Helvetica, Arial, sans-serif'},
  {id: 'Georgia', label: 'Georgia', css: 'Georgia, serif'},
  {
    id: 'Monospace',
    label: 'Monospace',
    css: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  },
];

export const TEXT_BACKGROUNDS = [
  {id: 'transparent', label: 'Transparent', value: 'transparent'},
  {id: 'white', label: 'White', value: '#ffffff'},
  {id: 'yellow', label: 'Yellow', value: '#fef08a'},
  {id: 'light-blue', label: 'Light blue', value: '#dbeafe'},
  {id: 'light-green', label: 'Light green', value: '#dcfce7'},
];

export const TEXT_ALIGNMENTS = [
  {id: 'left', label: 'Left'},
  {id: 'center', label: 'Center'},
  {id: 'right', label: 'Right'},
];

export const DEFAULT_TEXT_SETTINGS = {
  fontSize: 20,
  fontFamily: 'Arial',
  color: '#1e1e1e',
  bold: false,
  italic: false,
  align: 'left',
  lineSpacing: 1.4,
  background: 'transparent',
};

