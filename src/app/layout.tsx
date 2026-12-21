import type { Metadata, Viewport } from "next";
import { displayBootScript } from "@/lib/display-boot";
import "./themes.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "TOEIC Practice · 托业听力与阅读练习",
  description: "托业英语听力、阅读与商务词汇专项练习，六套模拟考试、错题复习和学习报告。",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: displayBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
