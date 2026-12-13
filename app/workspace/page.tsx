import ChatApp from "@/components/chat-app";
import NativeChatApp from "@/components/native-chat-app";
import { mvpWorkspace, nativeOpenIM } from "@/lib/chat-mode";

export const dynamic = "force-dynamic";

export default function WorkspacePage() {
  return nativeOpenIM() ? <NativeChatApp /> : <ChatApp mvp={mvpWorkspace()} />;
}
