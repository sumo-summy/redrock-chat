const STORAGE_KEY = "redrock_openim_credentials";

export function isOpenIMEnabled() {
  return import.meta.env.VITE_OPENIM_ENABLED === "true";
}

export function getOpenIMCredentials() {
  const stored = readStoredCredentials();
  return {
    userID: stored.userID || import.meta.env.VITE_OPENIM_USER_ID || "",
    token: stored.token || import.meta.env.VITE_OPENIM_TOKEN || "",
    apiAddr: stored.apiAddr || import.meta.env.VITE_OPENIM_API_ADDR || "",
    wsAddr: stored.wsAddr || import.meta.env.VITE_OPENIM_WS_ADDR || "",
  };
}

export function persistOpenIMCredentials(credentials = {}) {
  const previous = readStoredCredentials();
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...previous, ...credentials }),
  );
}

export function clearOpenIMCredentials() {
  localStorage.removeItem(STORAGE_KEY);
}

function readStoredCredentials() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}
