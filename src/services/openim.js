import {
  CbEvents,
  GroupType,
  LogLevel,
  LoginStatus,
  MessageViewType,
  Platform,
  SessionType,
  getSDK,
} from "@openim/wasm-client-sdk";

const messageSubscribers = new Set();
const conversationSubscribers = new Set();
const connectionSubscribers = new Set();
let eventsBound = false;
let connectionPromise = null;
let currentUserID = "";
let sdk = null;

function getClient() {
  if (!sdk) {
    sdk = getSDK({
      coreWasmPath: "/openIM.wasm",
      sqlWasmPath: "/sql-wasm.wasm",
      debug: import.meta.env.DEV,
    });
  }
  return sdk;
}

function emit(subscribers, value) {
  subscribers.forEach((subscriber) => subscriber(value));
}

function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;
  const client = getClient();

  client.on(CbEvents.OnConnecting, () =>
    emit(connectionSubscribers, { status: "connecting" }),
  );
  client.on(CbEvents.OnConnectSuccess, () =>
    emit(connectionSubscribers, { status: "connected" }),
  );
  client.on(CbEvents.OnConnectFailed, (event) =>
    emit(connectionSubscribers, { status: "error", error: toError(event) }),
  );
  client.on(CbEvents.OnUserTokenExpired, () =>
    emit(connectionSubscribers, {
      status: "expired",
      error: new Error("OpenIM Token 已过期"),
    }),
  );
  client.on(CbEvents.OnUserTokenInvalid, () =>
    emit(connectionSubscribers, {
      status: "expired",
      error: new Error("OpenIM Token 无效"),
    }),
  );
  client.on(CbEvents.OnKickedOffline, () =>
    emit(connectionSubscribers, {
      status: "kicked",
      error: new Error("OpenIM 账号已在其他设备登录"),
    }),
  );
  client.on(CbEvents.OnRecvNewMessages, ({ data }) =>
    emit(messageSubscribers, data),
  );
  client.on(CbEvents.OnNewConversation, ({ data }) =>
    emit(conversationSubscribers, data),
  );
  client.on(CbEvents.OnConversationChanged, ({ data }) =>
    emit(conversationSubscribers, data),
  );
}

function toError(error) {
  if (error instanceof Error) return error;
  const message = error?.errMsg || error?.data?.errMsg || "OpenIM 请求失败";
  const result = new Error(message);
  result.code = error?.errCode || error?.data?.errCode;
  return result;
}

function subscribe(subscribers, handler) {
  subscribers.add(handler);
  return () => subscribers.delete(handler);
}

export const openIM = {
  get userID() {
    return currentUserID;
  },

  async connect(credentials) {
    if (connectionPromise) return connectionPromise;
    bindEvents();
    connectionPromise = connectSdk(credentials).finally(() => {
      connectionPromise = null;
    });
    return connectionPromise;
  },

  subscribeToMessages(handler) {
    return subscribe(messageSubscribers, handler);
  },

  subscribeToConversations(handler) {
    return subscribe(conversationSubscribers, handler);
  },

  subscribeToConnection(handler) {
    return subscribe(connectionSubscribers, handler);
  },

  async getConversations() {
    const { data } = await getClient().getAllConversationList();
    return data;
  },

  async getConversation(sourceID, sessionType = SessionType.Single) {
    const { data } = await getClient().getOneConversation({
      sourceID,
      sessionType,
    });
    return data;
  },

  async getHistory(conversationID, startClientMsgID = "", count = 30) {
    const { data } = await getClient().getAdvancedHistoryMessageList({
      conversationID,
      startClientMsgID,
      count,
      viewType: MessageViewType.History,
    });
    return data;
  },

  async markConversationRead(conversationID) {
    await getClient().markConversationMessageAsRead(conversationID);
  },

  async sendText(conversation, content) {
    const client = getClient();
    const { data: message } = await client.createTextMessage(content);
    const { data } = await client.sendMessage({
      recvID:
        conversation.conversationType === SessionType.Single
          ? conversation.userID
          : "",
      groupID:
        conversation.conversationType === SessionType.Group
          ? conversation.groupID
          : "",
      message,
    });
    return data;
  },

  async createGroup(name, memberUserIDs) {
    const { data } = await getClient().createGroup({
      memberUserIDs,
      groupInfo: { groupName: name, groupType: GroupType.Group },
    });
    return data;
  },

  async logout() {
    const client = getClient();
    const { data } = await client.getLoginStatus();
    if (data === LoginStatus.LoggedIn) await client.logout();
    currentUserID = "";
  },
};

async function connectSdk(credentials) {
  const { userID, token, apiAddr, wsAddr } = credentials;
  if (!userID || !token || !apiAddr || !wsAddr)
    throw new Error(
      "OpenIM 配置不完整，请检查 userID、token、apiAddr 和 wsAddr",
    );

  const client = getClient();
  const { data: status } = await client.getLoginStatus();
  if (status === LoginStatus.LoggedIn) {
    const { data: self } = await client.getSelfUserInfo();
    if (self.userID === userID) {
      currentUserID = userID;
      emit(connectionSubscribers, { status: "connected" });
      return self;
    }
    await client.logout();
  }

  try {
    await client.login({
      userID,
      token,
      platformID: Platform.Web,
      apiAddr,
      wsAddr,
      logLevel: import.meta.env.DEV ? LogLevel.Debug : LogLevel.Warn,
      isLogStandardOutput: import.meta.env.DEV,
    });
  } catch (err) {
    const msg = err?.errMsg || err?.data?.errMsg || err?.message || "登录失败";
    const code = err?.errCode || err?.data?.errCode || err?.code || -1;
    throw new Error(`OpenIM 登录失败 [${code}]: ${msg}`);
  }
  currentUserID = userID;
  return (await client.getSelfUserInfo()).data;
}

export { SessionType };
