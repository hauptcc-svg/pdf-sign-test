import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Sign Test",
  description: "Upload a PDF and get it signed with per-page initials",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  );
}
