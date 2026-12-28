import { CURRENCIES, findPair, searchPairs, convert, lotSize } from './calc.js';

const $ = (id) => document.getElementById(id);
const KEY = 'lot-size-calculator';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const state = { symbol: 'EUR/USD', currency: 'USD', balance: '1000', risk: '1', stop: '20', specs: {}, ...load() };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is off */ } };

let pair = findPair(state.symbol) ?? findPair('EUR/USD');
let rates = null, rateDate = '', rateFailed = false, typedRate = false, rateInverted = false;

// Accepts 1,000.50 and a lone decimal comma such as 0,5.
function num(text) {
  let s = String(text).replace(/\s/g, '');
  s = /^\d+,\d{1,2}$/.test(s) || /^0,\d+$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  return s === '' ? NaN : Number(s);
}
const plain = (n, digits = 2) => n.toLocaleString('en', { maximumFractionDigits: digits });
const price = (n) => n.toLocaleString('en', { maximumSignificantDigits: 6, useGrouping: false });
const money = (n) => n.toLocaleString('en', {
  style: 'currency', currency: state.currency, currencyDisplay: 'narrowSymbol',
  ...(n > 0 && n < 0.1 ? { maximumSignificantDigits: 2 } : {}),
});

/* Pair picker */
const box = $('pair'), list = $('pair-list');
let options = [], active = -1;

function openList(text) {
  const found = searchPairs(text);
  list.replaceChildren();
  options = [];
  let group = '';
  for (const p of found) {
    if (p.group !== group) {
      group = p.group;
      const h = document.createElement('div');
      h.className = 'group'; h.setAttribute('role', 'presentation'); h.textContent = group;
      list.append(h);
    }
    const o = document.createElement('div');
    o.id = 'opt-' + options.length; o.setAttribute('role', 'option');
    o.append(p.symbol);
    if (p.label) { const s = document.createElement('span'); s.textContent = p.label; o.append(s); }
    o.addEventListener('mousedown', (e) => { e.preventDefault(); choose(p); });
    o.pair = p;
    list.append(o); options.push(o);
  }
  if (!found.length) {
    const n = document.createElement('div');
    n.className = 'none'; n.textContent = 'No pair matches. Try a code such as GBP or a name such as gold.';
    list.append(n);
  }
  list.hidden = false;
  box.setAttribute('aria-expanded', 'true');
  setActive(text ? 0 : options.findIndex((o) => o.pair === pair));
}
function setActive(i) {
  options.forEach((o, n) => { o.classList.toggle('active', n === i); o.setAttribute('aria-selected', n === i); });
  active = options[i] ? i : -1;
  if (active < 0) return box.removeAttribute('aria-activedescendant');
  box.setAttribute('aria-activedescendant', options[i].id);
  const o = options[i];
  if (o.offsetTop < list.scrollTop) list.scrollTop = o.offsetTop - 40;
  else if (o.offsetTop + o.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = o.offsetTop + o.offsetHeight - list.clientHeight + 8;
}
function closeList() {
  list.hidden = true;
  box.setAttribute('aria-expanded', 'false');
  box.removeAttribute('aria-activedescendant');
  box.value = pair.symbol;
}
function choose(p) {
  const wasCrypto = pair.crypto;
  pair = p; state.symbol = p.symbol; typedRate = false;
  // Pips and price distance are different units, so an old stop would mislead.
  if (wasCrypto !== p.crypto) { state.stop = ''; $('stop').value = ''; }
  closeList(); showSpecs(); render();
}
box.addEventListener('focus', () => { box.select(); openList(''); });
box.addEventListener('click', () => { if (list.hidden) openList(''); });
box.addEventListener('input', () => openList(box.value));
box.addEventListener('blur', closeList);
box.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (list.hidden) return openList('');
    const step = e.key === 'ArrowDown' ? 1 : -1;
    setActive((active + step + options.length) % options.length);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (!list.hidden && options[active]) choose(options[active].pair);
  } else if (e.key === 'Escape') closeList();
});

/* Contract settings */
const spec = () => ({ pip: pair.pip, contract: pair.contract, ...state.specs[pair.symbol] });
function showSpecs() {
  $('pip').value = plain(spec().pip, 8);
  $('contract').value = plain(spec().contract, 8);
  $('pip-field').hidden = pair.crypto;
}
for (const id of ['pip', 'contract']) {
  $(id).addEventListener('input', (e) => {
    state.specs[pair.symbol] = { ...state.specs[pair.symbol], [id]: num(e.target.value) || 0 };
    render();
  });
}
$('reset').addEventListener('click', () => { delete state.specs[pair.symbol]; showSpecs(); render(); });

/* Conversion rate: quote currency to account currency, shown whichever way is above 1 */
function quoteToAccount() {
  const { quote } = pair, acct = state.currency;
  $('rate-field').hidden = quote === acct;
  if (quote === acct) return 1;
  if (!typedRate) {
    const direct = convert(rates, quote, acct);
    rateInverted = direct ? direct < 1 : pair.base === acct;
    $('rate').value = direct ? price(rateInverted ? 1 / direct : direct) : '';
  }
  const [from, to] = rateInverted ? [acct, quote] : [quote, acct];
  $('rate-label').textContent = `Exchange rate (${from}/${to})`;
  $('rate-note').textContent = typedRate ? 'Using the rate you typed.'
    : $('rate').value ? `Daily rate from ${rateDate}. For an exact size, type the price on your platform.`
    : rateFailed || rates ? `Today's rate didn't load. Type the ${from}/${to} price from your platform.` : 'Loading today\'s rate.';
  const r = num($('rate').value);
  return r > 0 ? (rateInverted ? 1 / r : r) : NaN;
}

/* Result */
const mark = (id, bad) => $(id).setAttribute('aria-invalid', bad);
function row(term, value) {
  const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd');
  t.textContent = term; v.textContent = value; d.append(t, v); return d;
}
function show(kind, text, line, share = 0) {
  $('lots').textContent = text;
  if (kind === 'lots') { const s = document.createElement('small'); s.textContent = text === '1.00' ? 'lot' : 'lots'; $('lots').append(s); }
  $('lots').parentElement.className = 'lots' + (kind === 'lots' ? (text.length > 5 ? ' long' : '') : ' message');
  $('loss').textContent = line;
  $('bar').hidden = kind !== 'lots';
  $('bar').firstElementChild.style.width = `${Math.min(share, 100)}%`;
}

function render() {
  save();
  const { pip, contract } = spec();
  const balance = num(state.balance), riskPct = num(state.risk), stop = num(state.stop);
  $('stop-label').textContent = pair.crypto ? `Stop loss distance (${pair.quote})` : 'Stop loss (pips)';
  $('spec-summary').textContent = pair.crypto ? `1 lot is ${plain(contract, 8)} ${pair.base}`
    : `Pip size ${plain(pip, 8)}, 1 lot is ${plain(contract, 8)} units`;
  const q = quoteToAccount();

  mark('balance', state.balance !== '' && !(balance > 0));
  mark('risk', state.risk !== '' && !(riskPct > 0 && riskPct <= 100));
  mark('stop', state.stop !== '' && !(stop > 0));
  mark('pip', !(pip > 0));
  mark('contract', !(contract > 0));
  mark('rate', typedRate && !(q > 0));
  $('stop-note').textContent = pair.crypto ? 'The gap between your entry price and your stop price.'
    : stop > 0 && pip > 0 ? `That is a price move of ${plain(stop * pip, 8)} on ${pair.symbol}.` : '';

  const r = lotSize({ balance, riskPct, stop, pip, contract, quoteToAccount: q });
  $('details').replaceChildren();
  if (!r) {
    const missing = !(balance > 0) ? 'Enter your account balance'
      : !(riskPct > 0) ? 'Enter how much to risk' : riskPct > 100 ? 'Risk can\'t be over 100%'
      : !(stop > 0) ? 'Enter your stop loss' : !(q > 0) ? 'Enter the exchange rate' : 'Check the pip size and lot units';
    return show('message', missing, 'Your lot size will show here.');
  }
  const unit = pair.crypto ? `${pair.quote} 1 move` : 'pip';
  if (r.lots > 0) {
    show('lots', r.lots.toLocaleString('en', { minimumFractionDigits: 2 }),
      `If your stop is hit you lose about ${money(r.loss)}, which is ${plain(r.loss / balance * 100)}% of your account.`, r.loss / balance * 100);
    $('details').append(row(`Per ${unit} at this size`, money(r.lots * r.pipValue)));
  } else {
    show('message', 'Too small for 0.01 lots',
      `0.01 lots would lose ${money(r.minLoss)} at this stop, over your ${money(r.budget)} limit. A stop of ${plain(r.maxStopAtMin, r.maxStopAtMin < 10 ? 2 : 0)} ${pair.crypto ? pair.quote : 'pips'} or less would fit.`);
  }
  $('details').prepend(row('Most you want to lose', money(r.budget)));
  $('details').append(row(`Per ${unit} at 1 lot`, money(r.pipValue)));
  if (r.lots > 0) $('details').append(row('Position size', `${plain(r.units, 8)} ${pair.base}`));
}

/* Inputs */
$('currency').append(...CURRENCIES.map((c) => new Option(c)));
$('currency').value = state.currency;
$('currency').addEventListener('change', (e) => { state.currency = e.target.value; typedRate = false; render(); });
for (const id of ['balance', 'risk', 'stop']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = e.target.value; render(); });
}
$('rate').addEventListener('input', () => { typedRate = $('rate').value !== ''; render(); });
$('form').addEventListener('submit', (e) => e.preventDefault());

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
async function loadRates() {
  let when;
  try {
    const d = await getJson('https://open.er-api.com/v6/latest/USD');
    if (d.result !== 'success') throw new Error('no rates');
    rates = d.rates; when = new Date(d.time_last_update_unix * 1000);
  } catch {
    try {
      const d = await getJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json');
      rates = Object.fromEntries(Object.entries(d.usd).map(([k, v]) => [k.toUpperCase(), v]));
      when = new Date(d.date);
    } catch { rateFailed = true; }
  }
  if (rates) {
    rates.CNH ??= rates.CNY;
    rateDate = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  }
  render();
}
box.value = pair.symbol;
showSpecs(); render(); loadRates();
