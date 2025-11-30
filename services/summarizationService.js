import Groq from "groq-sdk";
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve("../.env") });

const groq = new Groq({
  apiKey: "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",
});

/**
 * Summarize a law using Groq.
 * Constraints:
 * - Factual only, no legal advice/opinion.
 * - Preserve important legal definitions and terms.
 */
export async function summarizeLaw({ title, content, url }) {
  const textForModel = content && content.trim().length > 0 ? content : title;

  const systemPrompt = `
You are an assistant that creates STRICTLY FACTUAL summaries of Indian labour laws and notifications.

Rules:
- DO NOT provide legal advice, opinion, prediction, or interpretation.
- ONLY restate what is explicitly contained in the input text.
- Highlight important legal definitions or terms EXACTLY as written.
- If some information is not present in the text, say "Not specified in source text".
- Keep language clear and simple (but accurate).
- Output MUST be valid JSON only.
`;

  const userPrompt = `
You are given the title and content (if available) of a labour-law related document.

TITLE:
"${title}"

CONTENT:
"""${textForModel.slice(0, 8000)}"""

Create a JSON object with this structure:

{
  "shortSummary": "2–4 sentence neutral summary of what the document does.",
  "keyPoints": [
    "Bullet point 1 describing key provision or action",
    "Bullet point 2",
    "..."
  ],
  "importantDefinitions": [
    "Quote important terms/definitions exactly if present",
    "..."
  ],
  "applicability": "Who/what this applies to (workers, employers, specific sector, etc.) or 'Not specified in source text'"
}

Remember:
- No legal advice or interpretation.
- Only use information that clearly appears in the text:
`;

  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.1,
    max_tokens: 512,
  });

  const raw = completion.choices[0]?.message?.content || "{}";

  // Be defensive: if JSON.parse fails, fall back to a minimal summary
  try {
    return JSON.parse(raw);
  } catch {
    return {
      shortSummary: textForModel.slice(0, 500),
      keyPoints: [],
      importantDefinitions: [],
      applicability: "Not specified in source text",
    };
  }
}
