export async function* readSse(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(new Uint8Array(value), { stream: true });
      let separator = /\r?\n\r?\n/.exec(buffer);
      while (separator) {
        const frame = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:"))
          .map(line => line.slice(5).replace(/^ /, "")).join("\n");
        if (data) yield data;
        separator = /\r?\n\r?\n/.exec(buffer);
      }
      if (buffer.length > 1_000_000) throw new Error("流式事件过大");
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export type AiTurn = {
  id: string;
  question: string;
  answer: string;
  status: "GENERATING" | "COMPLETE" | "STOPPED" | "FAILED";
};
export type AiChat = { id: string; title: string; updatedAt: string };
export type AiEvent =
  | { type: "start"; chat: AiChat; turn: AiTurn }
  | { type: "delta"; text: string }
  | { type: "finish"; turn: AiTurn; error?: string };
