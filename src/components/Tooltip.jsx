export default function Tooltip({
  children,
  label,
  shortcut,
  position = 'bottom',
}) {
  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2.5',
  };

  return (
    <div className="relative inline-flex group/tooltip">
      {children}
      <div
        role="tooltip"
        className={`pointer-events-none absolute ${positionClasses[position] || positionClasses.bottom} z-50 hidden sm:flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white shadow-md border border-slate-800 dark:border-slate-700 whitespace-nowrap opacity-0 scale-95 transition-all duration-150 group-hover/tooltip:opacity-100 group-hover/tooltip:scale-100 group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:scale-100`}
      >
        <span>{label}</span>
        {shortcut && (
          <kbd className="font-mono text-[10px] leading-none px-1 py-0.5 rounded bg-slate-800 dark:bg-slate-700 text-slate-300 border border-slate-700 dark:border-slate-600">
            {shortcut}
          </kbd>
        )}
      </div>
    </div>
  );
}
