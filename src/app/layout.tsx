import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Zevunio | Discover beyond your campus",
    template: "%s | Zevunio",
  },
  description:
    "Find student opportunities that fit your college, interests, and ambitions. Discover beyond your campus with Zevunio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
