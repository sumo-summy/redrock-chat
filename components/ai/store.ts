import { create } from "zustand";
import type { AiChat, AiTurn } from "@/lib/ai-stream";

type ChatState = {
  chats: AiChat[];
  current: AiChat | null;
  turns: AiTurn[];
  streaming: boolean;
  loading: boolean;
  error: string;
};

export const initialChatState: ChatState = {
  chats: [], current: null, turns: [], streaming: false, loading: false, error: "",
};

// Each authenticated workspace owns its state, including any in-flight callbacks.
export const createChatStore = () => create<ChatState>(() => initialChatState);
