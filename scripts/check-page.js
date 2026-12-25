// Layout rules from guidelines/DESIGN.md, checked in a real browser.
const WIDTHS = [320, 390, 768, 1280, 1920];

/** Runs in the page. */
function measure() {
  const visible = (el) => el.checkVisibility() && el.getBoundingClientRect().right > 0;
  const bottom = (el) => Math.round(el?.getBoundingClientRect().bottom ?? Infinity);
  const rows = [...document.querySelectorAll('#glance li')];
  return {
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('a, button')]
      .filter((el) => visible(el) && Math.round(el.getBoundingClientRect().height) < 44)
      .map((el) => el.textContent.trim() || el.id),
    secondRow: bottom(rows[1]),
    lastRow: bottom(rows.at(-1)),
    hasGlance: rows.length > 0,
  };
}

export async function checkPage(browser, url, label) {
  const problems = [];
  await Promise.all(
    WIDTHS.map(async (width) => {
      const height = width < 640 ? 844 : 900;
      const page = await browser.newPage({ viewport: { width, height } });
      page.on('pageerror', (error) => problems.push(`${label} at ${width}px: script error: ${error.message}`));
      page.on('requestfailed', (request) => problems.push(`${label} at ${width}px: ${request.url()} did not load.`));
      page.on('response', (response) => {
        if (!response.ok()) problems.push(`${label} at ${width}px: ${response.url()} answered ${response.status()}.`);
      });
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const { overflow, small, secondRow, lastRow, hasGlance } = await page.evaluate(measure);
      if (overflow > 0) problems.push(`${label} at ${width}px: scrolls sideways by ${overflow}px.`);
      if (small.length > 0) problems.push(`${label} at ${width}px: under 44px tall: ${small.join(', ')}.`);
      if (hasGlance && width === 390 && secondRow > height) problems.push(`${label} at 390px: the first two jobs need scrolling.`);
      if (hasGlance && width === 1280 && lastRow > height) problems.push(`${label} at 1280px: the "At a glance" table needs scrolling.`);
      await page.close();
    }),
  );
  return problems;
}
