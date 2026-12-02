import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { FlowbiteShell } from "@/components/flowbite-shell";

export const metadata: Metadata = {
  title: "FearDesk · 美股恐慌观察",
  description: "真实日线、可追溯恐慌指数与独立形态判断。",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <FlowbiteShell>{children}</FlowbiteShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
