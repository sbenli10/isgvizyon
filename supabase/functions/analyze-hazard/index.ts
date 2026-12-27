import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  getGoogleFallbackModel,
  getGoogleLiteModel,
  getGoogleRobustModel,
} from "../_shared/gemini.ts";
import { consumeFeatureOrRespond, finalizeFeatureQuota, type FeatureQuotaLease } from "../_shared/feature_limits.ts";
import { requireUserSecurity, securityErrorResponse } from "../_shared/security.ts";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";

const MAX_PHOTOS = 3;
const TIMEOUT_MS = 55000;
const DELAY_BETWEEN_PHOTOS_MS = 1500;
const MAX_INCOMPLETE_RESPONSE_RETRIES = 2;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const getModelCandidates = () => {
  const primaryModel = getGoogleLiteModel("gemini-1.5-flash");
  const robustModel = getGoogleRobustModel("gemini-1.5-pro");
  const fallbackModel = getGoogleFallbackModel("gemini-2.5-flash");

  return [primaryModel, robustModel, fallbackModel].filter(
    (model, index, list): model is string => Boolean(model) && list.indexOf(model) === index,
  );
};

const shouldRetryProviderStatus = (status: number) => status === 429 || status === 503;

const calculateRiskScore = (probability: number, frequency: number, severity: number) =>
  Number(probability || 0) * Number(frequency || 0) * Number(severity || 0);

const getRiskLevel = (score: number) => {
  if (score >= 400) return "Kritik";
  if (score >= 200) return "Yüksek";
  if (score >= 70) return "Önemli";
  if (score >= 20) return "Düşük";
  return "Kabul Edilebilir";
};

const hasEnoughDetail = (value: unknown, minLength = 40) =>
  typeof value === "string" && value.trim().length >= minLength;

const ensureDetailedText = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;

async function invokeGoogleAIWithRetry({
  requestId,
  apiKey,
  models,
  requestBody,
  context,
}: {
  requestId: string;
  apiKey: string;
  models: string[];
  requestBody: Record<string, unknown>;
  context: string;
}) {
  let lastErrorMessage = "Google AI servisi şu anda yanıt vermiyor.";

  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      console.log(`🚀 [${requestId}] Google AI'a gönderiliyor...`, { context, model, attempt });

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        }
      );

      if (response.ok) {
        const data = await response.json();
        return { data, model };
      }

      const errorText = await response.text();
      lastErrorMessage = errorText;
      console.error(`❌ [${requestId}] HTTP ${response.status}:`, errorText.substring(0, 200));

      if (response.status === 401) {
        throw new Error("Google API Key geçersiz. Lütfen yeni bir API Key oluşturun.");
      }

      if (response.status === 404) {
        console.warn(`⚠️ [${requestId}] Model bulunamadı, sonraki modele geçiliyor: ${model}`);
        break;
      }

      if (shouldRetryProviderStatus(response.status) && attempt < 3) {
        const waitMs = 800 * attempt;
        console.log(`⏳ [${requestId}] Sağlayıcı yoğun, ${waitMs}ms sonra tekrar denenecek...`);
        await delay(waitMs);
        continue;
      }

      if (!shouldRetryProviderStatus(response.status)) {
        break;
      }
    }
  }

  throw new Error(
    `Google AI servisi şu anda yoğun. Sistem tekrar deneme ve yedek model kullanmayı denedi ancak sonuç alamadı. ${lastErrorMessage.substring(0, 220)}`
  );
}

/**
 * ✅ JSON Parse Helper - AI'nın döndürdüğü geçersiz JSON'ları temizler
 */
/**
 * ✅ JSON Parse Helper - Son versiyon (truncated property name desteği)
 */
async function invokeGoogleAIUntilParsed({
  requestId,
  apiKey,
  models,
  requestBody,
  context,
}: {
  requestId: string;
  apiKey: string;
  models: string[];
  requestBody: Record<string, unknown>;
  context: string;
}) {
  let lastError: unknown = null;

  for (let parseAttempt = 1; parseAttempt <= MAX_INCOMPLETE_RESPONSE_RETRIES + 1; parseAttempt++) {
    const { data, model } = await invokeGoogleAIWithRetry({
      requestId,
      apiKey,
      models,
      requestBody,
      context: `${context}-attempt-${parseAttempt}`,
    });

    console.log(`✅ [${requestId}] Yanıt alındı`, { context, model, parseAttempt });
    const contentText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

    try {
      const parsed = parseAIResponse(contentText, requestId);
      return { parsed, model };
    } catch (parseError) {
      lastError = parseError;
      if (parseAttempt <= MAX_INCOMPLETE_RESPONSE_RETRIES) {
        console.warn(`⚠️ [${requestId}] Eksik/yetersiz yanıt, yeniden denenecek...`, {
          context,
          parseAttempt,
          reason: parseError instanceof Error ? parseError.message : String(parseError),
        });
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("AI yanıtı parse edilemedi");
}

function parseAIResponse(contentText: string, requestId: string): any {
  try {
    let cleaned = contentText;
    let responseWasRecovered = false;
    
    // 1. Markdown temizliği
    cleaned = cleaned.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    // 2. JSON objesini bul
    const jsonStart = cleaned.indexOf('{');
    if (jsonStart === -1) {
      throw new Error("JSON formatı bulunamadı");
    }
    
    cleaned = cleaned.substring(jsonStart);
    
    // ✅ 3. Son karakteri kontrol et ve temizle
    // Eğer yarım property name varsa (örn: "frequency) sil
    const lastQuoteIndex = cleaned.lastIndexOf('"');
    if (lastQuoteIndex > 0) {
      const afterLastQuote = cleaned.substring(lastQuoteIndex + 1).trim();
      
      // Son tırnaktan sonra sadece whitespace veya yarım kelime varsa
      if (afterLastQuote.length > 0 && !afterLastQuote.startsWith(':') && !afterLastQuote.startsWith(',') && !afterLastQuote.startsWith('}')) {
        // Bu yarım bir property name, son virgüle kadar kes
        const lastCommaBeforeQuote = cleaned.lastIndexOf(',', lastQuoteIndex);
        if (lastCommaBeforeQuote > 0) {
          cleaned = cleaned.substring(0, lastCommaBeforeQuote);
          responseWasRecovered = true;
        }
      }
    }
    
    // ✅ 4. Açık tırnakları kapat
    const quoteCount = (cleaned.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) {
      console.warn(`⚠️  [${requestId}] Açık tırnak bulundu, kapatılıyor...`);
      cleaned += '"';
      responseWasRecovered = true;
    }
    
    // ✅ 5. Son karakteri kontrol et (tekrar)
    const lastChar = cleaned.trim().slice(-1);
    
    // Virgül ile bitiyorsa sil
    if (lastChar === ',') {
      cleaned = cleaned.trim().slice(0, -1);
      responseWasRecovered = true;
    }
    
    // Başlangıç karakterleriyle bitiyorsa sil
    if (lastChar === '{' || lastChar === '[' || lastChar === ':') {
      const lastComma = cleaned.lastIndexOf(',');
      if (lastComma > 0) {
        cleaned = cleaned.substring(0, lastComma);
        responseWasRecovered = true;
      }
    }
    
    // ✅ 6. JSON kapatma parantezini ekle (yoksa)
    if (!cleaned.trim().endsWith('}')) {
      console.warn(`⚠️  [${requestId}] Yanıt kesik, otomatik tamamlanıyor...`);
      
      // Eksik alanları ekle
      const fieldsToAdd = [];
      
      if (!cleaned.includes('"probability"')) {
        fieldsToAdd.push('"probability": 3');
      }
      if (!cleaned.includes('"frequency"')) {
        fieldsToAdd.push('"frequency": 6');
      }
      if (!cleaned.includes('"severity"')) {
        fieldsToAdd.push('"severity": 15');
      }
      if (!cleaned.includes('"legalReference"')) {
        fieldsToAdd.push('"legalReference": "6331 Sayılı İSG Kanunu"');
      }
      if (!cleaned.includes('"immediateAction"')) {
        fieldsToAdd.push('"immediateAction": "Acil müdahale gerekli"');
      }
      if (!cleaned.includes('"preventiveAction"')) {
        fieldsToAdd.push('"preventiveAction": "Kalıcı önlem alınmalı"');
      }
      if (!cleaned.includes('"justification"')) {
        fieldsToAdd.push('"justification": "Risk analizi yapılmıştır"');
      }
      
      if (fieldsToAdd.length > 0) {
        // Virgül ekle (eğer yoksa)
        const trimmed = cleaned.trim();
        if (!trimmed.endsWith(',') && !trimmed.endsWith('{')) {
          cleaned += ', ';
        } else if (trimmed.endsWith('{')) {
          cleaned += ' ';
        }
        
        cleaned += fieldsToAdd.join(', ');
      }
      
      // Kapanış parantezi ekle
      cleaned += ' }';
      responseWasRecovered = true;
    } else {
      // JSON zaten kapalıysa son } karakterini bul
      const jsonEnd = cleaned.lastIndexOf('}');
      cleaned = cleaned.substring(0, jsonEnd + 1);
    }
    
    // 7. Whitespace temizliği
    cleaned = cleaned.replace(/[\n\r\t]/g, ' ').replace(/\s+/g, ' ');
    
    // 8. Trailing comma temizliği (son kez)
    cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');
    
    console.log(`🔧 [${requestId}] Temizlenmiş JSON (son 200 kar):`, 
      cleaned.length > 200 ? '...' + cleaned.slice(-200) : cleaned);
    
    const parsedResult = JSON.parse(cleaned);
    
    // 9. Zorunlu alanları kontrol et
    if (!parsedResult.hazardDescription) {
      throw new Error("hazardDescription alanı eksik");
    }
    
    // 10. Eksik alanlar için default değerler
    if (!parsedResult.probability) parsedResult.probability = 3;
    if (!parsedResult.frequency) parsedResult.frequency = 6;
    if (!parsedResult.severity) parsedResult.severity = 15;
    if (!parsedResult.legalReference) parsedResult.legalReference = "6331 Sayılı İSG Kanunu";
    parsedResult.immediateAction = ensureDetailedText(
      parsedResult.immediateAction,
      "İlgili alan derhal güvenli hale getirilmeli, yetkisiz erişim sınırlandırılmalı ve geçici koruyucu önlem uygulanmalıdır."
    );
    parsedResult.preventiveAction = ensureDetailedText(
      parsedResult.preventiveAction,
      "Kalıcı düzeltici faaliyet planlanmalı, teknik iyileştirme tamamlanmalı ve sorumlu kişi ile termin tarihi tanımlanmalıdır."
    );
    parsedResult.justification = ensureDetailedText(
      parsedResult.justification,
      "Risk değerlendirmesi mevcut maruziyet, olası sonuç ve sahadaki kontrol eksiklikleri birlikte değerlendirilerek oluşturulmuştur."
    );
    
    // 11. Tip kontrolü
    parsedResult.riskScore = typeof parsedResult.riskScore === 'number' 
      ? parsedResult.riskScore 
      : parseFloat(parsedResult.riskScore) || (parsedResult.probability * parsedResult.frequency * parsedResult.severity);
    
    parsedResult.probability = typeof parsedResult.probability === 'number' 
      ? parsedResult.probability 
      : parseFloat(parsedResult.probability) || 3;
    
    parsedResult.frequency = typeof parsedResult.frequency === 'number' 
      ? parsedResult.frequency 
      : parseFloat(parsedResult.frequency) || 6;
    
    parsedResult.severity = typeof parsedResult.severity === 'number' 
      ? parsedResult.severity 
      : parseFloat(parsedResult.severity) || 15;
    
    parsedResult.riskScore = calculateRiskScore(
      parsedResult.probability,
      parsedResult.frequency,
      parsedResult.severity,
    );
    parsedResult.riskLevel = getRiskLevel(parsedResult.riskScore);
    
    if (!hasEnoughDetail(parsedResult.hazardDescription, 80)) {
      throw new Error("AI yanıtı eksik veya yetersiz detayda geldi");
    }
    
    // 12. Risk seviyesi hesapla (eksikse)
    if (!parsedResult.riskLevel) {
      const score = parsedResult.riskScore;
      if (score >= 400) parsedResult.riskLevel = "Kritik";
      else if (score >= 200) parsedResult.riskLevel = "Yüksek";
      else if (score >= 70) parsedResult.riskLevel = "Önemli";
      else if (score >= 20) parsedResult.riskLevel = "Düşük";
      else parsedResult.riskLevel = "Kabul Edilebilir";
    }
    
    if (
      responseWasRecovered ||
      !hasEnoughDetail(parsedResult.immediateAction, 60) ||
      !hasEnoughDetail(parsedResult.preventiveAction, 60) ||
      !hasEnoughDetail(parsedResult.justification, 60)
    ) {
      parsedResult.analysisError = "AI yanıtı kısmen eksikti; içerik sistem tarafından güvenli varsayılan metinlerle tamamlandı.";
    }

    return parsedResult;
    
  } catch (parseError: any) {
    console.error(`❌ [${requestId}] JSON Parse Hatası:`, parseError.message);
    console.error(`📄 [${requestId}] Ham İçerik (son 300 kar):`, 
      contentText.length > 300 ? '...' + contentText.slice(-300) : contentText);
    
    // ✅ En son çare: Manuel cleanup ve yeniden dene
    try {
      console.warn(`🔧 [${requestId}] Son çare temizliği deneniyor...`);
      
      let lastResort = contentText;
      
      // JSON'u bul
      const start = lastResort.indexOf('{');
      if (start === -1) throw new Error("JSON bulunamadı");
      
      lastResort = lastResort.substring(start);
      
      // Son property'yi bul ve sil
      const lastComma = lastResort.lastIndexOf(',');
      if (lastComma > 0) {
        lastResort = lastResort.substring(0, lastComma);
      }
      
      // Kapat
      if (!lastResort.trim().endsWith('}')) {
        lastResort += ' }';
      }
      
      const desperate = JSON.parse(lastResort);
      
      // Eksik alanları doldur
      if (!desperate.hazardDescription) {
        desperate.hazardDescription = "Görseldeki uygunsuzluk tam olarak çözümlenemedi. Sahanın yerinde incelenmesi ve tehlike kaynağının manuel olarak doğrulanması önerilir.";
      }
      if (!desperate.probability) desperate.probability = 3;
      if (!desperate.frequency) desperate.frequency = 6;
      if (!desperate.severity) desperate.severity = 15;
      if (!desperate.legalReference) desperate.legalReference = "6331 Sayılı İSG Kanunu";
      desperate.immediateAction = ensureDetailedText(
        desperate.immediateAction,
        "Alan geçici olarak güvenli hale getirilmeli, yetkisiz erişim önlenmeli ve ilgili tehlike kaynağı için acil kontrol yapılmalıdır."
      );
      desperate.preventiveAction = ensureDetailedText(
        desperate.preventiveAction,
        "Kalıcı önlem planı oluşturulmalı, teknik düzeltme uygulanmalı ve sahada tekrar kontrol ile kayıt altına alınmalıdır."
      );
      desperate.justification = ensureDetailedText(
        desperate.justification,
        "AI yanıtı kesik geldiği için sonuç güvenli varsayılan metinlerle tamamlandı; kesin değerlendirme için saha doğrulaması gereklidir."
      );
      desperate.riskScore = calculateRiskScore(desperate.probability, desperate.frequency, desperate.severity);
      desperate.riskLevel = getRiskLevel(desperate.riskScore);
      desperate.analysisError = "AI yanıtı kesik geldi; içerik sistem tarafından kurtarıldı ve güvenli varsayılan metinlerle tamamlandı.";
      
      console.log(`✅ [${requestId}] Son çare başarılı!`);
      return desperate;
      
    } catch (desperateError) {
      throw new Error(`JSON parse hatası: ${parseError.message}`);
    }
  }
}
serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    await requireUserSecurity(req, { functionName: "analyze-hazard", maxBodyBytes: 15 * 1024 * 1024, rateLimit: 12 });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  const requestId = crypto.randomUUID().substring(0, 8);
  console.log(`\n🆔 [${requestId}] ===== YENİ ANALIZ İSTEĞİ =====`);

  try {
    let quotaLease: FeatureQuotaLease | null = null;
    const limitResponse = await consumeFeatureOrRespond(req, "ai.risk_generation_monthly", 1, 0, {
      onLease: (lease) => {
        quotaLease = lease;
      },
    });
    if (limitResponse) return limitResponse;
    return await finalizeFeatureQuota(quotaLease, async () => {
    const body = await req.json();
    const hazardDescription = body.hazardDescription || "";
    const images = body.images || [];

    console.log(`📊 [${requestId}] Gelen Veri:`, {
      hazardLength: hazardDescription.length,
      imageCount: images.length,
    });

    // ✅ Validasyon
    if (!hazardDescription.trim() && images.length === 0) {
      console.error(`❌ [${requestId}] Validasyon hatası: Boş istek`);
      return new Response(
        JSON.stringify({ error: "Tehlike açıklaması veya görsel zorunludur." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (images.length > MAX_PHOTOS) {
      console.error(`❌ [${requestId}] Limit aşımı: ${images.length} > ${MAX_PHOTOS}`);
      return new Response(
        JSON.stringify({ 
          error: `⚠️ Maksimum ${MAX_PHOTOS} fotoğraf yüklenebilir.` 
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ✅ Environment Variables
    const GOOGLE_API_KEY = Deno.env.get("GOOGLE_API_KEY");
    const MODEL_CANDIDATES = getModelCandidates();
    const GOOGLE_MODEL = MODEL_CANDIDATES[0];

    if (!GOOGLE_API_KEY) {
      console.error(`❌ [${requestId}] GOOGLE_API_KEY bulunamadı!`);
      throw new Error("GOOGLE_API_KEY ortam değişkeni ayarlanmamış. Lütfen Supabase Dashboard'dan secret ekleyin.");
    }

    // ✅ API Key format kontrolü
    if (!GOOGLE_API_KEY.startsWith("AIza")) {
      console.error(`❌ [${requestId}] Geçersiz API Key formatı`);
      throw new Error("Google API Key geçersiz format. Lütfen AI Studio'dan yeni key alın.");
    }

    console.log(`🤖 [${requestId}] Birincil model: ${GOOGLE_MODEL}`);
    console.log(`🪜 [${requestId}] Model zinciri:`, MODEL_CANDIDATES);

    const systemPrompt = `Sen 20 yıl sahada çalışmış, sertifikalı A Sınıfı İş Güvenliği Uzmanısın. Türkiye İSG mevzuatına hakimsin ve Fine-Kinney risk değerlendirmesinde uzmansın.

## 🎯 GÖREVIN
Verilen fotoğraf ve/veya açıklamayı analiz edip Fine-Kinney metodolojisi ile risk değerlendirmesi yap.

## 📊 FİNE-KINNEY KRİTERLERİ (DİKKATLE UYGULA)

### Olasılık (O):
- 0.2 = Neredeyse imkansız (yılda 1'den az)
- 0.5 = Oldukça düşük ihtimal (yılda 1-2)
- 1 = Nadir (ayda 1)
- 3 = Ara sıra (haftada 1)
- 6 = Muhtemel (günde 1)
- 10 = Kesin (sürekli)

### Frekans (F):
- 0.5 = Çok nadir maruz kalma (yılda 1)
- 1 = Nadir (ayda 1)
- 2 = Ara sıra (haftada 1)
- 3 = Düzenli (günde 1)
- 6 = Sık (saatte 1)
- 10 = Sürekli maruz kalma

### Şiddet (Ş):
- 1 = Çizik, ilk yardım gerektirmeyen
- 3 = Hafif yaralanma, ilk yardım
- 7 = Önemli yaralanma, iş kaybı
- 15 = Ağır yaralanma, sakatlık
- 40 = Bir kişi ölüm, birden fazla ağır yaralanma
- 100 = Birden fazla kişi ölüm

### Risk Skoru = O × F × Ş

### Risk Seviyesi:
- 0-19: "Kabul Edilebilir"
- 20-69: "Düşük"
- 70-199: "Önemli"
- 200-399: "Yüksek"
- 400+: "Kritik"

## 📜 YASAL ATIF REHBERİ
Analizinde şu mevzuatlardan uygun olanını kullan:
- Elektrik: "Elektrik İç Tesisleri Yönetmeliği (EITR)"
- Genel güvenlik: "6331 Sayılı İSG Kanunu"
- Yangın: "Binaların Yangından Korunması Hakkında Yönetmelik"
- Gaz/LPG: "LPG Piyasası Kanunu ve Yönetmelikleri"
- Yüksekte çalışma: "Yüksekte Çalışmalarda Sağlık ve Güvenlik Önlemleri Yönetmeliği"
- Makine güvenliği: "Makine Emniyeti Yönetmeliği"
- KKD: "Kişisel Koruyucu Donanımlar Yönetmeliği"

## 🎓 ANALİZ KURALLARI

1. **Fotoğrafı dikkatlice incele**: Görünen her tehlikeyi belirle
2. **Gerçekçi skorla**: Abartma veya küçümseme
3. **Somut ol**: "Elektrik riski" değil → "Açık pano nedeniyle 380V gerilime temas riski"
4. **Hemen ve kalıcı ayır**: 
   - Hemen = Bugün yapılacak geçici önlem
   - Kalıcı = Sistemsel, mühendislik çözümü
5. **Yasal atfı doğru yap**: Tehlikenin türüne uygun mevzuatı belirt
6. **Detay seviyesi yüksek olsun**:
   - hazardDescription en az 2 cümle ve sahadaki kök riski açıkça anlatsın
   - immediateAction en az 3 somut adım içersin
   - preventiveAction en az 3 kalıcı/kurumsal önlem içersin
   - justification yalnızca skor açıklaması değil, maruziyet biçimi ve olası sonuç zincirini de anlatsın
7. **Kopya ve kısa cevap verme**: Genel cümleler yerine sahaya uyarlanmış teknik ifade kullan

## ⚠️ KRİTİK: SADECE JSON DÖNDÜR

Yanıtın MUTLAKA şu formatta olmalı (başka hiçbir şey yazma):

{
  "hazardDescription": "Somut, teknik tehlike tanımı (ne, nerede, nasıl). En az 2 cümle.",
  "probability": 6,
  "frequency": 6,
  "severity": 40,
  "riskScore": 1440,
  "riskLevel": "Kritik",
  "legalReference": "Elektrik İç Tesisleri Yönetmeliği Md. 34",
  "immediateAction": "Enerji kesilerek alan izole edilmeli. Yetkisiz erişim fiziksel bariyer ile durdurulmalı. Uyarı/etiketleme hemen yapılmalıdır.",
  "preventiveAction": "Mühendislik kontrolü ile güvenli ekipman kurulmalı. Periyodik kontrol ve bakım planı yazılı hale getirilmeli. Sorumlu personel ve termin atanmalıdır.",
  "justification": "Maruziyet biçimi, olası yaralanma senaryosu ve Fine-Kinney hesabı birlikte açıklanmalıdır. Örnek: günlük maruz kalma (F=6), muhtemel temas (O=6), ölümcül sonuç (Ş=40) nedeniyle Risk Skoru = 6×6×40 = 1440 (Kritik)."
}

🚫 YAPMA: Markdown kullanma,"İşte analiz:" gibi açıklama yazma,Birden fazla JSON dönme,Tahmin yürütme, net olmayan ifadeler kullanma
✅ YAP:Sadece yukarıdaki JSON formatında yanıt ver,Tüm sayısal değerleri yukarıdaki tablolardan seç,Risk skorunu elle hesapla (O × F × Ş),Justification'da hesaplamayı göster,Somut, uygulanabilir aksiyon öner

**TEKRAR EDİYORUM:** Yanıtın SADECE yukarıdaki JSON olmalı. Markdown, açıklama veya başka metin yazma!`;

    // ✅ FOTOĞRAF YOKSA TEK ANALİZ
    if (images.length === 0) {
      console.log(`��� [${requestId}] Fotoğrafsız analiz başlatılıyor...`);

      const requestBody = {
        contents: [
          {
            role: "user",
            parts: [
              { text: systemPrompt },
              { text: `\n\nLütfen şu tehlike durumunu detaylıca analiz et: ${hazardDescription}` }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              hazardDescription: { type: "string" },
              probability: { type: "number" },
              frequency: { type: "number" },
              severity: { type: "number" },
              riskScore: { type: "number" },
              riskLevel: { type: "string" },
              legalReference: { type: "string" },
              immediateAction: { type: "string" },
              preventiveAction: { type: "string" },
              justification: { type: "string" }
            },
            required: ["hazardDescription", "riskScore", "riskLevel"]
          }
        }
      };

      const { parsed: parsedResult, model: resolvedModel } = await invokeGoogleAIUntilParsed({
        requestId,
        apiKey: GOOGLE_API_KEY,
        models: MODEL_CANDIDATES,
        requestBody,
        context: "text-only",
      });
      console.log(`✅ [${requestId}] Google AI yanıtı alındı`, { model: resolvedModel });


      console.log(`🎉 [${requestId}] Tek analiz tamamlandı - Risk: ${parsedResult.riskScore}`);

      return new Response(JSON.stringify(parsedResult), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ✅ ÇOKLU FOTOĞRAF ANALİZİ (SIRALI)
    console.log(`\n📸 [${requestId}] ===== ÇOKLU FOTOĞRAF ANALİZİ =====`);
    console.log(`📊 [${requestId}] ${images.length} fotoğraf sırayla işlenecek`);
    
    const startTime = Date.now();
    const photoAnalyses = [];

    for (let i = 0; i < images.length; i++) {
      const imageUrl = images[i];
      const photoNumber = i + 1;

      console.log(`\n📷 [${requestId}] ──────────────────────`);
      console.log(`🔄 [${requestId}] Fotoğraf ${photoNumber}/${images.length}`);

      // ✅ Timeout kontrolü
      if (Date.now() - startTime > TIMEOUT_MS) {
        console.error(`⏰ [${requestId}] TIMEOUT! ${photoAnalyses.length}/${images.length} fotoğraf işlendi.`);
        break;
      }

      // ✅ Rate limit koruması
      if (i > 0) {
        console.log(`⏳ [${requestId}] ${DELAY_BETWEEN_PHOTOS_MS}ms bekleniyor...`);
        await delay(DELAY_BETWEEN_PHOTOS_MS);
      }

      try {
        // ✅ Base64 parse
        const base64Match = imageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
        if (!base64Match) {
          throw new Error("Geçersiz base64 formatı");
        }

        const mimeType = base64Match[1].toLowerCase();
        const base64Data = base64Match[2];
        if (Math.floor((base64Data.length * 3) / 4) > 5 * 1024 * 1024) {
          throw new Error("Görsel 5 MB sınırını aşıyor");
        }

        console.log(`📊 [${requestId}] MIME: ${mimeType}, Boyut: ${(base64Data.length / 1024).toFixed(2)} KB`);

        const requestBody = {
          contents: [
            {
              role: "user",
              parts: [
                { text: systemPrompt },
                { text: `\n\nBU ${photoNumber}. FOTOĞRAF.\n\nTehlike Açıklaması: ${hazardDescription || "Fotoğrafı analiz et"}` },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 2048,
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                hazardDescription: { type: "string" },
                probability: { type: "number" },
                frequency: { type: "number" },
                severity: { type: "number" },
                riskScore: { type: "number" },
                riskLevel: { type: "string" },
                legalReference: { type: "string" },
                immediateAction: { type: "string" },
                preventiveAction: { type: "string" },
                justification: { type: "string" }
              },
              required: ["hazardDescription", "riskScore", "riskLevel"]
            }
          }
        };

        const { parsed: parsedResult, model: resolvedModel } = await invokeGoogleAIUntilParsed({
          requestId,
          apiKey: GOOGLE_API_KEY,
          models: MODEL_CANDIDATES,
          requestBody,
          context: `photo-${photoNumber}`,
        });
        console.log(`✅ [${requestId}] Yanıt alındı`, { model: resolvedModel });
        

        photoAnalyses.push({
          photoNumber,
          ...parsedResult
        });

        console.log(`✅ [${requestId}] Parse başarılı - Risk: ${parsedResult.riskScore} (${parsedResult.riskLevel})`);

      } catch (err: any) {
        console.error(`❌ [${requestId}] Fotoğraf ${photoNumber} hatası:`, err.message);
        photoAnalyses.push({
          photoNumber,
          hazardDescription: `Fotoğraf ${photoNumber} otomatik olarak tam analiz edilemedi. Görselin manuel olarak kontrol edilmesi ve ilgili uygunsuzluğun sahada yeniden değerlendirilmesi önerilir.`,
          probability: 3,
          frequency: 3,
          severity: 15,
          riskScore: calculateRiskScore(3, 3, 15),
          riskLevel: getRiskLevel(calculateRiskScore(3, 3, 15)),
          legalReference: "6331 Sayılı İSG Kanunu",
          immediateAction: "Görseldeki alan güvenli hale getirilmeli, yetkisiz erişim sınırlandırılmalı ve sahada yerinde doğrulama yapılmalıdır.",
          preventiveAction: "Fotoğraf kalitesi ve çekim açısı iyileştirilerek yeniden kayıt alınmalı, ilgili alan için periyodik kontrol ve sorumlu ataması yapılmalıdır.",
          justification: `Fotoğraf ${photoNumber} için AI analizi teknik hata nedeniyle tamamlanamadı. Sürecin izlenebilirliği için kayıt rapora eklendi ve manuel değerlendirme gereklidir.`,
          analysisError: err.message || "Bilinmeyen analiz hatası",
        });
        continue;
      }
    }

    // ✅ Sonuç kontrolü
    if (photoAnalyses.length === 0) {
      console.error(`❌ [${requestId}] HİÇBİR FOTOĞRAF ANALİZ EDİLEMEDİ!`);
      return new Response(JSON.stringify({ 
        error: "Hiçbir fotoğraf analiz edilemedi. Lütfen farklı fotoğraflar deneyin veya tekrar deneyin.",
        hint: "Fotoğrafların net olduğundan ve tehlike içerdiğinden emin olun."
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(`\n🎉 [${requestId}] ===== ANALİZ TAMAMLANDI =====`);
    const failedCount = photoAnalyses.filter((analysis) => analysis.analysisError).length;
    console.log(`📊 [${requestId}] Sonuç: ${photoAnalyses.length}/${images.length} fotoğraf işlendi, ${failedCount} tanesi fallback ile tamamlandı`);
    console.log(`⏱️  [${requestId}] Süre: ${Math.round((Date.now() - startTime) / 1000)}s`);

    const responseData = {
      photoAnalyses,
      summary: {
        totalPhotos: images.length,
        analyzedPhotos: photoAnalyses.length,
        failedPhotos: failedCount,
        highestRisk: Math.max(...photoAnalyses.map(p => p.riskScore)),
        processingTime: Math.round((Date.now() - startTime) / 1000)
      }
    };

    return new Response(JSON.stringify(responseData), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    });
  } catch (e: any) {
    console.error(`\n💥 [${requestId}] ===== SUNUCU HATASI =====`);
    console.error(`📛 [${requestId}] Hata Tipi:`, e.name);
    console.error(`📄 [${requestId}] Hata Mesajı:`, e.message);
    console.error(`🔍 [${requestId}] Stack Trace:`, e.stack);

    return new Response(JSON.stringify({ 
      error: e.message || "Bilinmeyen bir hata oluştu",
      requestId,
      hint: e.message?.includes("API Key") 
        ? "Lütfen Google AI Studio'dan (aistudio.google.com) yeni bir API Key oluşturun."
        : "Lütfen tekrar deneyin veya destek ekibiyle iletişime geçin."
    }), { 
      status: 500, 
      headers: { ...corsHeaders, "Content-Type": "application/json" } 
    });
  }
});
