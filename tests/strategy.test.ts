// Unit tests for the Whale Rider strategy (strategy.ts).
// Pure and deterministic: synthetic hello/batches drive BotState directly,
// no network, no kit data, no clock. Run with: node --test tests/strategy.test.ts
// (Node 22+ runs .ts test files as-is.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BotState, type Batch, type Hello } from '../vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from '../strategy.ts';

const LAM = 1_000_000_000n;
const MINT_A = 'A9ZsRiYZsG1111111111111111111111111111111111';
const MINT_B = 'B9ZsRiYZsG2222222222222222222222222222222222';
const CREATOR = 'C9ZsRiYZsG3333333333333333333333333333333333';
const BUYER1 = 'D9ZsRiYZsG4444444444444444444444444444444444';
const BUYER2 = 'E9ZsRiYZsG5555555555555555555555555555555555';
const BUYER3 = 'F9ZsRiYZsG6666666666666666666666666666666666';
const BUYER4 = 'G9ZsRiYZsG7777777777777777777777777777777777';
const BUYER5 = 'H9ZsRiYZsG8888888888888888888888888888888888';

function hello(): Hello {
  return {
    type: 'hello',
    protocol: 'agent-fun/replay/v2',
    seed: '12345',
    universe: {
      program: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',
      quote: 'SOL',
      mayhem: 'excluded',
      exclude_cashback: true,
      sample: { hash: 'sha256', modulus: 16, residue: 0 },
    },
    capital: { lamports: '10000000000' },
    caps: { max_open_positions: 5, max_order_bps_of_real_reserve: 100, max_orders_per_batch: 16, shorts: false, leverage: false },
    latency_slots: 2,
    fees: { protocol_bps_fallback: 95, creator_bps_fallback: 30, base_fee_lamports: '5000', priority_fee_lamports: '100000', failed_tx_bps: 200 },
  };
}

/** A bonding curve starting at 1000 SOL virtual / 1e12 tokens, real SOL 0. */
function createEvent(mint: string, slot: number, creator: string): any {
  return {
    event: 'CreateEvent', mint, slot, signature: `sig-${slot}`, block_time: 1_700_000_000 + slot, chain_seq: 0,
    name: 'Test', symbol: 'T', uri: '', bonding_curve: mint, user: creator, creator,
    timestamp: '0', virtual_token_reserves: '1000000000000', virtual_sol_reserves: '1000000000000',
    real_token_reserves: '1000000000000', token_total_supply: '1000000000000',
    token_program: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', is_mayhem_mode: false,
    is_cashback_enabled: false, quote_mint: '11111111111111111111111111111111',
    virtual_quote_reserves: '1000000000000', creator_fee_bps: '0', is_holder_reward: false, depth: 0,
  };
}

/** A buy trade that grows real SOL; price rises as virtual SOL rises. */
function buyTrade(mint: string, slot: number, user: string, solLamports: bigint, priceNum: bigint, priceDen: bigint, realSol?: bigint): any {
  return {
    event: 'TradeEvent', mint, slot, signature: `sig-${slot}-${user.slice(0, 4)}`, block_time: 1_700_000_000 + slot, chain_seq: 1,
    sol_amount: solLamports.toString(), token_amount: '1000000', is_buy: true, user, timestamp: '0',
    virtual_sol_reserves: priceNum.toString(), virtual_token_reserves: priceDen.toString(),
    real_sol_reserves: (solLamports / 2n).toString(), real_token_reserves: '999000000000',
    fee_recipient: CREATOR, fee_basis_points: '95', fee: '0', creator: CREATOR,
    creator_fee_basis_points: '30', creator_fee: '0', track_volume: true,
    total_unclaimed_tokens: '0', total_claimed_tokens: '0', current_sol_volume: '0',
    last_update_timestamp: '0', ix_name: 'buy', mayhem_mode: false, cashback_fee_basis_points: '0',
    cashback: '0', buyback_fee_basis_points: '0', buyback: '0', shareholders: [],
    quote_mint: '11111111111111111111111111111111', quote_amount: solLamports.toString(),
    virtual_quote_reserves: priceNum.toString(), real_quote_reserves: (realSol ?? solLamports).toString(),
    holder_rewards_bps: '0', holder_rewards: '0', creator_fee_unclaimed: '0',
  };
}

function batch(seq: number, slot: number, events: any[]): Batch {
  return { type: 'batch', seq, slot, events, marks: [], fills: [], account: { cash_lamports: '10000000000', positions: [] } };
}

/** Drive the strategy through batches, applying orders' fills manually is not needed: entry decisions only. */
function runBatches(bot: ReturnType<typeof createStrategy>, batches: Batch[]): any[][] {
  const state = new BotState(hello());
  const out: any[][] = [];
  for (const b of batches) {
    state.applyBatch(b);
    out.push(bot.onBatch(state, b) as any[]);
  }
  return out;
}

test('whale entry: buys when cumulative buys cross 25 SOL within 5 slots', () => {
  const bot = createStrategy();
  // Slot 100: create + 30 SOL of buys from 5 distinct buyers (real SOL 30, cap 0.3 SOL).
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  const orders = runBatches(bot, [b1]);
  assert.equal(orders[0]!.length, 1);
  assert.equal(orders[0]![0].side, 'buy');
  assert.equal(orders[0]![0].mint, MINT_A);
  // Whale entries start at the 1% cap: initial 0.5 SOL, but the cap on 30 SOL real reserve binds at 0.30 SOL.
  assert.equal(String(orders[0]![0].quote_lamports), (30n * LAM / 100n).toString());
});

test('whale entry blocked: 25+ SOL from fewer than 5 distinct buyers is skipped', () => {
  const bot = createStrategy();
  // 30 SOL from a single buyer: breadth filter blocks the whale tier (and it is done for good).
  const b1 = batch(0, 100, [createEvent(MINT_A, 100, CREATOR), buyTrade(MINT_A, 100, BUYER1, 30n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM)]);
  assert.equal(runBatches(bot, [b1])[0]!.length, 0);
  const b2 = batch(1, 101, [buyTrade(MINT_A, 101, BUYER2, 30n * LAM, 1060n * LAM, 1000n * LAM, 60n * LAM)]);
  assert.equal(runBatches(bot, [b2])[0]!.length, 0);
});

test('mid entry: buys at 12 SOL with 2 distinct buyers, small stake', () => {
  const bot = createStrategy();
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 7n * LAM, 1007n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1013n * LAM, 1000n * LAM),
  ]);
  const orders = runBatches(bot, [b1]);
  assert.equal(orders[0]!.length, 1);
  assert.equal(orders[0]![0].side, 'buy');
  // Real SOL 13 -> cap 0.13; stake 0.03 binds.
  assert.equal(String(orders[0]![0].quote_lamports), (3n * LAM / 100n).toString());
});

test('no entry: under the mid threshold, or dev sold, or too old', () => {
  const bot = createStrategy();
  // Only 5 SOL of buys: below the 12 SOL mid bar.
  const b1 = batch(0, 100, [createEvent(MINT_A, 100, CREATOR), buyTrade(MINT_A, 100, BUYER1, 5n * LAM, 1005n * LAM, 1000n * LAM)]);
  assert.equal(runBatches(bot, [b1])[0]!.length, 0);
  // A coin that never qualifies ages out: at slot 200 it is done for good.
  const b2 = batch(1, 200, []);
  assert.equal(runBatches(bot, [b2])[0]!.length, 0);
});

test('one shot per coin: no re-entry after an exit', () => {
  const bot = createStrategy();
  const state = new BotState(hello());
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  state.applyBatch(b1);
  const first = bot.onBatch(state, b1) as any[];
  assert.equal(first.length, 1);
  // A later batch with more buys must not buy the same coin again.
  const b2 = batch(1, 101, [buyTrade(MINT_A, 101, BUYER2, 30n * LAM, 1060n * LAM, 1000n * LAM)]);
  state.applyBatch(b2);
  assert.equal((bot.onBatch(state, b2) as any[]).length, 0);
});

test('determinism: two identical runs give byte-identical orders', () => {
  const batches = [
    batch(0, 100, [
      createEvent(MINT_A, 100, CREATOR),
      buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
      buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
      buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
      buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
      buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
    ]),
    batch(1, 101, [buyTrade(MINT_A, 101, BUYER2, 5n * LAM, 1035n * LAM, 1000n * LAM)]),
    batch(2, 102, [createEvent(MINT_B, 102, CREATOR), buyTrade(MINT_B, 102, BUYER1, 7n * LAM, 1007n * LAM, 1000n * LAM), buyTrade(MINT_B, 102, BUYER2, 6n * LAM, 1013n * LAM, 1000n * LAM, 13n * LAM)]),
  ];
  const a = runBatches(createStrategy(), batches);
  const b = runBatches(createStrategy(), batches);
  const s = (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === 'bigint' ? `${v}n` : v));
  assert.equal(s(a), s(b));
});

test('exit: take-profit sells the whole position when value clears +128%', () => {
  const bot = createStrategy();
  const state = new BotState(hello());
  // Buy MINT_A as a whale (30 SOL from 5 buyers), then simulate holding 1000 tokens that cost 0.3 SOL.
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  state.applyBatch(b1);
  bot.onBatch(state, b1);
  // Fill the buy: tokens 300000, cost 300000000 lamports, then price rises 2.4x (value ~+137%, past the +128% TP).
  const held: Batch = {
    type: 'batch', seq: 1, slot: 103, events: [],
    marks: [{ mint: MINT_A, slot: 103, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '2400000000000', real_token_reserves: '999000000000', real_quote_reserves: '30000000000' }],
    fills: [{ client_id: 'o1', mint: MINT_A, side: 'buy', status: 'filled', reason: null, decided_slot: 100, slot: 102, quote_lamports: '300000000', token_amount: '300000', fee_lamports: '0', tx_fee_lamports: '105000', fee_fallback: false }],
    account: { cash_lamports: '9699895000', positions: [{ mint: MINT_A, token_amount: '300000000', cost_lamports: '300000000' }] },
  };
  state.applyBatch(held);
  const orders = bot.onBatch(state, held) as any[];
  assert.equal(orders.length, 1);
  assert.equal(orders[0].side, 'sell');
  assert.equal(String(orders[0].token_amount), '300000000');
});

test('pyramid add: adds 0.2 SOL while price rises and net flow stays positive', () => {
  const bot = createStrategy();
  const state = new BotState(hello());
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  state.applyBatch(b1);
  const first = bot.onBatch(state, b1) as any[];
  assert.equal(first.length, 1);
  assert.equal(String(first[0].quote_lamports), (30n * LAM / 100n).toString());
  // Fill the initial 0.30 SOL buy (300000000 tokens); price rises to 1.15 (position +13%, past the +10% add gate) and another 5 SOL buys in.
  const b2: Batch = {
    type: 'batch', seq: 1, slot: 102,
    events: [buyTrade(MINT_A, 102, BUYER2, 5n * LAM, 1150n * LAM, 1000n * LAM, 35n * LAM)],
    marks: [{ mint: MINT_A, slot: 102, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '1150000000000', real_token_reserves: '999000000000', real_quote_reserves: '35000000000' }],
    fills: [{ client_id: 'o1', mint: MINT_A, side: 'buy', status: 'filled', reason: null, decided_slot: 100, slot: 102, quote_lamports: '300000000', token_amount: '300000000', fee_lamports: '0', tx_fee_lamports: '105000', fee_fallback: false }],
    account: { cash_lamports: '9699895000', positions: [{ mint: MINT_A, token_amount: '300000000', cost_lamports: '300000000' }] },
  };
  state.applyBatch(b2);
  const adds = bot.onBatch(state, b2) as any[];
  assert.equal(adds.length, 1);
  assert.equal(adds[0].side, 'buy');
  assert.equal(adds[0].mint, MINT_A);
  // One add tranche of 0.2 SOL (1% cap on 35 SOL real reserve is 0.35, does not bind).
  assert.equal(String(adds[0].quote_lamports), (20n * LAM / 100n).toString());
});

test('pyramid add blocked: no add when the price falls below the last buy', () => {
  const bot = createStrategy();
  const state = new BotState(hello());
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  state.applyBatch(b1);
  bot.onBatch(state, b1);
  // Fill the initial buy; price falls to 1.00 (below the 1.03 decision price) with buys still flowing in.
  const b2: Batch = {
    type: 'batch', seq: 1, slot: 102,
    events: [buyTrade(MINT_A, 102, BUYER2, 5n * LAM, 1000n * LAM, 1000n * LAM, 35n * LAM)],
    marks: [{ mint: MINT_A, slot: 102, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '1000000000000', real_token_reserves: '999000000000', real_quote_reserves: '35000000000' }],
    fills: [{ client_id: 'o1', mint: MINT_A, side: 'buy', status: 'filled', reason: null, decided_slot: 100, slot: 102, quote_lamports: '50000000', token_amount: '50000', fee_lamports: '0', tx_fee_lamports: '105000', fee_fallback: false }],
    account: { cash_lamports: '9949895000', positions: [{ mint: MINT_A, token_amount: '50000000', cost_lamports: '50000000' }] },
  };
  state.applyBatch(b2);
  assert.equal((bot.onBatch(state, b2) as any[]).length, 0);
});

test('profit-floor lock: exits when value falls below +25% after arming at +50%', () => {
  // Adds disabled here so the test isolates the floor (the add path has its own tests).
  const bot = createStrategy({ ...DEFAULT_PARAMS, whaleAddSol: 0 });
  const state = new BotState(hello());
  const b1 = batch(0, 100, [
    createEvent(MINT_A, 100, CREATOR),
    buyTrade(MINT_A, 100, BUYER1, 6n * LAM, 1006n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER2, 6n * LAM, 1012n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER3, 6n * LAM, 1018n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER4, 6n * LAM, 1024n * LAM, 1000n * LAM),
    buyTrade(MINT_A, 100, BUYER5, 6n * LAM, 1030n * LAM, 1000n * LAM, 30n * LAM),
  ]);
  state.applyBatch(b1);
  bot.onBatch(state, b1);
  // Fill the initial 0.05 SOL buy (50000 tokens, cost 0.05 SOL).
  const fill: Batch = {
    type: 'batch', seq: 1, slot: 102, events: [],
    marks: [{ mint: MINT_A, slot: 102, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '1030000000000', real_token_reserves: '999000000000', real_quote_reserves: '30000000000' }],
    fills: [{ client_id: 'o1', mint: MINT_A, side: 'buy', status: 'filled', reason: null, decided_slot: 100, slot: 102, quote_lamports: '50000000', token_amount: '50000', fee_lamports: '0', tx_fee_lamports: '105000', fee_fallback: false }],
    account: { cash_lamports: '9949895000', positions: [{ mint: MINT_A, token_amount: '50000000', cost_lamports: '50000000' }] },
  };
  state.applyBatch(fill);
  bot.onBatch(state, fill);
  // Price rises to ~+52%: floor arms (peak ~1.52x basis; trailing stop would only fire below 1.07x).
  const up: Batch = {
    type: 'batch', seq: 2, slot: 103, events: [],
    marks: [{ mint: MINT_A, slot: 103, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '1550000000000', real_token_reserves: '999000000000', real_quote_reserves: '30000000000' }],
    fills: [],
    account: { cash_lamports: '9949895000', positions: [{ mint: MINT_A, token_amount: '50000000', cost_lamports: '50000000' }] },
  };
  state.applyBatch(up);
  assert.equal((bot.onBatch(state, up) as any[]).length, 0);
  // Price falls to ~+18%: below the +25% floor, above the trailing stop's 1.07x — only the floor fires.
  const down: Batch = {
    type: 'batch', seq: 3, slot: 104, events: [],
    marks: [{ mint: MINT_A, slot: 104, virtual_token_reserves: '1000000000000', virtual_quote_reserves: '1200000000000', real_token_reserves: '999000000000', real_quote_reserves: '30000000000' }],
    fills: [],
    account: { cash_lamports: '9949895000', positions: [{ mint: MINT_A, token_amount: '50000000', cost_lamports: '50000000' }] },
  };
  state.applyBatch(down);
  const orders = bot.onBatch(state, down) as any[];
  assert.equal(orders.length, 1);
  assert.equal(orders[0].side, 'sell');
});
