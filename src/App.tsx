//src/App.tsx
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RouteTimingObserver } from "@/components/RouteTimingObserver";
import { RouteWarmup } from "@/components/RouteWarmup";
import { ThemeProvider } from "@/components/theme-provider";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { Suspense, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { RouteSeo } from "@/components/RouteSeo";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { OverlayPortalProvider } from "@/components/overlay/OverlayPortalProvider";
import { OfflineBanner } from "@/components/OfflineBanner";
import { RouteStatePersistence } from "@/components/RouteStatePersistence";
import { APP_RELOAD_REQUEST_EVENT, installAppRecoveryHandlers } from "@/lib/appRecovery";
import { toast } from "sonner";

const AppLayout = lazyWithRetry("app-layout", () =>
  import("@/components/AppLayout").then((m) => ({ default: m.AppLayout })),
);
const OsgbAccessGate = lazyWithRetry("osgb-access-gate", () =>
  import("@/components/OsgbAccessGate").then((m) => ({ default: m.OsgbAccessGate })),
);
const FeatureAccessGate = lazyWithRetry("feature-access-gate", () =>
  import("@/components/FeatureAccessGate").then((m) => ({ default: m.FeatureAccessGate })),
);
const CookieConsent = lazyWithRetry("cookie-consent", () => import("@/components/CookieConsent"));
const SentryRuntimeContext = lazyWithRetry("sentry-runtime-context", () =>
  import("@/components/SentryRuntimeContext").then((m) => ({ default: m.SentryRuntimeContext })),
);
const SupabaseServiceStatusOverlay = lazyWithRetry("supabase-service-status", () =>
  import("@/components/SupabaseServiceStatusOverlay").then((m) => ({
    default: m.SupabaseServiceStatusOverlay,
  })),
);

// ============================================
// CORE PAGES
// ============================================
const loadDashboardPage = () => import("./pages/Dashboard");
const loadInspectionsPage = () => import("./pages/Inspections");
const loadFormBuilderPage = () => import("./pages/FormBuilder");
const loadReportsPage = () => import("./pages/Reports");
const loadReportsGuidePage = () => import("./pages/ReportsGuide");
const loadDocumentAnalysisPage = () => import("./pages/DocumentAnalysis");
const loadCapaPage = () => import("./pages/CAPA");
const loadBulkCapaPage = () => import("./pages/BulkCAPA");
const loadBulkCapaHowToPage = () => import("./pages/BulkCAPAHowTo");
const Dashboard = lazyWithRetry("dashboard", loadDashboardPage);
const Inspections = lazyWithRetry("inspections", loadInspectionsPage);
const FormBuilder = lazyWithRetry("form-builder", loadFormBuilderPage);
const Reports = lazyWithRetry("reports", loadReportsPage);
const ReportsGuide = lazyWithRetry("reports-guide", loadReportsGuidePage);
const DocumentAnalysis = lazyWithRetry("document-analysis", loadDocumentAnalysisPage);
const CAPA = lazyWithRetry("capa", loadCapaPage);
const BulkCAPA = lazyWithRetry("bulk-capa", loadBulkCapaPage);
const BulkCAPAHowTo = lazyWithRetry("bulk-capa-how-to", loadBulkCapaHowToPage);
const IncidentManagement = lazyWithRetry("incident-management", () => import("./pages/IncidentManagement"));
const IncidentInvestigationReport = lazyWithRetry("incident-investigation-report", () => import("./pages/IncidentInvestigationReport"));
const BoardMeetings = lazyWithRetry("board-meetings", () => import("./pages/BoardMeetings"));
const BoardMeetingForm = lazyWithRetry("board-meeting-form", () => import("./pages/BoardMeetingForm"));
const BoardMeetingView = lazyWithRetry("board-meeting-view", () => import("./pages/BoardMeetingView"));
const BoardMeetingsGuide = lazyWithRetry("board-meetings-guide", () => import("./pages/BoardMeetingsGuide"));
const NotificationCenter = lazyWithRetry("notification-center", () => import("./pages/NotificationCenter"));
const AuthCallback = lazyWithRetry("auth-callback", () => import("./pages/AuthCallback"));
const ISGBotDeleted = lazyWithRetry("isg-bot-deleted", () => import("./pages/ISGBotDeleted"));
const EmailHistory = lazyWithRetry("email-history", () => import("./pages/EmailHistory"));
const SafetyLibrary = lazyWithRetry("safety-library", () => import("./pages/SafetyLibrary"));
const SafetyLibraryGuide = lazyWithRetry("safety-library-guide", () => import("./pages/SafetyLibraryGuide"));
const TrainingQuestions = lazyWithRetry("training-questions", () => import("./pages/TrainingQuestions"));
const WorkInstructions = lazyWithRetry("work-instructions", () => import("./pages/WorkInstructions"));
const Settings = lazyWithRetry("settings", () => import("./pages/Settings"));
const Profile = lazyWithRetry("profile", () => import("./pages/Profile"));
const loadCompanyManagerPage = () => import("./pages/CompanyManager");
const loadAssignmentLettersPage = () => import("./pages/AssignmentLetters");
const CompanyManager = lazyWithRetry("company-manager", loadCompanyManagerPage);
const AssignmentLetters = lazyWithRetry("assignment-letters", loadAssignmentLettersPage);
const TrainingAttendance = lazyWithRetry("training-attendance", () => import("./pages/TrainingAttendance"));
const OrientationTraining = lazyWithRetry("orientation-training", () => import("./pages/OrientationTraining"));
const EmergencyDrillReport = lazyWithRetry("emergency-drill-report", () => import("./pages/EmergencyDrillReport"));
const SuggestionLedger = lazyWithRetry("suggestion-ledger", () => import("./pages/SuggestionLedger"));
const DisciplinaryNotice = lazyWithRetry("disciplinary-notice", () => import("./pages/DisciplinaryNotice"));
const OSGBModule = lazyWithRetry("osgb-module", () => import("./pages/OSGBModule"));
const OSGBDashboard = lazyWithRetry("osgb-dashboard", () => import("./pages/OSGBDashboard"));
const OSGBPersonnel = lazyWithRetry("osgb-personnel", () => import("./pages/OSGBPersonnel"));
const OSGBAssignments = lazyWithRetry("osgb-assignments", () => import("./pages/OSGBAssignments"));
const OSGBCompanyTracking = lazyWithRetry("osgb-company-tracking", () => import("./pages/OSGBCompanyTracking"));
const OSGBCapacity = lazyWithRetry("osgb-capacity", () => import("./pages/OSGBCapacity"));
const OSGBAlerts = lazyWithRetry("osgb-alerts", () => import("./pages/OSGBAlerts"));
const OSGBFieldVisits = lazyWithRetry("osgb-field-visits", () => import("./pages/FieldVisits"));
const OSGBFinance = lazyWithRetry("osgb-finance", () => import("./pages/OSGBFinance"));
const OSGBDocuments = lazyWithRetry("osgb-documents", () => import("./pages/ObligationsDocuments"));
const OSGBTasks = lazyWithRetry("osgb-tasks", () => import("./pages/OSGBTasks"));
const OSGBNotes = lazyWithRetry("osgb-notes", () => import("./pages/OSGBNotes"));
const OSGBAnalytics = lazyWithRetry("osgb-analytics", () => import("./pages/OSGBAnalytics"));
const OSGBBatchLogs = lazyWithRetry("osgb-batch-logs", () => import("./pages/OSGBBatchLogs"));
const Index = lazyWithRetry("landing-home", () => import("./pages/Index"));
const LandingProduct = lazyWithRetry("landing-product", () => import("./pages/LandingProduct"));
const LandingFeatures = lazyWithRetry("landing-features", () => import("./pages/LandingFeatures"));
const LandingFlow = lazyWithRetry("landing-flow", () => import("./pages/LandingFlow"));
const LandingTrust = lazyWithRetry("landing-trust", () => import("./pages/LandingTrust"));
const LandingPricing = lazyWithRetry("landing-pricing", () => import("./pages/LandingPricing"));
const LandingIntegrations = lazyWithRetry("landing-integrations", () => import("./pages/LandingIntegrations"));
const LandingReferences = lazyWithRetry("landing-references", () => import("./pages/LandingReferences"));
const OsgbKatipSyncCenter = lazyWithRetry("osgb-katip-center", () => import("./pages/OsgbKatipSyncCenter"));
const OsgbAutomationCenter = lazyWithRetry("osgb-automation-center", () => import("./pages/OsgbAutomationCenter"));
const OsgbClientPortal = lazyWithRetry("osgb-client-portal", () => import("./pages/OsgbClientPortal"));
const OsgbHowTo = lazyWithRetry("osgb-how-to", () => import("./pages/OsgbHowTo"));
const ClientCompanyPortal = lazyWithRetry("client-company-portal", () => import("./pages/ClientCompanyPortal"));
const ClientCompanyPortalHowTo = lazyWithRetry("client-company-portal-how-to", () => import("./pages/ClientCompanyPortalHowTo"));
const CompanyPortalLogin = lazyWithRetry("company-portal-login", () => import("./pages/CompanyPortalLogin"));
const CertificatesDashboard = lazyWithRetry("certificates-dashboard", () => import("./pages/CertificatesDashboard"));
const CertificatesHistory = lazyWithRetry("certificates-history", () => import("./pages/CertificatesHistory"));
const CertificateJobDetail = lazyWithRetry("certificate-job-detail", () => import("./pages/CertificateJobDetail"));
const CertificateVerifyPage = lazyWithRetry("certificate-verify", () => import("./pages/CertificateVerifyPage"));
const Auth = lazyWithRetry("auth", () => import("./pages/Auth"));
const NotFound = lazyWithRetry("not-found", () => import("./pages/NotFound"));
const loadIsgBotSetupPage = () => import("@/pages/ISGBotSetup");
const loadIsgBotPage = () => import("@/pages/ISGBot");
const ISGBotSetup = lazyWithRetry("isg-bot-setup", loadIsgBotSetupPage);
const ISGBot = lazyWithRetry("isg-bot", loadIsgBotPage);
// ✅ NACE Module Pages
const loadNaceHazardQueryPage = () => import("@/components/nace/NaceHazardQuery");
const NaceHazardQuery = lazyWithRetry("nace-hazard-query", loadNaceHazardQueryPage);
const NaceSectorList = lazyWithRetry("nace-sector-list", () => import("@/components/nace/NaceSectorList"));
const MykMandatoryQuery = lazyWithRetry("myk-mandatory-query", () => import("@/pages/MykMandatoryQuery"));
const ISGJobBoard = lazyWithRetry("isg-job-board", () => import("@/pages/ISGJobBoard"));
const PlatformAdmin = lazyWithRetry("platform-admin", () => import("@/pages/PlatformAdmin"));

// ============================================
// RISK ASSESSMENT
// ============================================

const RiskAssessmentWizard = lazyWithRetry("risk-assessment-wizard", () => import("@/components/RiskAssessmentWizard"));
const RiskAssessmentEditor = lazyWithRetry("risk-assessment-editor", () => import("@/pages/RiskAssessmentEditor"));
const RiskAssessments = lazyWithRetry("risk-assessments", () => import("@/pages/RiskAssessments"));

// ============================================
// BLUEPRINT ANALYZER
// ============================================
const BlueprintAnalyzer = lazyWithRetry("blueprint-analyzer", () => import("@/pages/BlueprintAnalyzer"));
const BlueprintAnalyzerGuide = lazyWithRetry("blueprint-analyzer-guide", () => import("@/pages/BlueprintAnalyzerGuide"));
const EvacuationEditor = lazyWithRetry("evacuation-editor", () => import("@/pages/EvacuationEditor"));
const EvacuationHistory = lazyWithRetry("evacuation-history", () => import("@/pages/EvacuationHistory"));

// ============================================
// ✅ ADEP (Acil Durum Eylem Planı) - 13 MODÜL
// ============================================
const ADEPWizard = lazyWithRetry("adep-wizard", () => import("@/pages/ADEPWizard"));
const ADEPList = lazyWithRetry("adep-list", () => import("@/pages/ADEPList"));
const ADEPPlans = lazyWithRetry("adep-plans", () => import("@/pages/ADEPPlans"));
const ADEPPlanForm = lazyWithRetry("adep-plan-form", () => import("@/pages/ADEPPlanForm"));

// ============================================
// ANNUAL PLANS
// ============================================
const AnnualPlans = lazyWithRetry("annual-plans", () => import("@/pages/AnnualPlans"));

// ============================================
// KVKK & PRIVACY
// ============================================
const PrivacyPolicy = lazyWithRetry("privacy-policy", () => import("@/pages/PrivacyPolicy"));
const DataPrivacy = lazyWithRetry("data-privacy", () => import("@/pages/DataPrivacy"));

// ============================================
// FINDINGS & EMPLOYEES
// ============================================
const Findings = lazyWithRetry("findings", () => import("@/pages/Findings"));
const Employees = lazyWithRetry("employees", () => import("@/pages/Employees"));
const loadPpeManagementPage = () => import("@/pages/PPEManagement");
const loadPeriodicControlsPage = () => import("@/pages/PeriodicControls");
const PPEManagement = lazyWithRetry("ppe-management", loadPpeManagementPage);
const PeriodicControls = lazyWithRetry("periodic-controls", loadPeriodicControlsPage);
const PeriodicControlsGuide = lazyWithRetry("periodic-controls-guide", () => import("@/pages/PeriodicControlsGuide"));
const HealthSurveillance = lazyWithRetry("health-surveillance", () => import("@/pages/HealthSurveillance"));

const routeWarmupTasks = [
  { key: "companies", load: loadCompanyManagerPage },
  { key: "reports", load: loadReportsPage },
];



// ============================================
// QUERY CLIENT CONFIGURATION
// ============================================
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      retry: (failureCount, error) => {
        const status = Number((error as { status?: number })?.status);
        const retryable = [408, 429, 502, 503, 504].includes(status) || String((error as { message?: string })?.message || "").toLowerCase().includes("network");
        return retryable && failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

// ============================================
// PAGE LOADER COMPONENT
// ============================================
const PageLoader = () => (
  <div className="min-h-[420px] animate-pulse space-y-6 p-6">
    <div className="flex items-center justify-between">
      <div className="space-y-2">
        <div className="h-8 w-64 rounded-lg bg-slate-800" />
        <div className="h-4 w-40 rounded-lg bg-slate-900" />
      </div>
      <div className="flex items-center gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 h-4 w-24 rounded bg-slate-800" />
          <div className="mb-3 h-8 w-20 rounded bg-slate-800" />
          <div className="h-3 w-28 rounded bg-slate-900" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="h-72 rounded-2xl border border-slate-800 bg-slate-900/70" />
      <div className="h-72 rounded-2xl border border-slate-800 bg-slate-900/70" />
    </div>
  </div>
);

const ProtectedShell = () => {
  const { session, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    console.log("ProtectedShell MOUNTED", {
      pathname: location.pathname,
    });

    return () => {
      console.log("ProtectedShell UNMOUNTED", {
        pathname: location.pathname,
      });
    };
  }, []);

  if (location.pathname.startsWith("/platform-admin")) {
    return (
      <ProtectedRoute>
        <RouteErrorBoundary routeKey={location.pathname}>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/platform-admin" element={<PlatformAdmin />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <RouteWarmup enabled={!loading && !!session} tasks={routeWarmupTasks} />
      <Suspense fallback={<PageLoader />}>
      <AppLayout>
        <RouteErrorBoundary routeKey={location.pathname}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* ============================================ */}
            {/* DASHBOARD */}
            {/* ============================================ */}
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />

            {/* ============================================ */}
            {/* PROFILE & SETTINGS */}
            {/* ============================================ */}
            <Route path="/companies" element={<CompanyManager />} />
            <Route path="/assignment-letters" element={<AssignmentLetters />} />
            <Route path="/egitim-katilimi" element={<TrainingAttendance />} />
            <Route path="/isbasi-oryantasyon-egitim-tutanagi" element={<OrientationTraining />} />
            <Route path="/acil-durum-tatbikat-tutanagi" element={<EmergencyDrillReport />} />
            <Route path="/tespit-oneri-defteri" element={<SuggestionLedger />} />
            <Route path="/ceza-teblig-tutanagi" element={<DisciplinaryNotice />} />
            <Route path="/incidents" element={<IncidentManagement />} />
            <Route path="/incident-reports" element={<IncidentInvestigationReport />} />
            <Route path="/osgb" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB modülü OSGB paketinde açılır" description="OSGB dashboard, kapasite, finans, görev, belge ve ekip operasyonları yalnızca OSGB paketine dahildir."><OsgbAccessGate><OSGBModule /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/dashboard" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB başlangıç ekranı OSGB paketinde açılır" description="OSGB operasyon paneli, firma havuzu ve ekip süreçleri yalnızca OSGB paketine dahildir."><OsgbAccessGate><OSGBDashboard /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/personnel" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB personel ekranı OSGB paketinde açılır" description="OSGB personel planlama, uzman dağılımı ve ekip takibi yalnızca OSGB paketine dahildir."><OsgbAccessGate><OSGBPersonnel /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/assignments" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB görevlendirme ekranı OSGB paketinde açılır" description="OSGB görevlendirme, uzman atama ve takip akışları yalnızca OSGB üyelikte kullanılabilir."><OsgbAccessGate><OSGBAssignments /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/company-tracking" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB firma takibi OSGB paketinde açılır" description="Çoklu firma takibi, sözleşme ve portföy yönetimi yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OSGBCompanyTracking /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/capacity" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB kapasite ekranı OSGB paketinde açılır" description="Uzman kapasitesi, doluluk ve atama baskısı görünümü yalnızca OSGB modülünde yer alır."><OsgbAccessGate><OSGBCapacity /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/field-visits" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB saha hizmet ekranı OSGB paketinde açılır" description="Saha ziyaretleri, hizmet ispatı ve kanıt takibi yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OSGBFieldVisits /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/alerts" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB uyarı merkezi OSGB paketinde açılır" description="Portföy bazlı OSGB uyarıları ve takip akışları yalnızca OSGB üyelikte açılır."><OsgbAccessGate><OSGBAlerts /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/finance" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB finans ekranı OSGB paketinde açılır" description="Cari, tahsilat ve kârlılık görünümü yalnızca OSGB modülünün parçasıdır."><OsgbAccessGate><OSGBFinance /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/documents" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB belge ekranı OSGB paketinde açılır" description="Yasal yükümlülükten türeyen evrak takibi ve hızlı aksiyonlar yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OSGBDocuments /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/isgkatip" element={<FeatureAccessGate featureKey="osgb.access" title="İSG-KATİP merkezi OSGB paketinde açılır" description="Senkronizasyon, uyum bayrakları ve kaynak firma görünümü yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OsgbKatipSyncCenter /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/automation" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB otomasyon merkezi OSGB paketinde açılır" description="Görev, bildirim ve operasyon otomasyonları yalnızca OSGB modülünde yer alır."><OsgbAccessGate><OsgbAutomationCenter /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/client-portal" element={<FeatureAccessGate featureKey="osgb.access" title="Müşteri portalı OSGB paketinde açılır" description="Firma ile paylaşılan portal linkleri ve dış görünüm yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OsgbClientPortal /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/how-to" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB rehberi OSGB paketinde açılır" description="OSGB kullanım rehberi yalnızca OSGB paketine dahildir."><OsgbAccessGate><OsgbHowTo /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/batch-logs" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB sistem logları OSGB paketinde açılır" description="OSGB toplu işlem logları yalnızca OSGB paketine dahildir."><OsgbAccessGate><OSGBBatchLogs /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/tasks" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB görev takibi OSGB paketinde açılır" description="OSGB görev takibi, iş dağılımı ve ekip operasyonları yalnızca OSGB paketine dahildir."><OsgbAccessGate><OSGBTasks /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/notes" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB notları OSGB paketinde açılır" description="OSGB not akışları ve operasyon içi koordinasyon ekranı yalnızca OSGB üyelikle kullanılabilir."><OsgbAccessGate><OSGBNotes /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/osgb/analytics" element={<FeatureAccessGate featureKey="osgb.access" title="OSGB analitik ekranı OSGB paketinde açılır" description="OSGB performans, kapasite ve portföy analitikleri yalnızca OSGB modülüne dahildir."><OsgbAccessGate><OSGBAnalytics /></OsgbAccessGate></FeatureAccessGate>} />
            <Route path="/dashboard/certificates" element={<FeatureAccessGate featureKey="certificates.monthly" title="Sertifika üretimi premium planda açılır" description="Sertifika dashboard, tema seçimi ve üretim kapasitesi premium plan ile kullanılabilir."><CertificatesDashboard /></FeatureAccessGate>} />
            <Route path="/dashboard/certificate-studio" element={<FeatureAccessGate featureKey="certificates.monthly" title="Sertifika üretimi premium planda açılır" description="Sertifika stüdyosu ve premium tema akışları yalnızca premium plan ile kullanılabilir."><Navigate to="/dashboard/certificates?tab=templates" replace /></FeatureAccessGate>} />
            <Route path="/dashboard/certificates/history" element={<FeatureAccessGate featureKey="certificates.monthly" title="Sertifika geçmişi premium planda açılır" description="Üretilen sertifikaların geçmişi ve teslim kayıtları premium üyelikle görüntülenebilir."><CertificatesHistory /></FeatureAccessGate>} />
            <Route path="/dashboard/certificates/:id" element={<FeatureAccessGate featureKey="certificates.monthly" title="Sertifika detay ekranı premium planda açılır" description="Sertifika detay, çıktı ve teslim görünümü premium plana dahildir."><CertificateJobDetail /></FeatureAccessGate>} />
            <Route path="/dashboard/profil" element={<Navigate to="/profile" replace />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/notifications" element={<NotificationCenter />} />
            <Route path="/email-history" element={<EmailHistory />} />
            <Route path="/reports/guide" element={<ReportsGuide />} />
            {/* ============================================ */}
            {/* RISK ASSESSMENTS */}
            {/* ============================================ */}
            <Route path="/risk-assessments" element={<RiskAssessments />} />
            <Route path="/risk-assessments/:id" element={<RiskAssessments />} />
            <Route path="/risk-wizard" element={<RiskAssessmentWizard />} />
            <Route path="/risk-editor" element={<RiskAssessmentEditor />} />

            {/* ============================================ */}
            {/* ISG BOT */}
            {/* ============================================ */}
            <Route path="/isg-bot" element={<FeatureAccessGate featureKey="isg_bot.access" title="ISG Bot ücretli planda açılır" description="ISG Bot komutları, AI iş akışları ve danışmanlık otomasyonları Premium, OSGB ve demo erişimlerinde kullanılabilir."><ISGBot /></FeatureAccessGate>} />
            <Route path="/isg-bot-deleted" element={<FeatureAccessGate featureKey="isg_bot.access" title="ISG Bot ücretli planda açılır" description="Silinen İSG-KATİP firmaları yalnızca ISG Bot erişimi olan hesaplarda görüntülenebilir."><ISGBotDeleted /></FeatureAccessGate>} />
            <Route path="/isg-bot/:tab" element={<FeatureAccessGate featureKey="isg_bot.access" title="ISG Bot ücretli planda açılır" description="ISG Bot sekmeleri ve AI akışları Premium, OSGB ve demo erişimlerinde kullanılabilir."><ISGBot /></FeatureAccessGate>} />
            <Route path="/docs/isg-bot-setup" element={<FeatureAccessGate featureKey="isg_bot.access" title="ISG Bot kurulumu ücretli planda açılır" description="ISG Bot kurulum rehberi ve yönetim akışları Premium, OSGB ve demo erişimlerinde kullanılabilir."><ISGBotSetup /></FeatureAccessGate>} />

            {/* ============================================ */}
            {/* FINDINGS */}
            {/* ============================================ */}
            <Route path="/findings" element={<Findings />} />
            <Route path="/findings/:id" element={<Findings />} />

            {/* ============================================ */}
            {/* INSPECTIONS */}
            {/* ============================================ */}
            <Route path="/inspections" element={<Inspections />} />
            <Route path="/form-builder" element={<FeatureAccessGate featureKey="form_builder.access" title="Form Builder premium planda açılır" description="Özel denetim formu, şablon kurgusu ve kurumsal form tasarımı premium plan ile kullanılabilir."><FormBuilder /></FeatureAccessGate>} />

            {/* ============================================ */}
            {/* REPORTS */}
            {/* ============================================ */}
            <Route path="/reports" element={<Reports />} />
            <Route path="/document-analysis" element={<DocumentAnalysis />} />

            {/* ============================================ */}
            {/* CAPA */}
            {/* ============================================ */}
            <Route path="/capa" element={<CAPA />} />
            <Route path="/bulk-capa" element={<FeatureAccessGate featureKey="bulk_capa.access" title="Bulk CAPA premium planda açılır" description="Toplu görsel analiz, seri uygunsuzluk akışı ve AI destekli CAPA üretimi premium plan ile kullanılabilir."><BulkCAPA /></FeatureAccessGate>} />
            <Route path="/bulk-capa/how-to" element={<FeatureAccessGate featureKey="bulk_capa.access" title="Bulk CAPA rehberi premium planda açılır" description="Bulk CAPA kullanım rehberi ve premium toplu aksiyon akışı yalnızca premium üyelikle görüntülenebilir."><BulkCAPAHowTo /></FeatureAccessGate>} />

            {/* ============================================ */}
            {/* BOARD MEETINGS */}
            {/* ============================================ */}
            <Route path="/board-meetings" element={<BoardMeetings />} />
            <Route path="/board-meetings/new" element={<BoardMeetingForm />} />
            <Route path="/board-meetings/:id" element={<BoardMeetingView />} />
            <Route path="/board-meetings/:id/edit" element={<BoardMeetingForm />} />
            <Route path="/board-meetings/guide" element={<BoardMeetingsGuide />} />

            {/* ============================================ */}
            {/* ✅ ADEP PLANS (13 MODÜL - AI POWERED) */}
            {/* ============================================ */}
            <Route path="/adep-wizard" element={<ADEPWizard />} />
            <Route path="/adep-plans" element={<ADEPPlans />} />
            <Route path="/adep-list" element={<ADEPList />} />
            <Route path="/adep-plans/new" element={<ADEPPlanForm />} />
            <Route path="/adep-plans/:id" element={<ADEPPlanForm />} />
            <Route path="/adep-plans/:id/edit" element={<ADEPPlanForm />} />

            {/* ============================================ */}
            {/* ANNUAL PLANS */}
            {/* ============================================ */}
            <Route path="/annual-plans" element={<AnnualPlans />} />

            {/* ============================================ */}
            {/* EMPLOYEES */}
            {/* ============================================ */}
            <Route path="/employees" element={<Employees />} />
            <Route path="/employees/:id" element={<Employees />} />
            <Route path="/ppe-management" element={<PPEManagement />} />
            <Route path="/periodic-controls" element={<PeriodicControls />} />
            <Route path="/periodic-controls/guide" element={<PeriodicControlsGuide />} />
            <Route path="/health-surveillance" element={<HealthSurveillance />} />

            {/* ============================================ */}
            {/* BLUEPRINT ANALYZER */}
            {/* ============================================ */}
            <Route path="/blueprint-analyzer" element={<FeatureAccessGate featureKey="blueprint_analyzer.access" title="Blueprint Analyzer premium planda açılır" description="Kroki, plan ve yerleşim görselleri üzerinde gelişmiş analiz araçları premium plan ile açılır."><BlueprintAnalyzer /></FeatureAccessGate>} />
            <Route path="/blueprint-analyzer/how-to" element={<FeatureAccessGate featureKey="blueprint_analyzer.access" title="Blueprint Analyzer rehberi premium planda açılır" description="Blueprint Analyzer kullanım rehberi ve ileri analiz akışları premium üyelikle görüntülenebilir."><BlueprintAnalyzerGuide /></FeatureAccessGate>} />
            <Route path="/evacuation-editor" element={<EvacuationEditor />} />
            <Route path="/evacuation-editor/history" element={<EvacuationHistory />} />

            {/* ============================================ */}
            {/* SAFETY LIBRARY */}
            {/* ============================================ */}
            <Route path="/safety-library" element={<SafetyLibrary />} />
            <Route path="/safety-library/guide" element={<SafetyLibraryGuide />} />
            <Route path="/egitim-sorulari" element={<TrainingQuestions />} />
            <Route path="/work-instructions" element={<WorkInstructions />} />
            <Route path="/calisma-talimatlari" element={<Navigate to="/work-instructions" replace />} />
            <Route path="nace-query" element={<NaceHazardQuery />} />
            <Route path="nace-query/sectors" element={<NaceSectorList />} />
            <Route path="/myk-zorunluluk-sorgula" element={<MykMandatoryQuery />} />
            <Route path="/myk-sorgula" element={<Navigate to="/myk-zorunluluk-sorgula" replace />} />
            <Route path="/is-ilanlari" element={<ISGJobBoard />} />

            {/* ============================================ */}
            {/* KVKK & PRIVACY */}
            {/* ============================================ */}
            <Route path="/data-privacy" element={<DataPrivacy />} />

            {/* ============================================ */}
            {/* 404 NOT FOUND */}
            {/* ============================================ */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </AppLayout>
      </Suspense>
    </ProtectedRoute>
  );
};

// ============================================
// MAIN APP COMPONENT
// ============================================
const App = () => {

  useEffect(() => {
    console.log("[ZNC-ROOT] APP MOUNTED", window.location.pathname);
    return () => {
      console.log("[ZNC-ROOT] APP UNMOUNTED", window.location.pathname);
    };
  }, []);
  
  useEffect(() => {
    console.log("App MOUNTED");
    return () => {
      console.log("App UNMOUNTED");
    };
  }, []);

  useEffect(() => {
    installAppRecoveryHandlers();

    const handleReloadRequested = (event: Event) => {
      const customEvent = event as CustomEvent<{ reason?: string }>;
      const reason = customEvent.detail?.reason || "runtime-update";

      toast.warning("Uygulama için yeni bir sürüm hazır", {
        description: "Çalışmanız korunur. Yenilemeyi siz onayladığınızda uygulama yeniden yüklenir.",
        action: {
          label: "Şimdi yenile",
          onClick: () => window.location.reload(),
        },
        cancel: {
          label: "Daha sonra",
          onClick: () => undefined,
        },
        duration: 12000,
      });

      console.log("App reload requested", {
        reason,
      });
    };

    window.addEventListener(APP_RELOAD_REQUEST_EVENT, handleReloadRequested as EventListener);

    return () => {
      window.removeEventListener(APP_RELOAD_REQUEST_EVENT, handleReloadRequested as EventListener);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem={false}
        storageKey="denetron-theme"
        disableTransitionOnChange
      >
        <TooltipProvider>
          <OverlayPortalProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AuthProvider>
                <Suspense fallback={null}>
                  <SentryRuntimeContext />
                  <SupabaseServiceStatusOverlay />
                  <CookieConsent />
                </Suspense>
                <RouteSeo />
                <OfflineBanner />
                <RouteTimingObserver />
                <RouteStatePersistence />
                <Routes>
              <Route path="/auth" element={<Suspense fallback={<PageLoader />}><Auth /></Suspense>} />
              <Route path="/admin-login" element={<Suspense fallback={<PageLoader />}><Auth /></Suspense>} />
              <Route path="/admin/login" element={<Suspense fallback={<PageLoader />}><Auth /></Suspense>} />
              <Route path="/admin" element={<Suspense fallback={<PageLoader />}><Auth /></Suspense>} />
              <Route path="/landing" element={<Suspense fallback={<PageLoader />}><Index /></Suspense>} />
              <Route path="/landing/product" element={<Suspense fallback={<PageLoader />}><LandingProduct /></Suspense>} />
              <Route path="/landing/features" element={<Suspense fallback={<PageLoader />}><LandingFeatures /></Suspense>} />
              <Route path="/landing/flow" element={<Suspense fallback={<PageLoader />}><LandingFlow /></Suspense>} />
              <Route path="/landing/trust" element={<Suspense fallback={<PageLoader />}><LandingTrust /></Suspense>} />
              <Route path="/landing/pricing" element={<Suspense fallback={<PageLoader />}><LandingPricing /></Suspense>} />
              <Route path="/landing/integrations" element={<Suspense fallback={<PageLoader />}><LandingIntegrations /></Suspense>} />
              <Route path="/landing/references" element={<Suspense fallback={<PageLoader />}><LandingReferences /></Suspense>} />
              <Route
                path="/firma-girisi"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <CompanyPortalLogin />
                  </Suspense>
                }
              />
              <Route
                path="/company-login"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <CompanyPortalLogin />
                  </Suspense>
                }
              />
              <Route
                path="/portal/company/:token"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <ClientCompanyPortal />
                  </Suspense>
                }
              />
              <Route
                path="/portal/company/:token/how-to"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <ClientCompanyPortalHowTo />
                  </Suspense>
                }
              />
              <Route
                path="/certificate-verify/:code"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <CertificateVerifyPage />
                  </Suspense>
                }
              />
              <Route
                path="/auth/login"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <Auth />
                  </Suspense>
                }
              />
              <Route
                path="/auth/callback"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <AuthCallback />
                  </Suspense>
                }
              />
              <Route
                path="/privacy-policy"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PrivacyPolicy />
                  </Suspense>
                }
              />
              <Route path="/*" element={<ProtectedShell />} />
                </Routes>
              </AuthProvider>
            </BrowserRouter>
          </OverlayPortalProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
