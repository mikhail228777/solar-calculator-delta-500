// Research capture: one public homepage per target, desktop and phone screenshots plus a short outline.
// Runs in GitHub Actions with the preinstalled Chrome. Polite: robots.txt respected, one page at a time, pause between sites.
import puppeteer from 'puppeteer-core';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const targets = JSON.parse(await readFile(process.env.TARGETS || 'research/targets.json', 'utf8'));
const out = process.env.OUT || 'research/out';
await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const log = [];

async function allowed(url) {
  try {
    const robots = await fetch(new URL('/robots.txt', url), { signal: AbortSignal.timeout(10000) });
    if (!robots.ok) return true;
    const text = await robots.text();
    const block = text.split(/\n(?=User-agent:)/i).find(part => /^User-agent:\s*\*/im.test(part));
    return !(block && /^Disallow:\s*\/\s*$/im.test(block));
  } catch {
    return true;
  }
}

// Slow sites get a second chance with a lighter wait condition; a cookie banner is dismissed when it offers a plain accept button.
async function openPage(page, url) {
  try {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  } catch {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.evaluate(() => {
    const accept = [...document.querySelectorAll('button, a, div[role="button"]')]
      .find(el => /^(принять( все)?|принимаю|согласен|соглашаюсь|хорошо|понятно|ok|accept( all)?|allow all|i agree|got it)$/i.test((el.innerText || '').trim()));
    accept?.click();
  }).catch(() => {});
  await wait(1500);
}

async function scrollThrough(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    window.scrollTo(0, 0);
  });
  await wait(800);
}

async function outline(page) {
  return page.evaluate(() => {
    const text = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const style = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : null; };
    const buttons = [...document.querySelectorAll('a, button')].map(text).filter(t => t && t.length < 60);
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content ?? null,
      h1: [...document.querySelectorAll('h1')].map(text),
      h2: [...document.querySelectorAll('h2')].map(text).slice(0, 25),
      buttons: [...new Set(buttons)].slice(0, 40),
      words: document.body.innerText.split(/\s+/).filter(Boolean).length,
      images: document.images.length,
      videos: document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]').length,
      bodyFont: style('body', 'fontFamily'),
      h1Font: style('h1', 'fontFamily'),
      bodyBackground: style('body', 'backgroundColor'),
      ctaBackground: (() => { const b = [...document.querySelectorAll('a, button')].find(el => /заказ|расч|консульт|получить|рассчит|contact|get|quote|book|buy/i.test(el.innerText || '')); return b ? getComputedStyle(b).backgroundColor : null; })()
    };
  });
}

for (const target of targets) {
  const dir = `${out}/${target.id}`;
  await mkdir(dir, { recursive: true });
  const entry = { id: target.id, url: target.url, group: target.group, note: target.note };
  try {
    if (!(await allowed(target.url))) throw new Error('robots.txt disallows the homepage');

    const desktop = await browser.newPage();
    await desktop.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await openPage(desktop, target.url);
    await desktop.screenshot({ path: `${dir}/desktop-hero.jpg`, type: 'jpeg', quality: 80 });
    await scrollThrough(desktop);
    await desktop.screenshot({ path: `${dir}/desktop-full.jpg`, type: 'jpeg', quality: 70, fullPage: true });
    entry.outline = await outline(desktop);
    entry.finalUrl = desktop.url();
    await desktop.close();

    const phone = await browser.newPage();
    await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await openPage(phone, target.url);
    await phone.screenshot({ path: `${dir}/mobile-hero.jpg`, type: 'jpeg', quality: 80 });
    await scrollThrough(phone);
    await phone.screenshot({ path: `${dir}/mobile-full.jpg`, type: 'jpeg', quality: 60, fullPage: true });
    await phone.close();
    entry.status = 'ok';
  } catch (error) {
    entry.status = `failed: ${error.message.slice(0, 200)}`;
  }
  await writeFile(`${dir}/outline.json`, JSON.stringify(entry, null, 2));
  log.push(entry);
  console.log(`${target.id}: ${entry.status}`);
  await wait(2000);
}

await browser.close();
await writeFile(`${out}/index.json`, JSON.stringify(log, null, 2));
