import "./globals.css";
import "./workspace.css";

export const metadata = {
  title: "RedRockChat · AI 对话与团队协作",
  description: "与 AI 对话，或进入团队工作区聊天和编辑文档。",
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
