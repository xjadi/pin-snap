import type { Metadata } from "next";
import {
  Montserrat,
  Noto_Sans_Thai,
  Geist_Mono,
  Courier_Prime,
} from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { BottomNav } from "@/components/BottomNav";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TranslationsProvider } from "@/components/TranslationsProvider";
import { getLocale, getMessages, getTranslations } from "next-intl/server";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-sans-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const courierPrime = Courier_Prime({
  variable: "--font-courier-prime",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Brand");
  return {
    title: `${t("name")} - Field Journal | Home`,
    description: t("tagline"),
    icons: {
      icon: "/images/pinsnap-logo.png",
      apple: "/images/pinsnap-logo.png",
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${montserrat.variable} ${notoSansThai.variable} ${geistMono.variable} ${courierPrime.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-surface-page text-on-surface font-body antialiased selection:bg-primary selection:text-on-primary">
        <ThemeProvider>
          <TranslationsProvider locale={locale} messages={messages}>
            <AuthProvider>
              <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-surface-page">
                <Navbar />
                <div className="flex-1 pb-24">{children}</div>
                <BottomNav />
              </div>
            </AuthProvider>
          </TranslationsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}