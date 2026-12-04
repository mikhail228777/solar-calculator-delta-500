// Finds Russian solar installers from the ENF Solar directory and records each company's own website.
// Writes research/discovered.json (everything seen) and research/targets-ru2.json (sites to capture next).
// Polite: one page at a time, pause between profiles, robots.txt is not used to hide anything here because the directory is public.
import puppeteer from 'puppeteer-core';
import { writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const DIRECTORY = 'https://www.enfsolar.com/directory/installer/Russia';
const MAX_PROFILES = Number(process.env.MAX_PROFILES || 40);
const SKIP_HOSTS = /enfsolar|facebook|vk\.com|instagram|youtube|t\.me|linkedin|twitter|x\.com|ok\.ru|google|yandex|wikipedia|whatsapp|telegram|apple\.com|play\.google|mail\.ru/i;
const STATIC_PATHS = /^(directory|product|products|blog|news|login|register|about|contact|terms|privacy|search|forum|company|brands|wholesaler|faq|help|sitemap)$/i;
// Sites we already captured in the first round; only Hevel is retried, because its page timed out.
const ALREADY_CAPTURED = ['solarsystems.msk.ru', 'sunenergy.com.ru', 'unigreen-energy.com', 'liriksolar.com', '220volt.com.ua'];

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });

async function open(url) {
  try {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  } catch {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await wait(1500);
}

// 1. Profile links from the directory, page by page, until a page adds nothing new.
// Logs what each address returns, so a blocked or empty page is visible in the run log.
const LIST_URLS = [DIRECTORY, 'https://enfsolar.com/directory/installer/Russia', 'https://www.enfsolar.com/directory/installer/russia'];
const profiles = new Set();
for (const listUrl of LIST_URLS) {
  const response = await page.goto(listUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(error => {
    console.log(`${listUrl}: ${error.message.slice(0, 160)}`);
    return null;
  });
  await wait(5000);
  const info = await page.evaluate(() => ({
    title: document.title,
    anchors: document.querySelectorAll('a[href]').length,
    text: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 160)
  })).catch(() => ({ title: '', anchors: 0, text: '' }));
  console.log(`${listUrl}: status ${response?.status() ?? 'none'}, title "${info.title}", links ${info.anchors}, text "${info.text}"`);
  if (info.anchors > 20) {
    for (let pageNo = 1; pageNo <= 8 && profiles.size < MAX_PROFILES; pageNo += 1) {
      const before = profiles.size;
      if (pageNo > 1) {
        await open(`${listUrl}?page=${pageNo}`);
      }
      const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.href));
      for (const href of hrefs) {
        const match = href.match(/^https:\/\/www\.enfsolar\.com\/([a-z0-9-]+)\/?$/i);
        if (match && !STATIC_PATHS.test(match[1])) profiles.add(`https://www.enfsolar.com/${match[1]}`);
      }
      console.log(`directory page ${pageNo}: ${profiles.size - before} new, ${profiles.size} total`);
      if (profiles.size === before) break;
    }
    break;
  }
}
if (profiles.size === 0) console.log('no profile links found on any address');

// 2. Each profile: the company name and its own website.
const results = [];
for (const profile of [...profiles].slice(0, MAX_PROFILES)) {
  const entry = { profile };
  try {
    await open(profile);
    const info = await page.evaluate(() => ({
      name: (document.querySelector('h1')?.innerText || document.title || '').replace(/\s+/g, ' ').trim(),
      links: [...document.querySelectorAll('a[href^="http"]')].map(a => ({ href: a.href, text: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 60) }))
    }));
    entry.name = info.name.slice(0, 120);
    const external = info.links.filter(link => !SKIP_HOSTS.test(link.href));
    const byOrigin = new Map();
    for (const link of external) {
      try {
        const origin = new URL(link.href).origin;
        if (!byOrigin.has(origin)) byOrigin.set(origin, link);
      } catch { /* ignore malformed links */ }
    }
    entry.candidates = [...byOrigin.keys()].slice(0, 8);
    const labelled = [...byOrigin.values()].find(link => /сайт|website|веб|www|official/i.test(link.text));
    const ruHost = [...byOrigin.keys()].find(origin => /\.(ru|рф)$/i.test(new URL(origin).hostname));
    entry.website = labelled ? new URL(labelled.href).origin : (ruHost ?? null);
  } catch (error) {
    entry.error = error.message.slice(0, 160);
  }
  results.push(entry);
  console.log(`${profile} -> ${entry.website ?? entry.error ?? 'no website found'}`);
  await wait(2000);
}

// 3. Targets for the capture step: unique websites, skipping ones already captured.
const seen = new Set(ALREADY_CAPTURED.map(host => `https://${host}`));
const targets = [{ id: 'hevel', url: 'https://hevelsolar.com/', group: 'ru-installer', note: 'Хевел, станции под ключ' }];
seen.add('https://hevelsolar.com');
for (const entry of results) {
  if (!entry.website || seen.has(entry.website)) continue;
  seen.add(entry.website);
  const slug = entry.profile.split('/').pop().replace(/[^a-z0-9-]/gi, '').slice(0, 40);
  targets.push({ id: slug, url: `${entry.website}/`, group: 'ru-installer', note: entry.name || 'ENF Solar profile' });
}

await writeFile('research/discovered.json', JSON.stringify(results, null, 2));
await writeFile('research/targets-ru2.json', JSON.stringify(targets, null, 2));
await browser.close();
console.log(`${targets.length} sites to capture`);
