// Loan amortization + repayment application.
//
// Two interest models:
//   reducing — interest each period is charged on the OUTSTANDING balance
//     (standard amortizing loan; most Kenyan bank/SACCO loans).
//   flat     — interest is charged on the ORIGINAL principal for the whole term,
//     then split evenly (common for informal/mobile loans quoted as a flat fee).
//
// A zero interest rate degenerates to equal principal instalments in both models.
// All money math is decimal.js; the final instalment absorbs rounding so the
// principal portions sum exactly to the principal.
import { toDecimal, Decimal } from '../utils/money.js';
import { addMonths, monthsBetween } from '../utils/dates.js';

function termMonths(loan) {
  if (loan.termMonths && loan.termMonths > 0) return Math.round(loan.termMonths);
  if (loan.dueDate) {
    const n = monthsBetween(loan.startDate || loan.createdAt || new Date(), loan.dueDate);
    return n > 0 ? n : 0;
  }
  return 0;
}

// Returns an array of { dueDate, amount, principalPortion, interestPortion, paid }.
export function generateSchedule(loan) {
  const n = termMonths(loan);
  const P = toDecimal(loan.principal);
  if (n <= 0 || P.lte(0)) return [];

  const annual = toDecimal(loan.interestRate || 0).div(100);
  const r = annual.div(12); // monthly rate
  const start = loan.startDate || loan.createdAt || new Date();
  const rows = [];

  const round = (d) => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  if (loan.interestType === 'flat') {
    const years = new Decimal(n).div(12);
    const totalInterest = P.times(annual).times(years);
    const perPrincipal = round(P.div(n));
    const perInterest = round(totalInterest.div(n));
    for (let i = 1; i <= n; i += 1) {
      rows.push({
        dueDate: addMonths(start, i),
        principalPortion: perPrincipal,
        interestPortion: perInterest,
        amount: perPrincipal.plus(perInterest),
      });
    }
  } else {
    // reducing balance
    let balance = P;
    let payment;
    if (r.isZero()) {
      payment = round(P.div(n));
    } else {
      // P*r / (1 - (1+r)^-n)
      const factor = new Decimal(1).minus(new Decimal(1).plus(r).pow(-n));
      payment = round(P.times(r).div(factor));
    }
    for (let i = 1; i <= n; i += 1) {
      const interest = round(balance.times(r));
      let principal = round(payment.minus(interest));
      if (principal.gt(balance)) principal = balance;
      balance = balance.minus(principal);
      rows.push({
        dueDate: addMonths(start, i),
        principalPortion: principal,
        interestPortion: interest,
        amount: principal.plus(interest),
      });
    }
  }

  // Absorb any rounding drift into the last instalment so principals sum to P.
  const principalSum = rows.reduce((a, x) => a.plus(x.principalPortion), new Decimal(0));
  const drift = P.minus(principalSum);
  if (!drift.isZero() && rows.length) {
    const last = rows[rows.length - 1];
    last.principalPortion = last.principalPortion.plus(drift);
    last.amount = last.principalPortion.plus(last.interestPortion);
  }

  return rows.map((x) => ({
    dueDate: x.dueDate,
    amount: x.amount.toFixed(2),
    principalPortion: x.principalPortion.toFixed(2),
    interestPortion: x.interestPortion.toFixed(2),
    paid: false,
  }));
}

// Total to repay (principal + interest) over the schedule.
export function scheduleTotals(schedule) {
  const principal = schedule.reduce((a, s) => a.plus(toDecimal(s.principalPortion)), new Decimal(0));
  const interest = schedule.reduce((a, s) => a.plus(toDecimal(s.interestPortion)), new Decimal(0));
  return { principal: principal.toNumber(), interest: interest.toNumber(), total: principal.plus(interest).toNumber() };
}

// Greedily mark schedule instalments paid from cumulative repayments so the
// schedule view reflects progress. Mutates the loan's schedule array in place.
export function applyRepaymentsToSchedule(loan) {
  if (!loan.schedule || loan.schedule.length === 0) return;
  let paidPool = loan.repayments.reduce((a, r) => a.plus(toDecimal(r.amount)), new Decimal(0));
  for (const inst of loan.schedule) {
    const due = toDecimal(inst.amount);
    if (paidPool.gte(due) && due.gt(0)) {
      inst.paid = true;
      paidPool = paidPool.minus(due);
    } else {
      inst.paid = false;
    }
  }
}
