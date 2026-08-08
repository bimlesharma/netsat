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
      <body className="h-full flex flex-col md:flex-row bg-black text-[#f4f4f5] antialiased md:p-3 md:gap-3 overflow-hidden">
        <Sidebar />
        <main className="flex-1 h-full overflow-y-auto md:rounded-[1.25rem] md:border md:border-[rgba(255,255,255,0.06)] bg-[#09090c] shadow-2xl relative">
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </div>
        </main>
      </body>
    </html>
  );
}
