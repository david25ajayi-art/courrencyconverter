const currencyForm = document.getElementById('currency-form');
const amountInput = document.getElementById('amount');
const fromSelect = document.getElementById('from-currency');
const toSelect = document.getElementById('to-currency');
const resultDiv = document.getElementById('result');
const errorDiv = document.getElementById('error');
const ratesStatus = document.getElementById('rates-status');
const ratesChart = document.getElementById('rates-chart');
const rateSearch = document.getElementById('rate-search');

const ratesCache = new Map();
let currencyCodes = ['USD'];
const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' });

function getCurrencyName(code) {
  return currencyNames.of(code) || code;
}

async function getRates(baseCurrency) {
  if (ratesCache.has(baseCurrency)) return ratesCache.get(baseCurrency);

  const response = await fetch(
    `https://api.exchangerate-api.com/v4/latest/${encodeURIComponent(baseCurrency)}`
  );
  if (!response.ok) {
    throw new Error(`The exchange rate service returned status ${response.status}.`);
  }

  const data = await response.json();
  if (!data.rates || typeof data.rates !== 'object') {
    throw new Error('The exchange rate service returned an unexpected response.');
  }

  ratesCache.set(baseCurrency, data.rates);
  return data.rates;
}

function fillCurrencyOptions(rates) {
  currencyCodes = Object.keys(rates).sort();
  for (const select of [fromSelect, toSelect]) {
    const currentValue = select.value;
    select.replaceChildren(...currencyCodes.map((code) => {
      const option = document.createElement('option');
      option.value = code;
      option.textContent = `${code} — ${getCurrencyName(code)}`;
      return option;
    }));
    select.value = currencyCodes.includes(currentValue) ? currentValue : 'USD';
  }
}

function renderRates(rates, baseCurrency) {
  const query = rateSearch.value.trim().toUpperCase();
  const entries = Object.entries(rates)
    .filter(([code]) => `${code} ${getCurrencyName(code)}`.toUpperCase().includes(query))
    .sort(([codeA], [codeB]) => codeA.localeCompare(codeB));

  ratesChart.replaceChildren();
  if (entries.length === 0) {
    ratesChart.textContent = 'No currencies match your search.';
    return;
  }

  const maxLog = Math.log10(Math.max(...Object.values(rates)) + 1);
  for (const [code, rate] of entries) {
    const row = document.createElement('div');
    row.className = 'rate-row';

    const label = document.createElement('span');
    label.className = 'rate-code';
    label.textContent = `${code} — ${getCurrencyName(code)}`;
    label.title = getCurrencyName(code);

    const track = document.createElement('span');
    track.className = 'rate-track';
    track.setAttribute('aria-hidden', 'true');

    const bar = document.createElement('span');
    bar.className = 'rate-bar';
    bar.style.width = `${Math.max(8, (Math.log10(rate + 1) / maxLog) * 100)}%`;
    track.append(bar);

    const value = document.createElement('span');
    value.className = 'rate-value';
    value.textContent = `${rate.toLocaleString(undefined, { maximumSignificantDigits: 7 })} ${code}`;

    row.append(label, track, value);
    row.setAttribute('aria-label', `1 ${baseCurrency} equals ${value.textContent}`);
    ratesChart.append(row);
  }
}

async function updateChart(baseCurrency = fromSelect.value) {
  ratesStatus.textContent = `Loading rates for ${baseCurrency}…`;
  ratesChart.replaceChildren();
  try {
    const rates = await getRates(baseCurrency);
    fillCurrencyOptions(rates);
    // Restore the chosen base after populating the complete currency list.
    fromSelect.value = baseCurrency;
    ratesStatus.textContent = `Rates compared with 1 ${baseCurrency}. Bar lengths use a log scale to keep every currency visible.`;
    renderRates(rates, baseCurrency);
  } catch (error) {
    ratesStatus.textContent = `Could not load rates. ${error.message}`;
  }
}

currencyForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const rawAmount = amountInput.value.trim();
  const amount = Number(rawAmount);
  const fromCurrency = fromSelect.value;
  const toCurrency = toSelect.value;

  if (!rawAmount || !Number.isFinite(amount) || amount < 0) {
    errorDiv.textContent = 'Please enter a valid amount.';
    resultDiv.textContent = '';
    return;
  }

  errorDiv.textContent = '';
  resultDiv.textContent = 'Converting…';

  try {
    const rates = await getRates(fromCurrency);
    const rate = rates[toCurrency];
    if (typeof rate !== 'number') {
      throw new Error('That currency is not supported by the exchange rate service.');
    }
    const convertedAmount = (amount * rate).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    resultDiv.textContent = `${amount} ${fromCurrency} = ${convertedAmount} ${toCurrency}`;
  } catch (error) {
    errorDiv.textContent = `Could not convert currencies. ${error.message}`;
    resultDiv.textContent = '';
  }
});

amountInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    currencyForm.requestSubmit();
  }
});

fromSelect.addEventListener('change', () => updateChart(fromSelect.value));
rateSearch.addEventListener('input', async () => {
  const rates = ratesCache.get(fromSelect.value);
  if (rates) renderRates(rates, fromSelect.value);
});

updateChart('USD');
