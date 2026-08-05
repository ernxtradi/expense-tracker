// Account balances are DERIVED, never stored: openingBalance + the net effect
// of every transaction. Rules:
//   income   -> + on accountId
//   expense  -> - on accountId
//   transfer -> - on accountId, + on counterAccountId
//   split children (splitParentId set) are IGNORED — the split parent already
//     carries the full amount that hit the account.
//
// Volumes for a single user are small, so we compute in JS with decimal.js for
// exactness rather than a transfer-aware aggregation pipeline.
import { Account } from '../models/Account.js';
import { Transaction } from '../models/Transaction.js';
import { toDecimal, toNumber, Decimal } from '../utils/money.js';

// Returns a Map<accountId(string), Decimal> of live balances for a user.
export async function computeBalances(userId) {
  const accounts = await Account.find({ userId }).lean();
  const balances = new Map();
  for (const acc of accounts) {
    balances.set(acc._id.toString(), toDecimal(acc.openingBalance));
  }

  const bump = (id, delta) => {
    if (!id) return;
    const key = id.toString();
    balances.set(key, (balances.get(key) ?? new Decimal(0)).plus(delta));
  };

  const txns = await Transaction.find({
    userId,
    splitParentId: null, // exclude split children
  })
    .select('type amount accountId counterAccountId')
    .lean();

  for (const t of txns) {
    const amount = toDecimal(t.amount);
    if (t.type === 'income') {
      bump(t.accountId, amount);
    } else if (t.type === 'expense') {
      bump(t.accountId, amount.negated());
    } else if (t.type === 'transfer') {
      bump(t.accountId, amount.negated());
      bump(t.counterAccountId, amount);
    }
  }

  return balances;
}

// Live balance for a single account, as a Decimal.
export async function computeAccountBalance(userId, accountId) {
  const balances = await computeBalances(userId);
  return balances.get(accountId.toString()) ?? new Decimal(0);
}

// Accounts with a `balance` number attached, plus the total cash position.
export async function accountsWithBalances(userId) {
  const accounts = await Account.find({ userId }).sort({ createdAt: 1 }).lean();
  const balances = await computeBalances(userId);
  let total = new Decimal(0);
  const withBalances = accounts.map((acc) => {
    const bal = balances.get(acc._id.toString()) ?? new Decimal(0);
    if (!acc.isArchived) total = total.plus(bal);
    return {
      id: acc._id.toString(),
      name: acc.name,
      type: acc.type,
      institution: acc.institution,
      currency: acc.currency,
      isArchived: acc.isArchived,
      openingBalance: toNumber(acc.openingBalance),
      balance: bal.toNumber(),
    };
  });
  return { accounts: withBalances, totalCash: total.toNumber() };
}
