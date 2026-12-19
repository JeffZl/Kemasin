import type { MetadataRoute } from "next";

/** Lets the app be installed on phones and desktops (PWA). Served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Kemasin — Manajemen Distribusi",
    short_name: "Kemasin",
    description: "Sistem manajemen distribusi: stok, penjualan, pembelian, dan piutang.",
    lang: "id",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f6f7f9",
    theme_color: "#2563eb",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Buat SO", url: "/penjualan/baru" },
      { name: "Pengiriman", url: "/pengiriman" },
      { name: "Notifikasi", url: "/notifikasi" },
    ],
  };
}
