import { useCallback, useEffect, useState } from "react";
import { currentUser as mockCurrentUser } from "../../data/mockData";
import { redrockApi } from "../../services/api";
import {
  cleanSSOCallbackUrl,
  hasBusinessToken,
  readSSOCallback,
  redirectToSSO,
} from "../../services/auth";
import { clearOpenIMCredentials } from "../../services/openimConfig";

const allowAuthBypass =
  import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS === "true";
let authBootstrapPromise;

export function useAuth() {
  const callbackPending = new URLSearchParams(window.location.search).has(
    "code",
  );
  const [state, setState] = useState({
    status: callbackPending ? "authenticating" : "checking",
    user: null,
    error: "",
  });

  useEffect(() => {
    let disposed = false;
    getAuthBootstrap().then((result) => {
      if (!disposed) setState(result);
    });
    return () => {
      disposed = true;
    };
  }, []);

  const login = useCallback(() => {
    try {
      setState((current) => ({ ...current, error: "" }));
      redirectToSSO();
    } catch (error) {
      setState({ status: "unauthenticated", user: null, error: error.message });
    }
  }, []);

  const enterDemo = useCallback(() => {
    if (allowAuthBypass)
      setState({ status: "authenticated", user: mockCurrentUser, error: "" });
  }, []);

  const logout = useCallback(async () => {
    try {
      if (hasBusinessToken()) await redrockApi.logout();
    } catch {
      // Local credentials still need clearing if the logout endpoint is unavailable.
    } finally {
      localStorage.removeItem("redrock_token");
      clearOpenIMCredentials();
      authBootstrapPromise = null;
      setState({ status: "unauthenticated", user: null, error: "" });
    }
  }, []);

  return { ...state, login, logout, enterDemo, allowAuthBypass };
}

function getAuthBootstrap() {
  if (!authBootstrapPromise) authBootstrapPromise = bootstrapAuth();
  return authBootstrapPromise;
}

async function bootstrapAuth() {
  try {
    const callback = readSSOCallback();
    if (callback) {
      const data = await redrockApi.login(callback.code, callback.redirectUri);
      cleanSSOCallbackUrl();
      return {
        status: "authenticated",
        user: normalizeUser(data.user),
        error: "",
      };
    }

    if (hasBusinessToken()) {
      const user = await redrockApi.getMe();
      return { status: "authenticated", user: normalizeUser(user), error: "" };
    }

    return { status: "unauthenticated", user: null, error: "" };
  } catch (error) {
    cleanSSOCallbackUrl();
    localStorage.removeItem("redrock_token");
    clearOpenIMCredentials();
    return { status: "unauthenticated", user: null, error: error.message };
  }
}

function normalizeUser(user) {
  const name = user?.name || "红岩成员";
  return {
    ...user,
    name,
    initials: name.slice(0, 2),
    color: "#ef5b55",
    avatar: user?.avatar || "",
  };
}
