import { LabourLaw } from "../models/LabourLaw.js";
import { CrawlLog } from "../models/CrawlLog.js";
import { getEmbedding, cosineSimilarity } from "./embeddingService.js";
import { summarizeLaw } from "./summarizationService.js";
import crypto from "crypto";
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve("../.env") });

/**
 * Cheap hash to quickly detect exact same content.
 */
function hashContent(str) {
  return crypto.createHash("sha256").update(str || "").digest("hex");
}

/**
 * Main upsert function for a single law row.
 * row: CSV row
 * source: string (e.g. 'labour.gov.in')
 */
export async function upsertLawFromRow(row, source) {
  const {
    Title,
    Publication_Date,
    Content,
    URL,
    Category,
  } = row;

  const baseContent = (Content && Content.trim()) || Title || "";
  const newContentHash = hashContent(baseContent);

  // 1) Build embedding
  const embedding = await getEmbedding(`${Title}\n\n${baseContent}`);

  // 2) Find candidate existing laws from same source/category
  const candidates = await LabourLaw.find({
    source,
    category: Category || { $exists: true },
  }).lean();

  let bestMatch = null;
  let bestScore = 0;

  for (const doc of candidates) {
    if (!doc.embedding?.length) continue;

    const score = cosineSimilarity(embedding, doc.embedding);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = doc;
    }
  }

  const SIMILARITY_THRESHOLD = 0.8;
  let action = "INSERT";
  let lawDoc = null;

  try {
    if (!bestMatch || bestScore < SIMILARITY_THRESHOLD) {
      // ---------- INSERT ----------
      const summary = await summarizeLaw({
        title: Title,
        content: baseContent,
        url: URL,
      });

      lawDoc = await LabourLaw.create({
        title: Title,
        publicationDate: Publication_Date,
        content: baseContent,
        url: URL,
        category: Category,
        source,
        summary,
        embedding,
        rawRow: row,
      });

      action = "INSERT";
    } else {
      // We found a semantically similar law → need to decide UPDATE vs SKIP
      const existingContentHash = hashContent(bestMatch.content || bestMatch.title);

      if (existingContentHash === newContentHash) {
        // ---------- SKIP ----------
        action = "SKIP";
        lawDoc = bestMatch; // just for logging
      } else {
        // ---------- UPDATE ----------
        const summary = await summarizeLaw({
          title: Title,
          content: baseContent,
          url: URL,
        });

        lawDoc = await LabourLaw.findByIdAndUpdate(
          bestMatch._id,
          {
            title: Title,
            publicationDate: Publication_Date,
            content: baseContent,
            url: URL,
            category: Category,
            source,
            summary,
            embedding,
            rawRow: row,
          },
          { new: true }
        );

        action = "UPDATE";
      }
    }

    // --------- Audit log (INSERT / UPDATE / SKIP) ----------
    await CrawlLog.create({
      source,
      url: URL,
      lawId: lawDoc?._id,
      action,
      similarityScore: bestScore || 0,
      rawRow: row,
    });

    return { action, similarity: bestScore, lawId: lawDoc?._id };
  } catch (err) {
    // --------- Audit log ERROR ----------
    await CrawlLog.create({
      source,
      url: URL,
      action: "ERROR",
      similarityScore: bestScore || 0,
      errorMessage: err.message,
      rawRow: row,
    });

    throw err;
  }
}
