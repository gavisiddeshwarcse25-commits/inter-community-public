import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/ui/navbar";
import { Footer } from "@/components/ui/footer";
import { DemoReportsProvider } from "@/demo/demo-reports-provider";

export const metadata: Metadata = {
  title: "CivicTrack — Public Infrastructure Asset Monitoring System",
  description:
    "Asset-centred civic-tech platform for infrastructure lifecycle monitoring, citizen reporting, and maintenance coordination.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <DemoReportsProvider>
          <Navbar />
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {children}
          </main>
          <Footer />
        </DemoReportsProvider>
      </body>
    </html>
  );
}
