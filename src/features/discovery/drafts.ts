/** Answers being typed, kept in this browser until they are saved. Cleared on sign-out. */
const prefix = "draft:";

// Storage can be blocked or full. Losing a draft is better than breaking the page.
export function readDraft(question: string) {
  try {
    return localStorage.getItem(prefix + question) ?? "";
  } catch {
    return "";
  }
}

export function saveDraft(question: string, text: string) {
  try {
    if (text) localStorage.setItem(prefix + question, text);
    else localStorage.removeItem(prefix + question);
  } catch {}
}

export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) localStorage.removeItem(key);
    }
  } catch {}
}
