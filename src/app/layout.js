import "./globals.css";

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
};

export const viewport = {
  themeColor: "#2b1f1a",
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
