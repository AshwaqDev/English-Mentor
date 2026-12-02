import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "700"], variable: "--font-plex" });
export const metadata: Metadata = { title: "English Mentor", description: "Practise speaking English with a friendly AI coach" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#edf2f3" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ar" dir="rtl" className={plex.variable}><body>{children}</body></html>;
}
