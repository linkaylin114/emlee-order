// Offline checks for server/productTranslation.ts (Gemini is mocked; no network, no real key).
// Run: npm run test:translation
import assert from 'node:assert/strict';
import { looksUncertain, resetTranslationState, translateCatalogFields } from '../server/productTranslation';

type Call = { url: string; headers: Record<string, string>; body: string };
const calls: Call[] = [];
let handler: (call: Call) => Response | Promise<Response> = () => new Response('{}');
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const call = { url: String(url), headers: Object.fromEntries(new Headers(init?.headers)), body: String(init?.body ?? '') };
  calls.push(call);
  return handler(call);
}) as typeof fetch;

const geminiReply = (payload: unknown) => new Response(JSON.stringify({
  candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
}), { status: 200 });

const FAKE_KEY = 'test-key-not-real';
const fields = { name: '三只松鼠 冻干草莓 250g', brand: '三只松鼠', shelf_life: '180天' };
let passed = 0;
async function test(name: string, run: () => Promise<void>) {
  resetTranslationState();
  calls.length = 0;
  handler = () => new Response('{}');
  process.env.EMLEE_TRANS = FAKE_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_PRODUCT_TRANSLATION_MODEL;
  try {
    await run();
    passed++;
    console.log(`ok   ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}\n`, error);
    process.exitCode = 1;
  }
}

await test('missing key -> not_configured, no request', async () => {
  delete process.env.EMLEE_TRANS;
  const result = await translateCatalogFields(fields);
  assert.equal(result.error?.code, 'not_configured');
  assert.equal(result.translations, null);
  assert.equal(calls.length, 0);
});

await test('placeholder GEMINI_API_KEY is not a key', async () => {
  delete process.env.EMLEE_TRANS;
  process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
  assert.equal((await translateCatalogFields(fields)).error?.code, 'not_configured');
});

await test('GEMINI_API_KEY works as local fallback', async () => {
  delete process.env.EMLEE_TRANS;
  process.env.GEMINI_API_KEY = FAKE_KEY;
  handler = () => geminiReply({ name: 'Dâu tây sấy lạnh Three Squirrels 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: [] });
  assert.ok((await translateCatalogFields(fields)).translations);
});

await test('one batched request; key only in header; model 3.5 flash-lite; structured schema', async () => {
  handler = () => geminiReply({ name: 'Dâu tây sấy lạnh Three Squirrels 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: [] });
  const result = await translateCatalogFields(fields, [], { actor: 'a@example.com' });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(calls[0].headers['x-goog-api-key'], FAKE_KEY);
  assert.ok(!calls[0].url.includes(FAKE_KEY) && !calls[0].body.includes(FAKE_KEY));
  const body = JSON.parse(calls[0].body);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(Object.keys(body.generationConfig.responseSchema.properties).sort(), ['brand', 'name', 'shelf_life', 'uncertain']);
  assert.equal(result.translations?.brand, 'Three Squirrels');
  assert.deepEqual(result.uncertain, []);
  assert.equal(result.model, 'gemini-3.5-flash-lite');
});

await test('only whitelisted product fields are sent (no customer/order data)', async () => {
  handler = () => geminiReply({ name: 'Bánh quy', uncertain: [] });
  await translateCatalogFields({ name: '饼干', customer_name: 'Nguyen Van A', customer_phone: '0900000000', order_id: 'EML-1', admin_note: 'bí mật' });
  const sent = calls[0].body;
  for (const secret of ['Nguyen Van A', '0900000000', 'EML-1', 'bí mật']) assert.ok(!sent.includes(secret), secret);
});

await test('variants are translated by index and share the same request', async () => {
  handler = () => geminiReply({ name: 'Bánh quy', variant_0: 'Vị dâu tây', variant_1: 'Vị xoài', uncertain: [] });
  const result = await translateCatalogFields({ name: '饼干' }, ['草莓味', '', '芒果味']);
  assert.equal(calls.length, 1);
  assert.ok(Object.keys(JSON.parse(calls[0].body).generationConfig.responseSchema.properties).includes('variant_0'));
  assert.equal(JSON.parse(calls[0].body).contents[0].parts[0].text.includes('variant_1'), false);
  assert.equal(result.translations?.variant_0, 'Vị dâu tây');
});

await test('leftover Chinese and changed numbers are flagged uncertain', async () => {
  handler = () => geminiReply({ name: 'Dâu tây sấy 300 g', brand: '三只松鼠', shelf_life: '180 ngày', uncertain: [] });
  const result = await translateCatalogFields(fields);
  assert.ok(result.uncertain.includes('name'), 'weight changed 250 -> 300');
  assert.ok(result.uncertain.includes('brand'), 'brand still Chinese');
  assert.ok(!result.uncertain.includes('shelf_life'));
});

await test('model-reported uncertain keys are kept; unknown keys ignored', async () => {
  handler = () => geminiReply({ name: 'Dâu tây 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: ['brand', 'bogus'] });
  assert.deepEqual((await translateCatalogFields(fields)).uncertain, ['brand']);
});

await test('second identical request is served from cache; force bypasses it', async () => {
  handler = () => geminiReply({ name: 'Dâu tây 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: [] });
  await translateCatalogFields(fields);
  const again = await translateCatalogFields(fields);
  assert.equal(calls.length, 1);
  assert.deepEqual(again.cached.sort(), ['brand', 'name', 'shelf_life']);
  await translateCatalogFields(fields, [], { force: true });
  assert.equal(calls.length, 2);
});

await test('only= limits translation to the requested keys', async () => {
  handler = () => geminiReply({ name: 'Dâu tây 250 g', uncertain: [] });
  await translateCatalogFields(fields, [], { only: ['name'] });
  assert.deepEqual(Object.keys(JSON.parse(calls[0].body).generationConfig.responseSchema.properties).sort(), ['name', 'uncertain']);
});

await test('text without Chinese needs no API call', async () => {
  const result = await translateCatalogFields({ name: 'Bánh quy bơ 200 g' });
  assert.deepEqual(result.translations, {});
  assert.equal(calls.length, 0);
});

await test('Vietnamese import evidence generates a description without copying pack sizes', async () => {
  const description = 'Bánh quy thơm bơ, hợp dùng cùng trà.';
  handler = () => geminiReply({ description });
  const result = await translateCatalogFields({ description: 'Bánh quy vị bơ 200 g' }, [], { only: ['description'] });
  assert.equal(calls.length, 1);
  assert.equal(result.translations?.description, description);
  assert.deepEqual(result.uncertain, []);
});

await test('invalid input and oversized input are rejected without a request', async () => {
  assert.equal((await translateCatalogFields('nope')).translations, null);
  assert.equal((await translateCatalogFields({ name: '饼' }, Array(100).fill('草'.repeat(200)))).translations, null);
  assert.equal(calls.length, 0);
});

await test('429 -> quota error, then immediate backoff without calling Gemini', async () => {
  handler = () => new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', { status: 429, headers: { 'retry-after': '30' } });
  const first = await translateCatalogFields(fields);
  assert.equal(first.error?.code, 'quota');
  assert.equal(first.error?.retryAfterSeconds, 30);
  assert.equal(first.translations, null);
  const second = await translateCatalogFields({ name: '另一个产品' });
  assert.equal(second.error?.code, 'quota');
  assert.equal(calls.length, 1);
});

await test('400 API_KEY_INVALID and 403 -> invalid_key (key never echoed)', async () => {
  handler = () => new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 });
  const bad = await translateCatalogFields(fields);
  assert.equal(bad.error?.code, 'invalid_key');
  assert.ok(!JSON.stringify(bad).includes(FAKE_KEY));
  resetTranslationState();
  handler = () => new Response('{}', { status: 403 });
  assert.equal((await translateCatalogFields(fields)).error?.code, 'invalid_key');
});

await test('timeout -> timeout error; original data untouched (translations null)', async () => {
  handler = () => { throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); };
  const result = await translateCatalogFields(fields);
  assert.equal(result.error?.code, 'timeout');
  assert.equal(result.translations, null);
});

await test('invalid JSON / empty reply -> bad_response', async () => {
  handler = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json {' }] } }] }), { status: 200 });
  assert.equal((await translateCatalogFields(fields)).error?.code, 'bad_response');
  resetTranslationState();
  handler = () => new Response('{"candidates":[]}', { status: 200 });
  assert.equal((await translateCatalogFields(fields)).error?.code, 'bad_response');
  resetTranslationState();
  handler = () => geminiReply({ uncertain: [] });
  assert.equal((await translateCatalogFields(fields)).error?.code, 'bad_response');
});

await test('both models returning 503 reports unavailable', async () => {
  handler = () => new Response('oops', { status: 503 });
  assert.equal((await translateCatalogFields(fields)).error?.code, 'unavailable');
});

await test('503 on the primary model returns a description from the fallback', async () => {
  const description = 'Xoài sấy dẻo, miếng dày.';
  handler = (call) => call.url.includes('gemini-3.5-flash-lite') ? new Response('{}', { status: 503 })
    : geminiReply({ description });
  const result = await translateCatalogFields({ description: '芒果干 厚切' });
  assert.equal(result.model, 'gemini-2.5-flash-lite');
  assert.equal(result.translations?.description, description);
  assert.equal(calls.length, 2);
});

await test('unknown primary model (404) falls back to gemini-2.5-flash-lite', async () => {
  process.env.GEMINI_PRODUCT_TRANSLATION_MODEL = 'gemini-old-model';
  handler = (call) => call.url.includes('gemini-old-model') ? new Response('{}', { status: 404 })
    : geminiReply({ name: 'Dâu tây 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: [] });
  const result = await translateCatalogFields(fields);
  assert.equal(result.model, 'gemini-2.5-flash-lite');
  assert.equal(calls.length, 2);
});

await test('malicious model env value is ignored', async () => {
  process.env.GEMINI_PRODUCT_TRANSLATION_MODEL = 'x/../../evil?key=1';
  handler = () => geminiReply({ name: 'Dâu tây 250 g', brand: 'Three Squirrels', shelf_life: '180 ngày', uncertain: [] });
  await translateCatalogFields(fields);
  assert.match(calls[0].url, /models\/gemini-3\.5-flash-lite:generateContent$/);
});

await test('rate limit: 9th non-cached request in a minute by one admin is refused locally', async () => {
  handler = () => geminiReply({ name: 'x 1', uncertain: [] });
  for (let index = 0; index < 8; index++) {
    const result = await translateCatalogFields({ name: `产品${index}` }, [], { actor: 'a@example.com' });
    assert.equal(result.error, undefined, `request ${index}`);
  }
  const blocked = await translateCatalogFields({ name: '产品9' }, [], { actor: 'a@example.com' });
  assert.equal(blocked.error?.code, 'rate_limited');
  assert.equal(calls.length, 8);
});

await test('unavailable error shows HTTP detail but never the key', async () => {
  handler = () => new Response(JSON.stringify({ error: { status: 'NOT_FOUND', message: `model not found for ${FAKE_KEY}` } }), { status: 404 });
  const result = await translateCatalogFields(fields);
  assert.equal(result.error?.code, 'unavailable');
  assert.match(result.error?.message ?? '', /HTTP 404 NOT_FOUND/);
  assert.ok(!JSON.stringify(result).includes(FAKE_KEY));
});

await test('looksUncertain helper', async () => {
  assert.equal(looksUncertain('250g 180天', '250 g, 180 ngày'), false);
  assert.equal(looksUncertain('250g', '25 g'), true);
  assert.equal(looksUncertain('草莓', 'Dâu 草莓'), true);
  assert.equal(looksUncertain('1,5kg', '1.5 kg'), false);
});

console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`);
