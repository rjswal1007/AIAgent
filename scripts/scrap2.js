import puppeteer from "puppeteer";
import fs from "fs";
import { Parser } from "json2csv";

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
  console.log("🚀 Launching browser...");

  const browser = await puppeteer.launch({
    headless: true,
    defaultViewport: null,
    args: ["--start-maximized"]
  });

  const page = await browser.newPage();
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
  );

  console.log("🌍 Opening homepage...");
  await page.goto("https://egazette.gov.in/", { waitUntil: "networkidle2", timeout: 0 });
  await delay(5000);

  console.log("🔗 Session URL:", page.url());

  console.log("🖱 Clicking Gazette Directory...");
  await Promise.all([
    page.click('a[href="GazetteDirectory.aspx"]'),
    page.waitForNavigation({ waitUntil: "networkidle2" })
  ]);

  console.log("📍 At:", page.url());

  await page.waitForSelector("#ddlCategory");

  console.log("📌 Selecting Category...");
  await page.select("#ddlCategory", "Extra Ordinary");
  await page.waitForNavigation({ waitUntil: "networkidle2" });

  console.log("📌 Selecting Year...");
  await page.select("#ddlYear", "2025");
  await delay(800);

  console.log("🖱 Submitting...");
  await Promise.all([
    page.click("#btnSubmit"),
    page.waitForNavigation({ waitUntil: "networkidle2" })
  ]);

  console.log("⌛ Waiting for table...");
  await page.waitForSelector("#gvGazetteList");

  const results = [];
  let pageNum = 1;

  while (true) {
    console.log(`📄 Scraping Page ${pageNum}...`);

    const rows = await page.evaluate(() => {
      const BASE = "https://egazette.gov.in";
      const clean = t => (t ? t.replace(/\s+/g, " ").trim() : "");

      return [...document.querySelectorAll("#gvGazetteList tr:not(:first-child)")].map(row => {
        if (row.innerText.includes("Page")) return null;

        const cols = row.querySelectorAll("td");
        if (!cols.length) return null;

        const title = clean(cols[4]?.innerText);
        const category = clean(cols[5]?.innerText);
        const issueDate = clean(cols[7]?.innerText);
        const publishDate = clean(cols[8]?.innerText);

        let pdfURL = "";
        const btn = cols[10]?.querySelector("input");
        if (btn) {
          const match = btn.getAttribute("onclick")?.match(/'(.*\.pdf)'/);
          if (match) pdfURL = `${BASE}/${match[1]}`;
        }

        return {
          Title: title,
          Publication_Date: publishDate || issueDate,
          Content: "",
          URL: pdfURL,
          Category: category
        };
      }).filter(Boolean);
    });

    results.push(...rows);
    console.log(`   ➕ Collected: ${rows.length}`);

    // ---- FIND NEXT PAGE LINK ----
    const nextClickable = await page.evaluate(() => {
      const links = [...document.querySelectorAll("#gvGazetteList tr.pager a")];
      const current = Number(document.querySelector("#gvGazetteList tr.pager span")?.innerText?.trim());

      const next = links.find(a => Number(a.innerText) === current + 1);
      return next ? next.innerText : null;
    });

    if (!nextClickable) {
      console.log("🚧 No more pages.");
      break;
    }

    console.log(`➡ Going to Page ${pageNum + 1}...`);

    await Promise.all([
      page.evaluate(next => {
        [...document.querySelectorAll("#gvGazetteList tr.pager a")]
          .find(a => a.innerText.trim() === next)
          .click();
      }, nextClickable),
      page.waitForNavigation({ waitUntil: "networkidle2" })
    ]);

    pageNum++;
    await delay(1200);
  }

  const parser = new Parser({
    fields: ["Title", "Publication_Date", "Content", "URL", "Category"]
  });

  fs.writeFileSync("./egazette_full.csv", parser.parse(results));

  console.log(`🎉 DONE — Total Records: ${results.length}`);
  await browser.close();
}

run();
