import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.6.82/build/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.6.82/build/pdf.worker.min.mjs";

const fileInput = document.getElementById("fileInput");
const parseBtn = document.getElementById("parseBtn");
const statusText = document.getElementById("statusText");
const progressBar = document.getElementById("progressBar");
const rawText = document.getElementById("rawText");
const controls = document.getElementById("controls");
const cardArea = document.getElementById("cardArea");
const questionText = document.getElementById("questionText");
const answerText = document.getElementById("answerText");
const counter = document.getElementById("counter");
const flashCard = document.getElementById("flashCard");

const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const resetBtn = document.getElementById("resetBtn");

let cards = [];
let current = 0;

function setStatus(text, percent = 0) {
  statusText.textContent = text;
  progressBar.style.width = `${Math.max(0, Math.min(percent, 100))}%`;
}

function normalizeText(text) {
  return text.replace(/\s+/g, " ").replace(/[\r\n]{2,}/g, "\n").trim();
}

function createFlashCards(text) {
  const lines = text
    .split(/\n|。|！|\?|？|；|;/)
    .map((item) => item.trim())
    .filter((item) => item.length > 6);

  const result = [];
  for (let i = 0; i < lines.length; i += 2) {
    const question = lines[i];
    const answer = lines[i + 1] || lines[i];
    result.push({
      q: `请解释：${question}`,
      a: answer,
    });
  }

  return result.length ? result : [{ q: "未生成有效卡片", a: "请尝试更清晰的文件或更多文字内容。" }];
}

async function extractFromImage(file) {
  const worker = await Tesseract.createWorker("chi_sim+eng");
  const { data } = await worker.recognize(file);
  await worker.terminate();
  return data.text || "";
}

async function extractFromPdf(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    setStatus(`正在读取 PDF：第 ${pageNum} / ${pdf.numPages} 页`, (pageNum / pdf.numPages) * 80);
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const text = content.items.map((item) => item.str).join(" ");
    pages.push(text);
  }

  return pages.join("\n");
}

async function extractFromDocx(file) {
  const buffer = await file.arrayBuffer();
  const { value } = await mammoth.extractRawText({ arrayBuffer: buffer });
  return value;
}

async function extractText(file) {
  const type = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (type.startsWith("image/")) {
    setStatus("正在执行 OCR 图片识别", 25);
    return extractFromImage(file);
  }

  if (type === "application/pdf" || ext === "pdf") {
    setStatus("正在解析 PDF", 20);
    return extractFromPdf(file);
  }

  if (
    type.includes("word") ||
    type.includes("officedocument.wordprocessingml.document") ||
    ext === "docx"
  ) {
    setStatus("正在解析 Word", 35);
    return extractFromDocx(file);
  }

  if (type.startsWith("text/") || ext === "txt") {
    setStatus("正在读取文本文件", 40);
    return file.text();
  }

  throw new Error("暂不支持该文件类型，请上传图片 / PDF / DOCX / TXT。");
}

function renderCard(index) {
  const safeIndex = Math.max(0, Math.min(index, cards.length - 1));
  current = safeIndex;
  const card = cards[current];
  questionText.textContent = card.q;
  answerText.textContent = card.a;
  counter.textContent = `当前进度：${current + 1} / ${cards.length}`;
  flashCard.classList.remove("flipped");
}

function showCards(newCards) {
  cards = newCards;
  current = 0;
  controls.hidden = false;
  cardArea.hidden = false;
  renderCard(0);
}

parseBtn.addEventListener("click", async () => {
  const file = fileInput.files?.[0];
  if (!file) {
    setStatus("请先选择文件", 0);
    return;
  }

  parseBtn.disabled = true;

  try {
    setStatus("开始处理文件", 10);
    const parsed = await extractText(file);
    const cleaned = normalizeText(parsed);
    rawText.textContent = cleaned || "未识别到文本";

    setStatus("正在整理为记忆卡片", 90);
    const generated = createFlashCards(cleaned);
    showCards(generated);
    setStatus(`完成：共生成 ${generated.length} 张卡片`, 100);
  } catch (error) {
    setStatus(error.message || "处理失败，请更换文件重试", 0);
  } finally {
    parseBtn.disabled = false;
  }
});

flashCard.addEventListener("click", () => {
  flashCard.classList.toggle("flipped");
});

flashCard.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    flashCard.classList.toggle("flipped");
  }
});

prevBtn.addEventListener("click", () => renderCard(current - 1));
nextBtn.addEventListener("click", () => renderCard(current + 1));
resetBtn.addEventListener("click", () => {
  if (cards.length) {
    renderCard(0);
  }
});
