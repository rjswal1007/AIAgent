import puppeteer from "puppeteer";
import fs from "fs";
import { Parser } from "json2csv";

async function run() {
  console.log("🚀 Launching browser...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  const baseUrl = "https://eshram.gov.in/act-and-rules#";

  console.log("🌍 Opening website...");
  await page.goto(baseUrl, { waitUntil: "networkidle2", timeout: 0 });

  // Wait for table
  await page.waitForSelector(".whatsnew_table");

  console.log("📄 Extracting data...");

  const records = await page.evaluate(() => {
    const BASE = "https://eshram.gov.in";
    const clean = (t) => (t ? t.replace(/\s+/g, " ").trim() : "");

    let result = [];

    document.querySelectorAll("table tbody tr").forEach((row) => {
      const cols = row.querySelectorAll("td");
      if (cols.length < 2) return; // skip headers or empty rows

      const boldElements = cols[1].querySelectorAll("b");
      const title = boldElements.length > 0 ? clean(boldElements[0].innerText) : "";

      const content = clean(cols[1].querySelector("p")?.innerText || "");

      const pdfLink = cols[1].querySelector("a[href$='.pdf']")?.getAttribute("href");
      const fullURL = pdfLink
        ? pdfLink.startsWith("http")
          ? pdfLink
          : BASE + pdfLink.replace("../", "").replace("./", "")
        : "";

      result.push({
        Title: title,
        Publication_Date: "", // No date available in data
        Content: content,
        URL: fullURL,
        Category: "Acts & Rules - E-Shram"
      });
    });

    return result;
  });

  console.log(`📦 Total items scraped: ${records.length}`);

  const parser = new Parser({
    fields: ["Title", "Publication_Date", "Content", "URL", "Category"],
  });

  fs.writeFileSync("./eshram_act_rules.csv", parser.parse(records));

  console.log("🎉 Saved → eshram_act_rules.csv");

  await browser.close();
}

run();
