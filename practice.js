"use strict";

const byId = (id) => document.getElementById(id);
const records = new Map();
const letters = ["A", "B", "C", "D"];
let year = 110;
let paper;
let attempt;
let currentQuestion = 0;
let currentPage = 1;
let lastBegin;

function storageKey(item) {
  return "moex-architect-practice-v1-" + item.year + "-" + item.code;
}

function readAttempt(item) {
  const key = storageKey(item);
  if (records.has(key)) return records.get(key);
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (stored && stored.choices.length === item.answers.length) {
      records.set(key, stored);
      return stored;
    }
  } catch {
    // The page remains usable when browser storage is unavailable.
  }
  return newAttempt(item);
}

function newAttempt(item) {
  return { choices: item.answers.map(() => ""), notes: "", deadline: null, submitted: false, expired: false };
}

function saveAttempt() {
  const key = storageKey(paper);
  records.set(key, attempt);
  try {
    localStorage.setItem(key, JSON.stringify(attempt));
    byId("storage-error").hidden = true;
  } catch {
    byId("storage-error").hidden = false;
  }
}

function link(label, file) {
  const result = document.createElement("a");
  result.textContent = label;
  result.href = file;
  result.target = "_blank";
  result.rel = "noopener";
  return result;
}

function paperDescription(item) {
  if (item.answers.length === 0) return "繪圖題";
  if (item.weight === 1.5) return "選擇 " + item.answers.length + " 題＋申論";
  return "選擇 " + item.answers.length + " 題";
}

function renderLibrary() {
  byId("years").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", Number(button.dataset.year) === year);
  });
  byId("cards").replaceChildren(...papers.filter((item) => item.year === year).map((item) => {
    const saved = readAttempt(item);
    const inProgress = saved.deadline || saved.notes || saved.choices.some(Boolean);
    const card = document.createElement("article");
    card.className = "card";
    const title = document.createElement("h3");
    title.textContent = item.title;
    const meta = document.createElement("p");
    meta.textContent = paperDescription(item) + " · " + item.minutes / 60 + " 小時";
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const begin = document.createElement("button");
    begin.className = "primary";
    begin.type = "button";
    begin.dataset.code = item.code;
    begin.textContent = saved.submitted ? "查看結果" : inProgress ? "繼續練習" : "開始練習";
    begin.setAttribute("aria-label", begin.textContent + "，" + item.title);
    begin.addEventListener("click", () => openPaper(item, begin.dataset.code));
    actions.append(begin, link("原卷 PDF", item.files.Q));
    card.append(title, meta, actions);
    return card;
  }));
}

function openPaper(item, beginCode) {
  paper = item;
  attempt = readAttempt(item);
  lastBegin = beginCode;
  currentQuestion = Math.max(0, attempt.choices.findIndex((choice) => !choice));
  currentPage = attempt.choices.some(Boolean) ? item.questionPages[currentQuestion] : 1;
  byId("library").hidden = true;
  byId("workspace").hidden = false;
  byId("storage-error").hidden = true;
  byId("paper-title").textContent = item.title;
  byId("paper-year").textContent = "民國 " + item.year + " 年";
  byId("paper-meta").textContent = paperDescription(item) + " · 官方考試時間 " + item.minutes / 60 + " 小時";
  byId("question-pdf").href = item.files.Q;
  byId("mc").hidden = !item.answers.length;
  byId("written").hidden = item.weight === 1.25;
  byId("written-help").textContent = item.answers.length
    ? "申論請依原卷練習，選擇題分數會在交卷後顯示。"
    : "請依原卷要求在紙上繪圖，可用筆記欄記下設計構想。";
  byId("notes").value = attempt.notes;
  const answerLinks = [];
  if (item.files.S) answerLinks.push(link("標準答案 PDF", item.files.S));
  if (item.files.M) answerLinks.push(link("更正答案 PDF", item.files.M));
  byId("answer-links").replaceChildren(...answerLinks);
  makeQuestionButtons();
  updatePage(currentPage);
  renderAttempt();
  tick();
  window.scrollTo(0, 0);
  byId("paper-title").focus();
}

function updatePage(page) {
  currentPage = Math.max(1, Math.min(page, paper.pages.length));
  const sheet = byId("sheet");
  const src = paper.pages[currentPage - 1];
  if (sheet.getAttribute("src") !== src) {
    sheet.src = src;
    byId("sheet-scroll").scrollTop = 0;
  }
  sheet.alt = paper.title + "原卷第 " + currentPage + " 頁，文字版請開啟原卷 PDF";
  byId("page-number").textContent = "第 " + currentPage + " / " + paper.pages.length + " 頁";
  byId("previous-page").disabled = currentPage === 1;
  byId("next-page").disabled = currentPage === paper.pages.length;
}

function makeQuestionButtons() {
  byId("question-nav").replaceChildren(...paper.answers.map((_, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = index + 1;
    button.addEventListener("click", () => selectQuestion(index));
    return button;
  }));
}

function selectQuestion(index) {
  if (index < 0 || index >= paper.answers.length) return;
  currentQuestion = index;
  updatePage(paper.questionPages[index]);
  renderAttempt();
}

function isCorrect(key, choice) {
  return key === "*" || key.includes(choice);
}

function renderAttempt() {
  const answered = attempt.choices.filter(Boolean).length;
  byId("progress").textContent = paper.answers.length
    ? "已作答 " + answered + " / " + paper.answers.length + " 題"
    : "繪圖練習";
  for (const [index, button] of Array.from(byId("question-nav").children).entries()) {
    const choice = attempt.choices[index];
    const status = attempt.submitted
      ? isCorrect(paper.answers[index], choice) ? "correct" : "incorrect"
      : choice ? "answered" : "";
    const statusLabel = { correct: "得分", incorrect: "未得分", answered: "已作答", "": "未作答" };
    button.dataset.state = status;
    button.setAttribute("aria-current", String(index === currentQuestion));
    button.setAttribute("aria-label", "第 " + (index + 1) + " 題，" + statusLabel[status]);
  }
  if (paper.answers.length) renderQuestion();
  byId("submit").hidden = attempt.submitted;
  byId("submit").textContent = paper.answers.length ? "交卷並查看分數" : "完成練習";
  byId("notes").readOnly = attempt.submitted;
  byId("answer-links").hidden = !attempt.submitted || !paper.answers.length;
  byId("result").hidden = !attempt.submitted;
  if (attempt.submitted) {
    let summary = attempt.expired ? "計時結束。 " : "";
    if (paper.answers.length) {
      const correct = attempt.choices.filter((choice, index) => isCorrect(paper.answers[index], choice)).length;
      summary += "選擇題 " + (correct * paper.weight) + " / " + (paper.answers.length * paper.weight) + " 分（" + correct + " 題得分）。";
      if (paper.weight === 1.5) summary += " 申論題請自行檢核。";
    } else {
      summary += "練習已完成。請比對原卷要求，檢查圖面及作答內容。";
    }
    byId("result").textContent = summary;
  }
}

function renderQuestion() {
  const choice = attempt.choices[currentQuestion];
  const answer = paper.answers[currentQuestion];
  byId("question-label").textContent = "第 " + (currentQuestion + 1) + " 題";
  byId("previous-question").disabled = currentQuestion === 0;
  byId("next-question").disabled = currentQuestion === paper.answers.length - 1;
  const inputs = byId("options").querySelectorAll("input");
  inputs.forEach((input) => {
    input.checked = choice.includes(input.value);
    input.disabled = attempt.submitted;
  });
  byId("feedback").textContent = attempt.submitted
    ? "作答 " + (choice || "空白") + " · " + (answer === "*" ? "官方更正一律給分" : "給分答案 " + answer.join("／"))
    : "請依原卷選答，再點一次可取消。";
}

function finish(expired) {
  attempt.submitted = true;
  attempt.expired = expired;
  saveAttempt();
  renderAttempt();
  tick();
}

function formatTime(seconds) {
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0")).join(":");
}

function tick() {
  if (!paper) return;
  const active = !attempt.submitted && attempt.deadline;
  const timeLeft = active ? Math.max(0, Math.ceil((attempt.deadline - Date.now()) / 1000)) : paper.minutes * 60;
  if (active && timeLeft === 0) {
    finish(true);
    return;
  }
  byId("time-label").textContent = attempt.submitted ? "狀態" : active ? "剩餘時間" : "考試時間";
  byId("time").textContent = attempt.submitted ? (attempt.expired ? "時間到" : "已完成") : formatTime(timeLeft);
  byId("start-time").hidden = Boolean(attempt.submitted || active);
}

for (const value of letters) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = value;
  const letter = document.createElement("span");
  letter.textContent = value;
  label.append(input, letter);
  byId("options").append(label);
}

byId("options").addEventListener("change", () => {
  attempt.choices[currentQuestion] = Array.from(byId("options").querySelectorAll("input:checked"), (input) => input.value).join("");
  saveAttempt();
  renderAttempt();
});
byId("years").addEventListener("click", ({ target }) => {
  if (!target.dataset.year) return;
  year = Number(target.dataset.year);
  renderLibrary();
});
byId("back").addEventListener("click", () => {
  paper = undefined;
  byId("workspace").hidden = true;
  byId("library").hidden = false;
  renderLibrary();
  window.scrollTo(0, 0);
  byId("cards").querySelector('[data-code="' + lastBegin + '"]').focus();
});
byId("previous-page").addEventListener("click", () => updatePage(currentPage - 1));
byId("next-page").addEventListener("click", () => updatePage(currentPage + 1));
byId("previous-question").addEventListener("click", () => selectQuestion(currentQuestion - 1));
byId("next-question").addEventListener("click", () => selectQuestion(currentQuestion + 1));
byId("locate").addEventListener("click", () => {
  updatePage(paper.questionPages[currentQuestion]);
  byId("sheet-scroll").scrollTop = 0;
  byId("question-pdf").focus();
});
byId("notes").addEventListener("input", (event) => {
  attempt.notes = event.target.value;
  saveAttempt();
});
byId("start-time").addEventListener("click", () => {
  attempt.deadline = Date.now() + paper.minutes * 60 * 1000;
  saveAttempt();
  tick();
});
byId("submit").addEventListener("click", () => {
  const remaining = attempt.choices.filter((choice) => !choice).length;
  if (remaining && !window.confirm("還有 " + remaining + " 題未作答。確定交卷？")) return;
  finish(false);
});
byId("reset").addEventListener("click", () => {
  if (!window.confirm("清除這一科的作答、筆記與計時紀錄，重新練習？")) return;
  attempt = newAttempt(paper);
  saveAttempt();
  openPaper(paper, lastBegin);
});

renderLibrary();
window.setInterval(tick, 500);
