# blubb

Everybody starts with $500 of play money. The live price of Solana or Bitcoin swims through a sea of bubbles. Tap one: if the line touches it, it pops and you win. Drag across several to string them. Play money only.

    npm install
    npm run dev          # play it locally
    npm run build        # the real site, in dist/
    npm run build:single # closed preview, one file, no exchanges or wallets
    npm test             # the maths, checked against simulated prices
    npm run test:play    # plays the real site in a browser (dev server + playwright needed)
    npm run test:prices prices.jsonl   # the odds, checked against recorded real prices

- `src/odds.ts` chances and multipliers. The house keeps 4% on one bubble, 6% on a string.
- `src/feed.ts` Coinbase, Binance and Kraken blended into one line, plus the made-up practice current.
- `src/game.ts` bets, payouts, refunds, the daily dive, computer players.
- `src/gl.ts`, `src/scene.ts`, `src/pin.ts` everything you see.
- `src/wallet.ts` sign-in by message. Nothing here can create or send a transaction.

Before any real money: everything is decided in the browser today. Prices, bets and payouts would have to move to a server.
