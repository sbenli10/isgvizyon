import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_ORIGIN = "https://www.isgvizyon.com";

const ROUTE_TITLES: Array<{ match: string; title: string }> = [
  { match: "/landing/product", title: "Ürün" },
  { match: "/landing/features", title: "Özellikler" },
  { match: "/landing/flow", title: "İş Akışı" },
  { match: "/landing/trust", title: "Güven" },
  { match: "/landing/pricing", title: "Fiyatlandırma" },
  { match: "/landing/integrations", title: "Entegrasyonlar" },
  { match: "/landing/references", title: "Referanslar" },
  { match: "/landing", title: "İSGVizyon" },
  { match: "/privacy-policy", title: "Gizlilik Politikası" },
  { match: "/firma-girisi", title: "Firma Girişi" },
  { match: "/risk-wizard", title: "Risk Değerlendirme Sihirbazı" },
  { match: "/reports", title: "AI Saha Analizi" },
  { match: "/inspections", title: "Denetimler" },
  { match: "/osgb", title: "OSGB Yönetimi" },
  { match: "/profile", title: "Profil" },
  { match: "/ppe-management", title: "KKD Zimmet" },
  { match: "/health-surveillance", title: "Sağlık Gözetimi" },
  { match: "/is-ilanlari", title: "İş İlanları" },
  { match: "/findings", title: "Saha Bulguları" },
  { match: "/evacuation-editor", title: "Kroki Editörü" },
  { match: "/", title: "Ana Panel" },
];

function titleForPath(pathname: string) {
  const found = ROUTE_TITLES.find((entry) => pathname === entry.match || pathname.startsWith(`${entry.match}/`));
  if (!found) return "İSGVizyon";
  if (found.match === "/landing" || found.match === "/") return found.title === "İSGVizyon" ? "İSGVizyon — İSG ve Saha Denetim Platformu" : `${found.title} | İSGVizyon`;
  return `${found.title} | İSGVizyon`;
}

export function RouteSeo() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname === "/dashboard" ? "/" : location.pathname;
    const canonicalPath = path === "/" ? "/" : path;
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath === "/" ? "/" : canonicalPath}`;
    document.title = titleForPath(path);

    let canonical = document.querySelector("link[rel='canonical']") as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", canonicalUrl);

    const ogUrl = document.querySelector("meta[property='og:url']");
    if (ogUrl) ogUrl.setAttribute("content", canonicalUrl);
  }, [location.pathname]);

  return null;
}
