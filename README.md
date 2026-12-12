# Whale Rider — Pump.fun 6h Paper Sprint (TP 1.28 build)

[![make.fun](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/chimu1234/makefun-pumpfun-sharpest-hamsyh/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/chimu1234/makefun-pumpfun-sharpest-hamsyh/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

A deterministic paper-trading bot for the [Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3) bounty on make.fun (free entry, $2 pool, top 8 paid). It trades 10 SOL of paper money on a 6-hour pump.fun bonding-curve replay, ranked by net PnL. Paper money only; no real funds traded.

## How it works

Measured on the kit's dev window, almost every simple rule loses: early momentum fades (the 2-slot latency buys the top of the spike), dip-buying mean-reverts down, and holding strong coins bleeds. The one structural edge is **explosive early buying**: a coin that takes ≥ 25 SOL of buys in its first 5 slots is already a third of the way to the ~85 SOL of real reserves migration needs, with momentum — and from the entry fill those coins run hard before they fade, while the price at completion is no better than the entry price. The money is in the spike, not in holding to migration.

The bot pyramids into that spike instead of taking one shot at it:

| Tier | Entry (within 5 slots of creation) | Size | Exit |
| --- | --- | --- | --- |
| **Whale** | cumulative buys ≥ 25 SOL, real SOL ≥ 10, ≥ 5 distinct non-creator buyers | first buy at the 1%-of-reserve cap (~0.25–0.30 SOL), then 0.2 SOL adds while the position is up ≥ 10%, price ≥ last buy, net flow ≥ 0 — up to 2 SOL/coin, 6 SOL deployed | +128% take-profit, −3% stop, trailing stop (arms +5%, exits on a −30% pullback from the peak), profit-floor lock (once +50%, never exit below +25%), or 2,000 slots |
| **Mid** | cumulative buys ≥ 12 SOL, real SOL ≥ 5, ≥ 2 distinct non-creator buyers | 0.03 SOL, one shot | +30% / −3%, same trailing stop and floor, or 20,000 slots |

The mid tier exists so the run clears the 20-coin guardrail even in a quiet 6-hour window; its own edge is small. Every round trip buys at least 0.01 SOL (the guardrail minimum). A coin whose creator sells before entry is skipped, and a position is never re-entered. At most 5 open positions (the harness cap).

This build adapts our own earlier Whale Rider entry for the same replay harness. Six parameter variants were graded on this kit before finalizing (`candidates.md` has the full log). The take-profit curve rises from +120% (+5.927 SOL) through +128% (+6.421) to +131% (+6.495), then falls off a cliff: +160% loses −2.036 SOL at 47.5% drawdown, because holding past the spike into migration dumps the position. This entry runs **+128%** — 0.074 SOL below the dev-window peak, in exchange for headroom from that cliff on the unseen final. A lower 20 SOL whale threshold (+3.469) and a wider −5% stop (+3.694) were tested and rejected.

## Backtest results (dev window, kit's local grader)

Official `grade-local` (process driver), dev window, TP +128%:

- **Net PnL +6.421 SOL** (return +64.2%), 90% interval −1.495 … +15.657 SOL
- 323 fills over **132 coins**, max drawdown 13.0% (guardrail limit 50%)
- Guardrails met: 132 coins traded (bar: round trips ≥ 0.01 SOL on ≥ 20 coins), drawdown OK
- At 2× fees net PnL is +5.760 SOL
- Top 3 coins made 85% of the gains; without them net PnL is −1.39 SOL — the score is concentrated and the interval crosses zero, so the edge is tail-driven, not a steady grind
- The two graded executions reproduced byte for byte (deterministic)

## Layout

- `main.ts` — entrypoint: the grader runs `node /bot/main.ts`
- `strategy.ts` — the strategy (this is the bot; everything else is the kit's SDK)
- `vendor/makefun-bot.ts` — the kit's `sdk/ts/makefun-bot.ts`, vendored byte for byte
- `tests/strategy.test.ts` — unit tests (`node --test tests/strategy.test.ts`): entries, exits, one-shot rule, determinism, pyramid adds, profit-floor lock
- `candidates.md` — the variant log behind the chosen parameters
- `.makefun/owner.json` — claim file naming the payout wallet

## Rules of the run

- Deterministic: no clock, no environment, no randomness — every decision is a pure function of the batches the harness sends, so the two graded executions produce byte-identical action logs.
- Writes nothing at runtime: the bot only answers on stdout, so it runs unchanged with the code directory mounted read-only.
- No network at grade time; everything the bot runs is in this repository.
- License: MIT.
