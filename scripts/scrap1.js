import axios from "axios";
import * as cheerio from "cheerio";
import fs from "fs";
import { Parser } from "json2csv";

const BASE_URL = "https://labour.gov.in";
const URL = `${BASE_URL}/whats-archives`;

async function fetchHTML(url) {
  const { data } = await axios.get(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  return data;
}

function clean(text) {
  return text.replace(/\s+/g, " ").trim();
}

async function extractContent(pageUrl) {
  try {
    const html = await fetchHTML(pageUrl);
    const $ = cheerio.load(html);

    let content =
      clean($(".field-item").text()) ||
      clean($(".content").text()) ||
      clean($("article").text()) ||
      "";

    if (content.length > 20000) content = content.substring(0, 20000);

    return content;
  } catch {
    return "";
  }
}

async function scrapeTable() {
  console.log(`🕷 Fetching: ${URL}`);

  const html = await fetchHTML(URL);
  const $ = cheerio.load(html);

  const rows = [];

  const tableRows = $("table.views-table tbody tr");

  for (const row of tableRows) {
    const cols = $(row).find("td");

    const title = clean($(cols[1]).text());

    const link = $(cols[2]).find("a").attr("href") || "";
    const fullUrl = link.startsWith("http") ? link : `${BASE_URL}${link}`;

    const publicationDate = clean($(cols[3]).text());

    // Category cannot be detected from the page -> leave blank
    const category = "";

    // Fetch body text ONLY if page is HTML
    const isPDF = fullUrl.toLowerCase().endsWith(".pdf");
    const content = isPDF ? "" : await extractContent(fullUrl);

    rows.push({
      Title: title,
      Publication_Date: publicationDate,
      Content: content,
      URL: fullUrl,
      Category: category,
    });

    console.log(`✔ Extracted: ${title}`);
  }

  return rows;
}

async function saveCSV(data) {
  const parser = new Parser({
    fields: ["Title", "Publication_Date", "Content", "URL", "Category"],
  });

  const csv = parser.parse(data);
  fs.writeFileSync("./labour_laws.csv", csv);

  console.log(`📁 Saved ${data.length} records → labour_laws.csv`);
}

async function run() {
  try {
    const data = await scrapeTable();
    await saveCSV(data);
  } catch (err) {
    console.error("❌ Error:", err.message);
  }
}

run();
