import puppeteer from "puppeteer-core";
import { print } from "./measure.mjs";

const executablePath = process.env.CHROME_PATH;
if (!executablePath) {
  throw new Error("Set CHROME_PATH to a Chrome or Chromium binary");
}
const browser = await puppeteer.launch({ executablePath, headless: true });
print(await browser.version());
for (const keep of [true, false]) {
  const page = await browser.newPage();
  await page.setContent("<main></main>");
  await page.evaluate((keep) => {
    window.closedPanels = [];
    for (let index = 0; index < 100; index++) {
      const panel = document.createElement("section");
      panel.innerHTML = "<p>row</p>".repeat(100);
      document.querySelector("main").append(panel);
      panel.remove();
      if (keep) {
        window.closedPanels.push(panel.firstChild);
      }
    }
  }, keep);
  const session = await page.createCDPSession();
  await session.send("HeapProfiler.collectGarbage");
  const { Nodes } = await page.metrics();
  print(
    `  ${keep ? "one row kept from each closed panel" : "nothing kept from closed panels    "}  ${Nodes} DOM nodes in memory`,
  );
  await page.close();
}
await browser.close();
