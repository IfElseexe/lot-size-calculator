// Pair list, contract specs and the lot size maths. No DOM code in here.
const FX = 100000;
const BIG_QUOTES = ['JPY', 'HUF', 'KRW', 'IDR', 'VND', 'COP', 'CLP', 'NGN'];

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD', 'SGD', 'HKD', 'NGN'];

export const GROUPS = {
  Majors: 'EUR/USD GBP/USD USD/JPY USD/CHF AUD/USD USD/CAD NZD/USD',
  Crosses: 'EUR/GBP EUR/JPY EUR/CHF EUR/AUD EUR/CAD EUR/NZD EUR/SGD GBP/JPY GBP/CHF GBP/AUD GBP/CAD GBP/NZD GBP/SGD AUD/JPY AUD/CHF AUD/CAD AUD/NZD AUD/SGD AUD/HKD CAD/JPY CAD/CHF CHF/JPY NZD/JPY NZD/CHF NZD/CAD NZD/SGD',
  Metals: 'XAU/USD XAG/USD XAU/EUR XAU/GBP XAG/EUR XPD/USD',
  Crypto: 'BTC/USD ETH/USD LTC/USD XRP/USD BCH/USD ADA/USD SOL/USD DOT/USD DOGE/USD AVAX/USD LINK/USD BNB/USD MATIC/USD',
  Exotics: 'EUR/TRY EUR/SEK EUR/NOK EUR/PLN EUR/HUF EUR/CZK EUR/DKK EUR/ZAR EUR/MXN USD/TRY USD/SEK USD/NOK USD/PLN USD/HUF USD/CZK USD/DKK USD/ZAR USD/MXN USD/BRL USD/SGD USD/HKD USD/THB USD/MYR USD/INR USD/KRW USD/CNH USD/AED USD/SAR USD/QAR USD/KWD USD/PHP USD/IDR USD/VND USD/EGP USD/NGN USD/COP USD/CLP USD/PEN USD/RON GBP/ZAR GBP/TRY GBP/SEK GBP/NOK GBP/PLN GBP/HUF GBP/MXN',
};

const NAMES = {
  XAU: 'gold', XAG: 'silver', XPD: 'palladium', BTC: 'bitcoin', ETH: 'ethereum', LTC: 'litecoin',
  XRP: 'ripple', BCH: 'bitcoin cash', ADA: 'cardano', SOL: 'solana', DOT: 'polkadot', DOGE: 'dogecoin',
  AVAX: 'avalanche', LINK: 'chainlink', BNB: 'binance', MATIC: 'polygon', EUR: 'euro', GBP: 'pound cable',
  JPY: 'yen', CHF: 'franc', NGN: 'naira', ZAR: 'rand', AUD: 'aussie', NZD: 'kiwi', CAD: 'loonie',
};
const METAL_CONTRACT = { XAU: 100, XAG: 5000, XPD: 50 };

export const PAIRS = Object.entries(GROUPS).flatMap(([group, list]) =>
  list.split(' ').map((symbol) => {
    const [base, quote] = symbol.split('/');
    const crypto = group === 'Crypto';
    return {
      symbol, base, quote, group, crypto,
      // Crypto has no agreed pip, so its stop is a plain price distance.
      pip: crypto ? 1 : group === 'Metals' || BIG_QUOTES.includes(quote) ? 0.01 : 0.0001,
      contract: crypto ? 1 : METAL_CONTRACT[base] ?? FX,
      label: METAL_CONTRACT[base] || crypto ? NAMES[base] : '',
      search: `${symbol} ${base}${quote} ${NAMES[base] ?? ''} ${NAMES[quote] ?? ''}`.toLowerCase(),
    };
  }));

export const findPair = (symbol) => PAIRS.find((p) => p.symbol === symbol);

export function searchPairs(text) {
  const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return PAIRS.filter((p) => words.every((w) => p.search.includes(w)));
}

// How many units of `to` one unit of `from` buys. `usd` maps currency -> units per 1 USD.
export function convert(usd, from, to) {
  if (from === to) return 1;
  const a = usd?.[from], b = usd?.[to];
  return a > 0 && b > 0 ? b / a : null;
}

// quoteToAccount: account currency received for one unit of the pair's quote currency.
export function lotSize({ balance, riskPct, stop, pip, contract, quoteToAccount }) {
  const inputs = [balance, riskPct, stop, pip, contract, quoteToAccount];
  if (!inputs.every((n) => Number.isFinite(n) && n > 0) || riskPct > 100) return null;
  const budget = balance * riskPct / 100;
  const pipValue = pip * contract * quoteToAccount;
  const exact = budget / (stop * pipValue);
  // Round down so the loss never goes over the budget.
  const lots = Math.floor(exact * 100 + 1e-7) / 100;
  return {
    budget, pipValue, exact, lots,
    loss: lots * stop * pipValue,
    minLoss: 0.01 * stop * pipValue,
    maxStopAtMin: budget / (0.01 * pipValue),
    units: lots * contract,
    distance: stop * pip,
  };
}
