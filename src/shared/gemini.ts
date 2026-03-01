import { getSettings } from "./storage";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_HTML_CHARS = 50_000;

export class GeminiClient {
  private keys: string[] = [];
  private currentIndex = 0;
  private model = "gemini-2.5-flash";

  async init(): Promise<void> {
    const settings = await getSettings();
    this.keys = settings.apiKeys.filter((k) => k.trim().length > 0);
    this.model = settings.model;
    this.currentIndex = 0;
  }

  get currentKey(): string {
    return this.keys[this.currentIndex] ?? "";
  }

  get keyCount(): number {
    return this.keys.length;
  }

  /**
   * Call Gemini with automatic key rotation on 429/503.
   * Returns the text response.
   */
  async extract(html: string, prompt: string): Promise<unknown> {
    if (this.keys.length === 0) {
      throw new Error("No API keys configured. Add keys in Settings.");
    }

    const truncated =
      html.length > MAX_HTML_CHARS
        ? html.slice(0, MAX_HTML_CHARS) + "\n...[truncated]"
        : html;

    const fullPrompt = `${prompt}

HTML:
\`\`\`html
${truncated}
\`\`\`

Return ONLY a valid JSON array (no markdown, no explanation). Each element represents one item extracted from the HTML.`;

    for (let attempt = 0; attempt < this.keys.length; attempt++) {
      const key = this.keys[this.currentIndex];
      try {
        const result = await this.callApi(key, fullPrompt);
        return result;
      } catch (err) {
        const e = err as { status?: number; message?: string };
        if (e.status === 429 || e.status === 503) {
          // Rotate to next key
          this.currentIndex = (this.currentIndex + 1) % this.keys.length;
          console.warn(
            `[Gemini] Key #${attempt + 1} hit ${e.status}, trying key #${this.currentIndex + 1}`
          );
          // Small backoff before retry
          await sleep(1000);
        } else {
          throw err;
        }
      }
    }

    throw new Error(`All ${this.keys.length} API keys exhausted or rate-limited.`);
  }

  private async callApi(apiKey: string, prompt: string): Promise<unknown> {
    const url = `${GEMINI_BASE}/${this.model}:generateContent?key=${apiKey}`;
    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = new Error(`Gemini API error: ${response.status} ${response.statusText}`) as Error & { status: number };
      err.status = response.status;
      throw err;
    }

    const json = await response.json();
    const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";

    // Strip markdown code fences if present
    const clean = text.replace(/^```json?\n?/, "").replace(/\n?```$/, "").trim();
    try {
      return JSON.parse(clean);
    } catch {
      // Return as raw string if parsing fails
      return clean;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
