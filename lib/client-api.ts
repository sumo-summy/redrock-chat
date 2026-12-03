export async function request<T = unknown>(path: string, method = "GET", body?: unknown, options: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 15000);
  const response = await fetch(`/api/chat/${path}`, {
    method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined, signal: options.signal ? AbortSignal.any([timeout, options.signal]) : timeout,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}

export async function upload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`/api/chat/${path}`, { method: "POST", body: form, signal: AbortSignal.timeout(30000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "上传失败");
  return data;
}
