"use strict";

const byId = (id) => document.getElementById(id);
const records = new Map();
const letters = ["A", "B", "C", "D"];
const districts = [
  { code: "0101", label: "營建法規", icon: "法", color: "#805842", x: 18, y: 38 },
  { code: "0102", label: "建築結構", icon: "構", color: "#375567", x: 50, y: 41 },
  { code: "0103", label: "構造施工", icon: "工", color: "#99523b", x: 82, y: 39 },
  { code: "0104", label: "環境控制", icon: "環", color: "#406638", x: 17, y: 74 },
  { code: "0105", label: "敷地計畫", icon: "地", color: "#465e86", x: 50, y: 74 },
  { code: "0106", label: "建築設計", icon: "設", color: "#745867", x: 83, y: 76 },
];
let year = 110;
let selectedCode = districts[0].code;
let paper;
let attempt;
let currentQuestion = 0;
let currentPage = 1;
let scale = 1;
let offsetX = 0;
let offsetY = 0;
let mapDrag;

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

function statusOf(saved) {
  if (saved.submitted) return "已完成";
  if (saved.deadline || saved.notes || saved.choices.some(Boolean)) return "練習中";
  return "";
}

function renderLibrary() {
  byId("years").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", Number(button.dataset.year) === year);
  });
  const annualPapers = papers.filter((item) => item.year === year);
  const statuses = new Map(annualPapers.map((item) => [item.code, statusOf(readAttempt(item))]));
  const completed = Array.from(statuses.values()).filter((status) => status === "已完成").length;
  byId("year-progress").textContent = "本年度已完成 " + completed + " / " + annualPapers.length + " 科";
  const selected = annualPapers.find((item) => item.code === selectedCode);
  const status = statuses.get(selectedCode);
  const district = districts.find((place) => place.code === selectedCode);
  byId("selected-paper").style.setProperty("--district", district.color);
  byId("selected-status").textContent = "民國 " + year + " 年" + (status ? " · " + status : "");
  byId("selected-title").textContent = selected.title;
  byId("selected-meta").textContent = paperDescription(selected) + " · " + selected.minutes / 60 + " 小時";
  byId("selected-pdf").href = selected.files.Q;
  const begin = byId("begin-paper");
  begin.textContent = status === "已完成" ? "查看結果" : status ? "繼續練習" : "開始練習";
  begin.setAttribute("aria-label", begin.textContent + "，" + selected.title);
  byId("library").querySelectorAll("[data-subject]").forEach((button) => {
    const code = button.dataset.subject;
    button.setAttribute("aria-pressed", String(code === selectedCode));
    const statusLabel = button.querySelector(".subject-status");
    if (statusLabel) statusLabel.textContent = statuses.get(code);
  });
}

function makeSubjectButtons() {
  for (const district of districts) {
    const title = papers.find((item) => item.code === district.code).title;
    for (const onMap of [true, false]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.subject = district.code;
      button.className = onMap ? "map-pin" : "subject-row";
      button.style.setProperty("--district", district.color);
      const badge = document.createElement("span");
      badge.className = "pin-mark";
      badge.textContent = district.icon;
      badge.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = onMap ? district.label : title;
      button.append(badge, label);
      if (onMap) {
        button.style.left = district.x + "%";
        button.style.top = district.y + "%";
        button.setAttribute("aria-label", title);
      } else {
        const status = document.createElement("span");
        status.className = "subject-status";
        button.append(status);
      }
      button.addEventListener("click", () => {
        selectedCode = district.code;
        renderLibrary();
        if (onMap && window.matchMedia("(max-width: 720px)").matches) {
          byId("directory-title").scrollIntoView({ block: "start" });
          byId("begin-paper").focus({ preventScroll: true });
        }
      });
      byId(onMap ? "pins" : "subject-list").append(button);
    }
  }
}

function updateMap() {
  const map = byId("map");
  const limitX = map.clientWidth * (scale - 1) / 2;
  const limitY = map.clientHeight * (scale - 1) / 2;
  offsetX = Math.max(-limitX, Math.min(limitX, offsetX));
  offsetY = Math.max(-limitY, Math.min(limitY, offsetY));
  const scene = byId("map-scene");
  scene.style.transform = "translate(" + offsetX + "px, " + offsetY + "px) scale(" + scale + ")";
  scene.style.setProperty("--pin-scale", 1 / scale);
  map.classList.toggle("is-zoomed", scale > 1);
  byId("zoom-out").disabled = scale <= 1;
  byId("zoom-in").disabled = scale >= 2.25;
}

function resizeMap(nextScale) {
  const next = Math.min(2.25, Math.max(1, nextScale));
  offsetX *= next / scale;
  offsetY *= next / scale;
  scale = next;
  updateMap();
}

function openPaper(item) {
  paper = item;
  attempt = readAttempt(item);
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
byId("begin-paper").addEventListener("click", () => {
  openPaper(papers.find((item) => item.year === year && item.code === selectedCode));
});
byId("zoom-out").addEventListener("click", () => resizeMap(scale - .25));
byId("zoom-in").addEventListener("click", () => resizeMap(scale + .25));
byId("reset-map").addEventListener("click", () => resizeMap(1));
window.addEventListener("resize", () => { if (!byId("library").hidden) updateMap(); });

const map = byId("map");
map.addEventListener("pointerdown", (event) => {
  if (scale <= 1 || event.button !== 0 || event.target.closest("button") || mapDrag) return;
  mapDrag = { id: event.pointerId, x: event.clientX - offsetX, y: event.clientY - offsetY };
  map.setPointerCapture(event.pointerId);
  map.classList.add("is-dragging");
});
map.addEventListener("pointermove", (event) => {
  if (mapDrag?.id !== event.pointerId) return;
  offsetX = event.clientX - mapDrag.x;
  offsetY = event.clientY - mapDrag.y;
  updateMap();
});
map.addEventListener("lostpointercapture", (event) => {
  if (mapDrag?.id !== event.pointerId) return;
  mapDrag = undefined;
  map.classList.remove("is-dragging");
});
byId("pins").addEventListener("focusin", (event) => {
  const pinBounds = event.target.getBoundingClientRect();
  const mapBounds = map.getBoundingClientRect();
  if (pinBounds.left < mapBounds.left || pinBounds.right > mapBounds.right ||
      pinBounds.top < mapBounds.top || pinBounds.bottom > mapBounds.bottom) resizeMap(1);
});
byId("back").addEventListener("click", () => {
  paper = undefined;
  byId("workspace").hidden = true;
  byId("library").hidden = false;
  renderLibrary();
  updateMap();
  byId("begin-paper").focus();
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
  openPaper(paper);
});

makeSubjectButtons();
renderLibrary();
updateMap();
window.setInterval(tick, 500);
