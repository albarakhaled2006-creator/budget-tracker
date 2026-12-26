const STORAGE_KEY = "mizaniyati.records";

const CATEGORIES = {
  income: ["راتب", "عمل إضافي", "أخرى"],
  expense: ["فواتير", "طعام", "مواصلات", "مشتريات", "أخرى"]
};
const ALL_CATEGORIES = ["راتب", "عمل إضافي", "فواتير", "طعام", "مواصلات", "مشتريات", "أخرى"];

const numberFormat = new Intl.NumberFormat("ar-SA-u-nu-latn", { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric" });
const monthName = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long" });
const monthYear = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });

const $ = (id) => document.getElementById(id);
const form = $("recordForm");

let records = loadRecords();
let editingId = null;
let pendingDeleteId = null;

function money(value) {
  return `${numberFormat.format(value)} ر.س`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function toIso(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromIso(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function sampleRecords() {
  const today = new Date();
  const thisMonth = (day) => toIso(new Date(today.getFullYear(), today.getMonth(), Math.min(day, today.getDate())));
  return [
    { id: "s1", kind: "income", amount: 7500, category: "راتب", date: thisMonth(1), note: "راتب الشهر" },
    { id: "s2", kind: "expense", amount: 420, category: "فواتير", date: thisMonth(3), note: "كهرباء وإنترنت" },
    { id: "s3", kind: "expense", amount: 685.5, category: "طعام", date: thisMonth(8), note: "مقاضي البيت" },
    { id: "s4", kind: "expense", amount: 230, category: "مواصلات", date: thisMonth(12), note: "وقود" },
    { id: "s5", kind: "income", amount: 600, category: "عمل إضافي", date: thisMonth(15), note: "تصميم إعلان" }
  ];
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const list = JSON.parse(saved);
      return Array.isArray(list) ? list : [];
    }
  } catch (error) {
    return [];
  }
  const seed = sampleRecords();
  storeRecords(seed);
  return seed;
}

function storeRecords(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (error) {
    $("formStatus").textContent = "تعذر حفظ البيانات في هذا المتصفح.";
  }
}

function addOption(select, value, label) {
  select.append(new Option(label, value));
}

function selectedKind() {
  return form.elements.kind.value;
}

function fillCategories(current) {
  const select = $("category");
  select.textContent = "";
  addOption(select, "", "اختر التصنيف");
  CATEGORIES[selectedKind()].forEach((name) => addOption(select, name, name));
  select.value = CATEGORIES[selectedKind()].includes(current) ? current : "";
}

function fillDateLists() {
  for (let day = 1; day <= 31; day++) addOption($("day"), day, day);
  for (let month = 0; month < 12; month++) addOption($("month"), month + 1, monthName.format(new Date(2024, month, 1)));
  const year = new Date().getFullYear();
  for (let y = year + 1; y >= year - 5; y--) addOption($("year"), y, y);
}

function setFormDate(date) {
  const year = String(date.getFullYear());
  if (![...$("year").options].some((option) => option.value === year)) addOption($("year"), year, year);
  $("day").value = date.getDate();
  $("month").value = date.getMonth() + 1;
  $("year").value = year;
}

function readDate() {
  const day = Number($("day").value);
  const date = new Date(Number($("year").value), Number($("month").value) - 1, day);
  return date.getDate() === day ? toIso(date) : null;
}

function parseAmount(text) {
  const normalized = text
    .trim()
    .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
    .replace("٫", ".")
    .replace(/[,٬]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(normalized) ? Number(normalized) : NaN;
}

function showError(field, message) {
  $(`${field}Error`).textContent = message;
  const input = field === "date" ? $("day") : $(field);
  input.setAttribute("aria-invalid", message ? "true" : "false");
}

function readForm() {
  const amount = parseAmount($("amount").value);
  const category = $("category").value;
  const date = readDate();

  let amountMessage = "";
  if (!$("amount").value.trim()) amountMessage = "اكتب المبلغ.";
  else if (!(amount > 0)) amountMessage = "المبلغ رقم أكبر من صفر، بخانتين عشريتين على الأكثر.";
  else if (amount > 10000000) amountMessage = "المبلغ كبير جداً، تأكد منه.";

  showError("amount", amountMessage);
  showError("category", category ? "" : "اختر التصنيف.");
  showError("date", date ? "" : "هذا التاريخ غير موجود في التقويم.");

  if (amountMessage || !category || !date) return null;
  return { kind: selectedKind(), amount, category, date, note: $("note").value.trim() };
}

function resetForm() {
  editingId = null;
  form.reset();
  fillCategories();
  setFormDate(new Date());
  ["amount", "category", "date"].forEach((field) => showError(field, ""));
  $("formTitle").textContent = "إضافة عملية";
  $("saveButton").textContent = "إضافة";
  $("cancelEdit").hidden = true;
}

function startEdit(record) {
  resetForm();
  editingId = record.id;
  form.elements.kind.value = record.kind;
  fillCategories(record.category);
  $("amount").value = record.amount;
  $("note").value = record.note;
  setFormDate(fromIso(record.date));
  $("formTitle").textContent = "تعديل العملية";
  $("saveButton").textContent = "حفظ التعديل";
  $("cancelEdit").hidden = false;
  $("formStatus").textContent = "";
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  $("amount").focus({ preventScroll: true });
}

function fillMonthFilter() {
  const select = $("filterMonth");
  const current = select.value || "all";
  const months = [...new Set(records.map((record) => record.date.slice(0, 7)))].sort().reverse();
  select.textContent = "";
  addOption(select, "all", "كل الأشهر");
  months.forEach((key) => addOption(select, key, monthYear.format(fromIso(`${key}-01`))));
  select.value = months.includes(current) ? current : "all";
}

// المبالغ تجمع بالهللات حتى لا تظهر كسور خاطئة
function sum(list) {
  return list.reduce((total, record) => total + Math.round(record.amount * 100), 0) / 100;
}

function renderTotals(monthRecords) {
  const income = sum(monthRecords.filter((record) => record.kind === "income"));
  const expense = sum(monthRecords.filter((record) => record.kind === "expense"));
  const balance = Math.round((income - expense) * 100) / 100;
  $("totalIncome").textContent = money(income);
  $("totalExpense").textContent = money(expense);
  $("balance").textContent = money(balance);
  $("balance").classList.toggle("is-negative", balance < 0);

  const month = $("filterMonth");
  $("periodNote").textContent = month.value === "all"
    ? "الملخص يشمل كل الأشهر."
    : `الملخص يخص شهر ${month.selectedOptions[0].text}.`;
}

function renderShares(monthRecords) {
  const expenses = monthRecords.filter((record) => record.kind === "expense");
  const total = sum(expenses);
  const list = $("shares");
  list.textContent = "";

  if (!total) {
    list.innerHTML = '<li class="empty">لا توجد مصاريف لعرض توزيعها.</li>';
    return;
  }

  ALL_CATEGORIES
    .map((name) => ({ name, value: sum(expenses.filter((record) => record.category === name)) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .forEach(({ name, value }) => {
      const percent = Math.round((value / total) * 100);
      const item = document.createElement("li");
      item.className = "share";
      item.innerHTML = '<div class="share-head"><span></span><span></span></div><div class="share-track"><div class="share-fill"></div></div>';
      const [label, figure] = item.querySelectorAll("span");
      label.textContent = name;
      figure.textContent = `${money(value)} (${percent}%)`;
      item.querySelector(".share-fill").style.width = `${percent}%`;
      list.append(item);
    });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function actionButton(label, action, id, style = "") {
  const button = element("button", `btn ${style}`.trim(), label);
  button.type = "button";
  button.dataset.action = action;
  button.dataset.id = id;
  return button;
}

function renderRecords(monthRecords) {
  const kind = $("filterKind").value;
  const category = $("filterCategory").value;
  const visible = monthRecords
    .filter((record) => kind === "all" || record.kind === kind)
    .filter((record) => category === "all" || record.category === category)
    .sort((a, b) => b.date.localeCompare(a.date));

  const list = $("records");
  list.textContent = "";

  if (!visible.length) {
    list.append(element("li", "empty", records.length ? "لا توجد عمليات تطابق التصفية." : "لا توجد عمليات بعد. أضف أول عملية من النموذج."));
    return;
  }

  visible.forEach((record) => {
    const item = element("li", "record");
    const info = element("div", "");
    const kindName = record.kind === "income" ? "دخل" : "مصروف";
    const meta = [kindName, dateFormat.format(fromIso(record.date)), record.note].filter(Boolean).join(" - ");
    info.append(element("div", "record-title", record.category), element("div", "record-meta", meta));

    const amount = element("div", `record-amount ${record.kind === "income" ? "is-income" : "is-expense"}`, money(record.amount));

    const tools = element("div", "record-tools");
    if (pendingDeleteId === record.id) {
      tools.append(
        actionButton("تأكيد الحذف", "confirm-delete", record.id, "btn--danger"),
        actionButton("تراجع", "keep", record.id)
      );
    } else {
      tools.append(
        actionButton("تعديل", "edit", record.id),
        actionButton("حذف", "delete", record.id, "btn--danger-outline")
      );
    }

    item.append(info, amount, tools);
    list.append(item);
  });
}

function render() {
  fillMonthFilter();
  const month = $("filterMonth").value;
  const monthRecords = records.filter((record) => month === "all" || record.date.startsWith(month));
  renderTotals(monthRecords);
  renderShares(monthRecords);
  renderRecords(monthRecords);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  $("formStatus").textContent = "";
  const data = readForm();
  if (!data) return;

  let message = "تمت إضافة العملية.";
  if (editingId) {
    records = records.map((record) => (record.id === editingId ? { ...record, ...data } : record));
    message = "تم حفظ التعديل.";
  } else {
    records.push({ id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, ...data });
  }

  storeRecords(records);
  resetForm();
  $("formStatus").textContent = message;
  render();
});

form.addEventListener("change", (event) => {
  if (event.target.name === "kind") fillCategories($("category").value);
});

$("cancelEdit").addEventListener("click", resetForm);

$("records").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;

  if (action === "edit") {
    startEdit(records.find((record) => record.id === id));
    return;
  }
  if (action === "delete") pendingDeleteId = id;
  if (action === "keep") pendingDeleteId = null;
  if (action === "confirm-delete") {
    records = records.filter((record) => record.id !== id);
    pendingDeleteId = null;
    if (editingId === id) resetForm();
    storeRecords(records);
  }
  render();
});

["filterKind", "filterCategory", "filterMonth"].forEach((id) => $(id).addEventListener("change", render));

$("wipeButton").addEventListener("click", () => {
  $("wipeConfirm").hidden = false;
});

$("wipeNo").addEventListener("click", () => {
  $("wipeConfirm").hidden = true;
});

$("wipeYes").addEventListener("click", () => {
  records = [];
  pendingDeleteId = null;
  storeRecords(records);
  resetForm();
  $("wipeConfirm").hidden = true;
  $("formStatus").textContent = "تم مسح كل البيانات.";
  render();
});

addOption($("filterCategory"), "all", "الكل");
ALL_CATEGORIES.forEach((name) => addOption($("filterCategory"), name, name));
fillDateLists();
resetForm();
render();
