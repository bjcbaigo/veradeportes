/** Disable the new home accents here; the existing logo hat stays untouched. */
const HOME_CHRISTMAS_ENABLED = true;

/** Decorative only; leaves navigation and product interactions unobstructed. */
export function SantaHat() {
  return (
    <span aria-hidden="true" className="christmas-hat">
      <svg viewBox="0 0 64 48" fill="none" focusable="false">
        <path className="christmas-berry" fill="currentColor" d="M8 35C12 19 17 6 31 5C46 4 50 14 54 25L46 29C42 20 39 17 35 17C32 22 32 27 33 35Z" />
        <path className="christmas-snow" fill="currentColor" stroke="var(--christmas-thread)" strokeWidth="1" d="M7 32Q20 29 35 32Q39 33 38 39Q37 43 32 42L9 42Q3 41 4 36Q4 33 7 32Z" />
        <circle className="christmas-snow" fill="currentColor" stroke="var(--christmas-thread)" strokeWidth="1" cx="53" cy="28" r="7" />
      </svg>
    </span>
  );
}

export function ChristmasTree() {
  return (
    <span aria-hidden="true" className="christmas-tree">
      <svg viewBox="0 0 56 76" fill="none" focusable="false">
        <path className="christmas-snow" fill="currentColor" stroke="var(--christmas-pine)" strokeWidth="1" d="M28 2L30 7L36 7L31 11L33 16L28 13L23 16L25 11L20 7L26 7Z" />
        <path className="christmas-pine" fill="currentColor" d="M28 14L42 33H36L47 48H40L53 65H3L16 48H9L20 33H14Z" />
        <path className="christmas-snow" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M20 32Q28 37 36 32M16 47Q28 54 40 47M10 61Q28 69 46 61" />
        <g className="christmas-berry" fill="currentColor"><circle cx="27" cy="27" r="2.5" /><circle cx="22" cy="43" r="2.5" /><circle cx="35" cy="55" r="2.5" /><circle cx="18" cy="58" r="2.5" /></g>
        <path className="christmas-thread" stroke="currentColor" strokeWidth="5" d="M28 66V72" />
      </svg>
    </span>
  );
}

export function ChristmasHeroDecor() {
  if (!HOME_CHRISTMAS_ENABLED) return null;
  return (
    <div aria-hidden="true" className="christmas-hero-decor">
      <svg className="christmas-hero-pine" viewBox="0 0 180 54" fill="none" focusable="false">
        <g className="christmas-pine" stroke="currentColor" strokeLinecap="round">
          <path d="M180 5Q120 9 27 43" strokeWidth="2" />
          <path d="M165 7L144 1M165 7L155 22M151 10L128 2M151 10L139 28M136 13L112 5M136 13L123 33M121 17L98 9M121 17L109 37M106 22L84 14M106 22L95 40M91 27L73 20M91 27L80 44M77 32L60 25M77 32L64 47M61 37L46 31M61 37L49 49M45 42L34 37M45 42L34 50" strokeWidth="2.5" />
          <path d="M179 11L167 32M176 17L155 17M171 23L150 24M167 30L146 32" strokeWidth="2" />
        </g>
        <g className="christmas-berry" fill="currentColor">
          <circle cx="133" cy="18" r="3.5" /><circle cx="140" cy="20" r="3" /><circle cx="136" cy="25" r="3" />
          <circle cx="73" cy="34" r="3" /><circle cx="79" cy="37" r="2.5" />
        </g>
      </svg>
      <svg className="christmas-hero-gifts" viewBox="0 0 116 88" fill="none" focusable="false">
        <g className="christmas-snow" fill="currentColor">
          <path d="M12 39H63V81H12Z" /><path d="M8 33H67V43H8Z" />
        </g>
        <g className="christmas-berry" fill="currentColor">
          <path d="M33 33H42V81H33Z" /><path d="M8 36H67V40H8Z" />
          <path d="M65 49H108V83H65Z" /><path d="M61 43H112V53H61Z" />
        </g>
        <g className="christmas-berry" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
          <path d="M37 32C17 32 17 13 28 17C34 19 37 32 37 32ZM38 32C57 30 57 13 47 17C41 20 38 32 38 32Z" />
        </g>
        <g className="christmas-snow" fill="currentColor">
          <path d="M83 43H90V83H83Z" /><path d="M61 46H112V49H61Z" />
        </g>
        <g className="christmas-snow" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M86 42C70 42 69 27 78 30C83 32 86 42 86 42ZM87 42C103 41 105 27 96 30C91 32 87 42 87 42Z" />
        </g>
      </svg>
    </div>
  );
}

export function ChristmasNewsSnow() {
  if (!HOME_CHRISTMAS_ENABLED) return null;
  return (
    <span aria-hidden="true" className="christmas-news-snow">
      {["top", "bottom"].map((corner) => (
        <svg key={corner} className={`christmas-flake christmas-flake-${corner}`} viewBox="0 0 20 20" fill="none" focusable="false">
          <path d="M10 2V18M3 6L17 14M3 14L17 6M8 3L10 5L12 3M8 17L10 15L12 17M3 8L6 8L6 5M14 15L14 12L17 12M3 12L6 12L6 15M14 5L14 8L17 8" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}