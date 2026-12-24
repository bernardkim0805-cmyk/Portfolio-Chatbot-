// Question matching with sentence embeddings, running in the browser.
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

let extractor;
let cutoff;
// Every known question with its embedding and answer.
let known = [];

// Loads the facts and the model, then embeds every known question.
export async function prepare() {
  const response = await fetch("facts.json");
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

// Returns the best answer, or a fallback if the score is below the cutoff.
export async function reply(text) {
  const { item, score, numbers } = await bestMatch(text);
  if (item === null || score < cutoff) {
    return { text: "I don't know that one. Try asking about school, work or projects.", match: null, item: null, numbers: numbers };
  }
  return { text: item.answer, match: item.question, score: score, item: item, numbers: numbers };
}
