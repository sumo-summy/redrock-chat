export function nativeOpenIM() { return process.env.CHAT_TRANSPORT === "openim"; }
export function mvpWorkspace() { return !nativeOpenIM() && process.env.CHAT_WORKSPACE !== "extended"; }
