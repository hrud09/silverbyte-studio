import { Fredoka, Lilita_One, Nunito } from "next/font/google";
import "./globals.css";

const lilitaOne = Lilita_One({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display-loaded",
});

const fredoka = Fredoka({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fredoka-loaded",
});

const nunito = Nunito({
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body-loaded",
});

export const metadata = {
  title: {
    default: "Silverbyte Studio — App Store",
    template: "%s | Silverbyte Studio",
  },
  description: "A personal Apps and Games store by Silverbyte Studio.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://silverbytestudio.com"),
  openGraph: {
    type: "website",
    siteName: "Silverbyte Studio",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
  },
  icons: {
    icon: "/assets/images/favicon.png",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Silver Red Store",
    statusBarStyle: "black-translucent",
  },
  verification: {
    other: {
      "p:domain_verify": "65d3ee41452a335e0d8d32dec593f6dd",
    },
  },
};

export const viewport = {
  themeColor: "#2b1f1a",
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${lilitaOne.variable} ${fredoka.variable} ${nunito.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
