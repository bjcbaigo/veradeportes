/** Decorative only; leaves navigation and product interactions unobstructed. */
export function ChristmasTrim({ cover = false }: { cover?: boolean }) {
  return (
    <div aria-hidden="true" className={`christmas-trim${cover ? " christmas-trim-cover" : ""}`}>
      <svg viewBox="0 0 180 58" fill="none" focusable="false">
        <g className="christmas-pine" stroke="currentColor" strokeLinecap="round">
          <path d="M174 5C142 9 109 16 69 27M171 6L135 30M161 8L134 1" strokeWidth="2" />
          <path d="M157 9L149 2M157 9L152 20M145 12L133 4M145 12L140 24M131 15L119 7M131 15L127 27M117 18L105 11M117 18L113 30M103 22L93 15M103 22L98 33M89 25L80 20M89 25L83 35M157 16L160 26M151 20L151 31M143 25L143 35" strokeWidth="2.5" />
        </g>
        <g className="christmas-thread" stroke="currentColor" strokeWidth="1">
          <path d="M119 21V37M155 16V29" />
        </g>
        <g className="christmas-berry" fill="currentColor">
          <circle cx="119" cy="44" r="7" />
          <circle cx="155" cy="34" r="5" />
          <circle cx="138" cy="12" r="3" />
          <circle cx="144" cy="10" r="2.5" />
        </g>
        <g className="christmas-snow" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5">
          <path d="M116 41L117 40M153 32H154M48 24V32M44 28H52" />
        </g>
      </svg>
    </div>
  );
}