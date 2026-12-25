export default function manifest() {
  return {
    name: "Silver Red Store",
    short_name: "Silver Store",
    description: "Apps & games, direct from Silverbyte Studio.",
    id: "/appstore",
    start_url: "/appstore",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#2b1f1a",
    theme_color: "#2b1f1a",
    categories: ["utilities", "games", "shopping"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Search Apps",
        short_name: "Search",
        description: "Search apps and games in Silver Red Store",
        url: "/search",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
