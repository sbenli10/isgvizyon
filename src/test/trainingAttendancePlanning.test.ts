import { writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  createEmptyTrainingRecord,
  createTrainingDaysFromPreset,
  getRecommendedTrainingDayCount,
  getTrainingHoursForHazardClass,
  redistributeTrainingDays,
  setTrainingStartDate,
} from "@/lib/trainingAttendance";
import { createTrainingAttendanceWordBlob } from "@/lib/trainingAttendanceWordExport";

describe("training attendance planning", () => {
  it("maps hazard classes to the required training hours and suggested days", () => {
    expect(getTrainingHoursForHazardClass("Az Tehlikeli")).toBe(8);
    expect(getTrainingHoursForHazardClass("Tehlikeli")).toBe(12);
    expect(getTrainingHoursForHazardClass("Çok Tehlikeli")).toBe(16);
    expect(getRecommendedTrainingDayCount("Az Tehlikeli")).toBe(2);
    expect(getRecommendedTrainingDayCount("Tehlikeli")).toBe(3);
    expect(getRecommendedTrainingDayCount("Çok Tehlikeli")).toBe(4);
  });

  it.each([
    [8, 2],
    [12, 3],
    [16, 4],
  ])("splits %i hours into %i dated days without losing topics", (hours, dayCount) => {
    const source = createTrainingDaysFromPreset("İŞ SAĞLIĞI ve GÜVENLİĞİ", "2026-11-08", "Uzman", "Salon");
    const originalTopics = source.flatMap((day) => day.topics).map((topic) => topic.title).sort();
    const result = redistributeTrainingDays(source, dayCount, hours, "2026-11-08", "Uzman");

    expect(result).toHaveLength(dayCount);
    expect(result.map((day) => day.trainingDate)).toEqual(
      Array.from({ length: dayCount }, (_, index) => `2026-11-${String(8 + index).padStart(2, "0")}`),
    );
    expect(result.flatMap((day) => day.topics).map((topic) => topic.title).sort()).toEqual(originalTopics);
    expect(result.flatMap((day) => day.topics).reduce((sum, topic) => sum + topic.durationMinutes, 0)).toBe(hours * 60);
  });

  it("updates every visible day when the training start date changes", () => {
    const days = createTrainingDaysFromPreset("İŞ SAĞLIĞI ve GÜVENLİĞİ", "2026-11-08", "", "", 16, 4);
    const shifted = setTrainingStartDate(days, "2026-12-20");
    expect(shifted.map((day) => day.trainingDate)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
  });

  it("creates a Word form containing all four training days", async () => {
    const record = createEmptyTrainingRecord({ full_name: "Ayşe Uzman" });
    record.companyId = "company-1";
    record.companyName = "Örnek Sanayi A.Ş.";
    record.location = "Eğitim Salonu";
    record.durationHours = 16;
    record.days = redistributeTrainingDays(record.days, 4, 16, "2026-11-08", "Ayşe Uzman");
    record.participants = Array.from({ length: 18 }, (_, index) => ({
      id: `participant-${index}`,
      source: "Firma çalışanı" as const,
      fullName: `Katılımcı ${index + 1}`,
      nationalId: `100000000${String(index).padStart(2, "0")}`,
      jobTitle: "Üretim Operatörü",
      department: "Üretim",
      phone: "",
      email: "",
      companyName: record.companyName,
      attendanceStatus: "Katıldı" as const,
      signatureStatus: "Bekliyor" as const,
      certificateStatus: "Bekliyor" as const,
    }));

    const blob = await createTrainingAttendanceWordBlob(record, "Çok Tehlikeli");
    expect(blob.size).toBeGreaterThan(5_000);

    if (process.env.TRAINING_ATTENDANCE_QA_DOCX) {
      await writeFile(process.env.TRAINING_ATTENDANCE_QA_DOCX, Buffer.from(await blob.arrayBuffer()));
    }
  });
});
