/* Линейные иконки в две краски (розовая p и жёлтая y), на тёмной плитке. */
const ICONS = {
  signpost: '<rect class="p" x="43" y="12" width="14" height="76" rx="7"/><path class="y" d="M16 27 70 24 83 32 70 40 17 38Z"/><path class="y" d="M84 54 31 52 17 60 31 68 82 67Z"/>',
  bulb: '<path class="p" d="M50 11C34 11 23 23 24 38 25 48 31 54 36 62L38 70H62L64 62C69 54 76 48 76 38 77 23 66 11 50 11Z"/><path class="y" d="M38 77H62M40 83H60M44 89H56M43 53 50 40 57 53V68"/>',
  heart: '<path class="p" d="M52 90C30 73 13 61 14 40 15 26 27 18 37 20 45 22 50 28 52 35"/><path class="y" d="M52 35C56 24 66 18 76 22 89 28 88 45 78 57 72 65 62 75 52 90"/>',
  crown: '<path class="p" d="M27 77 21 44 38 58 50 32 62 58 79 44 73 77"/><path class="y" d="M22 87Q50 93 78 87"/><circle class="y" cx="20" cy="37" r="5"/><circle class="y" cx="50" cy="25" r="5"/><circle class="y" cx="80" cy="37" r="5"/>',
  bag: '<rect class="p" x="13" y="31" width="74" height="50" rx="13"/><path class="y" d="M38 31V23Q38 16 45 16H55Q62 16 62 23V31M41 53Q50 63 59 53"/>'
};
const ICON_NAMES = Object.keys(ICONS);
const tile = name => `<span class="tile"><svg viewBox="0 0 100 100" aria-hidden="true">${ICONS[name]}</svg></span>`;
