import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const newsreader = localFont({
  src: [
    {
      path: "./fonts/newsreader-latin-wght-normal.woff2",
      style: "normal",
      weight: "200 800",
    },
  ],
  variable: "--font-newsreader",
  display: "swap",
});

const plusJakartaSans = localFont({
  src: [
    {
      path: "./fonts/plus-jakarta-sans-latin-wght-normal.woff2",
      style: "normal",
      weight: "200 800",
    },
  ],
  variable: "--font-jakarta",
  display: "swap",
});

const syne = localFont({
  src: [
    {
      path: "./fonts/syne-latin-wght-normal.woff2",
      style: "normal",
      weight: "400 800",
    },
  ],
  variable: "--font-syne",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: [
    {
      path: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
      style: "normal",
      weight: "200 800",
    },
  ],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  icons: { icon: "/landing/mark.svg" },
  title: "CortexLab — YouTube thumbnail studio",
  description:
    "Compare YouTube thumbnails on your device. Check title fit, clarity and composition at feed size, then explore a simulated cortical map.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${plusJakartaSans.variable} ${syne.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#0a0b0d] text-[#f2efe9] antialiased selection:bg-[#e2c275]/25 selection:text-[#f2efe9]">
        {children}
      </body>
    </html>
  );
}
