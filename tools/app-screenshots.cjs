// Macht Handy-Screenshots vom Lebenssimulator für die App-Karte auf der Homepage.
//
//   node tools/app-screenshots.cjs [URL] [Zielordner]
//   node tools/app-screenshots.cjs https://lebenssimulator.karl-warnecke.de src/media/apps/lebenssimulator
//
// Braucht Playwright mit Chromium (npm i -D playwright && npx playwright install chromium).
const path = require('path');
const { chromium } = require('playwright');

const url = process.argv[2] || 'http://localhost:8000/';
const out = process.argv[3] || 'src/media/apps/lebenssimulator';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    locale: 'de-DE',
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  const shot = async (name) => {
    await page.addStyleTag({ content: '#toast{display:none!important}' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `screen-${name}.jpg`), type: 'jpeg', quality: 82 });
    console.log('✓', name);
  };
  const closeDialogs = async () => {
    for (let k = 0; k < 6; k++) {
      const buttons = await page.$$('#dialogs button:visible');
      if (!buttons.length) return;
      await buttons[buttons.length - 1].click().catch(() => {});
      await page.waitForTimeout(150);
    }
  };

  await page.goto(url);
  await page.waitForTimeout(1000);
  await shot('start');

  await page.fill('input', 'Karl Warnecke').catch(() => {});
  await page.click('text=Leben beginnen');
  await page.waitForTimeout(800);
  for (let year = 0; year < 16; year++) {
    await closeDialogs();
    await page.locator('button:visible', { hasText: 'Ein Jahr älter' }).last().click().catch(() => {});
    await page.waitForTimeout(250);
  }
  await closeDialogs();
  await shot('leben');

  await page.locator('button:visible', { hasText: 'Beziehungen' }).last().click();
  await page.waitForTimeout(600);
  await shot('beziehungen');

  await browser.close();
})();
