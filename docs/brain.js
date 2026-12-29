// Question matching with sentence embeddings, running in the browser.
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

// The server's address, without a slash at the end. It's only set on localhost for now.
// While it's empty, only saved answers are used.
const SERVER = location.hostname === "localhost" ? "http://localhost:8787" : "";
const SERVER_TIMEOUT = 15000;
// At this score or higher, the saved answer is used without asking the server.
// It's high because questions with two parts can score above 0.9 on just one part.
const SURE_SCORE = 0.95;

let extractor;
let cutoff;
// Every known question with its embedding and answer.
let known = [];

// Loads the facts and the model, then embeds every known question.
export async function prepare() {
  const response = await fetch("facts.json", { cache: "no-cache" });
  const data = await response.json();
  cutoff = data.cutoff;

  extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  known = [];
  for (const [index, fact] of data.facts.entries()) {
    for (const question of fact.questions) {
      const numbers = await encode(question);
      known.push({ question: question, numbers: numbers, answer: fact.answer, fact: index });
    }
  }
  return { ...data, known: known };
}

// Returns a normalized 384-dimensional embedding.
async function encode(text) {
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return output.data;
}

// Dot product, which equals cosine similarity for normalized vectors.
export function similarity(a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    total += a[i] * b[i];
  }
  return total;
}

// Returns the known question closest to the text, with its score.
export async function bestMatch(text) {
  const visitor = await encode(text);
  let bestScore = -1;
  let bestItem = null;

  for (const item of known) {
    const score = similarity(visitor, item.numbers);
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return { item: bestItem, score: bestScore, numbers: visitor };
}

// Returns the saved answer for a match, or a fallback if the score is below the cutoff.
function savedReply({ item, score, numbers }) {
  if (item === null || score < cutoff) {
    return { text: "I don't know that one. Try asking about school, work or projects.", match: null, item: null, numbers: numbers };
  }
  return { text: item.answer, match: item.question, score: score, item: item, numbers: numbers };
}

// Asks the server to write a reply. Returns null if a daily limit was hit.
async function askServer(text) {
  const response = await fetch(SERVER + "/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: text }),
    signal: AbortSignal.timeout(SERVER_TIMEOUT),
  });
  if (response.status === 429) return null;
  if (!response.ok) throw new Error("The server answered with status " + response.status);
  const data = await response.json();
  return data.reply;
}

// Uses the saved answer for close matches and the server for the rest.
// If the server can't help, falls back to the saved answers.
export async function reply(text) {
  const best = await bestMatch(text);
  const saved = savedReply(best);
  if (SERVER === "" || best.score >= SURE_SCORE) return saved;
  try {
    const written = await askServer(text);
    if (written === null) {
      return { ...saved, text: "I'm out of fancy answers for today, but here's what I know: " + saved.text };
    }
    return { text: written, match: null, item: null, numbers: best.numbers };
  } catch (error) {
    console.error(error);
    return saved;
  }
}
