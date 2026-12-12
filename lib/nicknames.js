/* ==========================================================
   lib/nicknames.js: first-name groups that name the same
   person in practice (Andy/Andrew, Dave/David, ...).
   Used by scripts/validate-puzzles.js to catch a name-bank
   suggestion that a puzzle would reject.
   ========================================================== */
const GROUPS = [
  ["andy","andrew","drew"],["mike","michael","micky","mick"],["steve","steven","stephen"],
  ["jim","james","jimmy"],["bob","robert","bobby","rob","robbie"],["tom","thomas","tommy"],
  ["dave","david"],["chris","christopher"],["tony","anthony"],["nick","nicholas","nicolas"],
  ["phil","philip"],["matt","matthew"],["joe","joseph"],["ben","benjamin"],
  ["dan","daniel","danny"],["sam","samuel"],["alex","alexander","alexandre"],
  ["will","william","bill","billy"],["ron","ronald","ronnie"],["jon","jonathan","jonny"],
  ["pat","patrick"],["ken","kenneth","kenny"],["ed","edward","eddie"],["fred","frederick"],
  ["ian","iain"],["jack","john","johnny"],["greg","gregory"],["wes","wesley"],
  ["charlie","charles"],["jamie","james"],["harry","harold"],["rich","richard","ricky"],
  ["tim","timothy"],["terry","terence"],["paddy","patrick"],["des","desmond"],["mick","michael"]
];
const MAP = new Map();
for (const g of GROUPS) for (const w of g) {
  if (!MAP.has(w)) MAP.set(w, new Set());
  g.forEach(x => MAP.get(w).add(x));
}
export function sameFirstName(a, b) {
  if (a === b) return true;
  // one is a prefix of the other (Dan/Daniel, Amad/Amadou), minimum 3 letters
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  const s = MAP.get(a);
  return !!(s && s.has(b));
}
