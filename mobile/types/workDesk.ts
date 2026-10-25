export type WorkDeskMetric = { todayTasks:number; todayVisits:number; upcomingCapas:number; activeInspections:number };
export type WorkDeskItemKind = "task"|"visit"|"capa"|"inspection"|"incident_action";
export type WorkDeskItem = { id:string; kind:WorkDeskItemKind; title:string; companyId:string|null; companyName:string|null; dueAt:string|null; status:string; priority:string|null };
export type WorkDeskCompany = { id:string; canonicalCompanyId:string|null; name:string; city:string|null; todayCount:number; openCapaCount:number; criticalRiskCount:number; nextActionAt:string|null };
export type WorkDeskPayload = { serverNow:string; serverDate:string; metrics:WorkDeskMetric; today:WorkDeskItem[]; upcoming:WorkDeskItem[]; overdue:WorkDeskItem[]; companies:WorkDeskCompany[]; companyTotal:number };
export type WorkDeskDraft = { id:string; kind:"inspection"|"risk"|"capa"|"ai-capa"|"visit"|"incident"|"ppe-delivery"|"ppe-inspection"; title:string; updatedAt:string; route:string };
