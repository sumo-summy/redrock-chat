import { redirect } from "next/navigation";
import AiChatPage from "@/components/ai/ai-chat";
import { configuredProvider } from "@/lib/ai-provider";
import "./ai.css";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: {
  searchParams: Promise<{ chat?: string | string[]; document?: string | string[]; comment?: string | string[] }>;
}) {
  const { chat, document, comment } = await searchParams;
  if (typeof document === "string") {
    const query = new URLSearchParams({ document });
    if (typeof comment === "string") query.set("comment", comment);
    redirect(`/workspace?${query}`);
  }
  return <AiChatPage configured={Boolean(configuredProvider())} initialId={typeof chat === "string" ? chat : undefined} />;
}
