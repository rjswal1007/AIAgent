import { LabourLaw } from "../models/LabourLaw.js";
import { getEmbedding, cosineSimilarity } from "../services/embeddingService.js";

export const getLaws = async (req, res) => {
  try {
    const {
      q,            // keyword in title/content
      category,
      source,
      page = 1,
      limit = 20,
      sort = "-publicationDate",
      minDate,
      maxDate,
    } = req.query;

    const filter = {};

    if (category) filter.category = category;
    if (source) filter.source = source;

    if (minDate || maxDate) {
      filter.publicationDate = {};
      if (minDate) filter.publicationDate.$gte = minDate;
      if (maxDate) filter.publicationDate.$lte = maxDate;
    }

    if (q) {
      filter.$or = [
        { title: new RegExp(q, "i") },
        { content: new RegExp(q, "i") },
      ];
    }

    const docs = await LabourLaw.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    const total = await LabourLaw.countDocuments(filter);

    res.json({
      total,
      page: Number(page),
      limit: Number(limit),
      data: docs,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


export const semanticSearch = async (req, res) => {
  try {
    const { query, topK = 10 } = req.query;
    if (!query) return res.status(400).json({ error: "query is required" });

    // 1. Create embedding for input query
    const queryEmbedding = await getEmbedding(query);

    // 2. Fetch candidates from DB (limit to reduce memory cost)
    const candidates = await LabourLaw.find({}, {
      title: 1,
      summary: 1,
      embedding: 1,
      url: 1,
      publicationDate: 1,
      source: 1,
      category: 1,
    }).lean();

    const scored = [];

    for (const doc of candidates) {
      if (!doc.embedding?.length) continue;

      const score = cosineSimilarity(queryEmbedding, doc.embedding);
      scored.push({ ...doc, similarity: score });
    }

    // rank + top K
    scored.sort((a, b) => b.similarity - a.similarity);
    const top = scored.slice(0, Number(topK));

    res.json({ query, results: top });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getLawById = async (req, res) => {
  try {
    const law = await LabourLaw.findById(req.params.id).lean();
    if (!law) return res.status(404).json({ error: "Law not found" });
    res.json(law);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
