import type { Metadata } from "next";
import { Source_Sans_3, Spectral } from "next/font/google";
import "./globals.css";

const spectral = Spectral({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
  display: "swap",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "600"],
  variable: "--font-source",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Кабинет",
  description: "Тренажёр собеседований на любую вакансию",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${spectral.variable} ${sourceSans.variable}`} style={{ backgroundColor: "#121110", color: "#e8e2d9" }}>
      <body style={{ margin: 0, minHeight: "100vh", backgroundColor: "#121110", color: "#e8e2d9" }}>{children}</body>
    </html>
  );
}
