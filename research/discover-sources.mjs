// Collects Russian solar companies' own websites from pages that link to them: agency case studies, freelance portfolios and media roundups.
// Writes research/discovered.json (what each seed page linked to) and research/targets-ru2.json (company sites to capture next).
import puppeteer from 'puppeteer-core';
import { writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const SEEDS = [
  'https://workspace.ru/cases/pervosolar-ustanovka-solnechnyh-elektrostanciy/',
  'https://workspace.ru/cases/set-propala-a-v-dome-svet-brendbuk-i-sayt-dlya-solnechnyh-stanciy-v-krymu-za-12-dney/',
  'https://workspace.ru/cases/kak-redizayn-i-interaktiv-podnyali-konversiyu-na-sayte-ustanovschika-solnechnyh-paneley/',
  'https://workspace.ru/cases/internet-magazin-oborudovaniya-dlya-solnechnoy-energetiki-volta-energy/',
  'https://ruward.ru/cases/4494/',
  'https://ruward.ru/cases/7912/',
  'https://www.fl.ru/user/maxi_m/portfolio/6506647/',
  'https://www.fl.ru/user/eszettwebsite/portfolio/7411858/',
  'https://www.kp.ru/expert/dom/luchshie-solnechnye-elektrostantsii-dlya-doma-i-dachi/',
  'https://altapress.ru/story/domashnyaya-ses-pod-klyuch-skolko-virabativayut-paneli-i-kogda-okupyatsya-v-375748',
  'https://www.e1.ru/text/house/2021/01/28/69729226/',
  'https://productcenter.ru/producers/21612/ooo-sigma'
];

// Registrable domains that are agencies, media, marketplaces, social networks, government or foreign: never a company site we want.
const SKIP_DOMAINS = [
  'workspace.ru', 'ruward.ru', 'fl.ru', 'kp.ru', 'altapress.ru', 'techinsider.ru', 'e1.ru', 'pnp.ru', 'business-gazeta.ru', 'dp.ru',
  'tbank.ru', 'habr.com', 'wikipedia.org', 'yandex.ru', 'google.com', 'vk.com', 'ok.ru', 't.me', 'youtube.com', 'mail.ru', 'dzen.ru',
  'rambler.ru', 'facebook.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com', 'telegram.org', 'whatsapp.com', 'apple.com',
  'gosuslugi.ru', 'gov.ru', 'consultant.ru', 'rg.ru', 'rbc.ru', 'vedomosti.ru', 'ria.ru', 'tass.ru', 'lenta.ru', 'ozon.ru', 'wildberries.ru',
  'avito.ru', 'sberbank.ru', 'sber.ru', 'vtb.ru', 'gazprom.ru', 'rosseti.ru', 'enfsolar.com', 'productcenter.ru', '220volt.com.ua', 'deye.com',
  'c-o-k.ru', 'rreda.ru', 'renen.ru', 'fips.ru', 't-j.ru', 'halvacard.ru', 'obozrevatel.com', 'dengi.ua', 'mezha.ua', 'nfront.org.ua',
  'thepage.ua', 'epicentrk.ua', 'vencon.ua', 'outdoorlife.com', 'stls.store', 'seia.org', 'globalsolarcouncil.org', 'bigpowernews.ru',
  'spbstu.ru', 'ioffe.ru', 'etu.ru', 'spyur.am', 'energoeffect.gov.by', 'pv-tech.org', 'atlasobscura.com', 'hse.ru', 'xpert.digital',
  'cdu.ru', 'bing.com', 'pinterest.com', 'reddit.com', 'medium.com', 'github.com', 'finance.ua', 'bitrix24.ru'
];
// Companies we already captured in the first round, and the global brands from the first list.
const ALREADY = ['solarsystems.msk.ru', 'sunenergy.com.ru', 'unigreen-energy.com', 'liriksolar.com', 'hevelsolar.com', 'greenstreetsolar.com', 'enphase.com', 'sunrun.com', 'qcells.com', 'tesla.com', 'sunnova.com', 'solaredge.com'];

const inList = (host, list) => list.some(domain => host === domain || host.endsWith(`.${domain}`));

function companyOrigin(href) {
  try {
    const url = new URL(href);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!/(\.ru|\.рф|xn--p1ai|\.com|\.net|\.org|\.pro|\.solar)$/i.test(host)) return null;
    if (/\.gov\.(ru|by)$/.test(host) || inList(host, SKIP_DOMAINS) || inList(host, ALREADY)) return null;
    return { origin: url.origin, host };
  } catch {
    return null;
  }
}

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });

const results = [];
for (const seed of SEEDS) {
  const entry = { seed, title: '', status: '', links: [] };
  try {
    try {
      await page.goto(seed, { waitUntil: 'networkidle2', timeout: 45000 });
    } catch {
      await page.goto(seed, { waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await wait(1500);
    const info = await page.evaluate(() => ({
      title: document.title,
      links: [...document.querySelectorAll('a[href^="http"]')].map(a => ({ href: a.href, text: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 80) }))
    }));
    entry.title = info.title.slice(0, 160);
    const seen = new Set();
    for (const link of info.links) {
      const company = companyOrigin(link.href);
      if (!company || seen.has(company.host)) continue;
      seen.add(company.host);
      entry.links.push({ origin: company.origin, host: company.host, text: link.text });
    }
    entry.status = `ok, ${info.links.length} links, ${entry.links.length} company-like`;
  } catch (error) {
    entry.status = `failed: ${error.message.slice(0, 160)}`;
  }
  results.push(entry);
  console.log(`${seed}: ${entry.status} | ${entry.title}`);
  for (const link of entry.links) console.log(`    ${link.host} | ${link.text}`);
  await wait(2000);
}
await browser.close();

// Targets: each company host once, the first link text that named it as the note.
const targets = [];
const taken = new Set();
for (const entry of results) {
  for (const link of entry.links) {
    if (taken.has(link.host) || targets.length >= 40) continue;
    taken.add(link.host);
    targets.push({
      id: link.host.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40),
      url: `${link.origin}/`,
      group: 'ru-company',
      note: `${link.text || link.host} (найдено на: ${entry.title.slice(0, 80)})`
    });
  }
}

await writeFile('research/discovered.json', JSON.stringify(results, null, 2));
await writeFile('research/targets-ru2.json', JSON.stringify(targets, null, 2));
console.log(`${targets.length} company sites to capture`);
