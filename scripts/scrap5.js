import puppeteer from "puppeteer";
import fs from "fs";
import { Parser } from "json2csv";
import path from "path";
import { fileURLToPath } from "url";       // 👈 add this

// 👇 create __dirname for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// ------- CATEGORY RULES --------
const CATEGORY_MAP = [
  { keyword: "rules", category: "Rule" },
  { keyword: "act", category: "Act" },
  { keyword: "amendment", category: "Amendment" },
  { keyword: "notification", category: "Notification" },
];

function detectCategory(title) {
  const lower = title.toLowerCase();
  for (const item of CATEGORY_MAP) {
    if (lower.includes(item.keyword)) return item.category;
  }
  return "Other";
}

function extractDate(text) {
  const regex = /\b(\d{1,2}[-/ ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[-/ ]\d{2,4}|\d{4})\b/i;
  const match = text.match(regex);
  return match ? match[0] : null;
}

// ------- CSV BUILDER ----------
function toCSV(data) {
  const headers = [
    "Title",
    "Publication Date",
    "Category",
    "URL",
    "Highlights URL",
    "Body"
  ];

  const rows = data.map(item => [
    `"${item.title.replace(/"/g, "'")}"`,
    `"${item.publicationDate || ""}"`,
    `"${item.category}"`,
    `"${item.url}"`,
    `"${item.highlightsUrl || ""}"`,
    `"${item.body ? item.body.replace(/"/g, "'") : ""}"`
  ]);

  return [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
}

// -------- SCRAPER ----------
async function scrape() {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto("https://hrylabour.gov.in/content/labour_laws", {
    waitUntil: "networkidle2",
  });

  await page.waitForSelector("table.labour-tbl-two");

  // Extract list data
  let items = await page.evaluate(() => {
    const rows = document.querySelectorAll("table.labour-tbl-two tr");
    let results = [];
    let currentTitle = null;

    rows.forEach((row) => {
      const titleCell = row.querySelector("td[colspan='6']");
      if (titleCell) {
        currentTitle = titleCell.innerText.trim();
        results.push({
          title: currentTitle,
          highlightsUrl: null,
          url: "https://hrylabour.gov.in/content/labour_laws",
        });
      }

      const links = row.querySelectorAll("a");
      if (links && currentTitle) {
        const entry = results[results.length - 1];
        links.forEach((a) => {
          if (a.innerText.toLowerCase().includes("highlight")) {
            entry.highlightsUrl = a.href;
          }
        });
      }
    });

    return results;
  });

  // Scrape content from highlight pages
  for (let item of items) {
    if (!item.highlightsUrl) {
      item.body = null;
      item.publicationDate = null;
      item.category = detectCategory(item.title);
      continue;
    }

    try {
      const page2 = await browser.newPage();
      await page2.goto(item.highlightsUrl, { waitUntil: "networkidle2" });

      await page2.waitForSelector("body");

      const text = await page2.evaluate(() =>
        document.body.innerText.replace(/\s+/g, " ").trim()
      );

      item.body = text;
      item.publicationDate = extractDate(text);
      item.category = detectCategory(item.title);

      await page2.close();
    } catch (err) {
      console.log(`❌ Error fetching: ${item.title}`);
      item.body = null;
      item.publicationDate = null;
      item.category = detectCategory(item.title);
    }
  }

  await browser.close();

  // Save to CSV
  const csvData = toCSV(items);
  const filePath = path.join(__dirname, "haryana_labour_laws.csv");
  fs.writeFileSync(filePath, csvData);

  console.log(`📁 Saved CSV: ${filePath}`);
  console.log("✅ Scraping complete.");

  return items;
}

scrape();
