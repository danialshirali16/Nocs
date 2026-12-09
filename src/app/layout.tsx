import type { Metadata } from "next"
import { cookies } from "next/headers"
import localFont from "next/font/local"

import { Toaster } from "@/components/ui/toast"
import "./globals.css"

const instrument = localFont({
  src: "../fonts/instrument-sans-latin.woff2",
  variable: "--font-instrument",
  weight: "400 700",
  display: "swap",
})

const jetbrains = localFont({
  src: "../fonts/jetbrains-mono-latin.woff2",
  variable: "--font-jetbrains",
  weight: "100 800",
  display: "swap",
})

const vazirmatn = localFont({
  src: "../fonts/vazirmatn-arabic.woff2",
  variable: "--font-vazirmatn",
  weight: "100 900",
  display: "swap",
})

export const metadata: Metadata = {
  title: {
    default: "Nocs",
    template: "%s · Nocs",
  },
  description:
    "A self-hosted Markdown workspace for people and agents, with Git history and granular access.",
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const store = await cookies()
  const preference = store.get("nocs_theme")?.value
  const themeClass = preference === "dark" ? "dark" : preference === "light" ? "light" : ""
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrument.variable} ${jetbrains.variable} ${vazirmatn.variable} ${themeClass}`}
    >
      {!themeClass ? (
        <head>
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){try{if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}})();",
            }}
          />
        </head>
      ) : null}
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <Toaster>{children}</Toaster>
      </body>
    </html>
  )
}
