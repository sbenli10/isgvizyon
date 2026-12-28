export type SuggestionPriority = "Yüksek Öncelik" | "Orta Öncelik" | "Bilgilendirme" | "Genel";

export interface SuggestionCatalogItem {
  id: string;
  category: string;
  subCategory: string;
  priority: SuggestionPriority;
  finding: string;
  suggestion: string;
  legalReference: string;
  tags: string[];
}
