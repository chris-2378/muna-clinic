import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { fontVariables } from "./fonts";
import "./globals.css";

/*
 * The layout reads the language cookie (NEXT_LOCALE) for <html lang> and the
 * messages. That is per-request data, so with Cache Components this layout
 * cannot be part of an instant static shell: opt it out of instant-navigation
 * validation (see node_modules/next/dist/docs/.../route-segment-config/instant.md).
 */
export const instant = false;

export const metadata: Metadata = {
  title: "Muna",
  description: "Muna patient management system, Santé Plus Polyclinic",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${fontVariables} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
