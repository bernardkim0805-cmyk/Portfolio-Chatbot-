// The server between the chat page and Gemini. It checks each question and enforces the limits.
import { DurableObject } from "cloudflare:workers";

const MAX_QUESTION_LENGTH = 300;
const VISITOR_REPLIES_PER_DAY = 15;
const SITE_REPLIES_PER_DAY = 200;

const WEBSITE = "https://bernardkim0805-cmyk.github.io";
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;

// ===== PLACEHOLDER: Bernard's retrieve, build_prompt and ask_gemini go here =====
async function writeReply(question) {
  return "FAKE GEMINI REPLY";
}
// ===== END OF PLACEHOLDER =====

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    if (origin !== WEBSITE && !LOCALHOST.test(origin)) {
      return Response.json({ error: "This website isn't allowed to use this server." }, { status: 403 });
    }
    const response = await handle(request, env);
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    return response;
  },
};

// Answers one request from an allowed website.
async function handle(request, env) {
  if (new URL(request.url).pathname !== "/ask") return problem(404, "Not found.");
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" },
    });
  }
  if (request.method !== "POST") return problem(405, "Use POST.");

  const body = await request.json().catch(() => null);
  const question = body?.question;
  if (typeof question !== "string") return problem(400, "The question must be text.");
  if (question.trim() === "") return problem(400, "The question is empty.");
  if (question.length > MAX_QUESTION_LENGTH) {
    return problem(400, `The question is over ${MAX_QUESTION_LENGTH} characters.`);
  }

  if (!env.IP_SALT) {
    console.error("IP_SALT is missing.");
    return problem(500, "The server isn't set up yet.");
  }
  const visitor = await hashIp(request.headers.get("CF-Connecting-IP") ?? "unknown", env.IP_SALT);
  const counter = env.COUNTER.getByName("site");
  const day = new Date().toISOString().slice(0, 10);

  const limit = await counter.take(day, visitor);
  if (limit === "visitor") {
    return problem(429, `You've had your ${VISITOR_REPLIES_PER_DAY} replies for today.`, { limit: limit });
  }
  if (limit === "site") {
    return problem(429, `The site has used its ${SITE_REPLIES_PER_DAY} replies for today.`, { limit: limit });
  }

  try {
    return Response.json({ reply: await writeReply(question.trim()) });
  } catch (error) {
    console.error(error);
    await counter.giveBack(day, visitor);
    return problem(502, "The reply couldn't be written.");
  }
}

function problem(status, message, extra = {}) {
  return Response.json({ error: message, ...extra }, { status: status });
}

// Turns an IP address into a code that can't be matched to it without the secret salt.
async function hashIp(ip, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const hash = await crypto.subtle.sign("HMAC", key, encoder.encode(ip));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Keeps today's counts. One copy serves the whole site. Neither method waits partway
// through, so each request finishes counting before the next one starts.
export class Counter extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS replies (day TEXT, visitor TEXT, total INTEGER, PRIMARY KEY (day, visitor))");
  }

  // Counts one reply and returns null, or returns the limit that was hit without counting.
  take(day, visitor) {
    this.sql.exec("DELETE FROM replies WHERE day < ?", day);
    const mine = this.sql.exec("SELECT COALESCE(SUM(total), 0) AS total FROM replies WHERE day = ? AND visitor = ?", day, visitor).one().total;
    const everyone = this.sql.exec("SELECT COALESCE(SUM(total), 0) AS total FROM replies WHERE day = ?", day).one().total;
    if (mine >= VISITOR_REPLIES_PER_DAY) return "visitor";
    if (everyone >= SITE_REPLIES_PER_DAY) return "site";
    this.sql.exec("INSERT INTO replies VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1", day, visitor);
    return null;
  }

  // Uncounts a reply that was never written.
  giveBack(day, visitor) {
    this.sql.exec("UPDATE replies SET total = total - 1 WHERE day = ? AND visitor = ? AND total > 0", day, visitor);
  }
}
