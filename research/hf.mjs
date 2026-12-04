// Higgsfield API runner for GitHub Actions. Reads research/hf-jobs.json and either estimates or generates each job.
// The key comes from the HIGGSFIELD_API_KEY secret ("key-id:key-secret") and is never printed.
// A body value "$out:<job id>" is replaced with the output URL of an earlier job (first image, or video).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const API = 'https://api.higgsfield.ai';
const OUT = 'research/hf-out';
const key = (process.env.HF_KEY || '').trim();
if (!key) throw new Error('HIGGSFIELD_API_KEY is empty or not available to this run.');
if (!key.includes(':')) console.log('Note: the key has no ":" — the API expects "key-id:key-secret". Trying it as is.');
const headers = { Authorization: `Key ${key}`, 'Content-Type': 'application/json' };

const plan = JSON.parse(await readFile('research/hf-jobs.json', 'utf8'));
await mkdir(OUT, { recursive: true });
const log = [];

async function outputUrl(id) {
  const file = `${OUT}/${id}.json`;
  if (!existsSync(file)) throw new Error(`No earlier output for ${id}`);
  const result = JSON.parse(await readFile(file, 'utf8'));
  return result.images?.[0]?.url ?? result.video?.url;
}

async function resolve(body) {
  const copy = { ...body };
  for (const [name, value] of Object.entries(copy)) {
    if (typeof value === 'string' && value.startsWith('$out:')) copy[name] = await outputUrl(value.slice(5));
  }
  return copy;
}

async function call(method, url, body, extra = {}) {
  const reply = await fetch(url, { method, headers: { ...headers, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const text = await reply.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  return { status: reply.status, json };
}

for (const job of plan.jobs) {
  const entry = { id: job.id, endpoint: job.endpoint, action: plan.action };
  try {
    const body = await resolve(job.body);
    if (plan.action === 'estimate') {
      const { status, json } = await call('POST', `${API}/estimate/${job.endpoint}`, body);
      entry.httpStatus = status;
      entry.result = json;
    } else {
      // Price check first: a job above plan.maxUsd is skipped, not generated.
      const estimate = await call('POST', `${API}/estimate/${job.endpoint}`, body);
      entry.estimate = estimate.json;
      let usd = Number(estimate.json?.usd);
      // Some models answer with a per-second rate instead of a total: "1080p: $0.1049" × duration.
      const rate = String(estimate.json?.pricing_description ?? '').match(new RegExp(`${body.resolution ?? '720p'}: \\$([0-9]+(?:\\.[0-9]+)?)`));
      if (Number.isNaN(usd) && rate && body.duration) usd = Number(rate[1]) * body.duration;
      entry.estimatedUsd = usd;
      if (estimate.status >= 300) throw new Error(`estimate ${estimate.status}: ${JSON.stringify(estimate.json).slice(0, 300)}`);
      // Token-priced models give no total in advance; they run only when the job list allows it explicitly.
      const tokenPriced = /per 1M tokens/i.test(String(estimate.json?.pricing_description ?? ''));
      if (tokenPriced && plan.allowTokenPriced) usd = 0;
      if (plan.maxUsd && !(usd <= plan.maxUsd)) throw new Error(`skipped: estimate ${estimate.json?.usd} USD is above the ${plan.maxUsd} USD limit`);
      const { status, json } = await call('POST', `${API}/${job.endpoint}`, body, { 'Idempotency-Key': randomUUID() });
      entry.httpStatus = status;
      if (status >= 300) throw new Error(`submit ${status}: ${JSON.stringify(json).slice(0, 300)}`);
      entry.requestId = json.request_id;
      let state = json;
      for (let i = 0; i < 180 && !['completed', 'failed', 'nsfw', 'canceled'].includes(state.status); i += 1) {
        await wait(5000);
        state = (await call('GET', json.status_url)).json;
      }
      entry.finalStatus = state.status;
      await writeFile(`${OUT}/${job.id}.json`, JSON.stringify(state, null, 2));
      const url = state.images?.[0]?.url ?? state.video?.url;
      if (state.status === 'completed' && url) {
        const file = await fetch(url);
        const ext = state.video ? 'mp4' : (url.split('?')[0].split('.').pop() || 'jpg');
        await writeFile(`${OUT}/${job.id}.${ext}`, Buffer.from(await file.arrayBuffer()));
        entry.file = `${OUT}/${job.id}.${ext}`;
      }
    }
  } catch (error) {
    entry.error = error.message.slice(0, 400);
  }
  log.push(entry);
  console.log(JSON.stringify(entry));
}

await writeFile(`${OUT}/last-run-${plan.action}.json`, JSON.stringify(log, null, 2));
