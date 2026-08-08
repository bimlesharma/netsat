import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Netsat — Network Monitor",
  description: "Real-time monitoring dashboard for your home network routers and devices.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col md:flex-row bg-[#08080a] text-[#f4f4f5] antialiased">
        <Sidebar />
        <main className="flex-1 min-h-screen overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </body>
    </html>
  );
}
