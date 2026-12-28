import type { Database } from "@/integrations/supabase/types";

export type LibraryTab = "topics" | "official" | "archive";
export type CollectionRow = Database["public"]["Tables"]["library_collections"]["Row"];
export type ItemRow = Database["public"]["Tables"]["library_items"]["Row"];
export type HazardRow = Database["public"]["Tables"]["safety_library"]["Row"];

export const isArchiveTab = (tab: LibraryTab) => tab === "archive";

export interface ArchiveFile {
  name: string;
  path: string;
  displayName: string;
  created_at: string;
  size: number;
}

export interface ArchiveCompany {
  id: string;
  name: string;
  taxNumber: string | null;
  address: string | null;
  city: string | null;
}

export interface LibraryCollection {
  id: string;
  slug: string;
  title: string;
  description: string;
  collectionType: string;
  isOfficial: boolean;
}

export interface LibraryItem {
  id: string;
  title: string;
  summary: string;
  body: string;
  itemType: string;
  sector: string;
  audience: string;
  sourceName: string;
  sourceUrl: string;
  fileUrl: string;
  publishedYear?: number | null;
  isOfficial: boolean;
  tags: string[];
  collectionSlug: string;
  collectionTitle: string;
  prevention?: string;
  regulation?: string;
}

export const emptyItemForm = {
  collectionId: "",
  itemType: "guide",
  title: "",
  summary: "",
  body: "",
  sourceName: "",
  sourceUrl: "",
  sector: "",
  audience: "",
  publishedYear: "",
  tags: "",
};

export const fallbackCollections: LibraryCollection[] = [
  {
    id: "topic-guides",
    slug: "topic-guides",
    title: "Konu rehberleri",
    description: "Sahada hızlı başvuru için konu bazlı kısa İSG özetleri.",
    collectionType: "topics",
    isOfficial: false,
  },
  {
    id: "official-publications",
    slug: "official-publications",
    title: "Resmi yayınlar",
    description: "Resmi kaynak bağlantılarıyla afiş, broşür ve yayın arşivi.",
    collectionType: "official_publications",
    isOfficial: true,
  },
  {
    id: "internal-archive",
    slug: "internal-archive",
    title: "Kurum içi dokümanlar",
    description: "Prosedür, talimat, form ve kurum içi kayıt arşivi.",
    collectionType: "internal_archive",
    isOfficial: false,
  },
];

export const fallbackOfficialItems: LibraryItem[] = [
  {
    id: "official-main-catalog",
    title: "İş sağlığı ve güvenliği genel müdürlüğü yayınlar ve afişler arşivi",
    summary:
      "Resmi afiş, broşür, dergi, kitap ve diğer yayınların toplu erişim sayfası.",
    body: "Resmi yayınların listelendiği ana kaynak kayıt. Mümkün olduğunda içerikleri resmi kaynaktan açın.",
    itemType: "link",
    sector: "Genel",
    audience: "Tüm kullanıcılar",
    sourceName:
      "T.C. Çalışma ve Sosyal Güvenlik Bakanlığı İş Sağlığı ve Güvenliği Genel Müdürlüğü",
    sourceUrl: "https://www.csgb.gov.tr/isggm/yayinlar-ve-afisler/",
    fileUrl: "",
    publishedYear: 2026,
    isOfficial: true,
    tags: ["resmi yayın", "afiş", "broşür", "dergi"],
    collectionSlug: "official-publications",
    collectionTitle: "Resmi yayınlar",
  },
];

export const getArchiveDisplayName = (storedName: string) => {
  if (!storedName.includes("__")) return storedName;
  const parts = storedName.split("__");
  return parts.slice(1).join("__") || storedName;
};

export const getTypeLabel = (value: string) => {
  switch (value) {
    case "topic":
      return "Konu kartı";
    case "poster":
      return "Afiş";
    case "guide":
      return "Rehber";
    case "book":
      return "Kitap";
    case "magazine":
      return "Dergi";
    case "brochure":
      return "Broşür";
    case "procedure":
      return "Prosedür";
    case "form":
      return "Form";
    case "regulation":
      return "Mevzuat";
    case "link":
      return "Bağlantı";
    default:
      return "Kayıt";
  }
};

export const normalizeCollections = (rows: CollectionRow[]): LibraryCollection[] =>
  rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description || "",
    collectionType: row.collection_type,
    isOfficial: row.is_official,
  }));

export const normalizeItems = (
  rows: ItemRow[],
  collections: LibraryCollection[],
): LibraryItem[] => {
  const collectionMap = new Map(collections.map((item) => [item.id, item]));
  return rows.map((row) => {
    const collection = row.collection_id ? collectionMap.get(row.collection_id) : undefined;
    return {
      id: row.id,
      title: row.title,
      summary: row.summary || "Özet girilmemiş.",
      body: row.body || "Detay açıklaması girilmemiş.",
      itemType: row.item_type,
      sector: row.sector || "Genel",
      audience: row.audience || "Genel kullanım",
      sourceName: row.source_name || "Kurum içi bilgi merkezi",
      sourceUrl: row.source_url || "",
      fileUrl: row.file_url || "",
      publishedYear: row.published_year,
      isOfficial: row.is_official,
      tags: row.tags || [],
      collectionSlug: collection?.slug || "uncategorized",
      collectionTitle: collection?.title || "Diğer kayıtlar",
    };
  });
};

export const normalizeLegacyHazards = (rows: HazardRow[]): LibraryItem[] =>
  rows.map((row) => ({
    id: row.id,
    title: row.hazard_name,
    summary: row.prevention_text,
    body: row.details || "Detay açıklaması girilmemiş.",
    itemType: "topic",
    sector: row.category_label,
    audience: "İş güvenliği uzmanı ve saha sorumlusu",
    sourceName: "Kurum içi tehlike kaydı",
    sourceUrl: "",
    fileUrl: "",
    publishedYear: null,
    isOfficial: false,
    tags: [row.category_label, row.risk_level || "risk"],
    collectionSlug: "topic-guides",
    collectionTitle: "Konu rehberleri",
    prevention: row.prevention_text,
    regulation: row.regulation || "Belirtilmemiş",
  }));
