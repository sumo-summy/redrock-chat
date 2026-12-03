export type Person = { id: string; name: string; bio?: string; image?: string | null };
export type Attachment = { id: string; fileName: string; mimeType: string; size: number };
export type Member = { userId: string; role: string; lastReadAt: string; user: Person };
export type Conversation = {
  id: string; name: string; kind: string; announcement: string; updatedAt: string;
  members: Member[]; unread: number; settings: { pinned: boolean; muted: boolean; archived: boolean; role: string };
  messages: { text: string; deletedAt: string | null; createdAt: string; attachments: { id: string }[] }[];
};
export type Message = {
  id: string; text: string; senderId: string; sender: Person; createdAt: string; editedAt: string | null; deletedAt: string | null;
  forwardedFromId: string | null; forwardedFromName: string | null; forwardedFromConversation: string | null;
  favorites: { userId: string }[]; reactions: { userId: string; emoji: string }[]; attachments: Attachment[]; quote: { text: string; deletedAt: string | null; sender: { name: string } } | null;
};
export type Contact = { id: string; status: string; incoming: boolean; person: Person };
export type BlockedUser = { blockerId: string; blockedId: string; blocked: Person };
