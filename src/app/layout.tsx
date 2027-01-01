import type { Metadata } from "next";
import { getPublicIndexingOrigin } from "@/lib/seo/public-indexing.mjs";
import "./globals.css";

export function generateMetadata(): Metadata {
  const origin = getPublicIndexingOrigin();
  return {
    title: {
      default: "Zevunio | Discover beyond your campus",
      template: "%s | Zevunio",
    },
    description: "Find student opportunities that fit your college, interests, and ambitions. Discover beyond your campus with Zevunio.",
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    robots: { index: Boolean(origin), follow: Boolean(origin), noarchive: true },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: "Zevunio",
      title: "Zevunio | Discover beyond your campus",
      description: "Find student opportunities that fit your college, interests, and ambitions.",
    },
    twitter: {
      card: "summary",
      title: "Zevunio | Discover beyond your campus",
      description: "Find student opportunities that fit your college, interests, and ambitions.",
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
