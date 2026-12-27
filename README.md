# blubb

Everybody starts with 8.3 test SOL and taps with 0.001, 0.002 or 0.005. The live price of Solana or Bitcoin swims through a sea of bubbles. Tap one: if the line touches it, it pops and you win. Drag across several to string them. Test money only.

    npm install
    npm run dev          # play it locally
    npm run build        # the real site, in dist/
    npm run build:single # closed preview, one file, no exchanges
    npm test             # the maths, checked against simulated prices
    npm run test:play    # plays the real site in a browser (dev server + playwright needed)
    npm run test:prices prices.jsonl   # the odds, checked against recorded real prices

- `src/odds.ts` chances and multipliers. The house keeps 8% on one bubble, 10% on a string, and up to 5% more on long shots. Nothing pays under 1.5x or over 200x.
- `test/fit.ts` fits the odds to recorded prices, `test/jumps.ts` checks that chasing price jumps does not pay. `test/people.ts` taps the way people do: they get back roughly 35 to 95%.
- `src/feed.ts` Coinbase, Binance and Kraken blended into one line, plus the made-up practice current.
- `src/game.ts` bets, payouts, refunds, the daily dive, computer players.
- `src/gl.ts`, `src/scene.ts`, `src/pin.ts` everything you see.
- `src/account.ts` the balance you play from: add, take out, history. Test SOL, and nothing here can create or send a transaction.

Before any real money: everything is decided in the browser today. Balances, deposit addresses, prices, bets and payouts have to move to a server first.
