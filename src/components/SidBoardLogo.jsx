export function SidBoardLogo({size = 'md'}) {
  const boxSize = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <span
      className={`flex ${boxSize} items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs shrink-0`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={iconSize}
        aria-hidden="true"
      >
        <path
          d="M12 2.75L21.25 12L12 21.25L2.75 12L12 2.75Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M12 7.5L16.5 12L12 16.5L7.5 12L12 7.5Z" fill="currentColor" />
      </svg>
    </span>
  );
}

export default SidBoardLogo;
