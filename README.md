# Lot size calculator

Works out how many lots to trade from your balance, risk % and stop loss. Covers forex, metals and crypto in 11 account currencies.

    lots = (balance x risk %) / (stop in pips x pip value per lot)

The result is rounded down to 0.01 lots so the loss stays inside your risk.

## Run it

Plain HTML, CSS and JavaScript with no build step.

    npm start    # http://localhost:3000
    npm test

## Notes

- `calc.js` holds the pair list, contract sizes and maths. `app.js` is the page.
- Contract sizes differ between brokers. Users can change them per pair under the contract settings.
- Crypto stops are entered as a price distance, because crypto has no standard pip.
- Exchange rates come from [ExchangeRate-API](https://www.exchangerate-api.com) once a day, with a jsDelivr-hosted fallback. Users can type a live price instead.
- For information only. Not financial advice.
