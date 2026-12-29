// Chat UI: renders messages and handles user input.
import { prepare, reply } from "./brain.js?v=4";
import { createSky } from "./sky.js";

const messages = document.querySelector("#messages");
const form = document.querySelector("#form");
const question = document.querySelector("#question");
const send = document.querySelector("#send");
const status = document.querySelector("#status");
const suggestions = document.querySelector("#suggestions");
const sky = createSky(document.querySelector("#sky"));
const music = document.querySelector("#music");
const musicButton = document.querySelector("#music-button");
music.volume = 0.3;

// Appends a message bubble. `who` is "visitor" or "bot".
function addMessage(who, text) {
  const bubble = document.createElement("div");
  bubble.className = "message " + who;
  bubble.textContent = text;
  messages.append(bubble);
  messages.scrollTop = messages.scrollHeight;
  return bubble;
}

// Adds a bot message one word at a time.
async function typeMessage(text) {
  const bubble = addMessage("bot", "");
  for (const word of text.split(" ")) {
    bubble.textContent += word + " ";
    messages.scrollTop = messages.scrollHeight;
    await pause(35);
  }
}

function pause(milliseconds) {
  const skip = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return new Promise((done) => setTimeout(done, skip ? 0 : milliseconds));
}

// Runs one turn: shows the question, gets a reply, and shows the answer.
async function ask(text) {
  addMessage("visitor", text);
  const answer = await reply(text);
  sky.fly(answer.numbers, answer.item);
  await pause(1300);
  await typeMessage(answer.text);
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
  document.body.classList.add("chatting", "thinking");
  sky.calm();
  try {
    await ask(text);
  } catch (error) {
    console.error(error);
    status.textContent = "Something went wrong. Please ask again.";
  }
  document.body.classList.remove("thinking");
  messages.scrollTop = messages.scrollHeight;
  setBusy(false);
  question.focus();
}

// Enables or disables the chat's buttons.
function setBusy(busy) {
  for (const button of document.querySelectorAll("footer button")) {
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

// Loads the model, draws the map, and adds the suggestion buttons.
async function start() {
  setBusy(true);
  status.textContent = "Loading the model. The first visit takes a moment…";
  try {
    const data = await prepare();
    sky.setMap(data.known);
    for (const fact of data.facts) {
      const button = document.createElement("button");
      button.textContent = fact.questions[0];
      button.addEventListener("click", () => takeTurn(fact.questions[0]));
      suggestions.append(button);
    }
    status.textContent = "Answers I wrote, matched by ML in your browser.";
    setBusy(false);
  } catch (error) {
    console.error(error);
    status.textContent = "The model didn't load. Check your connection and refresh the page.";
  }
}

// The home screen: spells the name, then waits for Enter, a click or a tap.
async function home() {
  const font = '500 220px "Times New Roman", Times, serif';
  if (!sky.works) document.body.classList.add("plain");
  await Promise.race([document.fonts.load(font), new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
  sky.spell("Bernard Kim", font);
}

function enter() {
  if (!document.body.classList.contains("home")) return;
  document.body.classList.remove("home");
  sky.enter();
  playMusic();
  if (matchMedia("(hover: hover)").matches) question.focus();
}

// Browsers only allow sound after a key press, click or tap.
function playMusic() {
  music.play().catch((error) => console.error(error));
}

musicButton.addEventListener("click", () => (music.paused ? playMusic() : music.pause()));
music.addEventListener("play", () => (musicButton.textContent = "Pause music"));
music.addEventListener("pause", () => (musicButton.textContent = "Play music"));

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !document.body.classList.contains("home")) return;
  event.preventDefault();
  enter();
});
document.querySelector("#home").addEventListener("click", enter);

home();
start();
