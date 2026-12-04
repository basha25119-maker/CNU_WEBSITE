import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { ConditionalChrome } from "@/components/site/ConditionalChrome";
import { ScrollScissors } from "@/components/site/ScrollScissors";

// Bundled with the site rather than fetched from Google at build time.
const playfair = localFont({
  src: "./fonts/playfair-latin.woff2",
  variable: "--font-playfair",
  weight: "400 700",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-inter",
  weight: "300 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "CNU Barbers — Precision Grooming in Ilford & Barking",
    template: "%s | CNU Barbers",
  },
  description:
    "CNU Barbers — premium haircuts, beard grooming and colour across our Ilford and Barking chairs. Book online in under a minute.",
  metadataBase: new URL("https://cnubarbers.example.com"),
  openGraph: {
    title: "CNU Barbers",
    description:
      "Precision cuts and sharp fades across our Ilford and Barking branches.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-cream text-ink">
        <ConditionalChrome>
          <ScrollScissors />
        </ConditionalChrome>
        <Header />
        <main className="flex-1">{children}</main>
        <ConditionalChrome>
          <Footer />
        </ConditionalChrome>
      </body>
    </html>
  );
}
