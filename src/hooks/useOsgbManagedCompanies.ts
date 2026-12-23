import { useCallback, useEffect, useState } from "react";
import {
  listOsgbManagedCompanyOptions,
  type OsgbManagedCompanyOption,
} from "@/lib/osgbPlatform";
import { getUserFacingErrorDescription } from "@/lib/userFacingError";

export const useOsgbManagedCompanies = (organizationId: string | null) => {
  const [companies, setCompanies] = useState<OsgbManagedCompanyOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!organizationId) {
      setCompanies([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const rows = await listOsgbManagedCompanyOptions(organizationId);
      setCompanies(rows);
      setError(null);
    } catch (err) {
      setError(getUserFacingErrorDescription(err));
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    companies,
    loading,
    error,
    reload,
  };
};
