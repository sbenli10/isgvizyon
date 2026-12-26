export function buildCertificateLogoPath(userId: string, fileName: string) {
  const safeUserId = userId.trim();
  if (!safeUserId) {
    throw new Error("Oturum gerekli");
  }
  // Keep the legacy `logos/` prefix so uploads still work before the Phase 2.2
  // storage migration is approved, while the second segment scopes the object.
  return `logos/${safeUserId}/${fileName}`;
}
