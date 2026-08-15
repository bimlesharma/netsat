import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Netsat — Network Telemetry & Monitor",
  description: "Minimalist real-time network monitoring and telemetry dashboard.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} h-full dark`}>
      <body className="h-full flex flex-col md:flex-row bg-[#09090b] text-[#f4f4f5] antialiased overflow-hidden font-sans">
        <Sidebar />
        <main className="flex-1 h-full flex flex-col min-h-0 min-w-0 overflow-hidden bg-[#09090b]">
          <div className="p-3 sm:p-4 lg:p-5 w-full h-full flex flex-col min-h-0 mx-auto overflow-y-auto">
            {children}
          </div>
        </main>
      </body>
    </html>
  );
}
