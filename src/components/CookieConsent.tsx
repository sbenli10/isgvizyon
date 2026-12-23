import { useState, useEffect } from "react";
import { Cookie, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

const CONSENT_KEY = "isgvizyon-cookie-consent";
const LEGACY_CONSENT_KEY = "denetron-cookie-consent";

type ConsentState = "accepted" | "rejected" | null;

function readStoredConsent(): ConsentState {
  const stored = (localStorage.getItem(CONSENT_KEY) || localStorage.getItem(LEGACY_CONSENT_KEY)) as ConsentState;
  return stored === "accepted" || stored === "rejected" ? stored : null;
}

export function getCookieConsent(): ConsentState {
  if (typeof window === "undefined") return null;
  return readStoredConsent();
}

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!readStoredConsent()) {
      const timer = setTimeout(() => setVisible(true), 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const persist = (value: Exclude<ConsentState, null>) => {
    localStorage.setItem(CONSENT_KEY, value);
    localStorage.setItem(LEGACY_CONSENT_KEY, value);
    setVisible(false);
    window.dispatchEvent(new CustomEvent("isgvizyon-cookie-consent", { detail: value }));
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[60] border-t border-border bg-card/95 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md" role="dialog" aria-labelledby="cookie-consent-title">
      <div className="mx-auto max-w-5xl px-4 py-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Cookie className="h-4 w-4 text-primary" />
            </div>
            <div className="space-y-1">
              <p id="cookie-consent-title" className="text-sm font-medium text-foreground">Çerez ve Veri Bildirimi</p>
              <p className="text-xs text-muted-foreground">
                Platformumuz, deneyiminizi iyileştirmek ve hizmetlerimizi sunmak için çerezler kullanmaktadır.
                KVKK kapsamında verilerinizin işlenmesini kabul edebilir veya reddedebilirsiniz.{" "}
                <button
                  onClick={() => navigate("/privacy-policy#cerez")}
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Çerez Politikası
                </button>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:shrink-0">
            <Button variant="outline" onClick={() => persist("rejected")} className="min-h-11">
              Reddet
            </Button>
            <Button onClick={() => persist("accepted")} className="min-h-11">
              <Shield className="mr-1.5 h-3 w-3" />
              Kabul Et
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
