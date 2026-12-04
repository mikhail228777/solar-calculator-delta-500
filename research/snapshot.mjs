// Snapshot of a few public pages: first screen and whole page on desktop and phone, the full visible text and a short outline.
// Runs in GitHub Actions with the preinstalled Chrome. One page at a time, a pause between sites.
import puppeteer from 'puppeteer-core';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const targets = JSON.parse(await readFile(process.env.TARGETS || 'research/snapshot-targets.json', 'utf8'));
const out = process.env.OUT || 'research/snapshot';
await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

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
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    window.scrollTo(0, 0);
  });
  await wait(1000);
}

for (const target of targets) {
  const dir = `${out}/${target.id}`;
  await mkdir(dir, { recursive: true });
  const report = { id: target.id, url: target.url, note: target.note };
  try {
    const desktop = await browser.newPage();
    await desktop.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await openPage(desktop, target.url);
    report.finalUrl = desktop.url();
    report.title = await desktop.title();
    await desktop.screenshot({ path: `${dir}/desktop-hero.jpg`, type: 'jpeg', quality: 80 });
    await scrollThrough(desktop);
    await desktop.screenshot({ path: `${dir}/desktop-full.jpg`, type: 'jpeg', quality: 70, fullPage: true });
    report.text = await desktop.evaluate(() => document.body.innerText.replace(/\n{3,}/g, '\n\n').trim());
    report.outline = await desktop.evaluate(() => ({
      h1: [...document.querySelectorAll('h1')].map(h => h.innerText.trim()).filter(Boolean),
      h2: [...document.querySelectorAll('h2')].map(h => h.innerText.trim()).filter(Boolean).slice(0, 40),
      buttons: [...new Set([...document.querySelectorAll('a, button')].map(e => e.innerText.trim()).filter(t => t && t.length < 60))].slice(0, 80),
      forms: document.querySelectorAll('form').length,
      inputs: document.querySelectorAll('input, select, textarea').length,
      images: document.images.length,
      phones: [...new Set((document.body.innerText.match(/(\+?7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/g) || []).map(p => p.trim()))],
      pageHeight: document.documentElement.scrollHeight
    }));
    await desktop.close();

    const phone = await browser.newPage();
    await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await openPage(phone, target.url);
    await phone.screenshot({ path: `${dir}/mobile-hero.jpg`, type: 'jpeg', quality: 80 });
    await scrollThrough(phone);
    await phone.screenshot({ path: `${dir}/mobile-full.jpg`, type: 'jpeg', quality: 60, fullPage: true });
    report.mobile = await phone.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth }));
    await phone.close();
    report.status = 'ok';
  } catch (error) {
    report.status = `failed: ${error.message.slice(0, 200)}`;
  }
  await writeFile(`${dir}/report.json`, JSON.stringify(report, null, 2));
  await writeFile(`${dir}/text.txt`, report.text || '');
  console.log(`${target.id}: ${report.status}, text ${report.text?.length ?? 0} chars`);
  await wait(2000);
}

await browser.close();
