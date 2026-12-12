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