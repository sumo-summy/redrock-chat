/**
 * redrock_chat v1.1 HTTP adapter.
 *
 * The UI currently runs entirely on mock data. Replace each method body with
 * `request(...)` when the backend base URL and SSO redirect URL are available.
 * Keeping HTTP details here prevents pages from becoming coupled to the API.
 */
import { persistOpenIMCredentials } from "./openimConfig";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function request(path, options = {}) {
  const token = localStorage.getItem("redrock_token");
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json();
  if (!response.ok || payload.code !== 0)
    throw new Error(payload.msg || "请求失败");
  return payload.data;
}

export const redrockApi = {
  // SSO callback: pass the authorization code, then persist data.token.
  login: async (code, redirectUri) => {
    const data = await request("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ code, redirect_uri: redirectUri }),
    });
    localStorage.setItem("redrock_token", data.token);
    const im = data.openim || data.open_im || data.im;
    if (im) {
      persistOpenIMCredentials({
        userID: im.userID || im.user_id,
        token: im.token,
        apiAddr: im.apiAddr || im.api_addr,
        wsAddr: im.wsAddr || im.ws_addr,
      });
    }
    return data;
  },
  logout: () => request("/api/v1/auth/logout", { method: "POST" }),
  getMe: () => request("/api/v1/me"),
  getMembers: ({ keyword = "", position = "", page = 1, pageSize = 20 } = {}) =>
    request(
      `/api/v1/members?keyword=${encodeURIComponent(keyword)}&position=${encodeURIComponent(position)}&page=${page}&page_size=${pageSize}`,
    ),
  getMember: (id) => request(`/api/v1/members/${id}`),
  getSessions: () => request("/api/v1/sessions"),
  createSession: (payload) =>
    request("/api/v1/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMessages: (sessionId, { page = 1, pageSize = 20, beforeId = 0 } = {}) =>
    request(
      `/api/v1/sessions/${sessionId}/messages?page=${page}&page_size=${pageSize}&before_id=${beforeId}`,
    ),
  sendTextMessage: (sessionId, content) =>
    request(`/api/v1/sessions/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ type: 1, content }),
    }),
  getDocuments: ({ keyword = "", page = 1, pageSize = 20 } = {}) =>
    request(
      `/api/v1/documents?keyword=${encodeURIComponent(keyword)}&page=${page}&page_size=${pageSize}`,
    ),
  getDocument: (id) => request(`/api/v1/documents/${id}`),
};
