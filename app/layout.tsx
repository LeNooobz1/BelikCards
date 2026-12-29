import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Belik Cards",
  description: "Texas Hold’em com amigos ou bots e fichas virtuais.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
