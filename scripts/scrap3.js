import puppeteer from "puppeteer";
import fs from "fs";
import { Parser } from "json2csv";

async function run() {
  console.log("🚀 Launching browser...");
  const browser = await puppeteer.launch({
    headless: true,
    defaultViewport: null
  });

  const page = await browser.newPage();

  const baseUrl = "https://cbic-gst.gov.in/hindi/central-tax-notifications.html";

  console.log("🌍 Opening:", baseUrl);
  await page.goto(baseUrl, { waitUntil: "networkidle2", timeout: 0 });

  await page.waitForSelector(".table-responsive");

  console.log("📄 Extracting notifications...");

  const data = await page.evaluate(() => {
    const BASE = "https://cbic-gst.gov.in/";
    const clean = (t) => (t ? t.replace(/\s+/g, " ").trim() : "");

    const rows = [...document.querySelectorAll("table tbody tr")];
    const result = [];

    rows.forEach((row) => {
      // Skip year heading rows
      if (row.querySelector("td[colspan]")) return;

      const cols = row.querySelectorAll("td");
      if (cols.length < 4) return;

      const titleText = clean(cols[0]?.innerText);
      let dateMatch = titleText.match(/dated\s([\d.-]+)/i);
      const issueDate = dateMatch ? dateMatch[1] : "";

      // English PDF link
      let pdf = cols[1]?.querySelector("a")?.getAttribute("href") || "";
      pdf = pdf.startsWith("http") ? pdf : BASE + pdf.replace("../", "");

      const subject = clean(cols[3]?.innerText);

      result.push({
        Title: titleText,
        Publication_Date: issueDate,
        Content: subject,
        URL: pdf,
        Category: "Central Tax Notification"
      });
    });

    return result;
  });

  console.log(`📦 Total notifications found: ${data.length}`);

  // Save CSV
  const parser = new Parser({
    fields: ["Title", "Publication_Date", "Content", "URL", "Category"]
  });

  fs.writeFileSync("./gst_notifications.csv", parser.parse(data));

  console.log("🎉 File saved: gst_notifications.csv");
  await browser.close();
}

run();
