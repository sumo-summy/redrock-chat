"use client";

import Link from "next/link";
import { Archive, ArrowsLeftRight, ChatCircle, FileText, Gear, Notebook, SignOut, Star, Users, UsersThree } from "@phosphor-icons/react";
import Avatar from "./avatar";

const destinations = {
  chat: { label: "聊天", icon: ChatCircle },
  contacts: { label: "联系人", icon: Users },
  groups: { label: "群组", icon: UsersThree },
  documents: { label: "协作文档", icon: FileText },
  archive: { label: "旧记录", icon: Archive },
  favorites: { label: "收藏", icon: Star },
  openim: { label: "OpenIM", icon: ArrowsLeftRight },
  settings: { label: "设置", icon: Gear },
};

type Destination = keyof typeof destinations;
const mvpLabels: Partial<Record<Destination, string>> = { contacts: "通讯录", documents: "文档", settings: "我的" };
type Props = {
  mode: "native" | "legacy" | "mvp";
  active: string;
  user: { name: string; image?: string | null };
  pendingContacts?: number;
  onChange: (key: Destination) => void;
  onSignOut: () => void;
};

export default function WorkspaceNav({ mode, active, user, pendingContacts = 0, onChange, onSignOut }: Props) {
  const items: Destination[] = mode === "native"
    ? ["chat", "contacts", "groups", "documents", "archive", "settings"]
    : mode === "mvp" ? ["chat", "contacts", "documents", "settings"] : ["chat", "contacts", "documents", "favorites", "openim", "settings"];

  return <nav className="rail workspace-nav" aria-label="主导航">
    <div className="rail-logo"><Notebook size={25} weight="regular" aria-hidden="true"/><span>RedrockChat</span></div>
    <Link href="/" className="workspace-ai-entry" aria-label="返回 AI 对话"><ChatCircle size={21} aria-hidden="true"/><small>AI 对话</small></Link>
    {items.map(key => {
      const { label: originalLabel, icon: Icon } = destinations[key];
      const label = mode === "mvp" ? mvpLabels[key] ?? originalLabel : originalLabel;
      return <button key={key} type="button" title={label} aria-label={label} aria-current={active === key ? "page" : undefined} className={active === key ? "active" : ""} onClick={() => onChange(key)}>
        <Icon size={21} weight={active === key ? "bold" : "regular"} aria-hidden="true"/>
        <small>{label}</small>
        {key === "contacts" && pendingContacts > 0 && <span className="nav-badge" aria-label={`${pendingContacts} 条好友申请`}>{pendingContacts}</span>}
      </button>;
    })}
    <div className="rail-bottom"><Avatar name={user.name} image={user.image}/><strong title={user.name}>{user.name}</strong><button type="button" aria-label="退出登录" title="退出登录" onClick={onSignOut}><SignOut size={19} aria-hidden="true"/><small>退出登录</small></button></div>
  </nav>;
}
