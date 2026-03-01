import type { Recipe, SelectorConfig, PaginationConfig } from "../shared/types";
import { getRecipes, saveRecipe, deleteRecipe } from "../shared/storage";

// ─── State ────────────────────────────────────────────────────────────────

let recipes: Recipe[] = [];
let activeId: string | null = null;

// ─── Elements ─────────────────────────────────────────────────────────────

const recipeList = document.getElementById("recipe-list")!;
const btnNewRecipe = document.getElementById("btn-new-recipe") as HTMLButtonElement;
const recipeForm = document.getElementById("recipe-form") as HTMLFormElement;
const editorPlaceholder = document.querySelector<HTMLElement>(".editor-placeholder")!;
const editorTitle = document.getElementById("editor-title")!;

const fieldName = document.getElementById("field-name") as HTMLInputElement;
const fieldUrlPattern = document.getElementById("field-url-pattern") as HTMLInputElement;
const fieldPrompt = document.getElementById("field-prompt") as HTMLTextAreaElement;
const fieldDelay = document.getElementById("field-delay") as HTMLInputElement;

const selectorsList = document.getElementById("selectors-list")!;
const btnAddSelector = document.getElementById("btn-add-selector") as HTMLButtonElement;

const paginationRadios = document.querySelectorAll<HTMLInputElement>('input[name="pagination-type"]');
const paginationUrlParam = document.getElementById("pagination-url-param")!;
const paginationNextButton = document.getElementById("pagination-next-button")!;
const fieldParamName = document.getElementById("field-param-name") as HTMLInputElement;
const fieldNextSelector = document.getElementById("field-next-selector") as HTMLInputElement;
const btnPickNext = document.getElementById("btn-pick-next") as HTMLButtonElement;

const btnSaveRecipe = document.getElementById("btn-save-recipe") as HTMLButtonElement;
const btnDeleteRecipe = document.getElementById("btn-delete-recipe") as HTMLButtonElement;
const recipeMsg = document.getElementById("recipe-msg")!;

// ─── Init ─────────────────────────────────────────────────────────────────

async function init() {
  recipes = await getRecipes();
  renderSidebar();

  // Check if opened from content script picker (via URL param)
  const params = new URLSearchParams(window.location.search);
  const pickFor = params.get("pickFor");
  if (pickFor) {
    const r = recipes.find((x) => x.id === pickFor);
    if (r) openEditor(r.id);
  }
}

// ─── Sidebar ──────────────────────────────────────────────────────────────

function renderSidebar() {
  recipeList.innerHTML = recipes
    .map(
      (r) => `
    <li class="recipe-item ${r.id === activeId ? "active" : ""}" data-id="${r.id}">
      <span class="recipe-name">${r.name}</span>
      <span class="recipe-pattern">${r.urlPattern}</span>
    </li>`
    )
    .join("");

  recipeList.querySelectorAll<HTMLElement>(".recipe-item").forEach((li) => {
    li.addEventListener("click", () => openEditor(li.dataset.id!));
  });
}

btnNewRecipe.addEventListener("click", () => {
  const id = crypto.randomUUID();
  const r: Recipe = {
    id,
    name: "New Recipe",
    urlPattern: "",
    selectors: [],
    pagination: { type: "url-param", param: "page" },
    extractionPrompt: "",
    delayMs: 1500,
  };
  recipes.push(r);
  renderSidebar();
  openEditor(id);
});

// ─── Editor ───────────────────────────────────────────────────────────────

function openEditor(id: string) {
  activeId = id;
  const r = recipes.find((x) => x.id === id);
  if (!r) return;

  editorPlaceholder.classList.add("hidden");
  recipeForm.classList.remove("hidden");
  editorTitle.textContent = `Edit: ${r.name}`;

  fieldName.value = r.name;
  fieldUrlPattern.value = r.urlPattern;
  fieldPrompt.value = r.extractionPrompt;
  fieldDelay.value = String(r.delayMs);

  renderSelectors(r.selectors);

  // Pagination
  const pType = r.pagination.type;
  paginationRadios.forEach((radio) => {
    radio.checked = radio.value === pType;
  });
  togglePaginationUI(pType);

  if (r.pagination.type === "url-param") {
    fieldParamName.value = r.pagination.param;
  } else {
    fieldNextSelector.value = r.pagination.selector;
  }

  renderSidebar();
  recipeMsg.classList.add("hidden");
}

paginationRadios.forEach((radio) => {
  radio.addEventListener("change", () => togglePaginationUI(radio.value));
});

function togglePaginationUI(type: string) {
  if (type === "url-param") {
    paginationUrlParam.classList.remove("hidden");
    paginationNextButton.classList.add("hidden");
  } else {
    paginationUrlParam.classList.add("hidden");
    paginationNextButton.classList.remove("hidden");
  }
}

// ─── Selectors Editor ─────────────────────────────────────────────────────

let editingSelectors: SelectorConfig[] = [];

function renderSelectors(selectors: SelectorConfig[]) {
  editingSelectors = selectors.map((s) => ({ ...s }));
  rebuildSelectorRows();
}

function rebuildSelectorRows() {
  selectorsList.innerHTML = editingSelectors
    .map(
      (s, i) => {
        const color = s.highlight?.color ?? "";
        return `
    <div class="selector-row" data-idx="${i}">
      <input type="text" class="sel-name" placeholder="name" value="${s.name}" data-idx="${i}" />
      <div class="picker-row">
        <input type="text" class="sel-selector" placeholder="CSS selector" value="${s.selector}" data-idx="${i}" />
        <button type="button" class="btn btn-secondary btn-sm pick-element" data-idx="${i}" title="Pick element">🎯</button>
      </div>
      <label class="sel-multiple">
        <input type="checkbox" class="sel-multiple-cb" data-idx="${i}" ${s.multiple ? "checked" : ""} />
        Multi
      </label>
      <div class="sel-color-wrap" title="Override highlight color">
        <input type="color" class="sel-color" data-idx="${i}" value="${color || "#3b82f6"}" />
        <button type="button" class="sel-color-clear ${color ? "" : "hidden"}" data-idx="${i}" title="Reset to global color">×</button>
      </div>
      <button type="button" class="btn btn-danger btn-xs remove-sel" data-idx="${i}">×</button>
    </div>`;
      }
    )
    .join("");

  selectorsList.querySelectorAll<HTMLInputElement>(".sel-name").forEach((inp) => {
    inp.addEventListener("input", () => {
      editingSelectors[parseInt(inp.dataset.idx!, 10)].name = inp.value;
    });
  });

  selectorsList.querySelectorAll<HTMLInputElement>(".sel-selector").forEach((inp) => {
    inp.addEventListener("input", () => {
      editingSelectors[parseInt(inp.dataset.idx!, 10)].selector = inp.value;
    });
  });

  selectorsList.querySelectorAll<HTMLInputElement>(".sel-multiple-cb").forEach((cb) => {
    cb.addEventListener("change", () => {
      editingSelectors[parseInt(cb.dataset.idx!, 10)].multiple = cb.checked;
    });
  });

  // Per-selector color override
  selectorsList.querySelectorAll<HTMLInputElement>(".sel-color").forEach((inp) => {
    inp.addEventListener("input", () => {
      const idx = parseInt(inp.dataset.idx!, 10);
      if (!editingSelectors[idx].highlight) editingSelectors[idx].highlight = {};
      editingSelectors[idx].highlight!.color = inp.value;
      // Show clear button
      const clearBtn = selectorsList.querySelector<HTMLButtonElement>(`.sel-color-clear[data-idx="${idx}"]`);
      clearBtn?.classList.remove("hidden");
    });
  });

  selectorsList.querySelectorAll<HTMLButtonElement>(".sel-color-clear").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx!, 10);
      if (editingSelectors[idx].highlight) delete editingSelectors[idx].highlight!.color;
      btn.classList.add("hidden");
      rebuildSelectorRows();
    });
  });

  selectorsList.querySelectorAll<HTMLButtonElement>(".remove-sel").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx!, 10);
      editingSelectors.splice(idx, 1);
      rebuildSelectorRows();
    });
  });

  selectorsList.querySelectorAll<HTMLButtonElement>(".pick-element").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.dataset.idx!, 10);
      const selector = await launchPicker();
      if (selector) {
        editingSelectors[idx].selector = selector;
        rebuildSelectorRows();
      }
    });
  });
}

btnAddSelector.addEventListener("click", () => {
  editingSelectors.push({ name: "", selector: "", multiple: true });
  rebuildSelectorRows();
  const inputs = selectorsList.querySelectorAll<HTMLInputElement>(".sel-name");
  inputs[inputs.length - 1]?.focus();
});

// ─── Element Picker ───────────────────────────────────────────────────────

async function launchPicker(): Promise<string | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: false, lastFocusedWindow: true });
  if (!tab?.id) {
    alert("No active tab found. Please open the target website first.");
    return null;
  }

  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id!, { type: "START_ELEMENT_PICKER" }, (response) => {
      if (response?.type === "ELEMENT_PICKED") {
        resolve(response.selector as string);
      } else {
        resolve(null);
      }
    });
  });
}

btnPickNext.addEventListener("click", async () => {
  const selector = await launchPicker();
  if (selector) fieldNextSelector.value = selector;
});

// ─── Save / Delete ────────────────────────────────────────────────────────

btnSaveRecipe.addEventListener("click", async () => {
  if (!activeId) return;

  const pType = Array.from(paginationRadios).find((r) => r.checked)?.value ?? "url-param";
  const pagination: PaginationConfig =
    pType === "url-param"
      ? { type: "url-param", param: fieldParamName.value.trim() || "page" }
      : { type: "next-button", selector: fieldNextSelector.value.trim() };

  const updated: Recipe = {
    id: activeId,
    name: fieldName.value.trim() || "Untitled",
    urlPattern: fieldUrlPattern.value.trim(),
    selectors: editingSelectors,
    pagination,
    extractionPrompt: fieldPrompt.value.trim(),
    delayMs: parseInt(fieldDelay.value, 10) || 1500,
  };

  await saveRecipe(updated);
  recipes = await getRecipes();
  editorTitle.textContent = `Edit: ${updated.name}`;
  renderSidebar();

  recipeMsg.textContent = "✓ Saved!";
  recipeMsg.classList.remove("hidden");
  setTimeout(() => recipeMsg.classList.add("hidden"), 2000);
});

btnDeleteRecipe.addEventListener("click", async () => {
  if (!activeId) return;
  if (!confirm("Delete this recipe?")) return;

  await deleteRecipe(activeId);
  recipes = await getRecipes();
  activeId = null;
  recipeForm.classList.add("hidden");
  editorPlaceholder.classList.remove("hidden");
  renderSidebar();
});

// ─── Start ────────────────────────────────────────────────────────────────

init();
