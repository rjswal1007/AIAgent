import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import csv from "csv-parser";
import { upsertLawFromRow } from "../services/lawUpsertService.js";

dotenv.config();

const MONGO_URI = process.env.MONGO_URI;
const CSV_DIR = path.resolve("./"); // 📁 Directory where all CSVs are stored

async function connectDB() {
  await mongoose.connect(MONGO_URI, {
    dbName: process.env.MONGO_DB_NAME || "labour_laws",
  });
  console.log("✅ MongoDB connected");
}

async function ingestSingleFile(csvFilePath, sourceName) {
  console.log(`\n📥 Ingesting: ${csvFilePath}`);
  console.log(`🔖 Source: ${sourceName}`);

  let processed = 0, inserted = 0, updated = 0, skipped = 0, errors = 0;

  return new Promise((resolve) => {
    const stream = fs
      .createReadStream(csvFilePath)
      .pipe(csv())
      .on("data", async (row) => {
        stream.pause();
        try {
          const result = await upsertLawFromRow(row, sourceName);
          processed++;

          if (result.action === "INSERT") inserted++;
          if (result.action === "UPDATE") updated++;
          if (result.action === "SKIP") skipped++;
          console.log(
            `#${processed} [${result.action}] (sim=${result.similarity.toFixed(3)}) → ${row.Title?.slice(0, 80)}`
          );
        } catch (err) {
          errors++;
          console.error(`❌ Error row ${processed + 1}:`, err.message);
        } finally {
          stream.resume();
        }
      })
      .on("end", () => {
        console.log("📊 File Summary:");
        console.log(`   Processed: ${processed}`);
        console.log(`   Inserted : ${inserted}`);
        console.log(`   Updated  : ${updated}`);
        console.log(`   Skipped  : ${skipped}`);
        console.log(`   Errors   : ${errors}`);

        resolve({ processed, inserted, updated, skipped, errors });
      })
      .on("error", (err) => {
        console.error("❌ Stream error:", err);
        resolve({ processed, inserted, updated, skipped, errors: errors + 1 });
      });
  });
}

async function run() {
  await connectDB();

  if (!fs.existsSync(CSV_DIR)) {
    console.error(`❌ CSV folder not found: ${CSV_DIR}`);
    process.exit(1);
  }

  const csvFiles = fs.readdirSync(CSV_DIR).filter(f => f.endsWith(".csv"));

  if (csvFiles.length === 0) {
    console.error("⚠ No CSV files found to ingest!");
    process.exit(1);
  }

  console.log(`🔍 Found ${csvFiles.length} CSV files.`);

  let finalStats = { processed: 0, inserted: 0, updated: 0, skipped: 0, errors: 0 };

  for (const file of csvFiles) {
    const filePath = path.join(CSV_DIR, file);
    const sourceName = file.replace(".csv", ""); // 🧠 use basename as source

    const stats = await ingestSingleFile(filePath, sourceName);

    finalStats.processed += stats.processed;
    finalStats.inserted += stats.inserted;
    finalStats.updated += stats.updated;
    finalStats.skipped += stats.skipped;
    finalStats.errors += stats.errors;
  }

  console.log("\n🏁 FINAL INGESTION SUMMARY:");
  console.log(`   Total Processed: ${finalStats.processed}`);
  console.log(`   Total Inserted : ${finalStats.inserted}`);
  console.log(`   Total Updated  : ${finalStats.updated}`);
  console.log(`   Total Skipped  : ${finalStats.skipped}`);
  console.log(`   Total Errors   : ${finalStats.errors}`);

  await mongoose.disconnect();
  process.exit(0);
}

run();
