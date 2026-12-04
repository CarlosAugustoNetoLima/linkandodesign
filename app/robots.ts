import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/proposta/"] },
    sitemap: "https://linkandodesign.com/sitemap.xml",
  };
}
