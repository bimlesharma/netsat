import { chromium } from 'playwright';

(async () => {
  console.log("Launching browser...");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  // Set viewport to a typical desktop size
  await page.setViewportSize({ width: 1280, height: 800 });
  
  console.log("Navigating to localhost:3000/traffic...");
  await page.goto('http://localhost:3000/traffic', { waitUntil: 'networkidle' });
  
  // Wait a moment for any live data to render
  await page.waitForTimeout(2000);
  
  const path = '/home/dev/.gemini/antigravity-ide/brain/3a515909-30e2-46d8-93d7-fa336a7dec90/screenshot.png';
  console.log(`Saving screenshot to ${path}`);
  await page.screenshot({ path, fullPage: true });
  
  await browser.close();
  console.log("Done.");
})();
