import type { Recipe, CrawlSession, Settings } from "./types";
import { DEFAULT_HIGHLIGHT } from "./types";

const KEYS = {
  RECIPES: "recipes",
  SESSION: "current_session",
  SETTINGS: "settings",
} as const;

// ─── Recipes ──────────────────────────────────────────────────────────────

export async function getRecipes(): Promise<Recipe[]> {
  const result = await chrome.storage.local.get(KEYS.RECIPES);
  return (result[KEYS.RECIPES] as Recipe[]) ?? [];
}

export async function saveRecipe(recipe: Recipe): Promise<void> {
  const recipes = await getRecipes();
  const idx = recipes.findIndex((r) => r.id === recipe.id);
  if (idx >= 0) {
    recipes[idx] = recipe;
  } else {
    recipes.push(recipe);
  }
  await chrome.storage.local.set({ [KEYS.RECIPES]: recipes });
}

export async function deleteRecipe(id: string): Promise<void> {
  const recipes = await getRecipes();
  await chrome.storage.local.set({
    [KEYS.RECIPES]: recipes.filter((r) => r.id !== id),
  });
}

export async function findMatchingRecipe(url: string): Promise<Recipe | null> {
  const recipes = await getRecipes();
  return recipes.find((r) => new RegExp(r.urlPattern).test(url)) ?? null;
}

// ─── Session ──────────────────────────────────────────────────────────────

export async function getSession(): Promise<CrawlSession | null> {
  const result = await chrome.storage.local.get(KEYS.SESSION);
  return (result[KEYS.SESSION] as CrawlSession) ?? null;
}

export async function saveSession(session: CrawlSession): Promise<void> {
  await chrome.storage.local.set({ [KEYS.SESSION]: session });
}

export async function clearSession(): Promise<void> {
  await chrome.storage.local.remove(KEYS.SESSION);
}

// ─── Settings ─────────────────────────────────────────────────────────────

export async function getSettings(): Promise<Settings> {
  const result = await chrome.storage.local.get(KEYS.SETTINGS);
  return (
    (result[KEYS.SETTINGS] as Settings) ?? {
      apiKeys: [],
      model: "gemini-2.5-flash",
      highlight: DEFAULT_HIGHLIGHT,
    }
  );
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [KEYS.SETTINGS]: settings });
}
