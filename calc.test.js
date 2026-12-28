import test from 'node:test';
import assert from 'node:assert/strict';
import { PAIRS, findPair, searchPairs, convert, lotSize } from './calc.js';

const size = (symbol, balance, riskPct, stop, quoteToAccount = 1) => {
  const { pip, contract } = findPair(symbol);
  return lotSize({ balance, riskPct, stop, pip, contract, quoteToAccount });
};

test('EUR/USD in a USD account', () => {
  const r = size('EUR/USD', 3000, 5, 76);
  assert.equal(r.lots, 0.19);
  assert.ok(Math.abs(r.pipValue - 10) < 1e-9);
  assert.ok(r.loss <= r.budget);
});
test('gold', () => assert.equal(size('XAU/USD', 3000, 5, 76).lots, 1.97));
test('USD/JPY converts yen to dollars', () => assert.equal(size('USD/JPY', 3000, 5, 76, 1 / 162.592).lots, 0.32));
test('silver pip is worth $50 a lot', () => assert.equal(size('XAG/USD', 1000, 1, 1).pipValue, 50));
test('bitcoin uses price distance', () => assert.equal(size('BTC/USD', 1000, 1, 500).lots, 0.02));
test('exact hundredths are not lost to floating point', () => assert.equal(size('EUR/USD', 1000, 1, 20).lots, 0.05));
test('too small for a micro lot', () => {
  const r = size('EUR/USD', 50, 1, 50);
  assert.equal(r.lots, 0);
  assert.ok(Math.abs(r.minLoss - 5) < 1e-9 && Math.abs(r.maxStopAtMin - 5) < 1e-9);
});
test('bad input gives no result', () => {
  assert.equal(size('EUR/USD', 1000, 0, 20), null);
  assert.equal(size('EUR/USD', 1000, 101, 20), null);
  assert.equal(size('EUR/USD', NaN, 1, 20), null);
  assert.equal(size('USD/JPY', 1000, 1, 20, null), null);
});
test('conversion', () => {
  const usd = { USD: 1, GBP: 0.8, JPY: 160 };
  assert.equal(convert(usd, 'GBP', 'JPY'), 200);
  assert.equal(convert(usd, 'JPY', 'JPY'), 1);
  assert.equal(convert(null, 'GBP', 'USD'), null);
});
test('search and list', () => {
  assert.equal(searchPairs('gold')[0].symbol, 'XAU/USD');
  assert.ok(searchPairs('gbpjpy').length === 1);
  assert.equal(new Set(PAIRS.map((p) => p.symbol)).size, PAIRS.length);
});
