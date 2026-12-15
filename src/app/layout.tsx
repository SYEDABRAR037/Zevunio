import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zevunio | Discover beyond your campus",
  description: "Discover student opportunities beyond your campus with Zevunio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
