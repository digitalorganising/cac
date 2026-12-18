import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import GithubCorner from "@/components/GithubCorner";
import SearchHeader from "@/components/SearchHeader";
import WigglyBarChart from "@/components/WigglyBarChart";
import Navbar from "@/components/ui/navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CAC Outcomes",
    template: "%s | CAC Outcomes",
  },
  description: "Search and explore statutory union recognition outcomes",
  metadataBase: new URL("https://cac.digitalorganis.ing"),
  openGraph: {
    title: "CAC Outcomes",
    description: "Search and explore statutory union recognition outcomes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1.0,
};

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans">
        <NuqsAdapter>
          <NextTopLoader
            shadow={false}
            height={2}
            color="hsl(222.2 84% 4.9%)"
            showSpinner={false}
          />
          <Navbar
            navigationLinks={[
              { href: "/", label: "Home" },
              { href: "/access", label: "Access" },
              { href: "/docs", label: "Documentation" },
              {
                href: "/dashboard",
                label: (
                  <span className="group flex items-center gap-2">
                    Dashboard <WigglyBarChart />
                  </span>
                ),
              },
            ]}
          />
          <GithubCorner href="https://github.com/digitalorganising/cac" />
          <main className="container max-w-(--breakpoint-xl) px-4 xs:px-5 sm:px-6 pb-6">
            <SearchHeader />
            {children}
            <Analytics />
          </main>
        </NuqsAdapter>
      </body>
    </html>
  );
}
