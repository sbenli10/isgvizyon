import { saveAs } from "file-saver";
import {
  getTrainingDayDurationMinutes,
  safeFileName,
  type TrainingAttendanceRecord,
  type TrainingHazardClass,
} from "@/lib/trainingAttendance";

const formatDateTR = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("tr-TR");
};

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!remainder) return `${hours} saat`;
  return `${hours} saat ${remainder} dk`;
};

export async function createTrainingAttendanceWordBlob(
  record: TrainingAttendanceRecord,
  hazardClass?: TrainingHazardClass | null,
) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    PageNumber,
    PageOrientation,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableLayoutType,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
  } = await import("docx");

  const border = { style: BorderStyle.SINGLE, size: 6, color: "B8C2D1" } as const;
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
  const headerFill = "17324D";
  const sectionFill = "E8F1F7";

  const paragraph = (text: string, options: { bold?: boolean; size?: number; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
    new Paragraph({
      alignment: options.align,
      spacing: { after: 0, before: 0, line: 240 },
      children: [new TextRun({ text, bold: options.bold, size: options.size || 18, color: options.color || "000000", font: "Arial" })],
    });

  const cell = (
    text: string,
    options: { bold?: boolean; width?: number; fill?: string; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; colSpan?: number } = {},
  ) =>
    new TableCell({
      columnSpan: options.colSpan,
      width: options.width ? { size: options.width, type: WidthType.PERCENTAGE } : undefined,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 90, bottom: 90, left: 110, right: 110 },
      shading: options.fill ? { fill: options.fill } : undefined,
      children: [paragraph(text, { bold: options.bold, color: options.color, align: options.align })],
    });

  const table = (rows: InstanceType<typeof TableRow>[], widths?: number[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders,
      columnWidths: widths,
      rows,
    });

  const title = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 180 },
    children: [new TextRun({ text: "EĞİTİM KATILIM FORMU", bold: true, size: 30, font: "Arial", color: "000000" })],
  });

  const informationTable = table([
    new TableRow({ children: [cell("Firma", { bold: true, fill: sectionFill, width: 18 }), cell(record.companyName || "-", { width: 32 }), cell("Tehlike sınıfı", { bold: true, fill: sectionFill, width: 18 }), cell(hazardClass || "-", { width: 32 })] }),
    new TableRow({ children: [cell("Eğitim", { bold: true, fill: sectionFill }), cell(record.title || "-"), cell("Toplam süre", { bold: true, fill: sectionFill }), cell(`${record.durationHours} ders saati`)] }),
    new TableRow({ children: [cell("Tür / yöntem", { bold: true, fill: sectionFill }), cell(`${record.trainingType} / ${record.trainingMethod}`), cell("Eğitim yeri", { bold: true, fill: sectionFill }), cell(record.location || "-")] }),
    new TableRow({ children: [cell("Eğitmenler", { bold: true, fill: sectionFill }), cell(record.trainerNames.join(", ") || "-", { colSpan: 3 })] }),
  ]);

  const dayRows = [
    new TableRow({
      tableHeader: true,
      children: ["Gün", "Tarih", "Saat", "Süre", "Eğitmen"].map((label, index) => cell(label, { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: [8, 18, 18, 14, 42][index] })),
    }),
    ...record.days.map((day, index) => new TableRow({
      cantSplit: true,
      children: [
        cell(String(index + 1), { align: AlignmentType.CENTER }),
        cell(formatDateTR(day.trainingDate), { align: AlignmentType.CENTER }),
        cell(`${day.startTime || "-"} - ${day.endTime || "-"}`, { align: AlignmentType.CENTER }),
        cell(formatMinutes(getTrainingDayDurationMinutes(day)), { align: AlignmentType.CENTER }),
        cell(day.trainerName || record.trainerNames[0] || "-"),
      ],
    })),
  ];

  const topicRows = [
    new TableRow({
      tableHeader: true,
      children: ["Gün", "Eğitim konusu", "Süre"].map((label, index) => cell(label, { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: [10, 72, 18][index] })),
    }),
    ...record.days.flatMap((day, dayIndex) => day.topics.map((topic) => new TableRow({
      cantSplit: true,
      children: [
        cell(String(dayIndex + 1), { align: AlignmentType.CENTER }),
        cell(topic.title),
        cell(formatMinutes(Number(topic.durationMinutes || 0)), { align: AlignmentType.CENTER }),
      ],
    }))),
  ];

  const dayColumnWidth = Math.max(9, Math.floor(38 / Math.max(record.days.length, 1)));
  const participantRows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("No", { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: 5 }),
        cell("Ad Soyad", { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: 24 }),
        cell("T.C. Kimlik No", { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: 17 }),
        cell("Görevi", { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: 16 }),
        ...record.days.map((day, index) => cell(`${index + 1}. Gün\n${formatDateTR(day.trainingDate)}\nİmza`, { bold: true, fill: headerFill, color: "FFFFFF", align: AlignmentType.CENTER, width: dayColumnWidth })),
      ],
    }),
    ...record.participants.map((participant, index) => new TableRow({
      cantSplit: true,
      children: [
        cell(String(index + 1), { align: AlignmentType.CENTER }),
        cell(participant.fullName),
        cell(participant.nationalId, { align: AlignmentType.CENTER }),
        cell(participant.jobTitle || participant.department || ""),
        ...record.days.map(() => cell("")),
      ],
    })),
  ];

  const signatureItems = [
    record.documentSettings.safetyExpertSignature ? ["İŞ GÜVENLİĞİ UZMANI", record.trainerNames[0] || "Ad Soyad", "İmza"] : null,
    record.documentSettings.doctorSignature ? ["İŞYERİ HEKİMİ", record.trainerNames[1] || "Ad Soyad", "İmza"] : null,
    record.documentSettings.employerSignature ? ["İŞVEREN / İŞVEREN VEKİLİ", record.trainerNames[2] || "Ad Soyad", "Kaşe / İmza"] : null,
  ].filter(Boolean) as string[][];

  const signatureTable = signatureItems.length
    ? table([
        new TableRow({
          cantSplit: true,
          children: signatureItems.map(([signatureTitle, name, bottom]) => cell(`${signatureTitle}\n\n${name}\n\n${bottom}`, { bold: true, align: AlignmentType.CENTER, width: 100 / signatureItems.length })),
        }),
      ])
    : null;

  const heading = (text: string) => new Paragraph({
    spacing: { before: 220, after: 90 },
    children: [new TextRun({ text, bold: true, size: 21, font: "Arial", color: "000000" })],
  });

  const children = [
    title,
    informationTable,
    heading("Eğitim Günleri"),
    table(dayRows),
    heading("Konu Dağılımı"),
    table(topicRows),
    heading("Katılımcılar"),
    table(participantRows),
    ...(record.description ? [heading("Açıklama"), paragraph(record.description)] : []),
    ...(signatureTable ? [heading("Onaylar"), signatureTable] : []),
  ];

  const document = new Document({
    creator: "İSGVizyon",
    title: `${record.title} Eğitim Katılım Formu`,
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
          margin: { top: 560, right: 560, bottom: 560, left: 560 },
        },
      },
      footers: record.documentSettings.pageNumbers ? {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: "Sayfa ", size: 16, font: "Arial" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, font: "Arial" })],
          })],
        }),
      } : undefined,
      children,
    }],
  });

  return Packer.toBlob(document);
}

export async function generateTrainingAttendanceWord(
  record: TrainingAttendanceRecord,
  hazardClass?: TrainingHazardClass | null,
) {
  const blob = await createTrainingAttendanceWordBlob(record, hazardClass);
  const fileName = `${safeFileName(record.title || "Egitim")}_Katilim_Formu_${safeFileName(record.companyName || "Firma")}_${record.trainingDate || new Date().toISOString().slice(0, 10)}.docx`;
  saveAs(blob, fileName);
  return { blob, fileName };
}
