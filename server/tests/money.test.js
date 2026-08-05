import { toDecimal128, add, subtract, sum, format, toNumber } from '../src/utils/money.js';

describe('money utils (decimal-exact)', () => {
  test('add avoids binary float error (0.1 + 0.2)', () => {
    expect(add('0.1', '0.2').toString()).toBe('0.3');
  });

  test('sum totals a list exactly', () => {
    expect(sum(['10.10', '20.20', '5.05']).toString()).toBe('35.35');
  });

  test('subtract', () => {
    expect(subtract('100', '0.01').toString()).toBe('99.99');
  });

  test('toDecimal128 rounds to 2dp and stores as Decimal128', () => {
    const d = toDecimal128('1234.5');
    expect(d.toString()).toBe('1234.50');
    expect(toNumber(d)).toBe(1234.5);
  });

  test('format renders KES with grouping', () => {
    expect(format('1234567.5')).toBe('Ksh 1,234,567.50');
  });
});
