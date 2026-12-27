# blubb

Everybody starts with 8.3 test SOL and taps with 0.001, 0.002 or 0.005. The live price of Solana or Bitcoin swims through a sea of bubbles. Tap one: if the line touches it, it pops and you win. Drag across several to string them. It runs on Solana's test network: no real money.

    npm install
    npm run dev          # play it locally
    npm run build        # the real site, in dist/
    npm run build:single # closed preview, one file, no exchanges
    npm test             # the maths, checked against simulated prices
    npm run test:play    # plays the real site in a browser (dev server + playwright needed)
    npm run house        # the server on an always-on machine (settings below)
    npm run test:house   # the server against a real Postgres: PG=postgres://…
    npm run test:desk    # approving withdrawals: PG=postgres://…
    npm run test:chain   # deposits and withdrawals on Solana's own engine: PG=postgres://…
    npm run test:prices prices.jsonl   # the odds, checked against recorded real prices

- `src/odds.ts` chances and multipliers. The house keeps 8% on one bubble, 10% on a string, and up to 5% more on long shots. Nothing pays under 1.5x or over 200x.
- `test/fit.ts` fits the odds to recorded prices, `test/jumps.ts` checks that chasing price jumps does not pay. `test/people.ts` taps the way people do: they get back roughly 35 to 95%.
- `src/feed.ts` Coinbase, Binance and Kraken blended into one line, plus the made-up practice current.
- `src/game.ts` bets, payouts, refunds, the daily dive, computer players.
- `src/gl.ts`, `src/scene.ts`, `src/pin.ts` everything you see.
- `src/net.ts` the line to the server. Without `VITE_HOUSE` the page plays by itself with made-up money (`src/account.ts`).
- `server/engine.ts` prices, bubbles and bets, decided on the server. `server/house.ts` players and their connections.
- `server/schema.sql` the books, in Postgres (Supabase). Every change of a balance is a line in the ledger. Its functions only answer to `HOUSE_KEY`.
- `server/chain.ts`, `server/solana.ts` a deposit address per player, sweeping to the vault, withdrawals that leave exactly once.
- `desk.html`, `src/desk.ts`, `server/desk.ts` the owner's desk: withdrawals above `REVIEW_OVER_SOL` per player in 24 hours wait there for a yes or a no. Opens with `ADMIN_KEY`, at least 32 characters.
- `api/live.ts` the same server on Vercel. Connections last five minutes there, players are moved to a new one between bets.

## Settings

`HOUSE_SEED` makes every address and holds the money: whoever has it has the vault, and losing it loses the vault. `HOUSE_KEY` opens the books; the database keeps only its sha256, in `house.config`. Both are 32 random bytes in hex. Then `SUPABASE_URL`, `SUPABASE_KEY`, and optionally `SOLANA_RPC`, `DAY_MAX_SOL` (10), `REVIEW_OVER_SOL` (2), `CLOSED_COUNTRIES`.

`SOLANA_NET` is `devnet` unless it says `mainnet`, and then the server refuses to start without a `LICENCE`. The keys used for testing must not be used for real SOL.

## Switching to real SOL

1. The gambling licence is granted. Its name and number go in `LICENCE`, and players see them. Without it the server does not start on `mainnet`.
2. `npm run keys` on your own computer. Put the three secrets in the host's settings and run the line it prints in the Supabase SQL editor.
3. Set `SOLANA_RPC` to a paid Solana connection, `SOLANA_NET` to `mainnet`, and `CLOSED_COUNTRIES` to what the licence says.
4. Fund the house wallet. A bet is only taken if the wallet can pay it on top of everything owed.
5. Before opening the doors: one small deposit, a few bets and one withdrawal with your own SOL, and one withdrawal through the desk.
