const STORAGE_KEY = "redrock_openim_credentials";

export function isOpenIMEnabled() {
  return import.meta.env.VITE_OPENIM_ENABLED === "true";
}

export function getOpenIMCredentials() {
  const stored = readStoredCredentials();
  // 开发模式下优先使用环境变量，避免 localStorage 缓存旧凭证
  const envUserID = import.meta.env.VITE_OPENIM_USER_ID;
  const envToken = import.meta.env.VITE_OPENIM_TOKEN;
  const envApiAddr = import.meta.env.VITE_OPENIM_API_ADDR;
  const envWsAddr = import.meta.env.VITE_OPENIM_WS_ADDR;
  return {
    userID: envUserID || stored.userID || "",
    token: envToken || stored.token || "",
    apiAddr: envApiAddr || stored.apiAddr || "",
    wsAddr: envWsAddr || stored.wsAddr || "",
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
