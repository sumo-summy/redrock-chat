import "./globals.css";
import "./workspace.css";

export const metadata = {
  title: "红岩聊天 · 消息与文档",
  description: "查找成员，发起对话，在群聊中分享文档。",
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
