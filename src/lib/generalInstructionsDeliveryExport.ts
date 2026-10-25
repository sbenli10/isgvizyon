import { saveAs } from "file-saver";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";

const TEMPLATE_PATH = "/templates/GENEL_TALIMATLAR_TESLIM_TUTANAGI.docx";
const WORD_NAMESPACE = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

export type GeneralInstructionsDeliveryPayload = {
  companyName: string;
  safetySpecialistName: string;
  safetySpecialistCertificateNo: string;
  deliveredBy: string;
  receivedBy: string;
  deliveryDate: string;
};

const cleanText = (value?: string | null) => (value || "").replace(/\s+/g, " ").trim();

const formatDateTR = (value?: string | null) => {
  const cleaned = cleanText(value);
  if (!cleaned) return "";
  const date = new Date(cleaned);
  if (Number.isNaN(date.getTime())) return cleaned;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
};

const slugifyTR = (value?: string | null) =>
  cleanText(value)
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "firma";

const createWordElement = (document: XMLDocument, tagName: string) =>
  document.createElementNS(WORD_NAMESPACE, `w:${tagName}`);

const getWordElements = (root: XMLDocument | Element, tagName: string) => {
  const namespaced = Array.from(root.getElementsByTagNameNS(WORD_NAMESPACE, tagName));
  return namespaced.length > 0 ? namespaced : Array.from(root.getElementsByTagName(`w:${tagName}`));
};

const getParagraphText = (paragraph: Element) =>
  getWordElements(paragraph, "t")
    .map((node) => node.textContent || "")
    .join("");

const setParagraphText = (document: XMLDocument, paragraph: Element | undefined, text: string) => {
  if (!paragraph) return;

  Array.from(paragraph.childNodes).forEach((child) => {
    const isParagraphProperties = child.nodeType === Node.ELEMENT_NODE && (child as Element).localName === "pPr";
    if (!isParagraphProperties) paragraph.removeChild(child);
  });

  const lines = text.split("\n");
  lines.forEach((line, index) => {
    const run = createWordElement(document, "r");
    const textNode = createWordElement(document, "t");
    textNode.setAttribute("xml:space", "preserve");
    textNode.textContent = line;
    run.appendChild(textNode);
    paragraph.appendChild(run);
    if (index < lines.length - 1) run.appendChild(createWordElement(document, "br"));
  });
};

const getRows = (table?: Element) =>
  table ? getWordElements(table, "tr") : [];

const getCells = (row?: Element) =>
  row ? getWordElements(row, "tc") : [];

const setCellText = (document: XMLDocument, cell: Element | undefined, text: string) => {
  if (!cell) return;
  const paragraph = getWordElements(cell, "p")[0];
  setParagraphText(document, paragraph, text);
};

const prepareTemplatePlaceholders = (zip: PizZip) => {
  const documentFile = zip.file("word/document.xml");
  if (!documentFile) throw new Error("Talimat teslim tutanağı şablonu okunamadı.");

  const parser = new DOMParser();
  const xmlDocument = parser.parseFromString(documentFile.asText(), "application/xml");
  const paragraphs = getWordElements(xmlDocument, "p");
  const statement = paragraphs.find((paragraph) => getParagraphText(paragraph).includes("için İş Güvenliği Uzmanı"));

  setParagraphText(
    xmlDocument,
    statement,
    "{companyName} için İş Güvenliği Uzmanı {safetySpecialistDisplay} tarafından hazırlanmış olan dosya, bilgi ve belgeler ekte sunulmuş ve bu tutanakla ilgili kişiye {deliveryDate} tarihinde elden teslim edilmiştir.",
  );

  const signatureTable = getWordElements(xmlDocument, "tbl")[0];
  const signatureRows = getRows(signatureTable);
  const signatureCells = getCells(signatureRows[1]);
  setCellText(xmlDocument, signatureCells[0], "{deliveredBy}\nİş Güvenliği Uzmanı");
  setCellText(xmlDocument, signatureCells[1], "{receivedBy}\nİşveren / İşveren Vekili");

  zip.file("word/document.xml", new XMLSerializer().serializeToString(xmlDocument));
};

export async function generateGeneralInstructionsDeliveryDocx(payload: GeneralInstructionsDeliveryPayload) {
  const response = await fetch(TEMPLATE_PATH);
  if (!response.ok) throw new Error("Genel talimatlar teslim tutanağı şablonu bulunamadı.");

  const templateBytes = await response.arrayBuffer();
  const zip = new PizZip(templateBytes);
  prepareTemplatePlaceholders(zip);

  const certificateNo = cleanText(payload.safetySpecialistCertificateNo);
  const specialistName = cleanText(payload.safetySpecialistName);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
  });

  try {
    doc.render({
      companyName: cleanText(payload.companyName),
      safetySpecialistDisplay: certificateNo ? `${specialistName} (Belge No: ${certificateNo})` : specialistName,
      deliveredBy: cleanText(payload.deliveredBy) || specialistName,
      receivedBy: cleanText(payload.receivedBy),
      deliveryDate: formatDateTR(payload.deliveryDate),
    });
  } catch (error) {
    console.error("General instructions delivery template render error", error);
    throw new Error("Talimatlar teslim tutanağı oluşturulamadı.");
  }

  const blob = doc.getZip().generate({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const fileName = `talimatlar-teslim-tutanagi-${slugifyTR(payload.companyName)}-${new Date().toISOString().slice(0, 10)}.docx`;
  saveAs(blob, fileName);
  return { blob, fileName };
}
