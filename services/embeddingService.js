import Groq from "groq-sdk";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve("../.env") });

import { pipeline } from "@xenova/transformers";

// Load model once, globally
let embeddingModel;
async function loadModel() {
  if (!embeddingModel) {
    embeddingModel = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  return embeddingModel;
}

/**
 * Convert text into embedding vector locally (FREE)
 */
export async function getEmbedding(text) {
  const cleaned = (text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const model = await loadModel();
  const result = await model(cleaned, { pooling: "mean", normalize: true });

  return Array.from(result.data);
}

/**
 * Cosine similarity
 */
export function cosineSimilarity(a, b) {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
