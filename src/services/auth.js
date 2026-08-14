const SSO_STATE_KEY = "redrock_sso_state";

export function getAuthConfig() {
  return {
    authorizeUrl: import.meta.env.VITE_SSO_AUTHORIZE_URL || "",
    clientId: import.meta.env.VITE_SSO_CLIENT_ID || "",
    redirectUri:
      import.meta.env.VITE_SSO_REDIRECT_URI ||
      `${window.location.origin}${window.location.pathname}`,
  };
}

export function redirectToSSO() {
  const config = getAuthConfig();
  if (!config.authorizeUrl) {
    throw new Error("尚未配置 VITE_SSO_AUTHORIZE_URL");
  }

  const state = crypto.randomUUID();
  sessionStorage.setItem(SSO_STATE_KEY, state);
  const authorizeUrl = new URL(config.authorizeUrl);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizeUrl.searchParams.set("state", state);
  window.location.assign(authorizeUrl.toString());
}

export function readSSOCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const error = params.get("error");
  if (!code && !error) return null;

  if (error) {
    throw new Error(
      params.get("error_description") || `SSO 授权失败：${error}`,
    );
  }

  const expectedState = sessionStorage.getItem(SSO_STATE_KEY);
  const callbackState = params.get("state");
  sessionStorage.removeItem(SSO_STATE_KEY);
  if (!expectedState || callbackState !== expectedState) {
    throw new Error("SSO state 校验失败，请重新登录");
  }

  return { code, redirectUri: getAuthConfig().redirectUri };
}

export function cleanSSOCallbackUrl() {
  window.history.replaceState({}, document.title, window.location.pathname);
}

export function hasBusinessToken() {
  return Boolean(localStorage.getItem("redrock_token"));
}
