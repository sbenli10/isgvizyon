export function maskIdentity(value?: string | null) {
  if (!value?.trim()) return "—";
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 ? "•••••••••" + digits.slice(-2) : "•••••••••••";
}

export function redactIdentity(message: string) {
  return message.replace(/\d(?:[\s.-]*\d){10}/g, "•••••••••••");
}
