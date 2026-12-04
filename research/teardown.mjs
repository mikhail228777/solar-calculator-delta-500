// Landing page teardown: the page's blocks in order, typography, colours, buttons, trust and phone signals,
// plus a screenshot of every block on desktop. Runs in GitHub Actions with the preinstalled Chrome.
import puppeteer from 'puppeteer-core';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const targets = JSON.parse(await readFile(process.env.TARGETS || 'research/teardown-targets.json', 'utf8'));
const out = process.env.OUT || 'research/teardown';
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

// Blocks: header/section/footer elements at least 250px tall that do not contain another such block.
async function markBlocks(page) {
  return page.evaluate(() => {
    document.querySelectorAll('[data-td]').forEach(el => el.removeAttribute('data-td'));
    let candidates = [...document.querySelectorAll('header, section, footer')].filter(el => el.getBoundingClientRect().height >= 250);
    if (candidates.length < 3) {
      candidates = [...document.querySelectorAll('[class*="section"], [class*="hero"], [class*="banner"], [class*="block"]')].filter(el => el.getBoundingClientRect().height >= 250);
    }
    const leaves = candidates.filter(el => !candidates.some(other => other !== el && el.contains(other)));
    leaves.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const blocks = leaves.slice(0, 16).map((el, index) => {
      el.setAttribute('data-td', String(index));
      const r = el.getBoundingClientRect();
      const headings = [...el.querySelectorAll('h1, h2, h3')].map(h => (h.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      const bg = getComputedStyle(el).backgroundColor;
      return {
        index,
        tag: el.tagName.toLowerCase(),
        top: Math.round(r.top + scrollY),
        height: Math.round(r.height),
        background: bg,
        headings: headings.slice(0, 6),
        text: text.slice(0, 220),
        words: text ? text.split(/\s+/).length : 0,
        links: el.querySelectorAll('a').length,
        buttons: el.querySelectorAll('button, a[class*="btn"], a[class*="button"]').length,
        images: el.querySelectorAll('img').length,
        videos: el.querySelectorAll('video, iframe').length,
        forms: el.querySelectorAll('form, input').length
      };
    });
    return blocks;
  });
}

async function typography(page) {
  return page.evaluate(() => {
    const pick = selector => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const s = getComputedStyle(el);
      return { family: s.fontFamily.split(',')[0].replace(/["']/g, '').trim(), size: s.fontSize, weight: s.fontWeight, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, color: s.color };
    };
    const families = {};
    const colours = {};
    const textColours = {};
    const elements = [...document.querySelectorAll('body *')].slice(0, 5000);
    for (const el of elements) {
      const s = getComputedStyle(el);
      const hasText = [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());
      if (hasText) {
        const family = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        families[family] = (families[family] || 0) + 1;
        textColours[s.color] = (textColours[s.color] || 0) + 1;
      }
      if (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        const r = el.getBoundingClientRect();
        colours[s.backgroundColor] = (colours[s.backgroundColor] || 0) + Math.max(1, Math.round(r.width * r.height / 1000));
      }
    }
    const top = obj => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      h1: pick('h1'), h2: pick('h2'), h3: pick('h3'), body: pick('p'),
      families: top(families), backgrounds: top(colours), textColours: top(textColours)
    };
  });
}

async function ctas(page) {
  return page.evaluate(() => {
    const pattern = /заказ|расч|рассчит|получ|консульт|звон|подб|калькул|quote|get |contact|buy|call|start|order|learn|explore|calculat|find|free|try|book/i;
    const found = [];
    for (const el of document.querySelectorAll('a, button')) {
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      const r = el.getBoundingClientRect();
      if (!text || text.length > 50 || !pattern.test(text) || r.width < 60 || r.height < 28) continue;
      const s = getComputedStyle(el);
      found.push({
        text, top: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height),
        background: s.backgroundColor, colour: s.color, radius: s.borderRadius, padding: s.padding,
        fontSize: s.fontSize, fontWeight: s.fontWeight, shadow: s.boxShadow !== 'none'
      });
      if (found.length >= 12) break;
    }
    const seen = new Set();
    return found.filter(item => (seen.has(item.text) ? false : seen.add(item.text)));
  });
}

async function signals(page) {
  return page.evaluate(() => {
    const text = (document.body.innerText || '').replace(/\s+/g, ' ');
    const phone = text.match(/(\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}|\+\d{1,3}[\s(-]*\d{2,3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/);
    const phoneLinks = [...document.querySelectorAll('a[href^="tel:"]')];
    const phoneTop = phoneLinks.length ? Math.round(phoneLinks[0].getBoundingClientRect().top + scrollY) : null;
    const keywords = ['отзыв', 'review', 'рейтинг', 'rating', 'гарант', 'warranty', 'сертификат', 'certif', 'лиценз', 'рассроч', 'кредит', 'лизинг', 'financ', 'loan', 'lease', 'подписк', 'subscription',
      'калькулятор', 'calculat', 'карта', 'map', 'проект', 'project', 'кейс', 'case', 'faq', 'вопрос', 'видео', 'video', 'installer', 'установщик', 'монтаж', 'installation', 'battery', 'аккумулятор'];
    const present = keywords.filter(word => text.toLowerCase().includes(word));
    const firstScreen = [...document.querySelectorAll('input, button, a')].filter(el => el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().top >= 0);
    return {
      phoneText: phone ? phone[0] : null,
      phoneLinks: phoneLinks.length,
      phoneTop,
      keywords: present,
      firstScreenInputs: firstScreen.filter(el => el.tagName === 'INPUT').length,
      firstScreenButtons: firstScreen.filter(el => el.tagName === 'BUTTON' || el.getAttribute('role') === 'button').length,
      forms: document.querySelectorAll('form').length,
      chatWidget: !!document.querySelector('[class*="chat"], [id*="chat"], [class*="widget"][class*="bot"], iframe[src*="chat"]'),
      videoOnPage: document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]').length
    };
  });
}

async function mobile(browserRef, url) {
  const page = await browserRef.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await openPage(page, url);
  const result = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
    pageHeight: document.documentElement.scrollHeight,
    burger: !!document.querySelector('[class*="burger"], [class*="hamburger"], [class*="menu-toggle"], [aria-label*="enu"], button[aria-expanded]'),
    sectionsOver250: [...document.querySelectorAll('header, section, footer')].filter(el => el.getBoundingClientRect().height >= 250).length,
    h1Mobile: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  }));
  await page.close();
  return result;
}

for (const target of targets) {
  const dir = `${out}/${target.id}`;
  await mkdir(`${dir}/sections`, { recursive: true });
  const report = { id: target.id, url: target.url, group: target.group, note: target.note };
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await openPage(page, target.url);
    await scrollThrough(page);
    report.finalUrl = page.url();
    report.blocks = await markBlocks(page);
    report.typography = await typography(page);
    report.ctas = await ctas(page);
    report.signals = await signals(page);
    for (const block of report.blocks) {
      const handle = await page.$(`[data-td="${block.index}"]`);
      if (handle) {
        await handle.screenshot({ path: `${dir}/sections/${String(block.index + 1).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 75 });
      }
    }
    await page.close();
    report.mobile = await mobile(browser, target.url);
    report.status = 'ok';
  } catch (error) {
    report.status = `failed: ${error.message.slice(0, 200)}`;
  }
  await writeFile(`${dir}/report.json`, JSON.stringify(report, null, 2));
  console.log(`${target.id}: ${report.status}, blocks ${report.blocks?.length ?? 0}, ctas ${report.ctas?.length ?? 0}`);
  await wait(2000);
}

await browser.close();
