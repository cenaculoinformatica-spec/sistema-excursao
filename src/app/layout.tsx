import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth/auth-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VamoJunto - Gestão de Excursões",
  description:
    "VamoJunto: gerencie excursões, passageiros, quartos, pontos de embarque e reservas com Firestore, com isolamento por organizador.",
};

// Props explícitas em vez de LayoutProps<"/">: o tipo global é gerado em
// .next/types durante o build e não existe em um checkout limpo (CI/Netlify),
// o que quebrava `tsc --noEmit` com TS2304.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
