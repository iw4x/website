// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Drive a Firefox that listens for WebDriver BiDi through the pages and
// report what the console says, where ajaxify takes us, and how long each
// move takes. Screenshots go to the directory given as the second argument.
//
// Usage: node test/browser/smoke.js <ws-endpoint> <screenshot-dir>
//

const puppeteer = require ('puppeteer-core');
const path = require ('path');

const base = process.env.BASE ?? 'http://localhost:4567';

async function main ()
{
  const [ws, dir] = process.argv.slice (2);
  const browser = await puppeteer.connect ({browserWSEndpoint: ws + '/session',
                                            protocol: 'webDriverBiDi'});
  const page = await browser.newPage ();
  const log = [];

  page.on ('console', (m) => log.push (`${m.type ()}: ${m.text ()}`));
  page.on ('pageerror', (e) => log.push ('pageerror: ' + e.message));
  page.on ('requestfailed', (r) => log.push ('requestfailed: ' + r.url ()));

  await page.setViewport ({width: 1440, height: 900});

  const shot = (n) => page.screenshot ({path: path.join (dir, n + '.png')});

  await page.goto (base + '/', {waitUntil: 'load'});
  await new Promise ((r) => setTimeout (r, 4000));
  await shot ('home');

  // Move to the server list through the navigation, which must not reload
  // the page: the marker we leave on window has to survive.
  //
  await page.evaluate (() => {window.marker = 1;});

  const t0 = Date.now ();
  await page.click ('a[data-nav="servers"]');
  await page.waitForFunction (
    () => document.body.className === 'page-servers' &&
          document.querySelector ('#servers-rows') !== null);
  const t1 = Date.now ();
  await new Promise ((r) => setTimeout (r, 1500));
  await shot ('servers');

  const kept = await page.evaluate (() => window.marker === 1);
  const title = await page.title ();

  // Filter, sort, and refresh.
  //
  await page.type ('#servers-search', 'tdm');
  await new Promise ((r) => setTimeout (r, 300));
  const shown = await page.$$eval ('#servers-rows tr:not([hidden])',
                                   (rs) => rs.length);
  await page.click ('th[data-sort="name"] button');
  const sorted = await page.$eval ('th[data-sort="name"]',
                                   (h) => h.getAttribute ('aria-sort'));
  await page.click ('#servers-refresh');
  await new Promise ((r) => setTimeout (r, 1500));
  const summary = await page.$eval ('#servers-summary', (e) => e.textContent);

  // Back, which must restore the homepage, again without a reload.
  //
  await page.goBack ();
  await page.waitForFunction (() => document.body.className === 'page-home');
  await new Promise ((r) => setTimeout (r, 1000));
  const kept2 = await page.evaluate (() => window.marker === 1);

  // Scroll down to bring in the reveals.
  //
  await page.evaluate (() => window.scrollTo (0, document.body.scrollHeight));
  await new Promise ((r) => setTimeout (r, 1500));
  await shot ('home-bottom');
  const hidden = await page.$$eval (
    '[data-reveal]',
    (es) => es.filter ((e) => getComputedStyle (e).opacity !== '1').length);

  // A missing page, through ajaxify.
  //
  await page.evaluate (() =>
  {
    const a = document.createElement ('a');
    a.href = '/nowhere';
    document.body.append (a);
    a.click ();
  });
  await page.waitForFunction (() => document.body.className === 'page-404');
  await new Promise ((r) => setTimeout (r, 800));
  await shot ('404');

  console.log (JSON.stringify ({move_ms: t1 - t0, kept, kept2, title, shown,
                                sorted, summary, hidden, log}, null, 2));

  await page.close ();
  await browser.disconnect ();
}

main ().catch ((e) => {console.error (e); process.exit (1);});
