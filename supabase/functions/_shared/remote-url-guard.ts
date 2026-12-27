const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
]);

export type DnsResolver = (hostname: string, recordType: "A" | "AAAA") => Promise<string[]>;

function normalizeHost(hostname: string) {
  return hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

function isIpv4Literal(host: string): boolean {
  const parts = host.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part));
}

function isPrivateOrReservedIpv4(host: string): boolean {
  if (!isIpv4Literal(host)) return false;
  const octets = host.split(".").map((part) => Number(part));
  if (octets.some((octet) => octet < 0 || octet > 255)) return true;

  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  if (!host.includes(":")) return false;
  const lower = normalizeHost(host);
  if (lower === "::" || lower === "::1") return true;

  const segments = lower.split(":");
  const nonEmptySegments = segments.filter(Boolean);
  if (nonEmptySegments.every((seg) => /^0+$/.test(seg))) return true;
  if (
    nonEmptySegments.length > 0 &&
    nonEmptySegments.slice(0, -1).every((seg) => /^0+$/.test(seg)) &&
    /^0*1$/.test(nonEmptySegments[nonEmptySegments.length - 1])
  ) {
    return true;
  }

  // IPv4-mapped (::ffff:a.b.c.d veya ::ffff:xxxx:yyyy ve 0:0:0:0:0:ffff:... biçimleri)
  if (lower.includes(":ffff:") || lower.startsWith("::ffff:")) {
    const mappedTail = lower.split("ffff:")[1] || "";
    return isPrivateOrReservedIpv4(mappedTail) || mappedTail.includes(":");
  }

  // NAT64 well-known prefix (64:ff9b::/96), discard (100::/64), documentation (2001:db8::/32)
  if (lower.startsWith("64:ff9b:") || lower.startsWith("100::") || lower.startsWith("2001:db8:")) {
    return true;
  }

  const firstSegment = segments[0] || "";
  if (/^(?:fc|fd)[0-9a-f]{0,2}$/.test(firstSegment)) return true;
  if (/^fe[89ab][0-9a-f]?$/.test(firstSegment)) return true;
  if (firstSegment.startsWith("ff")) return true;
  return false;
}

export function isPublicIpAddress(ip: string): boolean {
  const normalized = normalizeHost(ip);
  if (!normalized) return false;
  if (isIpv4Literal(normalized)) {
    return !isPrivateOrReservedIpv4(normalized);
  }
  if (normalized.includes(":")) {
    return !isPrivateOrReservedIpv6(normalized);
  }
  return false;
}

function isBlockedHostname(host: string): boolean {
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;
  // Ham IPv4/IPv6 adresleri dış kaynak entegrasyonu için kabul edilmez (yalnızca izinli DNS alan adları)
  if (isIpv4Literal(host) || host.includes(":")) return true;
  return false;
}

function parseAllowedHosts(allowedHostsRaw?: string | null): string[] {
  return String(allowedHostsRaw || "")
    .split(",")
    .map((entry) => normalizeHost(entry))
    .filter((entry) => {
      if (!entry || entry === "*") return false;
      if (entry.startsWith("*.")) {
        const suffix = entry.slice(2);
        // En az 2 etiketli alan adı zorunlu (ör. *.partner.com); *.com gibi geniş jokerler reddedilir
        if (!suffix || suffix.includes("*") || suffix.split(".").filter(Boolean).length < 2) {
          return false;
        }
        return !isBlockedHostname(suffix);
      }
      if (entry.includes("*")) return false;
      return !isBlockedHostname(entry);
    });
}

function matchesAllowedHost(host: string, allowedHosts: string[]): boolean {
  return allowedHosts.some((pattern) => {
    if (pattern.startsWith("*.")) {
      const suffix = pattern.slice(1);
      return host.endsWith(suffix) && host.length > suffix.length;
    }
    return host === pattern;
  });
}

export function validateRemoteIntegrationUrl(
  baseUrlRaw: string,
  apiPathRaw: string,
  allowedHostsRaw?: string | null,
): URL {
  const allowedHosts = parseAllowedHosts(allowedHostsRaw);
  if (allowedHosts.length === 0) {
    throw new Error(
      "Dış kaynak entegrasyonu için izinli host listesi (ISGKATIP_REMOTE_ALLOWED_HOSTS) yapılandırılmamış.",
    );
  }

  const trimmedBase = String(baseUrlRaw || "").trim();
  if (!trimmedBase) {
    throw new Error("Dış kaynak base_url alanı boş olamaz.");
  }

  let parsedBase: URL;
  try {
    parsedBase = new URL(trimmedBase);
  } catch {
    throw new Error("Dış kaynak base_url geçerli bir URL değil.");
  }

  if (parsedBase.protocol !== "https:") {
    throw new Error("Dış kaynak entegrasyonları yalnızca HTTPS protokolünü kullanabilir.");
  }

  if (parsedBase.port && parsedBase.port !== "443") {
    throw new Error("Dış kaynak entegrasyonları yalnızca standart 443 HTTPS portunu kullanabilir.");
  }

  if (parsedBase.username || parsedBase.password) {
    throw new Error("Dış kaynak URL'si kimlik bilgisi içeremez.");
  }

  const normalizedHost = normalizeHost(parsedBase.hostname);
  if (isBlockedHostname(normalizedHost)) {
    throw new Error("Özel ağ, yerel, ham IP veya kısıtlı adreslere dış kaynak isteği yapılamaz.");
  }

  if (!matchesAllowedHost(normalizedHost, allowedHosts)) {
    throw new Error("Bu dış kaynak adresi izinli host listesinde yer almıyor.");
  }

  const trimmedPath = String(apiPathRaw || "/companies").trim();
  if (
    !trimmedPath ||
    trimmedPath.includes("://") ||
    trimmedPath.includes("\\") ||
    trimmedPath.startsWith("//") ||
    trimmedPath.includes("@")
  ) {
    throw new Error("Dış kaynak api_path değeri geçersiz.");
  }

  const normalizedBase = `${parsedBase.origin}${parsedBase.pathname.replace(/\/+$/, "")}/`;
  const relativePath = trimmedPath.replace(/^\/+/, "");
  const resolvedUrl = new URL(relativePath, normalizedBase);

  if (resolvedUrl.origin !== parsedBase.origin || resolvedUrl.protocol !== "https:") {
    throw new Error("Dış kaynak yolu hedef alan adını değiştiremez.");
  }

  return resolvedUrl;
}

const defaultDnsResolver: DnsResolver = async (hostname, recordType) => {
  const denoRuntime = (globalThis as { Deno?: { resolveDns?: (q: string, t: "A" | "AAAA") => Promise<string[]> } }).Deno;
  if (!denoRuntime?.resolveDns) {
    throw new Error("DNS çözümleyici bu çalışma ortamında kullanılamıyor.");
  }
  return denoRuntime.resolveDns(hostname, recordType);
};

export async function assertResolvedHostIsPublic(
  hostname: string,
  resolveDns: DnsResolver = defaultDnsResolver,
): Promise<string[]> {
  const normalizedHost = normalizeHost(hostname);
  if (isBlockedHostname(normalizedHost)) {
    throw new Error("Kısıtlı veya yerel alan adı için DNS doğrulaması reddedildi.");
  }

  const [aResult, aaaaResult] = await Promise.allSettled([
    resolveDns(normalizedHost, "A"),
    resolveDns(normalizedHost, "AAAA"),
  ]);

  const resolvedIps = [
    ...(aResult.status === "fulfilled" ? aResult.value : []),
    ...(aaaaResult.status === "fulfilled" ? aaaaResult.value : []),
  ];

  if (resolvedIps.length === 0) {
    throw new Error("Dış kaynak alan adı geçerli bir IP adresine çözümlenemedi.");
  }

  for (const ip of resolvedIps) {
    if (!isPublicIpAddress(ip)) {
      throw new Error("Dış kaynak alan adı özel veya kısıtlı bir IP adresine çözümlendi (SSRF engellendi).");
    }
  }

  return resolvedIps;
}
