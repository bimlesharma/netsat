import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { TopBar } from "@/components/top-bar";
import { ToastProvider } from "@/components/ui/toast";
import { TopBarProvider } from "@/lib/topbar-context";
import { CommandPalette } from "@/components/command-palette";
import { headers } from "next/headers";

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

// Paths that render their own standalone full-screen layouts
const STANDALONE_PATHS = ['/setup', '/login'];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers();
  const pathname = headersList.get('x-invoke-path') ?? headersList.get('x-pathname') ?? '';
  const isStandalone = STANDALONE_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} h-full dark`}>
      <body className="h-full flex flex-col md:flex-row bg-[#09090b] text-[#f4f4f5] antialiased overflow-hidden font-sans">
        <ToastProvider>
          <TopBarProvider>
            {isStandalone ? (
              // Setup and login pages: no chrome, full viewport
              <main className="flex-1 h-full flex flex-col min-h-0 min-w-0 overflow-hidden bg-[#09090b]">
                {children}
              </main>
            ) : (
              <>
                <CommandPalette />
                <Sidebar />
                <main className="flex-1 h-full flex flex-col min-h-0 min-w-0 overflow-hidden bg-[#09090b]">
                  <TopBar />
                  <div className="p-2.5 sm:p-3.5 lg:p-4 w-full flex-1 min-h-0 mx-auto overflow-y-auto flex flex-col">
                    {children}
                  </div>
                </main>
              </>
            )}
          </TopBarProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

