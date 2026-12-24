// The bot's brain: your notebook, translated to JavaScript.
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

let extractor;        // the loaded model
let cutoff;           // the lowest score the bot accepts
let known = [];       // every question you wrote, with its numbers and answer

// Loads your facts and the model. The page calls this once, at the start.
export async function prepare() {
  const response = await fetch("facts.json");
  const data = await response.json();
  cutoff = data.cutoff;

  extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  known = [];
  for (const fact of data.facts) {
    for (const question of fact.questions) {
      const numbers = await encode(question);
      known.push({ question: question, numbers: numbers, answer: fact.answer });
    }
  }
  return data;
}

// Turns text into 384 numbers, like model.encode in the notebook.
async function encode(text) {
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return output.data;
}

// Your similarity function, translated. Compare it with your Python version.
export function similarity(a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    total += a[i] * b[i];
  }
  return total;
}

// YOUR PART 2: translate best_match from your notebook.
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

  return { item: bestItem, score: bestScore };
}

// Decides what the bot says. Later, this is the function that will call Gemini.
export async function reply(text) {
  const { item, score } = await bestMatch(text);
  if (item === null || score < cutoff) {
    return { text: "I don't know that one. Try asking about school, work or projects.", match: null };
  }
  return { text: item.answer, match: item.question, score: score };
}
