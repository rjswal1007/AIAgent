import mongoose from "mongoose";

const LabourLawSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    publicationDate: { type: String }, // keep as string, you can later normalize to Date
    content: { type: String },         // raw body text (if available)
    url: { type: String, unique: false },
    category: { type: String },

    // LLM summary (no legal advice)
    summary: {
      shortSummary: String,
      keyPoints: [String],
      importantDefinitions: [String],
      applicability: String,
    },

    // Semantic vector
    embedding: {
      type: [Number], // float array
      default: [],
      index: false,   // for now; can move to proper vector index later
    },

    // Source metadata
    source: { type: String },         // e.g. "labour.gov.in", "egazette.gov.in"
    rawRow: { type: Object },         // original CSV row for debug
  },
  { timestamps: true }
);

export const LabourLaw = mongoose.model("LabourLaw", LabourLawSchema);
