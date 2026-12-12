// Entrypoint for the sharpest-sprint bot. The grader launches this file
// directly (`node /bot/main.ts`) and speaks the agent-fun/replay/v2
// protocol over stdin/stdout: a hello line, then one batch of chain
// events, marks and fills per slot, each answered with that slot's orders.
//
// All decision-making lives in strategy.ts; this file only wires the
// graded parameter set into the vendored kit shim (vendor/makefun-bot.ts,
// copied byte for byte from the kit SDK), which owns the wire format and
// keeps the account state current between batches. The bot reads no
// clock, no environment and no files, and writes nothing but its replies,
// so identical input streams produce identical order logs.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
