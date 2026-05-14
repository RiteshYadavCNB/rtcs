const COMMENT_AUTHOR_KEY = "comment_sync_author_name";

function getLocalStorage() {
  if (typeof globalThis === "undefined" || !("localStorage" in globalThis)) {
    return null;
  }

  return globalThis.localStorage;
}

export function getStoredAuthorName() {
  return getLocalStorage()?.getItem(COMMENT_AUTHOR_KEY) ?? null;
}

export function setStoredAuthorName(name: string) {
  getLocalStorage()?.setItem(COMMENT_AUTHOR_KEY, name.trim());
}

export function clearStoredAuthorName() {
  getLocalStorage()?.removeItem(COMMENT_AUTHOR_KEY);
}

export function validateAuthorName(name: string) {
  const trimmed = name.trim();

  if (trimmed.length < 2) {
    return "Name must be at least 2 characters.";
  }

  if (trimmed.length > 50) {
    return "Name must be less than 50 characters.";
  }

  return null;
}
