export type RecordStatus = "all" | "active" | "inactive";

export type DirectoryFilters = {
  search: string;
  status: RecordStatus;
};

export type PageResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

export type CompanySummary = {
  id: string;
  name: string;
  is_active: boolean | null;
  city: string | null;
  industry: string | null;
  industry_sector: string | null;
  hazard_class: string | null;
  employee_count: number | null;
  updated_at: string | null;
};

export type CompanyDetail = CompanySummary & {
  address: string | null;
  phone: string | null;
  email: string | null;
  created_at: string | null;
};

export type EmployeeSummary = {
  id: string;
  company_id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  job_title: string | null;
  department: string | null;
  is_active: boolean | null;
  start_date: string | null;
  updated_at: string | null;
};

export type EmployeeDetail = EmployeeSummary & {
  email: string | null;
  phone: string | null;
  employment_type: string | null;
  end_date: string | null;
  created_at: string | null;
  company_name: string;
};
