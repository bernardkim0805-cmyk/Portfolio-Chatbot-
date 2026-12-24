// The page: shows messages and listens for questions.
import { prepare, reply } from "./brain.js";

const messages = document.querySelector("#messages");
const form = document.querySelector("#form");
const question = document.querySelector("#question");
const send = document.querySelector("#send");
const status = document.querySelector("#status");
const suggestions = document.querySelector("#suggestions");

// YOUR PART 1: put one message on the page.
// who is "visitor" or "bot". text is what the message says.
function addMessage(who, text) {
  const bubble = document.createElement("div");
  bubble.className = "message " + who;
  bubble.textContent = text;
  messages.append(bubble);
}

// YOUR PART 3: one full turn of the conversation.
async function ask(text) {
  // your four lines go here
}

// Shows which of your questions the bot matched, in small print.
function addNote(answer) {
  if (answer.match === null) return;
  const note = document.createElement("div");
  note.className = "note";
  note.textContent = `Matched "${answer.match}" with similarity ${answer.score.toFixed(2)}`;
  messages.append(note);
}

// Runs ask, and locks the buttons until the reply is ready.
async function takeTurn(text) {
  setBusy(true);
  try {
    await ask(text);
  } catch (error) {
    console.error(error);
    status.textContent = "Something went wrong. Please ask again.";
  }
  messages.scrollTop = messages.scrollHeight;    // scroll down to the newest message
  setBusy(false);
  question.focus();
}

function setBusy(busy) {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = busy;
  }
}

// When the visitor presses Send or Enter:
form.addEventListener("submit", (event) => {
  event.preventDefault();                 // stop the browser from reloading the page
  const text = question.value.trim();     // trim removes spaces at both ends
  if (text === "" || send.disabled) return;
  question.value = "";
  takeTurn(text);
});

// Start here: greet the visitor, then load the brain.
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
