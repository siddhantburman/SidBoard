import {
  ArrowUpRight,
  Circle,
  Diamond,
  Eraser,
  Hand,
  Minus,
  MousePointer2,
  Pencil,
  Square,
  Type,
} from 'lucide-react';
import Tooltip from './Tooltip.jsx';

export const TOOLBAR_TOOLS = [
  {id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2, group: 'nav'},
  {id: 'hand', label: 'Hand / Pan', shortcut: 'H', icon: Hand, group: 'nav'},
  {id: 'pencil', label: 'Pencil', shortcut: 'P', icon: Pencil, group: 'draw'},
  {id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser, group: 'draw'},
  {id: 'text', label: 'Text', shortcut: 'T', icon: Type, group: 'text'},
  {id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: Square, group: 'shape'},
  {id: 'diamond', label: 'Diamond', shortcut: 'D', icon: Diamond, group: 'shape'},
  {id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: Circle, group: 'shape'},
  {id: 'arrow', label: 'Arrow', shortcut: 'A', icon: ArrowUpRight, group: 'line'},
  {id: 'line', label: 'Line', shortcut: 'L', icon: Minus, group: 'line'},
];

export default function Toolbar({activeTool, onSelectTool, showShortcuts}) {
  return (
    <aside
      aria-label="Drawing tools"
      className="fixed md:absolute short-landscape:fixed z-20 bottom-[4.25rem] left-1/2 -translate-x-1/2 max-w-[calc(100vw-16px)] md:bottom-auto md:left-4 md:top-1/2 md:-translate-y-1/2 md:translate-x-0 md:max-w-none md:max-h-[calc(100%-2rem)] short-landscape:bottom-auto short-landscape:left-2.5 short-landscape:top-1/2 short-landscape:-translate-y-1/2 short-landscape:translate-x-0 short-landscape:max-h-[calc(100%-4rem)]"
    >
      <div className="flex flex-row md:flex-col short-landscape:flex-col items-center gap-1 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 shadow-sm p-1 sm:p-1.5 overflow-x-auto md:overflow-x-visible md:overflow-y-auto short-landscape:overflow-x-visible short-landscape:overflow-y-auto max-h-full no-scrollbar">
        {TOOLBAR_TOOLS.map((tool, index) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          const prevTool = TOOLBAR_TOOLS[index - 1];
          const showDivider = prevTool && prevTool.group !== tool.group;

          return (
            <div
              key={tool.id}
              className="flex flex-row md:flex-col short-landscape:flex-col items-center gap-1 shrink-0"
            >
              {showDivider && (
                <div
                  className="h-5 w-px md:h-px md:w-6 short-landscape:h-px short-landscape:w-6 bg-slate-200 dark:bg-slate-800 mx-0.5 md:mx-0 md:my-0.5 short-landscape:mx-0 short-landscape:my-0.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <Tooltip
                label={tool.label}
                shortcut={showShortcuts ? tool.shortcut : undefined}
                position="right"
              >
                <button
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  aria-label={tool.label}
                  aria-pressed={isActive}
                  className={`relative flex h-11 w-11 md:h-10 md:w-10 short-landscape:h-9 short-landscape:w-9 items-center justify-center rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  {showShortcuts && (
                    <span
                      className={`hidden md:block short-landscape:hidden absolute bottom-0.5 right-1 font-mono text-[9px] leading-none ${
                        isActive
                          ? 'text-indigo-500 dark:text-indigo-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {tool.shortcut}
                    </span>
                  )}
                </button>
              </Tooltip>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
