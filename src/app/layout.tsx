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
      <body className="h-full flex flex-col md:flex-row bg-black text-[#f4f4f5] antialiased md:p-3 md:gap-3 overflow-hidden relative">
        <div className="absolute -inset-10 z-0 bg-holographic-grid pointer-events-none" />
        <Sidebar />
        <main className="flex-1 h-full flex flex-col min-h-0 relative z-10 overflow-hidden">
          <div className="p-4 sm:p-6 lg:p-6 w-full h-full flex flex-col min-h-0 mx-auto overflow-y-auto custom-scrollbar">
            {children}
          </div>
        </main>
      </body>
    </html>
  );
}
