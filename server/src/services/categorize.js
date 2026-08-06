// Proposes a category for an imported row. Two layers:
//   1. The user's own CategorizationRule records (Phase 6) — highest priority.
//   2. A built-in keyword heuristic for common Kenyan merchants/narratives.
// These are only SUGGESTIONS surfaced in the review UI; the user confirms.
import { CategorizationRule } from '../models/CategorizationRule.js';
import { Category } from '../models/Category.js';

// keyword (lowercase, matched as substring) -> default category NAME.
const KEYWORDS = [
  [['airtime', 'bundle', 'data deal', 'safaricom data'], 'Airtime/Data'],
  [['kplc', 'token', 'electricity', 'water', 'nairobi water', 'utilit'], 'Utilities'],
  [['rent'], 'Rent'],
  [['naivas', 'carrefour', 'quickmart', 'quick mart', 'supermarket', 'chandarana'], 'Shopping'],
  [['uber', 'bolt', 'little cab', 'matatu', 'fare', 'fuel', 'petrol', 'shell', 'total energies', 'rubis'], 'Transport'],
  [['hospital', 'pharmacy', 'clinic', 'chemist', 'medical', 'goodlife'], 'Health'],
  [['restaurant', 'cafe', 'java', 'kfc', 'pizza', 'food', 'hotel', 'eatery'], 'Food'],
  [['send money', 'transfer to', 'sent to'], 'Family/Send Money'],
  [['netflix', 'showmax', 'dstv', 'spotify', 'betting', 'sportpesa'], 'Entertainment'],
  [['salary', 'payroll'], 'Salary'],
];

// Build a reusable proposer bound to the user's rules + categories.
export async function buildProposer(userId) {
  const [rules, categories] = await Promise.all([
    CategorizationRule.find({ userId, active: true }).sort({ priority: -1 }).lean(),
    Category.find({ userId }).lean(),
  ]);
  const byName = new Map(categories.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c._id.toString()]));

  const resolve = (name, type) => byName.get(`${type}:${name.toLowerCase()}`) || null;

  return function propose(row) {
    const hay = `${row.merchant || ''} ${row.note || ''}`.toLowerCase();

    // 1. User rules first.
    for (const rule of rules) {
      const cat = categories.find((c) => c._id.toString() === rule.categoryId?.toString());
      if (!cat || cat.type !== row.type) continue;
      const hit =
        rule.matchType === 'regex'
          ? safeRegex(rule.pattern).test(hay)
          : hay.includes(rule.pattern.toLowerCase());
      if (hit) return cat._id.toString();
    }

    // 2. Built-in keyword heuristic.
    for (const [words, name] of KEYWORDS) {
      if (words.some((w) => hay.includes(w))) {
        const id = resolve(name, row.type);
        if (id) return id;
      }
    }
    return null;
  };
}

function safeRegex(pattern) {
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return { test: () => false };
  }
}
