// Chat UI: renders messages and handles user input.
import { prepare, reply } from "./brain.js";

const messages = document.querySelector("#messages");
const form = document.querySelector("#form");
const question = document.querySelector("#question");
const send = document.querySelector("#send");
const status = document.querySelector("#status");
const suggestions = document.querySelector("#suggestions");

// Appends a message bubble. `who` is "visitor" or "bot".
function addMessage(who, text) {
  const bubble = document.createElement("div");
  bubble.className = "message " + who;
  bubble.textContent = text;
  messages.append(bubble);
}

// Runs one turn: shows the question, gets a reply, and shows the answer.
async function ask(text) {
  addMessage("visitor", text);
  const answer = await reply(text);
  addMessage("bot", answer.answer);
  addNote(answer);
}

// Shows the matched question and its similarity score below a reply.
function addNote(answer) {
  if (answer.match === null) return;
  const note = document.createElement("div");
  note.className = "note";
  note.textContent = `Matched "${answer.match}" with similarity ${answer.score.toFixed(2)}`;
  messages.append(note);
}

// Disables the buttons during a turn and handles errors.
async function takeTurn(text) {
  setBusy(true);
  try {
    await ask(text);
  } catch (error) {
    console.error(error);
    status.textContent = "Something went wrong. Please ask again.";
  }
  messages.scrollTop = messages.scrollHeight;
  setBusy(false);
  question.focus();
}

// Enables or disables every button on the page.
function setBusy(busy) {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = busy;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = question.value.trim();
  if (text === "" || send.disabled) return;
  question.value = "";
  takeTurn(text);
});

// Greets the visitor, loads the model, and adds the suggestion buttons.
async function start() {
  setBusy(true);
  addMessage("bot", "Hi, I'm Bernard. Ask me about school, work or projects.");
  status.textContent = "Loading the model. The first visit takes a moment…";
  try {
    const data = await prepare();
    for (const fact of data.facts) {
      const button = document.createElement("button");
      button.textContent = fact.questions[0];
      button.addEventListener("click", () => takeTurn(fact.questions[0]));
      suggestions.append(button);
    }
    status.textContent = "Answers I wrote, found by a small ML model running in your browser.";
    setBusy(false);
  } catch (error) {
    console.error(error);
    status.textContent = "The model didn't load. Check your connection and refresh the page.";
  }
}

start();
