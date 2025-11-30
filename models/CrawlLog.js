// src/models/CrawlLog.js
import mongoose from "mongoose";

const CrawlLogSchema = new mongoose.Schema(
  {
    source: String,             // e.g. "labour.gov.in"
    url: String,                // law URL
    lawId: { type: mongoose.Schema.Types.ObjectId, ref: "LabourLaw" },

    action: {
      type: String,
      enum: ["INSERT", "UPDATE", "SKIP", "ERROR"],
      required: true,
    },

    similarityScore: Number,    // cosine similarity for UPDATE/SKIP
    errorMessage: String,       // for ERROR
    rawRow: Object,             // original CSV row
  },
  { timestamps: true }
);

export const CrawlLog = mongoose.model("CrawlLog", CrawlLogSchema);
