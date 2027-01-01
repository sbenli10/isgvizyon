export function complianceScore(stats: { companies: number | null; employees: number | null; documents: number | null; trainings: number | null; risks: number | null }) {
  const { companies, employees, documents, trainings, risks } = stats;
  if (companies === null || employees === null || documents === null || trainings === null || risks === null) return null;
  if (companies === 0) return 0;
  return Math.max(0, Math.min(100, Math.round(
    Math.min(35, documents * 4) + Math.min(25, employees * 2) + Math.min(20, trainings * 3) + Math.min(20, risks * 3)
  )));
}

export function documentDates(rows: { valid_until?: string | null; company_id?: string }[], today: string) {
  const end = new Date(today + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + 30);
  const through = end.toISOString().slice(0, 10);
  const dated = rows.flatMap(row => {
    const date = row.valid_until?.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > through) return [];
    return [{ date, companyId: row.company_id, expired: date < today }];
  }).sort((a, b) => a.date.localeCompare(b.date));
  return { dated, expired: dated.filter(row => row.expired).length, upcoming: dated.filter(row => !row.expired).length };
}
