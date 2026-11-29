// Overview data for the demo week (fictional). Monday's figure matches archive.js (117 sent on 7 Dec).
// Shapes follow an anonymised job log: a normal day is about 74 jobs, the busiest 10% of days have 103+.
// "due" = jobs due that day; "overnight" = jobs that came in between 20:00 and 02:00 the night before.
// dueHours = share of a day's jobs due in each hour 12:00-23:00 (from the log; almost nothing is due before noon).
window.OVERVIEW = {
  normalDay: 74,
  levels: [
    { max: 74, key: 'quiet', label: 'Quiet' },
    { max: 103, key: 'busy', label: 'Busy' },
    { max: Infinity, key: 'over', label: 'Very busy' },
  ],
  dueHours: { 12: 1.0, 13: 5.0, 14: 8.3, 15: 11.2, 16: 8.6, 17: 16.7, 18: 11.9, 19: 9.5, 20: 8.0, 21: 5.1, 22: 7.5, 23: 6.7 },
  leadDays: { same: 42.5, next: 35.2, later: 22.3 },
  week: [
    { date: '2026-12-07', due: 117, overnight: 31 },
    { date: '2026-12-08', due: 96, overnight: 34 },
    { date: '2026-12-09', due: 108, overnight: 0 },
    { date: '2026-12-10', due: 61, overnight: 0 },
    { date: '2026-12-11', due: 82, overnight: 0 },
  ],
  notices: [
    { id: 'n1', kind: 'standard', brand: 'b-purr', at: '2026-12-08T03:05:00Z', by: 'Oat',
      title: 'Allergen line on every pouch, in EN, DE and IT',
      body: 'From today every Purrfin pouch carries the allergen line in three languages. Use the legend v2 template. The old single-language line is no longer accepted.',
      seen: ['Oat', 'Joy', 'Nat', 'Wan'] },
    { id: 'n2', kind: 'studio', at: '2026-12-08T02:00:00Z', by: 'Wan',
      title: 'Ready to send closes at 18:30 from Mon 14 Dec',
      body: 'The PM team collects the last batch earlier. Anything approved after 18:30 goes out the next morning.',
      seen: ['Wan', 'Oat', 'Joy', 'Fon', 'Kai', 'Mint'] },
    { id: 'n3', kind: 'standard', brand: 'b-hazel', at: '2026-12-03T08:00:00Z', by: 'Joy',
      title: 'Trap gold foil 0.2 mm against dark brown',
      body: 'Two fixes for this in one week. Trap 0.2 mm, foil spreads into the brown. Check it yourself before sending to check.',
      seen: ['Joy', 'Oat', 'Wan', 'Mint', 'Arm', 'Fon', 'Kai', 'Ploy', 'Nat'] },
    { id: 'n4', kind: 'standard', brand: 'b-crunch', at: '2026-12-07T04:00:00Z', by: 'Oat',
      title: 'EAN quiet zone at least 2.5 mm',
      body: 'The new Crunchetta printer rejects barcodes with less. Applies to every Crunchetta job from now on.',
      seen: ['Oat', 'Joy', 'Wan', 'Beam', 'Mint', 'Fon', 'Kai', 'Ploy', 'Nat'] },
  ],
};
