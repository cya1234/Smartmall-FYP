// tools/test_followup.mjs
// Follow-up resolution: "第二件呢" must become a concrete question, deterministically.
//
// The widget's multi-turn behaviour depends on this, and it is the piece that could
// quietly break the assistant's promise (answer only from tool output) if it ever
// started guessing. Every case here is a rewrite, never an invention.
import assert from 'node:assert';
import { resolveFollowUp } from '../lib/agent/context.js';

let pass = 0;
const fails = [];

async function check(name, fn) {
  try {
    await fn();
    pass++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    fails.push(name);
    console.log(`  FAIL  ${name}\n        ${err.message}`);
  }
}

const HISTORY = [
  { role: 'user', text: '有冇滑雪外套' },
  {
    role: 'bot',
    text: '找到 3 件',
    products: [
      { id: 'p031', name: 'Alpine Shell', name_zh: '高山滑雪外套' },
      { id: 'p032', name: 'Powder Jacket', name_zh: '粉雪外套' },
      { id: 'p033', name: 'Summit Coat', name_zh: '頂峰大衣' },
    ],
  },
];

console.log('== ordinals pick from the previous list ==');
await check('第二件 resolves to the second product and asks about size', () => {
  const r = resolveFollowUp('第二件有咩碼', HISTORY, 'zh');
  assert.equal(r.usedContext, true);
  assert.ok(r.query.includes('粉雪外套'), r.query);
  assert.ok(r.query.includes('碼'), r.query);
  assert.equal(r.productId, 'p032');
});

await check('第一件 resolves to the first product', () => {
  const r = resolveFollowUp('第一件幾錢', HISTORY, 'zh');
  assert.ok(r.query.includes('高山滑雪外套'), r.query);
  assert.equal(r.productId, 'p031');
});

await check('an out-of-range ordinal falls through untouched', () => {
  const r = resolveFollowUp('第九件呢', HISTORY, 'zh');
  assert.equal(r.usedContext, false);
  assert.equal(r.query, '第九件呢');
});

console.log('\n== bare questions attach to the last product ==');
await check('「有咩碼」 alone means the last product discussed', () => {
  const r = resolveFollowUp('有咩碼', HISTORY, 'zh');
  assert.equal(r.usedContext, true);
  assert.ok(r.query.includes('高山滑雪外套'), r.query);
});

await check('「幾錢」 alone means the last product discussed', () => {
  const r = resolveFollowUp('幾錢', HISTORY, 'zh');
  assert.ok(r.query.includes('高山滑雪外套') && r.query.includes('錢'), r.query);
});

await check('a pronoun means the last product discussed', () => {
  const r = resolveFollowUp('呢件', HISTORY, 'zh');
  assert.equal(r.usedContext, true);
  assert.ok(r.query.includes('高山滑雪外套'), r.query);
});

console.log('\n== it never invents context that is not there ==');
await check('no history means no rewrite', () => {
  const r = resolveFollowUp('第二件有咩碼', [], 'zh');
  assert.equal(r.usedContext, false);
  assert.equal(r.query, '第二件有咩碼');
});

await check('history without products means no rewrite', () => {
  const r = resolveFollowUp('第二件', [{ role: 'bot', text: 'hello' }], 'zh');
  assert.equal(r.usedContext, false);
});

await check('a normal question passes through unchanged', () => {
  const r = resolveFollowUp('有冇黑色連身裙', HISTORY, 'zh');
  assert.equal(r.usedContext, false);
  assert.equal(r.query, '有冇黑色連身裙');
});

await check('English ordinal works', () => {
  const r = resolveFollowUp('what about the second one', HISTORY, 'en');
  assert.equal(r.usedContext, true);
  assert.ok(r.query.includes('Powder Jacket'), r.query);
});

console.log(`\n  ${pass} passed, ${fails.length} failed`);
if (fails.length) {
  console.log(`  FAILURES: ${fails.join(', ')}`);
  process.exit(1);
}
