/**
 * OpenIM Web SDK integration seam (not enabled in v1 mock build).
 * Reference: @openim/wasm-client-sdk browser quick start.
 *
 * Wiring plan:
 * 1. import { getSDK, CbEvents } from '@openim/wasm-client-sdk'
 * 2. bind connection/message events BEFORE calling login
 * 3. IMSDK.login({ userID, token, platformID: 5, apiAddr, wsAddr })
 * 4. receive batches through CbEvents.OnRecvNewMessages
 * 5. createTextMessage(content), then sendMessage({ recvID, groupID, message })
 *
 * Backend note: the existing SSO JWT is not necessarily an OpenIM user token.
 * If OpenIM is adopted, POST /auth/login should return both application auth
 * and an OpenIM-compatible userID/token (or provide a dedicated token endpoint).
 */
export function createOpenIMAdapter() {
  return {
    async connect(_credentials) {
      throw new Error("OpenIM SDK 尚未启用");
    },
    async disconnect() {},
    subscribeToMessages(_handler) {
      return () => {};
    },
    async getConversations() {
      return [];
    },
    async getHistory(_conversation, _cursor) {
      return [];
    },
    async sendText(_conversation, _content) {
      throw new Error("OpenIM SDK 尚未启用");
    },
  };
}
