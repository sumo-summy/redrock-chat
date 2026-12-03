import { api, json, limit, requireUser } from "@/lib/http";
import { db } from "@/lib/db";
import { ensureOpenIMUser } from "@/lib/openim-server";

export const GET = api(async request => {
  const current = await requireUser(request);
  limit(current.id);
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100);
  if (!q) return json([]);
  const users = await db.user.findMany({ where: { id: { not: current.id }, OR: [{ name: { contains: q, mode: "insensitive" } }, { email: q.toLowerCase() }] }, select: { id: true, name: true, image: true }, take: 20 });
  for (const user of users) await ensureOpenIMUser(user);
  return json(users);
});
