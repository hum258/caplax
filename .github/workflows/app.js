let gateMode = 'signup';
let billingCycle = 'monthly';
let activeTier = 'pro';

const TIER_PRICES = {
  pro: { monthly: '$2', yearly: '$20' },
  ultra: { monthly: '$20', yearly: '$200' },
  super: { monthly: '$100', yearly: '$1000' }
};

let currentLang = 'ar';
let activeToolId = null;
let activeCategory = 'all';
let recognition = null;
let isRecording = false;
let smartRouterRecognition = null;
let isSmartRouterRecording = false;
let callRecognition = null;
let isCallActive = false;
let attachedFiles = [];
let defaultCurrency = 'USD';
let speakBotReplies = true;
let checklistTasksState = [];
let selectedPlanKey = 'monthly';
let selectedAccountRole = 'freelancer';
let currentCsvRows = [];
let currentCsvFilename = 'clarix-export.csv';
let currentIcsEvents = [];
let currentIcsFilename = 'clarix-schedule.ics';
let showAllToolsExpanded = false;
let quotaTimerInterval = null;

const CLARIX_ACC_KEY = 'clarix_user_profile_v16';
const CLARIX_TASKS_KEY = 'clarix_saved_tasks_v16';
const CLARIX_HISTORY_KEY = 'clarix_saved_history_v16';
const CLARIX_LINKS_KEY = 'clarix_payment_links_v16';
const CLARIX_PRO_KEY = 'clarix_pro_active_v16';
const CLARIX_CRM_KEY = 'clarix_crm_clients_v16';
const CLARIX_METRICS_KEY = 'clarix_monthly_metrics_v16';
const CLARIX_QUOTA_KEY = 'clarix_daily_quota_v1';

// Permanent Developer / Founder Whitelist
const FOUNDER_PRO_EMAILS = ['genus.humam@gmail.com', 'buldinglsk@gmail.com'];
const FREE_DAILY_LIMIT = 3;
const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;

function getUserProfile() {
  try {
    return JSON.parse(localStorage.getItem(CLARIX_ACC_KEY) || 'null');
  } catch {
    return null;
  }
}

function isFounderAccount() {
  const prof = getUserProfile();
  const email = (prof?.email || '').trim().toLowerCase();
  return FOUNDER_PRO_EMAILS.includes(email);
}

function isProUser() {
  if (isFounderAccount()) return true;
  return localStorage.getItem(CLARIX_PRO_KEY) === 'true';
}

function getMaxHistoryLimit() {
  return isProUser() ? 200 : 3;
}

// 24-Hour Free Quota Management (3 runs per 24 hours)
function getQuotaState() {
  const now = Date.now();
  try {
    const raw = JSON.parse(localStorage.getItem(CLARIX_QUOTA_KEY) || 'null');
    if (!raw || !raw.windowStart || (now - raw.windowStart) >= QUOTA_WINDOW_MS) {
      const fresh = { windowStart: now, count: 0 };
      localStorage.setItem(CLARIX_QUOTA_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return raw;
  } catch {
    return { windowStart: now, count: 0 };
  }
}

function consumeDailyQuota() {
  if (isProUser()) return { allowed: true, remaining: Infinity, resetInMs: 0 };
  const now = Date.now();
  const state = getQuotaState();
  if (state.count >= FREE_DAILY_LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      resetInMs: Math.max((state.windowStart + QUOTA_WINDOW_MS) - now, 0)
    };
  }
  state.count += 1;
  if (state.count === 1) state.windowStart = now;
  localStorage.setItem(CLARIX_QUOTA_KEY, JSON.stringify(state));
  return {
    allowed: true,
    remaining: Math.max(FREE_DAILY_LIMIT - state.count, 0),
    resetInMs: Math.max((state.windowStart + QUOTA_WINDOW_MS) - now, 0)
  };
}

function formatMsCountdown(ms) {
  const totalSec = Math.max(Math.floor(ms / 1000), 0);
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function updateQuotaBannerUI() {
  const banner = document.getElementById('dailyQuotaBanner');
  if (!banner) return;
  if (quotaTimerInterval) {
    clearInterval(quotaTimerInterval);
    quotaTimerInterval = null;
  }

  const isAr = currentLang === 'ar';
  if (isProUser()) {
    banner.classList.remove('locked');
    banner.innerHTML = `
      <span>${isFounderAccount() ? '👑 حساب المؤسس (Pro دائم — استخدام غير محدود)' : '⭐ اشتراك Pro مُفعّل — استخدام غير محدود لجميع الأدوات'}</span>
      <span>∞</span>
    `;
    return;
  }

  const state = getQuotaState();
  const remaining = Math.max(FREE_DAILY_LIMIT - state.count, 0);

  if (remaining > 0) {
    banner.classList.remove('locked');
    banner.innerHTML = `
      <span>⚡ ${isAr ? `الباقة المجانية: متبقي لك اليوم ${remaining} من ${FREE_DAILY_LIMIT} استخدامات` : `Free Plan: ${remaining} of ${FREE_DAILY_LIMIT} daily uses left`}</span>
      <button type="button" class="btn-sample" style="padding:3px 10px; font-size:0.78rem;" onclick="openProSubModal()">${isAr ? 'فتح بلا حدود ⭐' : 'Unlock Unlimited ⭐'}</button>
    `;
  } else {
    banner.classList.add('locked');
    const renderLockText = () => {
      const remMs = Math.max((getQuotaState().windowStart + QUOTA_WINDOW_MS) - Date.now(), 0);
      if (remMs <= 0) {
        updateQuotaBannerUI();
        return;
      }
      banner.innerHTML = `
        <span>🔒 ${isAr ? `انتهت محاولاتك الـ 3 المجانية لليوم — تُفتح بعد: ${formatMsCountdown(remMs)}` : `Daily 3 free uses reached — resets in: ${formatMsCountdown(remMs)}`}</span>
        <button type="button" class="btn-primary" style="padding:4px 12px; font-size:0.78rem;" onclick="openProSubModal()">${isAr ? 'ترقية إلى Pro الآن ⭐' : 'Upgrade to Pro ⭐'}</button>
      `;
    };
    renderLockText();
    quotaTimerInterval = setInterval(renderLockText, 1000);
  }
}

const UI_TEXT = {
  ar: {
    dashNav: "📊 لوحتي",
    historyNav: "🗂️ السجل المحفوظ (0/3)",
    historyBadge: "الأرشيف المحلي • آخر 3 عمليات (مجاني) / غير محدود (Pro)",
    historyTitle: "سجل النتائج والفواتير المحفوظة",
    historySub: "المجاني يحفظ آخر 3 عمليات، واشتراك Pro يفتح الأرشيف الدائم بلا حدود.",
    clearHistoryBtn: "مسح السجل",
    monthlyLinkLbl: "رابط الدفع الشهري (Stripe / LemonSqueezy)",
    yearlyLinkLbl: "رابط الدفع السنوي (Stripe / LemonSqueezy)",
    contactNav: "تواصل معنا ↗",
    proNav: "⭐ اشتراك Pro",
    createAccountNav: "إنشاء حساب",
    heroPill: "⚡ 15 أداة ذكية للشغل والحياة • عرض الإطلاق: Pro بـ $2/شهر أو $20/سنة",
    companyBio: "منصة متكاملة تجمع أقوى الأدوات العملية للشغل والحياة اليومية: جداول ميزانية البيت والراتب، خطط السفر اليومية، جداول الوجبات والسعرات، خطط الدراسة العكسية، حساب الأرباح وفرق الصرف، فحص العقود، والفواتير الرسمية.",
    exploreEnginesBtn: "ابدأ حل مشكلتك الآن",
    sectionTitle: "أدوات الشغل والحياة اليومية (15 أداة)",
    sectionSub: "اكتب مشكلتك أو سجّلها صوتياً في المربع الذكي بالأعلى ليفتح لك الأداة المناسبة فوراً ويعطيك جدولاً يومياً جاهزاً.",
    qsTitle: "⚡ اكتب أو سجّل أي مشكلة في شغلك أو حياتك اليومية:",
    smartGoBtn: "حل مشكلتي ⚡",
    showAllToolsBtn: "📂 تصفح جميع الأدوات (15) ↓",
    hideExtraToolsBtn: "🔼 عرض الأدوات الأساسية فقط (6)",
    catAll: "✨ الكل (15)",
    catWork: "💼 شغل ومال وتجارة",
    catLife: "🏠 بيت وميزانية ومشاوير",
    catWellness: "🧳 سفر وصحة ودراسة",
    qs1: "🏠 تقسيم الراتب وميزانية البيت",
    qs2: "🧳 تخطيط السفر والحقائب",
    qs3: "🥗 حساب السعرات والماء اليومي",
    qs4: "🧾 إصدار فاتورة أو فحص عقد",
    openTool: "فتح الأداة",
    magicTag: "⚡ جدول يومي",
    attachBtn: "＋ ملف / صورة",
    voiceStart: "🎙️ صوت",
    voiceStop: "⏹️ إيقاف",
    voiceListening: "🎙️ جاري الاستماع... تحدث بوضوح الآن",
    voiceUnsupported: "المتصفح لا يدعم الصوت المباشر، يمكنك استخدام الأزرار أو الكتابة.",
    voiceDone: "✅ تم تحويل صوتك إلى نص",
    fillSample: "✨ تعبئة مثال",
    runBtn: "إصدار الجدول والحل الآن ⚡",
    clearBtn: "مسح",
    outputHeader: "النتيجة والجدول اليومي",
    exportIcsBtn: "📅 إضافة لتقويم هاتفي (.ics)",
    exportCsvBtn: "📊 تصدير Excel / CSV",
    printBtn: "🧾 طباعة / PDF",
    copyBtn: "📋 نسخ النتيجة",
    copiedBtn: "✅ تم النسخ",
    emptyOutput: "اختر من الأزرار الجاهزة أو جرّب مثالاً أو اكتب/سجّل صوتك للحصول على جدول وحل يومي فوراً.",
    aiCallNav: "📞 المساعد الذكي",
    settingsBtn: "⚙️ الإعدادات",
    footerTag: "أدوات ذكية تحل مشاكل الشغل والحياة بجداول وحلول دقيقة",
    footerCompanyCol: "شركة",
    footerLegalCol: "قانوني",
    linkUseCases: "حالات الاستخدام ↗",
    linkContact: "اتصال وتواصل ↗",
    linkSecurity: "حماية وأمان ↗",
    linkRefund: "سياسة الاشتراك والإلغاء ↗",
    linkPrivacy: "سياسة الخصوصية ↗",
    linkTerms: "شروط الخدمة",
    linkCookies: "سياسة ملفات تعريف الارتباط",
    linkSubprocessors: "المعالجات الفرعية",
    linkCookieSettings: "إعدادات ملفات تعريف الارتباط",
    accBadge: "مساحة عمل Clarix AI • إعداد الحساب",
    accTitle: "إنشاء حساب وتخصيص مساحة العمل",
    accSub: "خطوات سريعة لتجهيز هويتك التجارية وترويسة فواتيرك وعملتك المفضلة.",
    step1Lbl: "الهوية الأساسية",
    step2Lbl: "تخصيص العملة والنشاط",
    step3Lbl: "لوحة الحساب الجاهزة",
    accNameLbl: "الاسم الكامل",
    accBrandLbl: "اسم الشركة أو المشروع (للفواتير)",
    accEmailLbl: "البريد الإلكتروني الرسمي",
    accPhoneLbl: "رقم الهاتف / واتساب للترويسة",
    accNextBtn: "التالي: تخصيص العملة والنشاط ←",
    accRoleLbl: "طبيعة استخدامك الأساسية",
    roleFreelancer: "💼 مستقل / مقدم خدمات",
    roleBusiness: "🏢 شركة / متجر تجاري",
    roleStartup: "🚀 مشروع ناشئ / تقني",
    rolePersonal: "🏠 حياة شخصية وميزانية بيت",
    accCurLbl: "العملة الافتراضية المعتمدة",
    accTaxLbl: "الرقم الضريبي أو السجل (اختياري)",
    accLogoLbl: "⭐ شعار شركتك الخاص للفواتير (ميزة Pro)",
    accColorLbl: "⭐ لون ترويسة الفاتورة الرسمي (ميزة Pro)",
    accBackBtn: "→ رجوع",
    accFinishBtn: "إنشاء الحساب وتفعيل مساحة العمل ✓",
    verifiedBadge: "✓ حساب مُفعّل",
    editProfileBtn: "✏️ تعديل البيانات",
    statPlanLbl: "الباقة الحالية",
    statCurLbl: "العملة المربوطة",
    statHeaderLbl: "ترويسة الفواتير",
    statReadyVal: "جاهزة للطباعة ✓",
    quickLaunchTitle: "ابدأ مباشرة بإحدى أدواتك:",
    qlInvoice: "🧾 إصدار فاتورة باسم مشروعك",
    qlProfit: "🏠 تقسيم الراتب وميزانية البيت",
    qlContract: "🧳 مخطط السفر والميزانية",
    dashUpgradeBtn: "⭐ ترقية الحساب إلى Pro",
    accLogoutBtn: "تسجيل خروج",
    crmBadge: "مساحة أعمال Pro • دفتر العملاء وملخص الأرباح",
    crmTitle: "لوحة الأرباح الشهرية ودفتر العملاء",
    crmSub: "تابع إجمالي فواتيرك وأرباحك المسجلة، واحفظ عملاءك الدائمين لإصدار الفواتير بضغطة واحدة.",
    crmAddClientTitle: "➕ إضافة عميل دائم إلى دفترك",
    crmSaveBtn: "حفظ العميل في الدفتر ✓",
    crmExportBtn: "📊 تصدير تقرير الشهر Excel",
    crmSavedListTitle: "👥 العملاء المحفوظون (اضغط لإصدار فاتورة فورية)",
    contactBadge: "تواصل مباشر",
    contactTitle: "تواصل معنا",
    contactSub: "اختر الوسيلة الأسرع للتواصل المباشر مع فريق Clarix AI:",
    xChannelTitle: "حسابنا الرسمي على منصة X",
    xChannelSub: "@clarix0_ai — مراسلة ومتابعة مباشرة",
    waChannelTitle: "واتساب / تواصل مباشر",
    telChannelTitle: "اتصال هاتفي مباشر",
    callBadge: "المساعد الذكي لأدوات Clarix AI",
    callTitle: "المساعد الذكي",
    callSub: "احكِ مشكلتك في الشغل أو الحياة، ويرشدك المساعد فوراً للأداة المناسبة.",
    callReadyState: "جاهز للمساعدة الصوتية أو النصية",
    startSpeakBtn: "🎙️ ابدأ التحدث الآن",
    stopSpeakBtn: "⏹️ إنهاء التحدث",
    topicProfit: "🏠 تقسيم الراتب وميزانية البيت",
    topicSplit: "🧳 تخطيط السفر والميزانية",
    topicInvoice: "🥗 حساب السعرات والماء اليومي",
    topicDebt: "💰 حساب صافي الربح وفرق الصرف",
    topicContract: "🛡️ فحص العقود أو إصدار فاتورة",
    initialBotMsg: "أهلاً بك في Clarix AI! احكِ مشكلتك في الشغل أو البيت أو السفر أو الدراسة، وسأفتح لك الأداة المناسبة فوراً.",
    sendBtn: "إرسال",
    settingsBadge: "تخصيص التجربة",
    settingsTitle: "إعدادات الموقع البسيطة",
    fontSizeTitle: "حجم الخط المريح للقراءة",
    fontSizeDesc: "تكبير أو تصغير النصوص داخل الموقع والأدوات",
    fontNormal: "عادي",
    fontLarge: "كبير",
    defCurrencyTitle: "العملة الافتراضية في أدوات المال",
    defCurrencyDesc: "تظهر تلقائياً عند فتح أدوات الربح والفواتير والميزانية",
    voiceToggleTitle: "نطق ردود المساعد صوتياً",
    voiceToggleDesc: "قراءة رد المساعد بصوت واضح أثناء الاستخدام",
    gateSub: "مرحباً بك! أنشئ حسابك أو سجّل دخولك للمتابعة",
    gateSkipBtn: "تخطي ↗",
    gateSignupTab: "إنشاء حساب",
    gateLoginTab: "تسجيل دخول",
    gateContinueBtn: "متابعة واختيار الباقة ←",
    gatePlansTitle: "اختر الباقة المناسبة لحسابك",
    gatePlansSub: "يمكنك البدء بالمجاني أو اختيار الباقة الاحترافية أو الألترا",
    cycleMonthly: "شهري",
    cycleYearly: "سنوي (وفر شهرين)",
    tierSuper: "سوبر ألترا",
    chooseSuperTierBtn: "اختيار سوبر ألترا",
    tierPro: "البرو",
    tierUltra: "الألترا",
    freeF1: "✓ 3 استخدامات يومياً",
    freeF2: "✓ 15 أداة للشغل والحياة",
    freeF3: "✓ سجل آخر 3 عمليات",
    proF1: "✓ استخدام غير محدود",
    proF2: "✓ شعار ولون مخصص للفواتير",
    proF3: "✓ تصدير Excel ودفتر العملاء",
    ultraF1: "✓ كل مزايا البرو بتوفير سنوي",
    ultraF2: "✓ أرشيف غير محدود وتقويم (.ics)",
    ultraF3: "✓ أولوية قصوى ودعم مباشر",
    chooseFreeBtn: "اختيار المجاني",
    chooseProTierBtn: "اختيار البرو",
    chooseUltraTierBtn: "اختيار الألترا",
    shareLinkBtn: "🔗 نسخ رابط النتيجة",
    activeSubNotice: "اشتراكك المدفوع مُفعّل حالياً.",
    cancelSubBtn: "إلغاء الاشتراك",
    activeTrackerTitle: "✅ متابعة المهام والخطط المحفوظة",
    sharedBadge: "بطاقة مشاركة تفاعلية • Clarix AI",
    sharedTitle: "معاينة النتيجة والعرض التفاعلي",
    sharedSub: "نسخة جاهزة للمشاركة مع العميل أو الشريك أو الزميل.",
    closeBtn: "إغلاق",
    heroPromoChip: "🎁 عرض خاص: Pro بـ $2/شهر أو $20/سنة",
    promoBanner: "🎁 عرض الإطلاق: اشتراك شهري بـ $2 فقط أو سنوي بـ $20 (وفر شهرين كاملين) — 3 استخدامات مجانية يومياً للجميع.",
    proModalBadge: "اشتراك Clarix AI Pro • جميع الميزات الاحترافية",
    proModalTitle: "الترقية إلى الاشتراك المدفوع (Pro)",
    proModalSub: "افتح الاستخدام غير المحدود لجميع الأدوات الـ 15 مع كافة ميزات الأعمال والتخصيص.",
    monthlyPlanBadge: "الباقة الشهرية",
    perMonth: "/ شهر",
    perk1: "✓ استخدام غير محدود لجميع الأدوات الـ 15 بدون انتظار 24 ساعة",
    perk2: "✓ وضع شعار شركتك ولون هويتك على الفواتير (White-Label)",
    perk3: "✓ إزالة اسم Clarix AI من الفواتير ورسائل واتساب",
    perk_m4: "✓ دفتر العملاء الدائمين + لوحة الأرباح الشهرية التلقائية",
    perk_m5: "✓ تصدير جميع الجداول اليومية والمالية كملف Excel / CSV",
    chooseMonthlyBtn: "اختيار الباقة الشهرية",
    yearlyPlanBadge: "الأكثر توفيراً • سنوية",
    perYear: "/ سنة",
    perk4: "✓ كل مزايا الباقة الشهرية بتوفير سنوي كبير",
    perk5: "✓ أرشيف سجل محفوظ دائم بلا حدود (بدل 3 عمليات فقط)",
    perk6: "✓ تصدير تقويم الموبايل (.ics) وطباعة PDF غير محدودة",
    perk_y4: "✓ أولوية الدعم المباشر والوصول المبكر لكل أداة جديدة",
    chooseYearlyBtn: "اختيار الباقة السنوية",
    planSelectedLabel: "✓ تم اختيار هذه الباقة",
    payMethodsTitle: "طرق الدفع المضمونة والآمنة",
    payMethodsNote: "تتم المدفوعات الإلكترونية عبر بوابات دفع عالمية موثوقة ومشفرة (Stripe / Apple Pay / Google Pay / Visa / Mastercard). وللمناطق التي تتطلب تنسيقاً مباشراً، تتوفر قنوات تواصل رسمية موثقة لتأكيد الاشتراك وإصدار فاتورة.",
    payOpt1Title: "💳 بطاقات Visa / Mastercard وApple Pay / Google Pay",
    payOpt1Sub: "دفع إلكتروني مشفر عبر بوابة دفع معتمدة مع إيصال فوري",
    payOpt2Title: "🛡️ تأكيد مباشر عبر القنوات الرسمية لـ Clarix AI",
    payOpt2Sub: "تواصل مباشر عبر @clarix0_ai أو الرقم المعتمد لتفعيل الاشتراك",
    confirmProBtn: "تأكيد طلب الاشتراك وحفظ الاختيار",
    verifyOfficialBtn: "التحقق من الحساب الرسمي @clarix0_ai ↗"
  },
  en: {
    dashNav: "📊 My Dashboard",
    historyNav: "🗂️ Saved History (0/3)",
    historyBadge: "Local Archive • Last 3 Free / Unlimited Pro",
    historyTitle: "Saved Results & Invoices",
    historySub: "Free plan keeps your last 3 items; Pro unlocks unlimited permanent history.",
    clearHistoryBtn: "Clear History",
    monthlyLinkLbl: "Monthly Checkout Link (Stripe / LemonSqueezy)",
    yearlyLinkLbl: "Yearly Checkout Link (Stripe / LemonSqueezy)",
    contactNav: "Contact Us ↗",
    proNav: "⭐ Pro Plan",
    createAccountNav: "Create Account",
    heroPill: "⚡ 12 Smart Tools for Work & Life • Launch Offer: Pro $2/mo or $20/yr",
    companyBio: "An all-in-one toolkit for work and daily life: weekly salary & home budgets, day-by-day travel itineraries, daily meal & calorie plans, reverse exam study schedules, net profit & FX guard, contract trap auditing, and printable invoices.",
    exploreEnginesBtn: "Start Solving Now",
    sectionTitle: "Work & Everyday Life Tools (15 Tools)",
    sectionSub: "Type or speak any problem in the smart bar above—we will open the right tool and generate a daily schedule.",
    qsTitle: "⚡ Type or speak any work or daily life problem:",
    smartGoBtn: "Solve Now ⚡",
    showAllToolsBtn: "📂 Browse All Tools (15) ↓",
    hideExtraToolsBtn: "🔼 Show Core Tools Only (6)",
    catAll: "✨ All (15)",
    catWork: "💼 Work & Business",
    catLife: "🏠 Home, Budget & Trips",
    catWellness: "🧳 Travel, Health & Study",
    qs1: "🏠 Split Salary & Home Budget",
    qs2: "🧳 Travel Budget & Packing",
    qs3: "🥗 Daily Calories & Water",
    qs4: "🧾 Invoice or Contract Check",
    openTool: "Open Tool",
    magicTag: "⚡ Daily Plan",
    attachBtn: "＋ File / Image",
    voiceStart: "🎙️ Voice",
    voiceStop: "⏹️ Stop",
    voiceListening: "🎙️ Listening... speak clearly now",
    voiceUnsupported: "Live voice is unsupported in this browser; use buttons or text.",
    voiceDone: "✅ Voice converted to text",
    fillSample: "✨ Fill Example",
    runBtn: "Generate Plan & Result ⚡",
    clearBtn: "Clear",
    outputHeader: "Ready Result & Daily Schedule",
    exportIcsBtn: "📅 Add to Phone Calendar (.ics)",
    exportCsvBtn: "📊 Export Excel / CSV",
    printBtn: "🧾 Print / PDF",
    copyBtn: "📋 Copy Result",
    copiedBtn: "✅ Copied",
    emptyOutput: "Pick quick buttons, load an example, or use text/voice to get a daily plan immediately.",
    aiCallNav: "📞 Smart Assistant",
    settingsBtn: "⚙️ Settings",
    footerTag: "Smart tools solving work & life problems with daily plans",
    footerCompanyCol: "Company",
    footerLegalCol: "Legal",
    linkUseCases: "Use Cases",
    linkContact: "Contact",
    linkSecurity: "Security",
    linkPrivacy: "Privacy Policy",
    linkTerms: "Terms of Service",
    linkCookies: "Cookie Policy",
    linkSubprocessors: "Subprocessors",
    linkCookieSettings: "Cookie Settings",
    accBadge: "Clarix AI Workspace • Account Setup",
    accTitle: "Create Account & Configure Workspace",
    accSub: "Quick onboarding to configure your business identity, invoice headers, and default currency.",
    step1Lbl: "Identity & Contact",
    step2Lbl: "Currency & Role",
    step3Lbl: "Workspace Ready",
    accNameLbl: "Full Name",
    accBrandLbl: "Company / Brand Name (For Invoices)",
    accEmailLbl: "Official Email Address",
    accPhoneLbl: "Phone / WhatsApp for Headers",
    accNextBtn: "Next: Currency & Activity →",
    accRoleLbl: "Primary Usage",
    roleFreelancer: "💼 Freelancer / Service Provider",
    roleBusiness: "🏢 Company / Commercial Store",
    roleStartup: "🚀 Tech Startup / Founder",
    rolePersonal: "🏠 Personal Life & Home Budget",
    accCurLbl: "Default Preferred Currency",
    accTaxLbl: "Tax / Registration ID (Optional)",
    accLogoLbl: "⭐ Custom Brand Logo for Invoices (Pro)",
    accColorLbl: "⭐ Official Invoice Accent Color (Pro)",
    accBackBtn: "← Back",
    accFinishBtn: "Create Account & Activate Workspace ✓",
    verifiedBadge: "✓ Active Workspace",
    editProfileBtn: "✏️ Edit Profile",
    statPlanLbl: "Current Plan",
    statCurLbl: "Linked Currency",
    statHeaderLbl: "Invoice Header",
    statReadyVal: "Print-Ready ✓",
    quickLaunchTitle: "Launch a tool pre-linked with your profile:",
    qlInvoice: "🧾 Issue Branded Invoice",
    qlProfit: "🏠 Home Salary Budget",
    qlContract: "🧳 Travel & Packing Planner",
    dashUpgradeBtn: "⭐ Upgrade Workspace to Pro",
    accLogoutBtn: "Log Out",
    crmBadge: "Pro Business Workspace • Client Book & Profit Summary",
    crmTitle: "Monthly Profit Summary & Saved Clients",
    crmSub: "Track recorded invoices and net profits, and save repeat clients for one-click invoicing.",
    crmAddClientTitle: "➕ Add Repeat Client to Your Book",
    crmSaveBtn: "Save Client ✓",
    crmExportBtn: "📊 Export Monthly Excel",
    crmSavedListTitle: "👥 Saved Clients (Click to Issue Instant Invoice)",
    contactBadge: "Direct Contact",
    contactTitle: "Contact Us",
    contactSub: "Choose the fastest channel to reach the Clarix AI team directly:",
    xChannelTitle: "Official X Profile",
    xChannelSub: "@clarix0_ai — Direct messaging & updates",
    waChannelTitle: "WhatsApp / Direct Chat",
    telChannelTitle: "Direct Phone Call",
    callBadge: "Clarix Smart Assistant",
    callTitle: "Smart Assistant",
    callSub: "Describe any work or daily life problem—get routed to the right tool immediately.",
    callReadyState: "Ready for voice or text help",
    startSpeakBtn: "🎙️ Start Speaking",
    stopSpeakBtn: "⏹️ Stop Speaking",
    topicProfit: "🏠 Home Salary Budget (50/30/20)",
    topicSplit: "🧳 Travel Budget & Packing",
    topicInvoice: "🥗 Daily Calories & Water",
    topicDebt: "💰 Net Profit & FX Guard",
    topicContract: "🛡️ Contract Audit or Invoice",
    initialBotMsg: "Welcome to Clarix AI! Tell me your problem in work, home budget, travel, health, or study and I will open the right tool.",
    sendBtn: "Send",
    settingsBadge: "Preferences",
    settingsTitle: "Simple Website Settings",
    fontSizeTitle: "Comfortable Reading Font Size",
    fontSizeDesc: "Scale text size across the workspace and tools",
    fontNormal: "Normal",
    fontLarge: "Large",
    defCurrencyTitle: "Default Currency in Financial Tools",
    defCurrencyDesc: "Applied automatically across profit, budget, and invoice tools",
    voiceToggleTitle: "Read Assistant Replies Aloud",
    voiceToggleDesc: "Speak responses clearly during voice sessions",
    gateSub: "Welcome! Create an account or log in to continue",
    gateSkipBtn: "Skip ↗",
    gateSignupTab: "Create Account",
    gateLoginTab: "Log In",
    gateContinueBtn: "Continue to Plans →",
    gatePlansTitle: "Choose a Plan for Your Account",
    gatePlansSub: "Start with Free or pick Pro or Ultra",
    cycleMonthly: "Monthly",
    cycleYearly: "Yearly (Save 2 Mos)",
    tierSuper: "Super Ultra",
    chooseSuperTierBtn: "Choose Super Ultra",
    tierPro: "Pro",
    tierUltra: "Ultra",
    freeF1: "✓ 3 daily runs",
    freeF2: "✓ 12 work & life tools",
    freeF3: "✓ Last 3 saved items",
    proF1: "✓ Unlimited runs",
    proF2: "✓ Custom logo & invoice color",
    proF3: "✓ Excel export & client book",
    ultraF1: "✓ All Pro features + yearly value",
    ultraF2: "✓ Unlimited history & (.ics) calendar",
    ultraF3: "✓ Priority support & early access",
    chooseFreeBtn: "Choose Free",
    chooseProTierBtn: "Choose Pro",
    chooseUltraTierBtn: "Choose Ultra",
    shareLinkBtn: "🔗 Copy Result Link",
    activeSubNotice: "Your paid subscription is currently active.",
    cancelSubBtn: "Cancel Subscription",
    activeTrackerTitle: "✅ Active Tasks & Saved Plans Tracker",
    sharedBadge: "Interactive Share Card • Clarix AI",
    sharedTitle: "Interactive Result & Offer Preview",
    sharedSub: "Clean view ready to share with a client, partner, or teammate.",
    closeBtn: "Close",
    heroPromoChip: "🎁 Launch Offer: Pro $2/mo or $20/yr",
    promoBanner: "🎁 Launch Offer: $2/month or $20/year (save 2 months) — includes 3 free daily runs for everyone.",
    proModalBadge: "Clarix AI Pro • Full Professional Suite",
    proModalTitle: "Upgrade to Paid Subscription (Pro)",
    proModalSub: "Unlock unlimited daily runs across all 12 tools with all business & customization features.",
    monthlyPlanBadge: "Monthly Plan",
    perMonth: "/ month",
    perk1: "✓ Unlimited runs across all 12 tools (zero 24h wait)",
    perk2: "✓ White-label invoices with custom logo & brand color",
    perk3: "✓ Remove Clarix AI branding from invoices & WhatsApp",
    perk_m4: "✓ Repeat Client Book + Automatic Monthly Profit Dashboard",
    perk_m5: "✓ Export all daily schedules & financial tables to Excel / CSV",
    chooseMonthlyBtn: "Select Monthly Plan",
    yearlyPlanBadge: "Best Value • Annual",
    perYear: "/ year",
    perk4: "✓ All Monthly Plan features with huge annual savings",
    perk5: "✓ Unlimited permanent history archive (vs 3 free items)",
    perk6: "✓ Phone Calendar (.ics) export & unlimited PDF prints",
    perk_y4: "✓ Priority direct support & early access to new tools",
    chooseYearlyBtn: "Select Annual Plan",
    planSelectedLabel: "✓ Plan Selected",
    payMethodsTitle: "Verified & Secure Payment Methods",
    payMethodsNote: "Online payments are processed via trusted, encrypted global gateways (Stripe / Apple Pay / Google Pay / Visa / Mastercard). For regions requiring direct coordination, official verified channels are available.",
    payOpt1Title: "💳 Visa / Mastercard, Apple Pay & Google Pay",
    payOpt1Sub: "Encrypted checkout via verified payment gateway with instant receipt",
    payOpt2Title: "🛡️ Direct Verification via Official Clarix AI Channels",
    payOpt2Sub: "Direct coordination via @clarix0_ai or official phone to activate & issue invoice",
    confirmProBtn: "Confirm Subscription Request",
    verifyOfficialBtn: "Verify Official Handle @clarix0_ai ↗"
  }
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function copyDirectText(encodedText, btnEl) {
  const decoded = decodeURIComponent(encodedText);
  navigator.clipboard?.writeText(decoded).catch(() => {});
  if (btnEl) {
    const oldText = btnEl.textContent;
    btnEl.textContent = currentLang === 'ar' ? '✅ تم النسخ' : '✅ Copied';
    setTimeout(() => { btnEl.textContent = oldText; }, 1600);
  }
}

function buildDirectWhatsAppHtml(messageText) {
  const isAr = currentLang === 'ar';
  const encoded = encodeURIComponent(messageText);
  const waUrl = `https://wa.me/?text=${encoded}`;
  return `
    <div class="engine-action-bar">
      <a href="${waUrl}" target="_blank" rel="noopener" class="btn-wa-direct">
        ${isAr ? '📲 إرسال مباشر عبر واتساب ↗' : '📲 Send Directly on WhatsApp ↗'}
      </a>
      <button type="button" class="btn-whatsapp" onclick="copyDirectText('${encoded}', this)">
        ${isAr ? '📋 نسخ رسالة واتساب' : '📋 Copy WhatsApp Text'}
      </button>
    </div>
  `;
}

function exportCurrentResultCsv() {
  if (!isProUser()) {
    openProSubModal();
    return;
  }
  if (!currentCsvRows || !currentCsvRows.length) return;
  const csvContent = "\uFEFF" + currentCsvRows.map(row =>
    row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentCsvFilename || 'clarix-export.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Mobile Calendar (.ics) Generator
function downloadCalendarIcs() {
  if (!currentIcsEvents || !currentIcsEvents.length) return;
  const pad = (n) => String(n).padStart(2, '0');
  const formatIcsDate = (dateObj) => {
    return `${dateObj.getFullYear()}${pad(dateObj.getMonth() + 1)}${pad(dateObj.getDate())}`;
  };
  const escIcs = (s) => String(s || '').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clarix AI//Daily Schedule//EN',
    'CALSCALE:GREGORIAN'
  ];

  const baseDate = new Date();
  currentIcsEvents.forEach((ev, idx) => {
    const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + (ev.dayOffset || idx));
    const end = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + (ev.dayOffset || idx) + 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:clarix-${Date.now()}-${idx}@clarix.ai`,
      `DTSTAMP:${formatIcsDate(baseDate)}T080000Z`,
      `DTSTART;VALUE=DATE:${formatIcsDate(start)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(end)}`,
      `SUMMARY:${escIcs(ev.summary)}`,
      `DESCRIPTION:${escIcs(ev.description)}`,
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentIcsFilename || 'clarix-plan.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Monthly Metrics & CRM Helpers
function getMonthlyMetrics() {
  try {
    return JSON.parse(localStorage.getItem(CLARIX_METRICS_KEY) || '{"invoiced":0,"profit":0,"count":0}');
  } catch {
    return { invoiced: 0, profit: 0, count: 0 };
  }
}

function recordMonthlyMetric(invoicedDelta = 0, profitDelta = 0) {
  const m = getMonthlyMetrics();
  m.invoiced = +(Number(m.invoiced || 0) + Number(invoicedDelta || 0)).toFixed(2);
  m.profit = +(Number(m.profit || 0) + Number(profitDelta || 0)).toFixed(2);
  m.count = (Number(m.count || 0) + 1);
  localStorage.setItem(CLARIX_METRICS_KEY, JSON.stringify(m));
}

function getSavedClients() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_CRM_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveCrmClient(name, phone = '') {
  if (!name || !name.trim()) return;
  const list = getSavedClients();
  const cleanName = name.trim();
  const idx = list.findIndex(c => c.name.toLowerCase() === cleanName.toLowerCase());
  const item = { name: cleanName, phone: phone.trim(), updatedAt: new Date().toISOString().slice(0, 10) };
  if (idx >= 0) list[idx] = { ...list[idx], ...item };
  else list.unshift(item);
  localStorage.setItem(CLARIX_CRM_KEY, JSON.stringify(list.slice(0, 50)));
}

function openProWorkspaceModal() {
  if (!isProUser()) {
    openProSubModal();
    return;
  }
  const m = getMonthlyMetrics();
  const clients = getSavedClients();
  const isAr = currentLang === 'ar';

  const stripEl = document.getElementById('monthlySummaryStrip');
  if (stripEl) {
    stripEl.innerHTML = `
      <div class="acc-stat-box">
        <span>${isAr ? 'إجمالي الفواتير المُصدرة' : 'Total Invoiced'}</span>
        <strong>${m.invoiced} ${defaultCurrency}</strong>
      </div>
      <div class="acc-stat-box">
        <span>${isAr ? 'صافي الأرباح المحسوبة' : 'Recorded Net Profit'}</span>
        <strong style="color:#059669;">${m.profit} ${defaultCurrency}</strong>
      </div>
      <div class="acc-stat-box">
        <span>${isAr ? 'العملاء المحفوظون' : 'Saved Clients'}</span>
        <strong>${clients.length}</strong>
      </div>
    `;
  }

  const listEl = document.getElementById('crmClientsList');
  if (listEl) {
    if (!clients.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:20px;">${isAr ? 'لا يوجد عملاء محفوظون بعد. أضف أول عميل بالأعلى!' : 'No saved clients yet. Add your first client above!'}</div>`;
    } else {
      listEl.innerHTML = clients.map(c => `
        <div class="history-record-card">
          <div>
            <strong>${escapeHtml(c.name)}</strong>
            <div class="history-record-meta" dir="ltr">${escapeHtml(c.phone || '')}</div>
          </div>
          <div class="history-record-actions">
            <button type="button" class="btn-primary" style="padding:6px 12px; font-size:0.82rem;" onclick="launchInvoiceForClient('${encodeURIComponent(c.name)}')">
              ${isAr ? '🧾 إصدار فاتورة' : '🧾 Issue Invoice'}
            </button>
          </div>
        </div>
      `).join('');
    }
  }

  const activeTasksEl = document.getElementById('dashboardActiveTasks');
  if (activeTasksEl) {
    let savedTasks = [];
    try { savedTasks = JSON.parse(localStorage.getItem(CLARIX_TASKS_KEY) || '[]'); } catch {}
    if (!Array.isArray(savedTasks) || !savedTasks.length) {
      activeTasksEl.innerHTML = `<div class="empty-state" style="padding:16px;">${isAr ? 'لا توجد مهام محفوظة حالياً.' : 'No active checklist items yet.'}</div>`;
    } else {
      activeTasksEl.innerHTML = savedTasks.map((tk, i) => `
        <div class="task-item-card ${tk.done ? 'done' : ''}" onclick="toggleDashboardTask(${i})">
          <div class="task-left">
            <span class="task-check">${tk.done ? '✓' : ''}</span>
            <span class="task-text">${escapeHtml(tk.text)}</span>
          </div>
          <span class="task-priority-tag">#${i + 1}</span>
        </div>
      `).join('');
    }
  }

  document.getElementById('proWorkspaceModal')?.classList.add('open');
}

function toggleDashboardTask(idx) {
  let savedTasks = [];
  try { savedTasks = JSON.parse(localStorage.getItem(CLARIX_TASKS_KEY) || '[]'); } catch {}
  if (!savedTasks[idx]) return;
  savedTasks[idx].done = !savedTasks[idx].done;
  localStorage.setItem(CLARIX_TASKS_KEY, JSON.stringify(savedTasks));
  openProWorkspaceModal();
}

document.getElementById('cancelSubscriptionBtn')?.addEventListener('click', () => {
  if (isFounderAccount()) return;
  localStorage.setItem(CLARIX_PRO_KEY, 'false');
  syncCancelSubscriptionVisibility();
  refreshAccountUI();
  updateQuotaBannerUI();
});

function launchInvoiceForClient(encodedName) {
  const clientName = decodeURIComponent(encodedName);
  document.getElementById('proWorkspaceModal')?.classList.remove('open');
  openTool(4, false);
  const inp = document.getElementById('qf_clientName');
  if (inp) inp.value = clientName;
}

function transferProfitToInvoice(amount, currency) {
  const isAr = currentLang === 'ar';
  defaultCurrency = currency || defaultCurrency;
  openTool(4, false);
  const rowsList = document.getElementById('invoiceRowsList');
  if (rowsList) {
    rowsList.innerHTML = '';
    addInvoiceLineRow(isAr ? 'الخدمة / المشروع المعتمد' : 'Approved Service / Project', '1', String(amount));
  }
  const depInp = document.getElementById('qf_firstDeposit');
  if (depInp) depInp.value = String(Math.round(amount * 0.5));
  generateSmartDecision();
}

// Smart Problem Router across Work + Daily Life

function runDeterministicCodeAudit(rawCode) {
  const lines = String(rawCode || '').split('\n');
  const issues = [];
  let fixedLines = [];

  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    let cur = line;

    // 1. Check assignment (=) inside if (...) instead of comparison (===)
    const ifAssignMatch = cur.match(/\bif\s*\(\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*([^=][^)]*)\)/);
    if (ifAssignMatch) {
      const varName = ifAssignMatch[1];
      const rhsVal = ifAssignMatch[2].trim();
      issues.push({
        line: lineNo,
        severity: 'err',
        msgAr: `السطر ${lineNo}: استخدام إسناد (=) داخل شرط if بدل المقارنة (===) مما قد يغيّر قيمة المتغير «${varName}».`,
        msgEn: `Line ${lineNo}: Assignment (=) inside if() instead of strict equality (===) on "${varName}".`
      });
      cur = cur.replace(ifAssignMatch[0], `if (${varName} === ${rhsVal})`);
    }

    // 2. Check loose equality (==) when !== or === is safer
    if (/(^|[^=!<>])==([^=])/.test(cur)) {
      issues.push({
        line: lineNo,
        severity: 'warn',
        msgAr: `السطر ${lineNo}: استخدام مقارنة غير صارمة (==) — يُفضّل (===) لتجنب تحويل الأنواع غير المتوقع.`,
        msgEn: `Line ${lineNo}: Loose equality (==) detected — prefer strict equality (===).`
      });
      cur = cur.replace(/(^|[^=!<>])==([^=])/g, '$1===$2');
    }

    // 3. Check unguarded getElementById(...).addEventListener(...)
    if (/getElementById\([^)]+\)\.addEventListener\(/ .test(cur) && !/\?\./.test(cur)) {
      issues.push({
        line: lineNo,
        severity: 'warn',
        msgAr: `السطر ${lineNo}: ربط حدث addEventListener مباشرة على getElementById قد يسبب خطأ إذا كان العنصر غير موجود.`,
        msgEn: `Line ${lineNo}: Direct addEventListener on getElementById without null/optional check.`
      });
      cur = cur.replace(/(getElementById\([^)]+\))\.addEventListener\(/g, '$1?.addEventListener(');
    }

    // 4. Track braces, parens, brackets
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth--;
      else if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth--;
      else if (ch === '[') bracketDepth++;
      else if (ch === ']') bracketDepth--;
    }

    fixedLines.push(cur);
  });

  if (parenDepth > 0) {
    issues.push({
      line: lines.length,
      severity: 'err',
      msgAr: `يوجد ${parenDepth} قوس هلالي '(' غير مغلق — أُضيف ')' في نهاية الكود.`,
      msgEn: `${parenDepth} unclosed '(' parenthesis — appended ')' at end.`
    });
    fixedLines.push(')'.repeat(parenDepth));
  }
  if (bracketDepth > 0) {
    issues.push({
      line: lines.length,
      severity: 'err',
      msgAr: `يوجد ${bracketDepth} قوس مربع '[' غير مغلق — أُضيف ']' في نهاية الكود.`,
      msgEn: `${bracketDepth} unclosed '[' bracket — appended ']' at end.`
    });
    fixedLines.push(']'.repeat(bracketDepth));
  }
  if (braceDepth > 0) {
    issues.push({
      line: lines.length,
      severity: 'err',
      msgAr: `يوجد ${braceDepth} قوس معقوف '{' غير مغلق — أُضيف '}' لإغلاق الكتلة البرمجية.`,
      msgEn: `${braceDepth} unclosed '{' brace — appended '}' to close block.`
    });
    for (let b = 0; b < braceDepth; b++) fixedLines.push('}');
  } else if (braceDepth < 0) {
    issues.push({
      line: lines.length,
      severity: 'err',
      msgAr: `يوجد ${Math.abs(braceDepth)} قوس إغلاق '}' إضافي بلا فتح.`,
      msgEn: `${Math.abs(braceDepth)} extra closing '}' brace(s) detected.`
    });
  }

  return {
    issues,
    fixedCode: fixedLines.join('\n')
  };
}


const ROLE_ROUTER_CONFIG = {
  all: {
    placeholderAr: "مثلاً: مسافر 5 أيام ومعي 400$، وزني 85 وبدي أنحف، عميل طلب خصم، تقسيم راتبي الشهري...",
    pills: [
      { label: "🏠 تقسيم الراتب وميزانية البيت", q: "تقسيم الراتب وميزانية البيت" },
      { label: "🧳 تخطيط السفر والحقائب", q: "تخطيط السفر والحقائب" },
      { label: "🥗 حساب السعرات والماء اليومي", q: "حساب السعرات والماء اليومي" },
      { label: "🛠️ فحص كود برمجي وتصحيحه", q: "فحص كود برمجي وتصحيحه" }
    ]
  },
  store: {
    placeholderAr: "مثلاً: حساب صافي الربح، فرق الصرف والعمولات، إصدار فاتورة عميل، أو خطة محتوى أسبوعية...",
    pills: [
      { label: "📊 صافي الربح وباقات التسعير", q: "حساب صافي الربح ونقطة التعادل" },
      { label: "💱 فرق الصرف والأسعار الآمنة", q: "حساب فرق الصرف والأسعار" },
      { label: "🧾 إصدار فاتورة أو عرض سعر", q: "إصدار فاتورة أو عرض سعر" },
      { label: "📣 خطة محتوى أسبوعية (7 أيام)", q: "خطة محتوى أسبوعية" }
    ]
  },
  freelancer: {
    placeholderAr: "مثلاً: تسعير مشروع بالساعة، فحص بنود عقد قبل التوقيع، رد على طلب خصم، أو إصدار فاتورة...",
    pills: [
      { label: "⏱️ تسعير مشروع بالساعة والباقة", q: "تسعير مشروع بالساعة والباقة" },
      { label: "🛡️ فحص عقد وكشف الفخاخ", q: "فحص عقد وكشف الفخاخ" },
      { label: "🤝 رد على طلب خصم أو دفعة", q: "رد على طلب خصم أو دفعة" },
      { label: "🧾 إصدار فاتورة للعميل", q: "إصدار فاتورة للعميل" }
    ]
  },
  student: {
    placeholderAr: "مثلاً: جدول دراسة قبل الامتحان، تقسيم الراتب، جدول وجبات وسعرات، أو مقارنة خيارات...",
    pills: [
      { label: "⏳ جدول دراسة عكسي قبل الامتحان", q: "جدول دراسة قبل الامتحان" },
      { label: "🏠 تقسيم الراتب وميزانية الشهر", q: "تقسيم الراتب وميزانية الشهر" },
      { label: "🥗 جدول السعرات والماء اليومي", q: "حساب السعرات والماء اليومي" },
      { label: "⚖️ مقارنة 3 خيارات لاتخاذ قرار", q: "مقارنة 3 خيارات" }
    ]
  }
};

function selectRouterRole(roleKey, btnEl) {
  document.querySelectorAll('#inlineRolePills .mini-role-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const cfg = ROLE_ROUTER_CONFIG[roleKey] || ROLE_ROUTER_CONFIG.all;
  const inp = document.getElementById('smartRouterInput');
  if (inp && currentLang === 'ar') inp.placeholder = cfg.placeholderAr;
  const pillsWrap = document.getElementById('smartRouterQuickPills');
  if (pillsWrap) {
    pillsWrap.innerHTML = cfg.pills.map(p =>
      `<button type="button" class="qs-pill" onclick="routeProblemText('${p.q.replace(/'/g, '')}')">${p.label}</button>`
    ).join('');
  }
}

function switchDashboardTab(tabName, btnEl) {
  document.querySelectorAll('.dash-tab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  document.getElementById('dashTabClients')?.classList.toggle('hidden-btn', tabName !== 'clients');
  document.getElementById('dashTabTasks')?.classList.toggle('hidden-btn', tabName !== 'tasks');
  document.getElementById('dashTabTeam')?.classList.toggle('hidden-btn', tabName !== 'team');
}

function detectToolFromProblem(rawText) {
  const q = rawText.toLowerCase();
  if (q.includes('سفر') || q.includes('رحلة') || q.includes('حقيبة') || q.includes('شنطة') || q.includes('مسافر') || q.includes('travel') || q.includes('trip')) return 12;
  if (q.includes('سعرات') || q.includes('وزن') || q.includes('بروتين') || q.includes('رجيم') || q.includes('أنحف') || q.includes('ماء') || q.includes('calorie') || q.includes('diet')) return 13;
  if (q.includes('راتب') || q.includes('بيت') || q.includes('إيجار') || q.includes('ادخار') || q.includes('مصروف') || q.includes('salary') || q.includes('home budget')) return 14;
  if (q.includes('دراسة') || q.includes('امتحان') || q.includes('صفحة') || q.includes('منهج') || q.includes('مذاكرة') || q.includes('study') || q.includes('exam')) return 15;
  if (q.includes('بنزين') || q.includes('وقود') || q.includes('سيارة') || q.includes('مشوار') || q.includes('كيلومتر') || q.includes('fuel') || q.includes('gas')) return 16;
  if (q.includes('صرف') || q.includes('عملة') || q.includes('دولار') || q.includes('ليرة') || q.includes('fx') || q.includes('exchange')) return 9;
  if (q.includes('مقارنة') || q.includes('عروض') || q.includes('محتار') || q.includes('مورد') || q.includes('compare') || q.includes('matrix')) return 11;
  if (q.includes('كود') || q.includes('برمجي') || q.includes('خطأ برمجي') || q.includes('code') || q.includes('syntax')) return 19;
  if (q.includes('عقد') || q.includes('فخ') || q.includes('فخاخ') || q.includes('بند') || q.includes('contract')) return 2;
  if (q.includes('تقاسم') || q.includes('تقسيم') || q.includes('تسوية') || q.includes('شركاء') || q.includes('split')) return 3;
  if (q.includes('فاتورة') || q.includes('إيصال') || q.includes('عرض سعر') || q.includes('invoice') || q.includes('quote')) return 4;
  if (q.includes('تفاوض') || q.includes('خصم') || q.includes('متأخرة') || q.includes('يماطل') || q.includes('discount') || q.includes('overdue')) return 6;
  return 1;
}

function routeProblemText(rawText) {
  const clean = (rawText || '').replace(/^[🏠🧳🥗🧾🤝🛡️💱⏱️⚖️💰🧮📅🔍✅🚗⏳\s]+/, '').trim();
  const targetId = detectToolFromProblem(clean);
  openTool(targetId, false);
  const ta = document.getElementById('toolInput');
  if (ta && clean) {
    ta.value = clean;
  }
}

function auditContractLocally(rawText) {
  const rules = [
    {
      regex: /يتجدد تلقائياً|تجديد تلقائي|auto-?renew/i,
      titleAr: "فخ التجديد التلقائي الصامت",
      titleEn: "Silent Auto-Renewal Trap",
      whyAr: "قد يُلزمك بدفع سنة جديدة كاملة تلقائياً إذا نسيت إرسال إشعار الإلغاء قبل الموعد.",
      whyEn: "Locks you into another full term automatically if you miss the notice window.",
      fixAr: "لا يتجدد العقد تلقائياً إلا بموافقة خطية صريحة من الطرفين قبل انتهائه.",
      fixEn: "This agreement does not auto-renew and requires written consent from both parties."
    },
    {
      regex: /تأجيل الدفعة|حجز الدفعة|دون سقف زمني|held indefinitely|delay payment/i,
      titleAr: "فخ تعليق الدفعة الأخيرة بدون موعد",
      titleEn: "Indefinite Payment Hold",
      whyAr: "يسمح للعميل بتأخير مستحقاتك لشهور بحجة المراجعة دون حد أقصى.",
      whyEn: "Allows the client to delay your final payout indefinitely under review.",
      fixAr: "يُعتبر التسليم معتمداً تلقائياً خلال 7 أيام عمل ما لم ترد ملاحظات مكتوبة، وتُدفع المستحقات خلال 14 يوماً كحد أقصى.",
      fixEn: "Deliverables are deemed accepted within 7 business days unless written feedback is sent, with payout due within 14 days."
    },
    {
      regex: /غرامة تأخير|شرط جزائي|late penalty|liquidated damages/i,
      titleAr: "فخ الغرامة أو الشرط الجزائي المبالغ فيه",
      titleEn: "Asymmetric Late Penalty",
      whyAr: "غرامة التأخير غير المتوازنة قد تلتهم أرباحك بالكامل حتى لو كان التأخير بسبب الطرف الآخر.",
      whyEn: "Heavy penalties can wipe out your margin even if delays are caused by the client.",
      fixAr: "تُطبّق فترة سماح 5 أيام عمل، ولا تُفرض أي غرامة إذا كان التأخير ناتجاً عن تأخر العميل في تزويد البيانات أو الاعتماد.",
      fixEn: "A 5-business-day grace period applies, and no penalty applies for client-caused delays."
    },
    {
      regex: /ملكية فكرية.*قبل الدفع|تنتقل الملكية قبل|ip transfers upon creation/i,
      titleAr: "فخ نقل الملكية قبل استلام المال",
      titleEn: "Pre-Payment IP Transfer",
      whyAr: "يفقدك حقك القانوني في العمل قبل أن تستلم كامل مستحقاتك المالية.",
      whyEn: "Transfers your ownership rights before you are actually paid in full.",
      fixAr: "تنتقل حقوق الملكية الفكرية للعمل إلى العميل فور سداد كامل المستحقات المالية المتفق عليها.",
      fixEn: "Intellectual property rights transfer strictly upon receipt of full agreed payment."
    },
    {
      regex: /لا يحق استرداد|غير قابلة للاسترداد|non-?refundable/i,
      titleAr: "شرط عدم الاسترداد المطلق",
      titleEn: "Strict Non-Refundable Clause",
      whyAr: "يحتاج لتوضيح ما يحدث في حال إلغاء العمل من أحد الطرفين قبل البدء.",
      whyEn: "Needs clear milestones so neither party loses unfairly if cancelled early.",
      fixAr: "تُحتسب الدفعة الأولى لتغطية مرحلة التأسيس والبدء، وفي حال الإلغاء يُحاسب كل طرف على المراحل المنجزة فعلياً فقط.",
      fixEn: "Initial deposit covers onboarding; if cancelled, settlement is based strictly on completed milestones."
    },
    {
      regex: /تعديلات مفتوحة|تعديلات غير محدودة|unlimited revisions/i,
      titleAr: "فخ التعديلات المفتوحة بلا سقف",
      titleEn: "Unlimited Revisions Trap",
      whyAr: "يجعل المشروع لا ينتهي أبداً ويستهلك وقتك مجاناً.",
      whyEn: "Exposes you to endless unpaid work with no clear finish line.",
      fixAr: "يشمل الاتفاق جولتي تعديل مجانيتين ضمن النطاق، وأي تعديل إضافي يُسعّر بشكل مستقل.",
      fixEn: "Includes 2 revision rounds within scope; extra changes are billed separately."
    }
  ];

  let safeHtml = escapeHtml(rawText);
  const findings = [];

  rules.forEach(rule => {
    if (rule.regex.test(rawText)) {
      findings.push(rule);
      const globalReg = new RegExp(rule.regex.source, 'gi');
      safeHtml = safeHtml.replace(globalReg, m => `<mark class="orange-flag">${m}</mark>`);
    }
  });

  return { safeHtml, findings };
}

// 12 High-Impact Tools (Work + Home/Budget + Travel/Health/Study)
const TOOLS_DATA = [
  {
    id: 14, num: "01", category: "life", icon: "🏠", stageType: "home_budget_engine",
    theme: { main: "#059669", secondary: "#0d9488", tint: "#ecfdf5", border: "#a7f3d0", badgeBg: "#d1fae5", shadow: "rgba(5, 150, 105, 0.24)" },
    ar: {
      modeLabel: "جدول ميزانية البيت وتقسيم الراتب",
      title: "تقسيم الراتب وجدول الأسابيع الأربعة وحلول التوفير",
      simpleDesc: "يوزع راتبك الشهري على المحافظ الثلاث، ويعطيك جدولاً أسبوعياً واضحاً (الأسبوع 1 إلى 4) مع حلول عملية لتوفير 15% من مصاريفك دون ضغط.",
      stageTitle: "حدد دخلك الشهري والتزاماتك الثابتة (إيجار / فواتير)",
      fields: [{ key: "monthlyIncome", label: "الراتب أو الدخل الشهري", placeholder: "1000" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "ملاحظات على مصاريف البيت (اختياري):",
      placeholder: "مثال: ادخار لشراء سيارة أو مصاريف مدارس...",
      sampleFields: { monthlyIncome: "1000", currency: "USD" },
      sampleText: "توزيع الراتب الشهري على أساسيات البيت والادخار."
    },
    en: {
      modeLabel: "Weekly Home Salary & Budget Planner",
      title: "Salary Split, 4-Week Schedule & Savings Solutions",
      simpleDesc: "Splits your salary into 3 buckets, builds a 4-week spending table, and provides actionable ways to save 15% extra.",
      stageTitle: "Set Monthly Income & Fixed Rent/Bills",
      fields: [{ key: "monthlyIncome", label: "Monthly Income", placeholder: "1000" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Household notes (optional):",
      placeholder: "e.g. Saving for emergency fund...",
      sampleFields: { monthlyIncome: "1000", currency: "USD" },
      sampleText: "Monthly household budget plan."
    }
  },
  {
    id: 12, num: "02", category: "wellness", icon: "🧳", stageType: "travel_planner_engine",
    theme: { main: "#0284c7", secondary: "#6366f1", tint: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", shadow: "rgba(2, 132, 199, 0.24)" },
    ar: {
      modeLabel: "مخطط السفر والجدول اليومي والحقائب",
      title: "جدول الرحلة اليومي وحاسبة الميزانية والحقائب (✓)",
      simpleDesc: "يبني لك جدولاً يومياً للرحلة (اليوم 1 إلى الأخير) مع ميزانية الطعام والأنشطة لكل يوم، وقائمة حقائب تفاعلية وزر إضافتها لتقويم هاتفك.",
      stageTitle: "اختر تفاصيل رحلتك (عدد الأيام، الميزانية، ونوع السفر)",
      fields: [{ key: "destination", label: "الوجهة أو نوع السفر", placeholder: "مثال: إسطنبول / دبي / عمل" }, { key: "tripType", label: "الطقس / الغرض (صيفي / شتوي / عمل)", placeholder: "صيفي / شتوي / عمل" }],
      inputLabel: "أغراض خاصة تريد إضافتها لقائمتك (اختياري):",
      placeholder: "مثال: أدوية خاصة، كاميرا، شاحن متنقل...",
      sampleFields: { destination: "رحلة سياحية 5 أيام", tripType: "صيفي" },
      sampleText: "شاحن متنقل، نظارة شمسية"
    },
    en: {
      modeLabel: "Day-by-Day Travel & Packing Planner",
      title: "Daily Trip Itinerary, Budget & Packing List (✓)",
      simpleDesc: "Creates a day-by-day trip schedule with daily food/activity budgets, a packing checklist, and mobile calendar export.",
      stageTitle: "Configure Trip Days, Total Budget & Trip Type",
      fields: [{ key: "destination", label: "Destination / Trip", placeholder: "e.g. Istanbul / Dubai" }, { key: "tripType", label: "Type (summer / winter / business)", placeholder: "summer / winter / business" }],
      inputLabel: "Extra custom items to pack (optional):",
      placeholder: "e.g. Power bank, camera, medications...",
      sampleFields: { destination: "5-Day Vacation", tripType: "summer" },
      sampleText: "Power bank, sunglasses"
    }
  },
  {
    id: 13, num: "03", category: "wellness", icon: "🥗", stageType: "health_calories_engine",
    theme: { main: "#10b981", secondary: "#059669", tint: "#ecfdf5", border: "#a7f3d0", badgeBg: "#d1fae5", shadow: "rgba(16, 185, 129, 0.24)" },
    ar: {
      modeLabel: "جدول الوجبات والسعرات والماء اليومي",
      title: "جدول الوجبات اليومي وحاسبة السعرات وشرب الماء",
      simpleDesc: "يعطيك جدولاً يومياً مقسماً بالوجبات والساعات (الفطور، الغداء، العشاء، وأوقات شرب الماء) مع حلول ذكية للتحكم بالجوع.",
      stageTitle: "أدخل بيانات جسمك وهدفك الصحي",
      fields: [{ key: "goalType", label: "الهدف (تنحيف / تثبيت / عضل)", placeholder: "تنحيف / تثبيت / عضل" }, { key: "mealsCount", label: "عدد الوجبات المفضلة يومياً", placeholder: "3" }],
      inputLabel: "ملاحظات صحية (اختياري):",
      placeholder: "مثال: تمرين 3 أيام بالأسبوع...",
      sampleFields: { goalType: "تنحيف", mealsCount: "3" },
      sampleText: "خطة صحية يومية متوازنة."
    },
    en: {
      modeLabel: "Daily Meal Schedule, Calories & Water",
      title: "Daily Meal Plan, Macros & Hydration Schedule",
      simpleDesc: "Builds a timed daily meal and hydration table (Breakfast, Lunch, Dinner, Water breaks) with practical hunger-control tips.",
      stageTitle: "Enter Body Metrics & Fitness Goal",
      fields: [{ key: "goalType", label: "Goal (lose / maintain / muscle)", placeholder: "lose / maintain / muscle" }, { key: "mealsCount", label: "Meals Per Day", placeholder: "3" }],
      inputLabel: "Notes (optional):",
      placeholder: "e.g. Workout 3x a week...",
      sampleFields: { goalType: "lose", mealsCount: "3" },
      sampleText: "Balanced daily nutrition."
    }
  },
  {
    id: 1, num: "04", category: "work", icon: "📊", stageType: "unit_economics_engine",
    theme: { main: "#0284c7", secondary: "#2563eb", tint: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", shadow: "rgba(2, 132, 199, 0.24)" },
    ar: {
      modeLabel: "حاسبة الربح الصافي وجدول التسعير",
      title: "حاسبة الربح الصافي وجدول باقات التسعير الـ 3",
      simpleDesc: "تحسب صافي ربحك ونقطة التعادل، وتولّد لك جدولاً من 3 خيارات تسعير جاهزة (سريع، متوازن، مميز) مع حلول لرفع هامش الربح.",
      stageTitle: "اختر أرقامك بضغطة زر أو عدّلها مباشرة",
      fields: [{ key: "revenue", label: "المبلغ أو سعر البيع", placeholder: "2500" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "ملاحظات إضافية (اختياري):",
      placeholder: "مثال: مبيعات شهرية أو تسعير مشروع جديد...",
      sampleFields: { revenue: "2500", currency: "USD" },
      sampleText: "مبيعات 2500 مع عمولة تحويل 3.5% وتكلفة مباشرة 900 ومصاريف ثابتة 600."
    },
    en: {
      modeLabel: "Net Profit & 3-Tier Pricing Table",
      title: "True Net Profit, Break-Even & 3 Pricing Tiers",
      simpleDesc: "Calculates net profit, break-even, and builds a 3-tier pricing table (Competitive, Balanced, Premium) with margin tips.",
      stageTitle: "Set Revenue, Fees & Costs",
      fields: [{ key: "revenue", label: "Gross Revenue / Price", placeholder: "2500" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Optional notes:",
      placeholder: "e.g. Monthly sales or project pricing...",
      sampleFields: { revenue: "2500", currency: "USD" },
      sampleText: "Revenue 2500, 3.5% fee, direct cost 900, fixed overhead 600."
    }
  },
  {
    id: 4, num: "05", category: "work", icon: "🧾", stageType: "invoice_receipt_pro",
    theme: { main: "#0284c7", secondary: "#10b981", tint: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", shadow: "rgba(2, 132, 199, 0.24)" },
    ar: {
      modeLabel: "صانع الفواتير وعروض الأسعار",
      title: "إصدار فاتورة رسمية أو عرض سعر وإيصال (PDF)",
      simpleDesc: "أنشئ فاتورة مرتبة بترقيم تلقائي وحساب دقيق للبنود والدفعة الأولى والرصيد المتبقي — جاهزة للطباعة أو الإرسال المباشر عبر واتساب.",
      stageTitle: "أضف بنود الفاتورة والكميات والأسعار",
      fields: [{ key: "clientName", label: "اسم العميل / الجهة", placeholder: "مثال: مؤسسة الأفق" }, { key: "firstDeposit", label: "الدفعة المستلمة الآن", placeholder: "500" }],
      inputLabel: "شروط الدفع أو ملاحظة أسفل الفاتورة:",
      placeholder: "مثال: العرض صالح لمدة 7 أيام، والباقي عند التسليم...",
      sampleFields: { clientName: "مؤسسة الأفق", firstDeposit: "500" },
      sampleText: "العرض يشمل التنفيذ الكامل، والرصيد المتبقي يستحق عند التسليم."
    },
    en: {
      modeLabel: "Invoice & Quote Maker",
      title: "Official Invoice, Quote & Receipt (PDF)",
      simpleDesc: "Create numbered invoices with automatic totals, deposit deduction, print/PDF export, and direct WhatsApp send.",
      stageTitle: "Add Line Items, Quantities & Deposit",
      fields: [{ key: "clientName", label: "Client Name", placeholder: "e.g. Horizon Co." }, { key: "firstDeposit", label: "Deposit Paid", placeholder: "500" }],
      inputLabel: "Footer payment terms:",
      placeholder: "e.g. Valid for 7 days; balance due on delivery...",
      sampleFields: { clientName: "Horizon Co.", firstDeposit: "500" },
      sampleText: "Includes full delivery; remaining balance due upon handover."
    }
  },
  {
    id: 2, num: "06", category: "work", icon: "🛡️", stageType: "contract_audit_engine",
    theme: { main: "#059669", secondary: "#0d9488", tint: "#ecfdf5", border: "#a7f3d0", badgeBg: "#d1fae5", shadow: "rgba(5, 150, 105, 0.24)" },
    ar: {
      modeLabel: "فاحص العقود وكاشف الفخاخ",
      title: "كاشف فخاخ العقود وصانع البديل الآمن",
      simpleDesc: "الصق بنود أي عقد أو اتفاق ليؤشّر لك الفخاخ الخطرة فوراً، ويشرح سبب خطورتها ببساطة مع صياغة بديلة جاهزة للنسخ.",
      stageTitle: "اضغط على البنود الشائعة لفحصها فوراً أو الصق عقدك بالأسفل",
      presets: [
        "يتجدد تلقائياً لمدة سنة ما لم يتم الإشعار بـ 60 يوماً",
        "تأجيل الدفعة النهائية دون سقف زمني",
        "غرامة تأخير 15% أسبوعياً وشرط جزائي",
        "تنتقل الملكية قبل السداد مع تعديلات مفتوحة"
      ],
      fields: [{ key: "contractType", label: "نوع العقد", placeholder: "عمل / توريد / شراكة" }, { key: "partyRole", label: "صفتك في العقد", placeholder: "مقدّم خدمة / عميل" }],
      inputLabel: "نص العقد أو البنود المراد فحصها:",
      placeholder: "الصق بنود العقد هنا...",
      sampleFields: { contractType: "عقد عمل وتسليم", partyRole: "مقدّم الخدمة" },
      sampleText: "يتجدد تلقائياً لمدة سنة، ويحق تأجيل الدفعة النهائية دون سقف زمني، مع غرامة تأخير 15% أسبوعياً وتعديلات مفتوحة."
    },
    en: {
      modeLabel: "Contract Trap Scanner",
      title: "Contract Risk Finder & Safe Clause Rewriter",
      simpleDesc: "Paste any agreement to highlight hidden traps, understand why they hurt you, and copy balanced replacement clauses.",
      stageTitle: "Tap Common Risky Clauses or Paste Yours Below",
      presets: [
        "Auto-renews for 12 months unless noticed 60 days ahead",
        "Final payment held indefinitely",
        "15% weekly late penalty",
        "IP transfers upon creation with unlimited revisions"
      ],
      fields: [{ key: "contractType", label: "Contract Type", placeholder: "Service / Supply" }, { key: "partyRole", label: "Your Role", placeholder: "Provider / Client" }],
      inputLabel: "Contract text to inspect:",
      placeholder: "Paste contract clauses here...",
      sampleFields: { contractType: "Service Agreement", partyRole: "Service Provider" },
      sampleText: "Auto-renews for 12 months; final payment held indefinitely, with a 15% weekly late penalty and unlimited revisions."
    }
  },
  // --- Secondary 6 Tools ---
  {
    id: 15, num: "07", category: "wellness", icon: "⏳", stageType: "study_planner_engine",
    theme: { main: "#7c3aed", secondary: "#6366f1", tint: "#f5f3ff", border: "#ddd6fe", badgeBg: "#ede9fe", shadow: "rgba(124, 58, 237, 0.24)" },
    ar: {
      modeLabel: "جدول الدراسة والمراجعة العكسية",
      title: "جدول الدراسة اليومي المرقّم قبل الامتحان (.ics)",
      simpleDesc: "يبني لك جدولاً يومياً مفصلاً (اليوم 1: من صفحة كذا إلى كذا، وحتى يوم المراجعة النهائية) مع زر إضافته لتقويم هاتفك بضغطة واحدة.",
      stageTitle: "حدد حجم المنهج وعدد الأيام المتبقية",
      fields: [{ key: "subjectName", label: "اسم المادة أو المشروع", placeholder: "مثال: مادة الاقتصاد / تسليم مشروع" }, { key: "unitType", label: "الوحدة (صفحة / درس / فصل)", placeholder: "صفحة" }],
      inputLabel: "ملاحظات على جدولك (اختياري):",
      placeholder: "مثال: تركيز صباحي ساعتين...",
      sampleFields: { subjectName: "امتحان نهاية الفصل", unitType: "صفحة" },
      sampleText: "خطة دراسة مركزة."
    },
    en: {
      modeLabel: "Day-by-Day Exam & Study Schedule",
      title: "Numbered Daily Study & Review Table (.ics)",
      simpleDesc: "Builds a numbered daily schedule (Day 1: pages X to Y through final review) with one-click mobile calendar export.",
      stageTitle: "Set Total Pages/Chapters & Days Left",
      fields: [{ key: "subjectName", label: "Subject / Project", placeholder: "e.g. Economics Exam" }, { key: "unitType", label: "Unit (Pages / Chapters)", placeholder: "Pages" }],
      inputLabel: "Schedule notes (optional):",
      placeholder: "e.g. 2 hours morning focus...",
      sampleFields: { subjectName: "Final Exam", unitType: "Pages" },
      sampleText: "Focused study schedule."
    }
  },
  {
    id: 16, num: "08", category: "life", icon: "🚗", stageType: "fuel_trip_engine",
    theme: { main: "#d97706", secondary: "#ea580c", tint: "#fffbeb", border: "#fde68a", badgeBg: "#fef3c7", shadow: "rgba(217, 119, 6, 0.24)" },
    ar: {
      modeLabel: "حاسبة تكلفة المشوار والوقود",
      title: "حاسبة استهلاك البنزين وتقسيم أجرة المشوار",
      simpleDesc: "أدخل المسافة بالكيلومتر، صرفية السيارة، وسعر لتر البنزين، فتعطيك الأداة تكلفة الذهاب والإياب بالضبط وحصة كل راكب مع إرسال مباشر لواتساب.",
      stageTitle: "أدخل المسافة وصرفية السيارة وسعر اللتر",
      fields: [{ key: "tripRoute", label: "وجهة المشوار", placeholder: "مثال: دمشق - حمص" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "ملاحظات (اختياري):",
      placeholder: "مثال: رحلة ذهاب وعودة...",
      sampleFields: { tripRoute: "مشوار سفر", currency: "USD" },
      sampleText: "تقسيم تكلفة الوقود بين الركاب."
    },
    en: {
      modeLabel: "Fuel & Road-Trip Cost Splitter",
      title: "Gas Consumption & Passenger Split Calculator",
      simpleDesc: "Calculates exact round-trip fuel cost and splits it fairly among passengers with direct WhatsApp sharing.",
      stageTitle: "Set Distance, Fuel Efficiency & Gas Price",
      fields: [{ key: "tripRoute", label: "Route", placeholder: "e.g. City A to City B" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Notes (optional):",
      placeholder: "e.g. Round-trip weekend drive...",
      sampleFields: { tripRoute: "Weekend Trip", currency: "USD" },
      sampleText: "Split fuel cost among riders."
    }
  },
  {
    id: 9, num: "09", category: "work", icon: "💱", stageType: "fx_erosion_engine",
    theme: { main: "#0369a1", secondary: "#0d9488", tint: "#f0f9ff", border: "#7dd3fc", badgeBg: "#e0f2fe", shadow: "rgba(3, 105, 161, 0.24)" },
    ar: {
      modeLabel: "محرك تآكل العملات وفرق الصرف",
      title: "حاسبة تآكل العملات وفرق الصرف الحقيقي",
      simpleDesc: "تحمي أرباحك عندما تدفع مصاريف بعملة (ليرة/ريال) واشتراكات بالدولار مع عمولة حوالة أو بطاقة وتستلم بعملة أخرى — تعطيك السعر الآمن للبيع.",
      stageTitle: "أدخل تكاليفك بالعملات المختلفة وسعر الصرف الفعلي",
      fields: [{ key: "fxRate", label: "سعر الصرف الفعلي (1 USD كم يساوي محلياً؟)", placeholder: "11500" }, { key: "targetMargin", label: "نسبة الربح الصافي المطلوبة %", placeholder: "25" }],
      inputLabel: "ملاحظات على الشراء أو التحويل (اختياري):",
      placeholder: "مثال: شراء بضاعة محلية + إعلانات بالدولار...",
      sampleFields: { fxRate: "11500", targetMargin: "25" },
      sampleText: "تكلفة محلية + مصاريف بالدولار مع عمولة تحويل 5%."
    },
    en: {
      modeLabel: "Multi-Currency FX Erosion Engine",
      title: "Real FX Rate & Transfer Fee Pricing Guard",
      simpleDesc: "Protects margins when paying local costs + USD tools with transfer/card fees—calculates your exact safe selling price.",
      stageTitle: "Enter Local Costs, USD Costs & Real FX Rate",
      fields: [{ key: "fxRate", label: "Real FX Rate (1 USD in Local Currency)", placeholder: "11500" }, { key: "targetMargin", label: "Target Net Margin %", placeholder: "25" }],
      inputLabel: "Notes (optional):",
      placeholder: "e.g. Local materials + USD ads...",
      sampleFields: { fxRate: "11500", targetMargin: "25" },
      sampleText: "Local expenses + USD subscriptions with 5% transfer fee."
    }
  },
  {
    id: 3, num: "10", category: "life", icon: "🧮", stageType: "expense_split",
    theme: { main: "#0ea5e9", secondary: "#6366f1", tint: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", shadow: "rgba(14, 165, 233, 0.24)" },
    ar: {
      modeLabel: "تقسيم المصاريف بين الأصدقاء والشركاء",
      title: "حاسبة تصفية المصاريف المشتركة (من يدفع لمن)",
      simpleDesc: "أدخل اسم كل شخص وكم دفع في الرحلة أو السكن أو الشراكة، فتحسب لك بدقة من يدفع لمن وبأقل عدد تحويلات ممكن — مع إرسال مباشر لواتساب.",
      stageTitle: "أضف أسماء الأشخاص والمبلغ الذي دفعه كل شخص",
      fields: [{ key: "groupTitle", label: "عنوان المصاريف", placeholder: "مثال: مصاريف الرحلة / السكن" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "ملاحظات (اختياري):",
      placeholder: "مثال: تقسيم بالتساوي بين الجميع...",
      sampleFields: { groupTitle: "تصفية مصاريف المجموعة", currency: "USD" },
      sampleText: "تقسيم بالتساوي بين جميع المشاركين."
    },
    en: {
      modeLabel: "Shared Expense Splitter",
      title: "Group, Roommate & Partner Expense Settlement",
      simpleDesc: "Enter who paid what to get exact minimum transfers—plus direct WhatsApp sharing.",
      stageTitle: "Add Participants & Amounts Paid",
      fields: [{ key: "groupTitle", label: "Group / Trip Title", placeholder: "e.g. Weekend Trip" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Notes (optional):",
      placeholder: "e.g. Equal split across everyone...",
      sampleFields: { groupTitle: "Group Expense Ledger", currency: "USD" },
      sampleText: "Equal split across all participants."
    }
  },
  {
    id: 11, num: "11", category: "life", icon: "⚖️", stageType: "decision_matrix_engine",
    theme: { main: "#0f766e", secondary: "#0284c7", tint: "#f0fdfa", border: "#99f6e4", badgeBg: "#ccfbf1", shadow: "rgba(15, 118, 110, 0.24)" },
    ar: {
      modeLabel: "مصفوفة القرار الحاسم بالأوزان",
      title: "مقارنة 3 خيارات (شقة، سيارة، عرض عمل، مورد)",
      simpleDesc: "محتار بين 3 خيارات؟ حدد أهمية السعر والموقع/السرعة والجودة، وقيّم كل خيار من 10، فتحسب لك الرياضيات الفائز الحتمي بالنقاط.",
      stageTitle: "حدد أهمية المعايير وقيّم الخيارات الثلاثة من 10",
      fields: [{ key: "decisionTopic", label: "موضوع المقارنة", placeholder: "مثال: اختيار شقة / سيارة / عرض عمل" }, { key: "criteriaLabels", label: "المعايير الثلاثة", placeholder: "السعر / الموقع / الجودة" }],
      inputLabel: "ملاحظات (اختياري):",
      placeholder: "مثال: مقارنة بين 3 خيارات لاختيار الأنسب...",
      sampleFields: { decisionTopic: "اختيار الأنسب", criteriaLabels: "السعر / السرعة / الجودة" },
      sampleText: "مقارنة موضوعية بين 3 خيارات."
    },
    en: {
      modeLabel: "Weighted Decision Matrix",
      title: "Compare 3 Options (Apartment, Car, Job, Offer)",
      simpleDesc: "Set criterion weights, score 3 options out of 10, and get the exact mathematical winner.",
      stageTitle: "Set Criterion Weights & Score Each Option (1–10)",
      fields: [{ key: "decisionTopic", label: "Decision Topic", placeholder: "e.g. Apartment / Car / Job" }, { key: "criteriaLabels", label: "3 Criteria", placeholder: "Price / Location / Quality" }],
      inputLabel: "Notes (optional):",
      placeholder: "e.g. Comparing 3 options...",
      sampleFields: { decisionTopic: "Best Choice", criteriaLabels: "Price / Speed / Quality" },
      sampleText: "Comparing 3 options objectively."
    }
  },
  {
    id: 6, num: "12", category: "work", icon: "🤝", stageType: "negotiation_engine",
    theme: { main: "#0d9488", secondary: "#0284c7", tint: "#f0fdfa", border: "#99f6e4", badgeBg: "#ccfbf1", shadow: "rgba(13, 148, 136, 0.24)" },
    ar: {
      modeLabel: "صانع ردود التفاوض وتحصيل الدفعات",
      title: "ردود جاهزة للتفاوض وطلب الدفعات المتأخرة",
      simpleDesc: "اختر الموقف الذي تواجهه، فيعطيك 3 ردود جاهزة فوراً (ودّي، رسمي، حازم) تحمي سعرك وتُحصّل حقك بأسلوب راقٍ.",
      stageTitle: "اختر الموقف الذي تواجهه الآن",
      presets: [
        "العميل يطلب خصماً كبيراً على السعر",
        "مطالبة بدفعة متأخرة دون إحراج",
        "اعتذار وتأجيل لبق بسبب ضغط العمل",
        "العميل يطلب إضافات مجانية خارج الاتفاق"
      ],
      fields: [{ key: "counterparty", label: "اسم العميل أو الجهة", placeholder: "مثال: شركة النور" }, { key: "amountOrDetail", label: "المبلغ أو النسبة (اختياري)", placeholder: "مثال: 800 أو 20%" }],
      inputLabel: "تفاصيل إضافية عن الموقف (اختياري):",
      placeholder: "اكتب أي تفاصيل إضافية تريد مراعاتها...",
      sampleFields: { counterparty: "شركة النور", amountOrDetail: "800" },
      sampleText: "العميل يطلب خصماً كبيراً على السعر."
    },
    en: {
      modeLabel: "Negotiation & Collections Replies",
      title: "Ready Replies for Discounts, Overdue Pay & Scope",
      simpleDesc: "Pick your situation to get 3 ready-to-send replies (Friendly, Formal, Firm) that protect your rate and collect payments.",
      stageTitle: "Pick Your Situation",
      presets: [
        "Client asks for a steep discount",
        "Polite reminder for an overdue payment",
        "Graceful deferral due to busy schedule",
        "Client asks for free extra work out of scope"
      ],
      fields: [{ key: "counterparty", label: "Client Name", placeholder: "e.g. North Co." }, { key: "amountOrDetail", label: "Amount / % (optional)", placeholder: "e.g. 800 or 20%" }],
      inputLabel: "Extra context (optional):",
      placeholder: "Add any details...",
      sampleFields: { counterparty: "North Co.", amountOrDetail: "800" },
      sampleText: "Client asks for a steep discount."
    }
  },
  {
    id: 17, num: "13", category: "work", icon: "⏱️", stageType: "freelance_rate_engine",
    theme: { main: "#2563eb", secondary: "#0284c7", tint: "#eff6ff", border: "#bfdbfe", badgeBg: "#dbeafe", shadow: "rgba(37, 99, 235, 0.24)" },
    ar: {
      modeLabel: "حاسبة تسعير الفريلانس والمشاريع",
      title: "تسعير خدمات الفريلانس والمشاريع (بالساعة والباقة)",
      simpleDesc: "تحسب سعرك العادل بالساعة واليوم والمشروع الكامل بناءً على دخلك الشهري المستهدف وساعات عملك الفعلية، مع زر تحويل مباشر إلى فاتورة.",
      stageTitle: "حدد دخلك الشهري المستهدف وساعات عملك ومدة المشروع",
      fields: [{ key: "projectName", label: "اسم الخدمة أو المشروع", placeholder: "مثال: تصميم هوية / إدارة حسابات" }, { key: "currency", label: "العملة", placeholder: "USD / SYP / SAR" }],
      inputLabel: "تفاصيل إضافية (اختياري):",
      placeholder: "مثال: يشمل 3 تعديلات وتسليم خلال أسبوع...",
      sampleFields: { projectName: "باقة تصميم وبرمجة موقع", currency: "USD" },
      sampleText: "تسعير مشروع متكامل مع احتساب هامش الأمان."
    },
    en: {
      modeLabel: "Freelance Rate & Project Pricer",
      title: "Freelance Hourly, Daily & Project Package Pricer",
      simpleDesc: "Calculates your true hourly, daily, and project rate from your target monthly income and billable hours, with 1-click invoice conversion.",
      stageTitle: "Set Target Monthly Income, Billable Hours & Project Hours",
      fields: [{ key: "projectName", label: "Service / Project Name", placeholder: "e.g. Website Design" }, { key: "currency", label: "Currency", placeholder: "USD / EUR / SAR" }],
      inputLabel: "Extra notes (optional):",
      placeholder: "e.g. Includes 2 revision rounds...",
      sampleFields: { projectName: "Full Web Package", currency: "USD" },
      sampleText: "Project pricing with safety buffer."
    }
  },
  {
    id: 18, num: "14", category: "work", icon: "📣", stageType: "content_plan_engine",
    theme: { main: "#7c3aed", secondary: "#2563eb", tint: "#f5f3ff", border: "#ddd6fe", badgeBg: "#ede9fe", shadow: "rgba(124, 58, 237, 0.24)" },
    ar: {
      modeLabel: "مخطط المحتوى الأسبوعي والنمو",
      title: "جدول خطة المحتوى الأسبوعية (7 أيام) + تقويم (.ics)",
      simpleDesc: "يبني لك جدول نشر أسبوعي متوازن (تعليمي، عرض حلول، إثبات نتائج، وعرض بيع مباشر) مخصص لمجالك مع تصدير للتقويم أو Excel.",
      stageTitle: "حدد مجالك ومنصتك الأساسية وهدفك هذا الأسبوع",
      fields: [{ key: "nicheName", label: "مجال العمل أو المنتج", placeholder: "مثال: أدوات ذكاء اصطناعي / متجر / استشارات" }, { key: "platformName", label: "المنصة الأساسية", placeholder: "X / Instagram / LinkedIn" }],
      inputLabel: "عرض أو رابط تريد التركيز عليه (اختياري):",
      placeholder: "مثال: رابط تجربة الموقع أو عرض الاشتراك...",
      sampleFields: { nicheName: "منصة Clarix AI", platformName: "X & Instagram" },
      sampleText: "خطة محتوى أسبوعية لجذب مستخدمين وعملاء جدد."
    },
    en: {
      modeLabel: "Weekly Content & Growth Planner",
      title: "7-Day Content & Growth Schedule + Calendar (.ics)",
      simpleDesc: "Builds a balanced 7-day publishing table (Educational, Problem/Solution, Proof, Direct Offer) tailored to your niche.",
      stageTitle: "Set Niche, Primary Platform & Weekly Goal",
      fields: [{ key: "nicheName", label: "Niche / Product", placeholder: "e.g. AI Tools / SaaS / Agency" }, { key: "platformName", label: "Primary Platform", placeholder: "X / Instagram / LinkedIn" }],
      inputLabel: "Offer or CTA link to highlight (optional):",
      placeholder: "e.g. Free trial link or launch offer...",
      sampleFields: { nicheName: "Clarix AI", platformName: "X & Instagram" },
      sampleText: "7-day content plan to grow users and sales."
    }
  },
  {
    id: 19, num: "15", category: "work", icon: "🛠️", stageType: "code_auditor_engine",
    theme: { main: "#0f172a", secondary: "#0284c7", tint: "#f8fafc", border: "#94a3b8", badgeBg: "#e2e8f0", shadow: "rgba(15, 23, 42, 0.24)" },
    ar: {
      modeLabel: "مدقق الكود الدقيق وإصلاح الأخطاء",
      title: "فاحص الكود البرمجي (كشف الخطأ وتوليد الصحيح بدقة)",
      simpleDesc: "يفحص كود HTML / CSS / JS بدقة صارمة (أقواس غير مغلقة، سلاسل نصية مفتوحة، شروط فيها = بدل ===، تكرار تعريفات، أو أزرار بلا مستمع) ويعطيك الكود المصحح فوراً.",
      stageTitle: "اختر نوع الفحص أو اضغط على أمثلة أخطاء شائعة",
      presets: [
        "if (x = 5) { console.log(x) }",
        "function test() { const a = 1; if (a == '1') { return a; }",
        "const btn = document.getElementById('missingBtn'); btn.addEventListener('click', () => {})"
      ],
      fields: [{ key: "codeLang", label: "لغة الكود", placeholder: "JavaScript / HTML / CSS" }, { key: "strictMode", label: "مستوى الفحص", placeholder: "صارم (100%)" }],
      inputLabel: "الصق الكود البرمجي هنا للفحص والتصحيح:",
      placeholder: "الصق الكود هنا...",
      sampleFields: { codeLang: "JavaScript", strictMode: "صارم" },
      sampleText: "function calcTotal(price, qty) {\n  if (price = 0) { return 0; }\n  const total = price * qty\n  if (total == '100') {\n    return total\n  }\n}"
    },
    en: {
      modeLabel: "Deterministic Code Auditor & Fixer",
      title: "Precision Code Inspector (Exact Bug Detection & Auto-Fix)",
      simpleDesc: "Deterministically checks JS/HTML/CSS code for unclosed braces/brackets/strings, = inside if(), == vs ===, and missing null guards—generating corrected code.",
      stageTitle: "Tap Sample Buggy Snippets or Paste Code Below",
      presets: [
        "if (x = 5) { console.log(x) }",
        "function test() { const a = 1; if (a == '1') { return a; }",
        "const btn = document.getElementById('missingBtn'); btn.addEventListener('click', () => {})"
      ],
      fields: [{ key: "codeLang", label: "Code Language", placeholder: "JavaScript / HTML / CSS" }, { key: "strictMode", label: "Audit Mode", placeholder: "Strict" }],
      inputLabel: "Paste code to audit & fix:",
      placeholder: "Paste your code here...",
      sampleFields: { codeLang: "JavaScript", strictMode: "Strict" },
      sampleText: "function calcTotal(price, qty) {\n  if (price = 0) { return 0; }\n  const total = price * qty\n  if (total == '100') {\n    return total\n  }\n}"
    }
  }
];

function applyCardTheme(el, theme) {
  el.style.setProperty('--card-main', theme.main);
  el.style.setProperty('--card-secondary', theme.secondary);
  el.style.setProperty('--card-tint', theme.tint);
  el.style.setProperty('--card-border', theme.border);
  el.style.setProperty('--card-badge-bg', theme.badgeBg);
  el.style.setProperty('--card-shadow', theme.shadow);

  el.style.setProperty('--tool-main', theme.main);
  el.style.setProperty('--tool-secondary', theme.secondary);
  el.style.setProperty('--tool-tint', theme.tint);
  el.style.setProperty('--tool-border', theme.border);
  el.style.setProperty('--tool-badge-bg', theme.badgeBg);
  el.style.setProperty('--tool-shadow', theme.shadow);
}

function renderGrid(filterText = '') {
  const grid = document.getElementById('toolsGrid');
  const expandWrap = document.getElementById('toolsExpandWrap');
  const expandBtn = document.getElementById('toggleAllToolsBtn');
  const t = UI_TEXT[currentLang];
  const q = filterText.trim().toLowerCase();

  let filtered = TOOLS_DATA.filter(tool => {
    const matchesCat = activeCategory === 'all' || tool.category === activeCategory;
    if (!matchesCat) return false;
    if (!q) return true;
    const c = tool[currentLang];
    return (
      c.title.toLowerCase().includes(q) ||
      c.simpleDesc.toLowerCase().includes(q) ||
      tool.ar.title.toLowerCase().includes(q) ||
      tool.en.title.toLowerCase().includes(q)
    );
  });

  if (!q && activeCategory === 'all' && !showAllToolsExpanded && filtered.length > 6) {
    filtered = filtered.slice(0, 6);
  }

  if (expandWrap && expandBtn) {
    if (q || activeCategory !== 'all') {
      expandWrap.style.display = 'none';
    } else {
      expandWrap.style.display = 'flex';
      expandBtn.textContent = showAllToolsExpanded ? t.hideExtraToolsBtn : t.showAllToolsBtn;
    }
  }

  grid.innerHTML = filtered.map(tool => {
    const content = tool[currentLang];
    const arrowDir = currentLang === 'ar' ? '←' : '→';
    return `
      <article class="tool-card" data-tool-id="${tool.id}" onclick="openTool(${tool.id})">
        <div>
          <div class="card-top-row">
            <span class="tool-number">#${tool.num}</span>
            <span class="tool-icon">${tool.icon}</span>
          </div>
          <h3 class="tool-title">${content.title}</h3>
          <p class="tool-simple-desc">${content.simpleDesc}</p>
        </div>
        <div class="card-cta">
          <span>${t.openTool} ${arrowDir}</span>
          <span class="magic-sparkle">${t.magicTag}</span>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('.tool-card').forEach(card => {
    const id = Number(card.getAttribute('data-tool-id'));
    const tool = TOOLS_DATA.find(item => item.id === id);
    if (tool) applyCardTheme(card, tool.theme);
  });
}

function updatePlanButtonTexts() {
  const t = UI_TEXT[currentLang];
  document.querySelectorAll('.select-plan-btn').forEach(btn => {
    const key = btn.getAttribute('data-plan-key');
    if (key === selectedPlanKey) {
      btn.textContent = t.planSelectedLabel;
    } else if (key === 'yearly') {
      btn.textContent = t.chooseUltraTierBtn || t.chooseYearlyBtn;
    } else if (key === 'free') {
      btn.textContent = t.chooseFreeBtn || 'اختيار المجاني';
    } else {
      btn.textContent = t.chooseProTierBtn || t.chooseMonthlyBtn;
    }
  });
  syncCancelSubscriptionVisibility();
}

function syncCancelSubscriptionVisibility() {
  const box = document.getElementById('cancelSubBox');
  if (!box) return;
  if (isProUser() && !isFounderAccount()) {
    box.classList.remove('hidden-btn');
  } else {
    box.classList.add('hidden-btn');
  }
}

function applyLanguage() {
  const html = document.documentElement;
  html.lang = currentLang;
  html.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.getElementById('langToggle').textContent = currentLang === 'ar' ? 'English' : 'العربية';
  document.getElementById('toolSearch').placeholder = currentLang === 'ar'
    ? 'ابحث عن أداة: راتب، سفر، سعرات، دراسة، وقود، صرف، عقد، فاتورة...'
    : 'Search tool: salary, travel, calories, study, fuel, FX, contract, invoice...';

  const smartInp = document.getElementById('smartRouterInput');
  if (smartInp) {
    smartInp.placeholder = currentLang === 'ar'
      ? 'مثلاً: مسافر 5 أيام ومعي 400$، وزني 85 وبدي أنحف، عميل طلب خصم، تقسيم راتبي الشهري...'
      : 'e.g. 5-day trip with $400, weight 85kg want to lose fat, split monthly salary...';
  }

  const callInput = document.getElementById('callTextInput');
  if (callInput) callInput.placeholder = currentLang === 'ar' ? 'أو اكتب سؤالك هنا...' : 'Or type your question here...';

  const t = UI_TEXT[currentLang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (t[key]) el.textContent = t[key];
  });

  updatePlanButtonTexts();
  updateHistoryNavCount();
  refreshAccountUI();
  renderGrid(document.getElementById('toolSearch').value);
  if (activeToolId !== null) openTool(activeToolId, true);
}

function renderAttachedFiles() {
  const bar = document.getElementById('attachedFilesBar');
  if (!attachedFiles.length) { bar.innerHTML = ''; return; }
  bar.innerHTML = attachedFiles.map((f, idx) => `
    <span class="file-chip">
      <span>${f.mimeType && f.mimeType.startsWith('image/') ? '🖼️' : '📎'} ${escapeHtml(f.name)}</span>
      <button type="button" onclick="removeAttachedFile(${idx})">✕</button>
    </span>
  `).join('');
}

function removeAttachedFile(idx) {
  attachedFiles.splice(idx, 1);
  renderAttachedFiles();
}

function setQuickNumber(targetId, val, btn) {
  const inp = document.getElementById(targetId);
  if (inp) inp.value = val;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.num-pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
}

function addExpenseSplitRow(name = '', paid = '') {
  const list = document.getElementById('splitRowsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const row = document.createElement('div');
  row.className = 'dyn-row';
  row.innerHTML = `
    <input type="text" class="sp-name" placeholder="${isAr ? 'الاسم' : 'Name'}" value="${escapeHtml(name)}" />
    <input type="number" class="sp-paid" placeholder="${isAr ? 'المبلغ المدفوع' : 'Amount Paid'}" value="${escapeHtml(paid)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function addInvoiceLineRow(desc = '', qty = '1', price = '') {
  const list = document.getElementById('invoiceRowsList');
  if (!list) return;
  const isAr = currentLang === 'ar';
  const row = document.createElement('div');
  row.className = 'dyn-row three-cols';
  row.innerHTML = `
    <input type="text" class="inv-desc" placeholder="${isAr ? 'وصف البند أو الخدمة' : 'Item / Service'}" value="${escapeHtml(desc)}" />
    <input type="number" class="inv-qty" placeholder="${isAr ? 'الكمية' : 'Qty'}" value="${escapeHtml(qty)}" />
    <input type="number" class="inv-price" placeholder="${isAr ? 'السعر' : 'Unit Price'}" value="${escapeHtml(price)}" />
    <button type="button" class="btn-remove-row" onclick="this.parentElement.remove()">✕</button>
  `;
  list.appendChild(row);
}

function renderCustomToolStage(tool, content) {
  const stage = document.getElementById('customToolStage');
  const isAr = currentLang === 'ar';

  if (tool.stageType === 'home_budget_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الدخل أو الراتب الشهري' : 'Monthly Income'}</label>
          <input id="hbIncomeInput" type="number" value="1000" oninput="setQuickNumber('qf_monthlyIncome', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الإيجار والفواتير الثابتة' : 'Fixed Rent & Bills'}</label>
          <input id="hbFixedInput" type="number" value="350" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'نسبة الادخار المستهدفة %' : 'Target Savings %'}</label>
          <div class="quick-num-btns">
            ${[10, 20, 30].map(n => `<button type="button" class="num-pill-btn ${n === 20 ? 'active' : ''}" onclick="setQuickNumber('hbSavePctInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="hbSavePctInput" type="number" value="20" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'travel_planner_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'عدد أيام السفر' : 'Trip Days'}</label>
          <div class="quick-num-btns">
            ${[3, 5, 7, 14].map(n => `<button type="button" class="num-pill-btn ${n === 5 ? 'active' : ''}" onclick="setQuickNumber('trDaysInput', ${n}, this)">${n}</button>`).join('')}
          </div>
          <input id="trDaysInput" type="number" value="5" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الميزانية الكلية المتاحة' : 'Total Trip Budget'}</label>
          <input id="trBudgetInput" type="number" value="600" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عدد المسافرين' : 'Travelers'}</label>
          <input id="trPeopleInput" type="number" value="1" min="1" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'health_calories_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الوزن الحالي (كجم)' : 'Current Weight (kg)'}</label>
          <input id="hlWeightInput" type="number" value="80" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الطول (سم)' : 'Height (cm)'}</label>
          <input id="hlHeightInput" type="number" value="175" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'العمر (سنة)' : 'Age (years)'}</label>
          <input id="hlAgeInput" type="number" value="28" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'study_planner_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'إجمالي الصفحات أو الدروس' : 'Total Pages / Chapters'}</label>
          <input id="stTotalUnitsInput" type="number" value="240" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'الأيام المتبقية للامتحان' : 'Days Remaining'}</label>
          <input id="stDaysLeftInput" type="number" value="10" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'أيام المراجعة الشاملة بالنهاية' : 'Final Review Days'}</label>
          <input id="stReviewDaysInput" type="number" value="2" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'fuel_trip_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'المسافة الكلية (كم - ذهاب وإياب)' : 'Total Distance (km)'}</label>
          <input id="flDistInput" type="number" value="320" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'صرفية السيارة (كم لكل 20 لتر)' : 'Km per 20 Liters'}</label>
          <input id="flEffInput" type="number" value="220" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'سعر لتر البنزين' : 'Fuel Price / Liter'}</label>
          <input id="flPriceInput" type="number" step="0.05" value="1.1" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عدد الركاب لتقسيم الأجرة' : 'Passengers'}</label>
          <input id="flPassengersInput" type="number" value="4" min="1" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'unit_economics_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'سعر البيع / الإيراد' : 'Gross Revenue'}</label>
          <div class="quick-num-btns">
            ${[1000, 2500, 5000, 10000].map(n => `<button type="button" class="num-pill-btn ${n === 2500 ? 'active' : ''}" onclick="setQuickNumber('qf_revenue', ${n}, this); document.getElementById('ueGrossInput').value=${n};">${n}</button>`).join('')}
          </div>
          <input id="ueGrossInput" type="number" value="2500" oninput="setQuickNumber('qf_revenue', this.value)" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عمولة التحويل / الضريبة %' : 'Fees / Tax %'}</label>
          <div class="quick-num-btns">
            ${[0, 2.5, 3.5, 5].map(n => `<button type="button" class="num-pill-btn ${n === 3.5 ? 'active' : ''}" onclick="setQuickNumber('ueFeeInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="ueFeeInput" type="number" step="0.1" value="3.5" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'التكاليف المباشرة' : 'Direct Costs'}</label>
          <div class="quick-num-btns">
            ${[400, 900, 1500, 2500].map(n => `<button type="button" class="num-pill-btn ${n === 900 ? 'active' : ''}" onclick="setQuickNumber('ueVarInput', ${n}, this)">${n}</button>`).join('')}
          </div>
          <input id="ueVarInput" type="number" value="900" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'المصاريف الثابتة الشهرية' : 'Monthly Fixed Costs'}</label>
          <div class="quick-num-btns">
            ${[300, 600, 1200, 2000].map(n => `<button type="button" class="num-pill-btn ${n === 600 ? 'active' : ''}" onclick="setQuickNumber('ueFixedInput', ${n}, this)">${n}</button>`).join('')}
          </div>
          <input id="ueFixedInput" type="number" value="600" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'fx_erosion_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'مصاريف محلية (ليرة / ريال)' : 'Local Expenses'}</label>
          <input id="fxLocalCostInput" type="number" value="5750000" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'مصاريف واشتراكات بالدولار (USD)' : 'USD Expenses & Ads'}</label>
          <input id="fxUsdCostInput" type="number" value="300" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عمولة الحوالة / البطاقة %' : 'Transfer / Card Fee %'}</label>
          <div class="quick-num-btns">
            ${[0, 3, 5, 8].map(n => `<button type="button" class="num-pill-btn ${n === 5 ? 'active' : ''}" onclick="setQuickNumber('fxFeePctInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="fxFeePctInput" type="number" step="0.5" value="5" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'نسبة تذبذب الصرف الاحتياطية %' : 'FX Volatility Buffer %'}</label>
          <div class="quick-num-btns">
            ${[0, 2, 5, 10].map(n => `<button type="button" class="num-pill-btn ${n === 3 ? 'active' : ''}" onclick="setQuickNumber('fxBufferInput', ${n}, this)">${n}%</button>`).join('')}
          </div>
          <input id="fxBufferInput" type="number" step="0.5" value="3" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'decision_matrix_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid" style="margin-bottom:12px;">
        <div class="fin-control-card">
          <label>${isAr ? 'أهمية المعيار 1 (السعر) %' : 'Weight 1 (Price) %'}</label>
          <input id="mxW1" type="number" value="50" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'أهمية المعيار 2 (الموقع/السرعة) %' : 'Weight 2 (Speed) %'}</label>
          <input id="mxW2" type="number" value="30" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'أهمية المعيار 3 (الجودة) %' : 'Weight 3 (Quality) %'}</label>
          <input id="mxW3" type="number" value="20" />
        </div>
      </div>
      ${[
        { idx: 1, nameAr: 'الخيار الأول (الأرخص)', nameEn: 'Option A (Cheapest)', s1: 9, s2: 5, s3: 6 },
        { idx: 2, nameAr: 'الخيار الثاني (المتوازن)', nameEn: 'Option B (Balanced)', s1: 7, s2: 8, s3: 9 },
        { idx: 3, nameAr: 'الخيار الثالث (الأقرب/الأسرع)', nameEn: 'Option C (Fastest)', s1: 5, s2: 10, s3: 7 }
      ].map(opt => `
        <div class="matrix-option-card">
          <div class="matrix-option-head">
            <strong style="font-size:0.85rem; color:#0f766e;">#${opt.idx}</strong>
            <input id="mxName${opt.idx}" type="text" style="flex:1; background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:9px; padding:6px 10px; font-weight:700;" value="${isAr ? opt.nameAr : opt.nameEn}" />
          </div>
          <div class="matrix-scores-grid">
            <div class="field-group"><label>${isAr ? 'السعر (من 10)' : 'Price (1-10)'}</label><input id="mxS${opt.idx}_1" type="number" min="1" max="10" value="${opt.s1}" /></div>
            <div class="field-group"><label>${isAr ? 'الموقع/السرعة (10)' : 'Speed (1-10)'}</label><input id="mxS${opt.idx}_2" type="number" min="1" max="10" value="${opt.s2}" /></div>
            <div class="field-group"><label>${isAr ? 'الجودة (من 10)' : 'Quality (1-10)'}</label><input id="mxS${opt.idx}_3" type="number" min="1" max="10" value="${opt.s3}" /></div>
          </div>
        </div>
      `).join('')}
    `;
  } else if (tool.stageType === 'invoice_receipt_pro') {
    const savedClients = getSavedClients();
    const clientSelectHtml = (isProUser() && savedClients.length)
      ? `<div style="display:flex; align-items:center; gap:6px; font-size:0.85rem; font-weight:700;">
           <span>${isAr ? 'عميل محفوظ:' : 'Saved Client:'}</span>
           <select class="form-select" style="padding:6px 10px;" onchange="if(this.value) document.getElementById('qf_clientName').value=this.value;">
             <option value="">${isAr ? '-- اختر عميلاً --' : '-- Pick Client --'}</option>
             ${savedClients.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('')}
           </select>
         </div>`
      : '';

    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div id="invoiceRowsList" class="dynamic-rows-list"></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn-add-row" onclick="addInvoiceLineRow('', '1', '')">＋ ${isAr ? 'إضافة بند جديد' : 'Add Line Item'}</button>
        <div style="display:flex; align-items:center; gap:6px; font-size:0.85rem; font-weight:700;">
          <span>${isAr ? 'نوع المستند:' : 'Doc Type:'}</span>
          <select id="invDocMode" class="form-select" style="padding:6px 10px;">
            <option value="invoice">${isAr ? 'فاتورة رسمية + إيصال' : 'Official Invoice + Receipt'}</option>
            <option value="quote">${isAr ? 'عرض سعر مالي' : 'Financial Quote'}</option>
          </select>
        </div>
        ${clientSelectHtml}
      </div>
    `;
    addInvoiceLineRow(isAr ? 'تصميم وتنفيذ باقة العمل الأساسية' : 'Core Service Package', '1', '1000');
    addInvoiceLineRow(isAr ? 'إعداد وتجهيز المحتوى والإطلاق' : 'Setup & Launch Support', '1', '500');
  } else if (tool.stageType === 'freelance_rate_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الدخل الشهري المستهدف' : 'Target Monthly Income'}</label>
          <input id="frTargetMonthInput" type="number" value="2000" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'ساعات العمل القابلة للفوترة أسبوعياً' : 'Billable Hours / Week'}</label>
          <input id="frWeeklyHoursInput" type="number" value="25" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'ساعات تنفيذ هذا المشروع' : 'Estimated Project Hours'}</label>
          <input id="frProjectHoursInput" type="number" value="20" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'content_plan_engine') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="finance-stage-grid">
        <div class="fin-control-card">
          <label>${isAr ? 'الهدف الأساسي للأسبوع' : 'Weekly Primary Goal'}</label>
          <input id="cpGoalInput" type="text" value="${isAr ? 'زيادة الزيارات والتسجيلات' : 'Drive Traffic & Signups'}" />
        </div>
        <div class="fin-control-card">
          <label>${isAr ? 'عدد المنشورات الأسبوعية' : 'Posts Per Week'}</label>
          <input id="cpCountInput" type="number" min="3" max="7" value="7" />
        </div>
      </div>
    `;
  } else if (tool.stageType === 'expense_split') {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div id="splitRowsList" class="dynamic-rows-list"></div>
      <button type="button" class="btn-add-row" onclick="addExpenseSplitRow('', '')">＋ ${isAr ? 'إضافة شخص جديد' : 'Add Participant'}</button>
    `;
    addExpenseSplitRow(isAr ? 'أحمد' : 'Ahmed', '450');
    addExpenseSplitRow(isAr ? 'سارة' : 'Sara', '150');
    addExpenseSplitRow(isAr ? 'كريم' : 'Kareem', '0');
  } else if (content.presets && content.presets.length) {
    stage.innerHTML = `
      <div class="stage-heading">${content.stageTitle}</div>
      <div class="preset-chips-row">
        ${content.presets.map(p => `
          <button type="button" class="preset-chip" onclick="applyPreset(this, '${escapeHtml(p).replace(/'/g, "&#39;")}')">${escapeHtml(p)}</button>
        `).join('')}
      </div>
    `;
  } else {
    stage.innerHTML = '';
  }

  const roleTemplatesHtml = `
    <div class="role-template-bar" style="margin-top:12px; padding-top:10px; border-top:1px dashed #cbd5e1;">
      <span style="font-size:0.78rem; font-weight:800; color:#475569;">${isAr ? '⚡ قوالب سريعة جاهزة:' : '⚡ Quick Role Templates:'}</span>
      <button type="button" class="num-pill-btn" onclick="fillSampleData(); generateSmartDecision();">${isAr ? 'قالب افتراضي فوري' : 'Instant Default Template'}</button>
      <button type="button" class="num-pill-btn" onclick="applyRolePreset('freelancer')">${isAr ? 'قالب مستقل' : 'Freelancer'}</button>
      <button type="button" class="num-pill-btn" onclick="applyRolePreset('business')">${isAr ? 'قالب متجر/شركة' : 'Business'}</button>
      <button type="button" class="num-pill-btn" onclick="applyRolePreset('personal')">${isAr ? 'قالب حياة/بيت' : 'Personal/Home'}</button>
    </div>
  `;
  if (stage.innerHTML) {
    stage.innerHTML += roleTemplatesHtml;
  }
}

function applyRolePreset(roleKey) {
  const isAr = currentLang === 'ar';
  const ta = document.getElementById('toolInput');
  if (!ta) return;
  if (roleKey === 'freelancer') {
    ta.value = isAr ? 'مشروع عميل مستقل — تسليم على مرحلتين مع دفعة أولى 40%.' : 'Freelance client project — 2 milestones with 40% upfront deposit.';
  } else if (roleKey === 'business') {
    ta.value = isAr ? 'تشغيل متجر/شركة — ضبط التكاليف والهوامش والالتزامات الشهرية.' : 'Store/company operations — tracking costs, margins, and monthly commitments.';
  } else {
    ta.value = isAr ? 'خطة حياة يومية منظمة — ميزانية واضحة والتزام مستمر.' : 'Structured daily life plan — clear budget and consistent habits.';
  }
  generateSmartDecision();
}

function applyPreset(btnEl, presetText) {
  document.querySelectorAll('#customToolStage .preset-chip').forEach(c => c.classList.remove('active'));
  btnEl.classList.add('active');
  const ta = document.getElementById('toolInput');
  ta.value = ta.value.trim() ? `${ta.value.trim()}\n${presetText}` : presetText;
}

function openTool(id, preserveInput = false) {
  stopVoiceIfActive();
  activeToolId = id;
  const tool = TOOLS_DATA.find(item => item.id === id);
  if (!tool) return;

  const content = tool[currentLang];
  const t = UI_TEXT[currentLang];
  const modalCard = document.getElementById('modalCard');
  applyCardTheme(modalCard, tool.theme);

  document.getElementById('modalNum').textContent = `#${tool.num}`;
  document.getElementById('modalModeTag').textContent = content.modeLabel;
  document.getElementById('modalTitle').textContent = content.title;
  document.getElementById('modalDesc').textContent = content.simpleDesc;
  document.getElementById('voiceStatus').textContent = '';

  updateQuotaBannerUI();

  const printBtn = document.getElementById('printReceiptBtn');
  if ([4, 3, 1, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19].includes(tool.id)) printBtn.classList.remove('hidden-btn');
  else printBtn.classList.add('hidden-btn');

  const csvBtn = document.getElementById('exportCsvBtn');
  if (csvBtn) {
    if ([1, 9, 11, 3, 4, 12, 13, 14, 15, 16, 17, 18, 19].includes(tool.id)) csvBtn.classList.remove('hidden-btn');
    else csvBtn.classList.add('hidden-btn');
  }

  const icsBtn = document.getElementById('exportIcsBtn');
  if (icsBtn) {
    if ([12, 14, 15, 18].includes(tool.id)) icsBtn.classList.remove('hidden-btn');
    else icsBtn.classList.add('hidden-btn');
  }

  renderCustomToolStage(tool, content);

  document.getElementById('inputLabel').textContent = content.inputLabel;
  const textarea = document.getElementById('toolInput');
  textarea.placeholder = content.placeholder;

  const fieldsContainer = document.getElementById('quickFields');
  fieldsContainer.innerHTML = content.fields.map(f => `
    <div class="field-group">
      <label for="qf_${f.key}">${f.label}</label>
      <input id="qf_${f.key}" type="text" placeholder="${f.placeholder}" value="${f.key === 'currency' ? defaultCurrency : ''}" />
    </div>
  `).join('');

  if (!preserveInput) {
    textarea.value = '';
    attachedFiles = [];
    currentCsvRows = [];
    currentIcsEvents = [];
    renderAttachedFiles();
    document.getElementById('outputContent').innerHTML = `<div class="empty-state">${t.emptyOutput}</div>`;
  }

  const modal = document.getElementById('workspaceModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function fillSampleData() {
  if (activeToolId === null) return;
  const tool = TOOLS_DATA.find(item => item.id === activeToolId);
  const content = tool[currentLang];

  content.fields.forEach(f => {
    const inp = document.getElementById(`qf_${f.key}`);
    if (inp && content.sampleFields[f.key]) {
      inp.value = f.key === 'currency' ? defaultCurrency : content.sampleFields[f.key];
    }
  });
  document.getElementById('toolInput').value = content.sampleText;
}

function toggleChecklistTask(idx) {
  if (!checklistTasksState[idx]) return;
  checklistTasksState[idx].done = !checklistTasksState[idx].done;
  localStorage.setItem(CLARIX_TASKS_KEY, JSON.stringify(checklistTasksState));
  renderTravelChecklistSection();
}

function renderTravelChecklistSection() {
  const wrap = document.getElementById('travelChecklistWrap');
  if (!wrap) return;
  const isAr = currentLang === 'ar';
  const total = checklistTasksState.length;
  const doneCount = checklistTasksState.filter(t => t.done).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  wrap.innerHTML = `
    <h4>${isAr ? `قائمة الحقائب والأغراض (${doneCount}/${total})` : `Packing Checklist (${doneCount}/${total})`}</h4>
    <div class="checklist-progress-bar">
      <div class="checklist-progress-fill" style="width: ${pct}%;"></div>
    </div>
    <div>
      ${checklistTasksState.map((task, idx) => `
        <div class="task-item-card ${task.done ? 'done' : ''}" onclick="toggleChecklistTask(${idx})">
          <div class="task-left">
            <span class="task-check">${task.done ? '✓' : ''}</span>
            <span class="task-text">${escapeHtml(task.text)}</span>
          </div>
          <span class="task-priority-tag">#${idx + 1}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function getSavedHistory() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_HISTORY_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(0, getMaxHistoryLimit()) : [];
  } catch {
    return [];
  }
}

function saveToHistory(entry) {
  const existing = getSavedHistory();
  const limit = getMaxHistoryLimit();
  const record = {
    id: 'hist-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US'),
    ...entry
  };
  const updated = [record, ...existing].slice(0, limit);
  localStorage.setItem(CLARIX_HISTORY_KEY, JSON.stringify(updated));
  updateHistoryNavCount();
  return record;
}

function updateHistoryNavCount() {
  const count = getSavedHistory().length;
  const limitText = isProUser() ? '∞' : '3';
  const btn = document.getElementById('navHistoryBtn');
  if (btn) {
    btn.textContent = currentLang === 'ar' ? `🗂️ السجل المحفوظ (${count}/${limitText})` : `🗂️ History (${count}/${limitText})`;
  }
}

function renderHistoryModal() {
  const listEl = document.getElementById('historyArchiveList');
  if (!listEl) return;
  const items = getSavedHistory();
  const isAr = currentLang === 'ar';

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">${isAr ? 'لا توجد نتائج محفوظة في السجل بعد.' : 'No saved results in history yet.'}</div>`;
    return;
  }

  listEl.innerHTML = items.map(item => `
    <div class="history-record-card">
      <div>
        <strong>${escapeHtml(item.title || (isAr ? 'سجل محفوظ' : 'Saved Record'))}</strong>
        <div class="history-record-meta">${escapeHtml(item.engineLabel || '')} • ${escapeHtml(item.createdAt || '')}</div>
      </div>
      <div class="history-record-actions">
        <button type="button" class="btn-sample" onclick="reopenHistoryRecord('${escapeHtml(item.id)}', false)">${isAr ? 'إعادة فتح' : 'Reopen'}</button>
        <button type="button" class="btn-primary" style="padding:7px 12px; font-size:0.82rem;" onclick="reopenHistoryRecord('${escapeHtml(item.id)}', true)">${isAr ? 'طباعة / PDF' : 'Print / PDF'}</button>
      </div>
    </div>
  `).join('');
}

function reopenHistoryRecord(id, triggerPrint) {
  const rec = getSavedHistory().find(x => x.id === id);
  if (!rec) return;
  document.getElementById('historyArchiveModal')?.classList.remove('open');
  openTool(rec.toolId || 4, true);
  const outEl = document.getElementById('outputContent');
  if (outEl && rec.html) outEl.innerHTML = rec.html;
  if (triggerPrint) setTimeout(() => window.print(), 200);
}

function generateSmartDecision() {
  if (activeToolId === null) return;
  const isAr = currentLang === 'ar';
  const output = document.getElementById('outputContent');

  // Check 24-hour free quota before executing
  const quotaCheck = consumeDailyQuota();
  updateQuotaBannerUI();

  if (!quotaCheck.allowed) {
    output.innerHTML = `
      <div class="quota-lock-card">
        <h4>🔒 ${isAr ? 'وصلت للحد المجاني اليومي (3 استخدامات)' : 'Daily Free Limit Reached (3 Runs)'}</h4>
        <p style="font-size:0.9rem; color:#475569;">
          ${isAr
            ? 'يمكنك استخدام الأدوات مجاناً 3 مرات كل 24 ساعة، أو الترقية إلى Pro للاستخدام الفوري غير المحدود.'
            : 'Free users get 3 runs every 24 hours. Upgrade to Pro for instant unlimited access.'}
        </p>
        <div class="quota-timer-pill">${formatMsCountdown(quotaCheck.resetInMs)}</div>
        <div>
          <button type="button" class="btn-primary" onclick="openProSubModal()">
            ${isAr ? '⭐ فتح جميع الأدوات بلا حدود (Pro)' : '⭐ Unlock Unlimited Access (Pro)'}
          </button>
        </div>
      </div>
    `;
    return;
  }

  const tool = TOOLS_DATA.find(item => item.id === activeToolId);
  const text = document.getElementById('toolInput').value.trim();
  const profile = getUserProfile();
  const proActive = isProUser();
  const issuerName = profile?.brand || profile?.name || 'Clarix AI';
  const brandAccent = (proActive && profile?.invoiceColor) ? profile.invoiceColor : '#050508';

  if (!text && attachedFiles.length === 0 && [2, 6].includes(tool.id)) {
    fillSampleData();
  }

  const finalInput = document.getElementById('toolInput').value.trim();
  const fileNote = attachedFiles.length
    ? `<div class="result-block"><h4>${isAr ? 'الملفات المرفقة' : 'Attached Files'}</h4><p>${attachedFiles.map(f => escapeHtml(f.name)).join(' ، ')}</p></div>`
    : '';

  if (tool.id === 19) {
    const srcCode = finalInput || tool[currentLang].sampleText;
    const auditRes = runDeterministicCodeAudit(srcCode);
    const encFixed = encodeURIComponent(auditRes.fixedCode);

    output.innerHTML = `
      <span class="result-badge ${auditRes.issues.some(x => x.severity === 'err') ? 'badge-danger' : (auditRes.issues.length ? 'badge-warn' : 'badge-safe')}">
        ${auditRes.issues.length
          ? (isAr ? `تم رصد ${auditRes.issues.length} نقطة/خطأ وتوليد الكود المصحح` : `${auditRes.issues.length} Issue(s) Found & Fixed`)
          : (isAr ? 'الكود سليم ومنضبط — لا توجد أخطاء بنيوية' : 'Code is Clean — No Structural Issues Found')}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'تقرير الفحص الدقيق (سطر بسطر)' : 'Line-by-Line Audit Findings'}</h4>
        ${auditRes.issues.length
          ? auditRes.issues.map(it => `
              <div class="audit-item ${it.severity}">
                <span>${it.severity === 'err' ? '⛔' : '⚠️'}</span>
                <span>${escapeHtml(isAr ? it.msgAr : it.msgEn)}</span>
              </div>
            `).join('')
          : `<div class="audit-item ok"><span>✅</span><span>${isAr ? 'جميع الأقواس والشروط منضبطة.' : 'All braces and conditions are balanced.'}</span></div>`}
      </div>
      <div class="result-block">
        <h4>${isAr ? 'الكود الصحيح الجاهز للنسخ' : 'Corrected Ready-to-Copy Code'}</h4>
        <div class="copy-box" style="white-space:pre-wrap; font-family:monospace; font-size:0.84rem; direction:ltr; text-align:left;">${escapeHtml(auditRes.fixedCode)}</div>
        <div class="engine-action-bar">
          <button type="button" class="btn-sample" onclick="copyDirectText('${encFixed}', this)">
            ${isAr ? '📋 نسخ الكود المصحح' : '📋 Copy Fixed Code'}
          </button>
        </div>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 17) {
    const projName = escapeHtml(document.getElementById('qf_projectName')?.value || (isAr ? 'مشروع عمل' : 'Client Project'));
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const targetMonth = Math.max(Number(document.getElementById('frTargetMonthInput')?.value) || 2000, 100);
    const weeklyHours = Math.max(Number(document.getElementById('frWeeklyHoursInput')?.value) || 25, 1);
    const projHours = Math.max(Number(document.getElementById('frProjectHoursInput')?.value) || 20, 1);

    const monthlyHours = weeklyHours * 4;
    const baseHourly = +(targetMonth / monthlyHours).toFixed(2);
    const safeHourly = +(baseHourly * 1.25).toFixed(2);
    const dayRate = +(safeHourly * 6).toFixed(2);
    const projectTotal = Math.round(safeHourly * projHours);

    currentCsvFilename = 'clarix-freelance-pricing.csv';
    currentCsvRows = [
      ['Item', 'Rate', 'Currency'],
      ['Base Hourly Rate', baseHourly, cur],
      ['Recommended Safe Hourly (+25%)', safeHourly, cur],
      ['Daily Rate (6h)', dayRate, cur],
      ['Project Package (' + projHours + 'h)', projectTotal, cur]
    ];

    const waQuote = isAr
      ? `💼 *عرض تسعير: ${projName}*\n• المدة المقدرة: ${projHours} ساعة عمل\n• السعر الإجمالي للباقة: *${projectTotal} ${cur}*\n• يشمل التسليم الكامل والتعديلات المتفق عليها.`
      : `💼 *Project Quote: ${projName}*\n• Estimated Effort: ${projHours} hrs\n• Package Price: *${projectTotal} ${cur}*`;

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `سعر الساعة الآمن: ${safeHourly} ${cur} • سعر المشروع (${projHours} ساعة): ${projectTotal} ${cur}` : `Safe Hourly: ${safeHourly} ${cur} • Project (${projHours}h): ${projectTotal} ${cur}`}
      </span>
      <div class="result-block">
        <h4>${projName} — ${isAr ? 'تفاصيل التسعير الاحترافي' : 'Professional Rate Breakdown'}</h4>
        <ul>
          <li><strong>${isAr ? 'سعر الساعة الأساسي:' : 'Base Hourly Rate:'}</strong> ${baseHourly} ${cur}</li>
          <li><strong>${isAr ? 'سعر الساعة الآمن (شامل 25% مصاريف وتعديلات):' : 'Safe Hourly Rate (+25% Buffer):'}</strong> ${safeHourly} ${cur}</li>
          <li><strong>${isAr ? 'سعر يوم العمل الكامل (6 ساعات مركزة):' : 'Full Day Rate (6h):'}</strong> ${dayRate} ${cur}</li>
          <li><strong>${isAr ? `سعر باقة المشروع الكاملة (${projHours} ساعة):` : `Total Project Package (${projHours}h):`}</strong> <strong>${projectTotal} ${cur}</strong></li>
        </ul>
        <div class="engine-action-bar">
          <button type="button" class="btn-chain" onclick="transferProfitToInvoice(${projectTotal}, '${cur}')">
            ${isAr ? `🧾 تحويل إلى فاتورة رسمية (${projectTotal} ${cur}) ←` : `🧾 Convert to Invoice (${projectTotal} ${cur}) →`}
          </button>
          <button type="button" class="btn-sample" onclick="chainToContractFromQuote('${projName.replace(/'/g, '')}', ${projectTotal}, '${cur}')">
            ${isAr ? '🛡️ تجهيز وفحص بنود العقد ←' : '🛡️ Audit & Prepare Contract →'}
          </button>
        </div>
      </div>
      ${buildDirectWhatsAppHtml(waQuote)}
      ${fileNote}
    `;
  } else if (tool.id === 18) {
    const niche = escapeHtml(document.getElementById('qf_nicheName')?.value || 'Clarix AI');
    const rawNiche = document.getElementById('qf_nicheName')?.value || 'Clarix AI';
    const platform = escapeHtml(document.getElementById('qf_platformName')?.value || 'X & Instagram');
    const goal = escapeHtml(document.getElementById('cpGoalInput')?.value || (isAr ? 'نمو الجمهور والمبيعات' : 'Audience & Sales Growth'));

    const daysPlan = isAr ? [
      { day: 'اليوم 1 (السبت)', type: 'مشكلة وحل سريع', idea: `استعراض مشكلة يومية شائعة في ${rawNiche} وكيف تُحل خلال ثوانٍ.` },
      { day: 'اليوم 2 (الأحد)', type: 'شرح عملي (فيديو/صور)', idea: `خطوات تطبيقية سريعة تُظهر النتيجة النهائية بوضوح.` },
      { day: 'اليوم 3 (الإثنين)', type: 'مقارنة ذكية', idea: `الفرق بين الطريقة التقليدية المتعبة والطريقة الحديثة المنظمة.` },
      { day: 'اليوم 4 (الثلاثاء)', type: 'قصة أو تجربة حقيقية', idea: `مثال واقعي لتوفير الوقت أو المال باستخدام ${rawNiche}.` },
      { day: 'اليوم 5 (الأربعاء)', type: 'نصيحة مركّزة', idea: `3 أخطاء شائعة يقع فيها المهتمون بـ ${rawNiche} وكيفية تجنبها.` },
      { day: 'اليوم 6 (الخميس)', type: 'عرض مباشر (CTA)', idea: `دعوة واضحة لتجربة الخدمة أو الاستفادة من العرض الحالي.` },
      { day: 'اليوم 7 (الجمعة)', type: 'ملخص وتفاعل', idea: `سؤال للجمهور حول أكبر تحدٍ يواجههم لجمع أفكار الأسبوع القادم.` }
    ] : [
      { day: 'Day 1 (Sat)', type: 'Pain & Quick Fix', idea: `Highlight a common problem in ${rawNiche} and solve it in seconds.` },
      { day: 'Day 2 (Sun)', type: 'Visual Demo', idea: `Step-by-step walkthrough showing immediate practical value.` },
      { day: 'Day 3 (Mon)', type: 'Smart Comparison', idea: `Old manual way vs. fast structured workflow.` },
      { day: 'Day 4 (Tue)', type: 'Real Use Case', idea: `Concrete example saving time or money with ${rawNiche}.` },
      { day: 'Day 5 (Wed)', type: 'Actionable Tip', idea: `3 costly mistakes in ${rawNiche} and how to avoid them.` },
      { day: 'Day 6 (Thu)', type: 'Direct Offer (CTA)', idea: `Clear invitation to try the platform or claim the launch offer.` },
      { day: 'Day 7 (Fri)', type: 'Community Poll', idea: `Ask followers what friction they want solved next week.` }
    ];

    currentCsvFilename = 'clarix-7day-content-plan.csv';
    currentCsvRows = [
      ['Day', 'Content Pillar', 'Post Idea', 'Platform'],
      ...daysPlan.map(d => [d.day, d.type, d.idea, platform])
    ];

    currentIcsFilename = 'clarix-content-calendar.ics';
    currentIcsEvents = daysPlan.map((d, idx) => ({
      dayOffset: idx,
      summary: `${rawNiche} (${d.type})`,
      description: d.idea
    }));

    const waPlan = isAr
      ? `📣 *خطة المحتوى الأسبوعية لـ ${rawNiche} (${platform})*\n` + daysPlan.map(d => `• *${d.day}* [${d.type}]: ${d.idea}`).join('\n')
      : `📣 *7-Day Content Plan: ${rawNiche} (${platform})*\n` + daysPlan.map(d => `• *${d.day}* [${d.type}]: ${d.idea}`).join('\n');

    output.innerHTML = `
      <span class="result-badge badge-safe">${niche} • ${platform} • ${goal}</span>
      <div class="result-block">
        <h4>${isAr ? 'جدول النشر الأسبوعي (7 أيام)' : '7-Day Publishing Schedule'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'اليوم' : 'Day'}</th>
                <th>${isAr ? 'نوع المحتوى' : 'Pillar'}</th>
                <th>${isAr ? 'فكرة المنشور' : 'Post Idea'}</th>
              </tr>
            </thead>
            <tbody>
              ${daysPlan.map(d => `
                <tr>
                  <td><strong>${d.day}</strong></td>
                  <td>${d.type}</td>
                  <td>${escapeHtml(d.idea)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
      ${buildDirectWhatsAppHtml(waPlan)}
      ${fileNote}
    `;
  } else if (tool.id === 14) {
    const income = Math.max(Number(document.getElementById('qf_monthlyIncome')?.value) || Number(document.getElementById('hbIncomeInput')?.value) || 1000, 1);
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const fixedRent = Math.max(Number(document.getElementById('hbFixedInput')?.value) || 0, 0);
    const savePct = Math.min(Math.max(Number(document.getElementById('hbSavePctInput')?.value) || 20, 0), 70);

    const savingsAmt = +(income * (savePct / 100)).toFixed(2);
    const essentialsBudget = +(income * 0.50).toFixed(2);
    const remainingEssentials = Math.max(+(essentialsBudget - fixedRent).toFixed(2), 0);
    const personalAmt = Math.max(+(income - essentialsBudget - savingsAmt).toFixed(2), 0);
    const weeklySpend = +((remainingEssentials + personalAmt) / 4).toFixed(2);
    const safeDailySpend = +(weeklySpend / 7).toFixed(2);
    const extraSaveIdea = Math.round((remainingEssentials + personalAmt) * 0.15);

    const weeks = [1, 2, 3, 4].map(w => ({
      week: isAr ? `الأسبوع ${w}` : `Week ${w}`,
      groceries: +(remainingEssentials / 4).toFixed(2),
      personal: +(personalAmt / 4).toFixed(2),
      total: weeklySpend
    }));

    currentCsvFilename = 'clarix-weekly-budget.csv';
    currentCsvRows = [
      ['Week', 'Home & Food', 'Personal Spend', 'Weekly Total', 'Currency'],
      ...weeks.map(w => [w.week, w.groceries, w.personal, w.total, cur]),
      ['Monthly Savings Reserved', savingsAmt, '', '', cur]
    ];

    currentIcsFilename = 'clarix-salary-budget.ics';
    currentIcsEvents = [
      { dayOffset: 0, summary: isAr ? `حجز الادخار الشهري (${savingsAmt} ${cur})` : `Set Aside Savings (${savingsAmt} ${cur})`, description: `Clarix AI Budget Plan` },
      ...weeks.map((w, i) => ({
        dayOffset: i * 7,
        summary: isAr ? `ميزانية ${w.week}: ${w.total} ${cur}` : `${w.week} Allowance: ${w.total} ${cur}`,
        description: isAr ? `طعام وبيت: ${w.groceries} | شخصي: ${w.personal}` : `Groceries: ${w.groceries} | Personal: ${w.personal}`
      }))
    ];

    const waBudgetMsg = isAr
      ? `🏠 *جدول ميزانية الراتب (${income} ${cur})*\n• الادخار المحجوز: *${savingsAmt} ${cur}*\n• مصروف كل أسبوع: *${weeklySpend} ${cur}*\n• الحد اليومي الآمن: *${safeDailySpend} ${cur}/يوم*`
      : `🏠 *Monthly Salary Plan (${income} ${cur})*\n• Savings: *${savingsAmt} ${cur}*\n• Weekly Allowance: *${weeklySpend} ${cur}*\n• Daily Limit: *${safeDailySpend} ${cur}/day*`;

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `الحد اليومي: ${safeDailySpend} ${cur} • الأسبوعي: ${weeklySpend} ${cur}` : `Daily Limit: ${safeDailySpend} ${cur} • Weekly: ${weeklySpend} ${cur}`}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'جدول توزيع الأسابيع الأربعة (الأسبوع 1 إلى 4)' : '4-Week Spending Schedule'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'الفترة' : 'Period'}</th>
                <th>${isAr ? 'طعام ومقاضي البيت' : 'Home & Food'}</th>
                <th>${isAr ? 'مصروف شخصي' : 'Personal'}</th>
                <th>${isAr ? 'إجمالي الأسبوع' : 'Weekly Total'}</th>
              </tr>
            </thead>
            <tbody>
              ${weeks.map(w => `
                <tr>
                  <td><strong>${w.week}</strong></td>
                  <td>${w.groceries} ${cur}</td>
                  <td>${w.personal} ${cur}</td>
                  <td><strong>${w.total} ${cur}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="solution-tip-box">
          <strong>💡 ${isAr ? 'حل عملي لزيادة الادخار:' : 'Practical Savings Boost:'}</strong>
          ${isAr
            ? `احجز مبلغ <strong>${savingsAmt} ${cur}</strong> فور استلام الراتب، وإذا خفّضت المصروف الشخصي 15% ستوفر <strong>+${extraSaveIdea} ${cur}</strong> إضافية كل شهر.`
            : `Transfer <strong>${savingsAmt} ${cur}</strong> on payday, and trimming 15% of discretionary spend saves an extra <strong>+${extraSaveIdea} ${cur}/mo</strong>.`}
        </div>
      </div>
      ${buildDirectWhatsAppHtml(waBudgetMsg)}
      ${fileNote}
    `;
  } else if (tool.id === 12) {
    const dest = escapeHtml(document.getElementById('qf_destination')?.value || (isAr ? 'رحلة سفر' : 'Travel Trip'));
    const rawDest = document.getElementById('qf_destination')?.value || (isAr ? 'رحلة سفر' : 'Travel Trip');
    const tripType = (document.getElementById('qf_tripType')?.value || 'summer').toLowerCase();
    const days = Math.min(Math.max(Number(document.getElementById('trDaysInput')?.value) || 5, 1), 30);
    const budget = Math.max(Number(document.getElementById('trBudgetInput')?.value) || 600, 1);
    const people = Math.max(Number(document.getElementById('trPeopleInput')?.value) || 1, 1);

    const emergencyCut = +(budget * 0.10).toFixed(2);
    const usable = +(budget - emergencyCut).toFixed(2);
    const dailyTotal = +(usable / days).toFixed(2);
    const dailyPerPerson = +(dailyTotal / people).toFixed(2);
    const foodHalf = +(dailyPerPerson * 0.55).toFixed(2);
    const activityHalf = +(dailyPerPerson * 0.45).toFixed(2);

    const dayRows = [];
    for (let d = 1; d <= days; d++) {
      const focusAr = d === 1 ? 'الوصول + ترتيب السكن + جولة تعريفية' : (d === days ? 'تسوق خفيف + تجهيز الحقائب + العودة' : `جولة رئيسية وأنشطة اليوم ${d}`);
      const focusEn = d === 1 ? 'Arrival + Check-in + Orientation walk' : (d === days ? 'Souvenirs + Packing + Departure' : `Main sightseeing & Day ${d} activities`);
      dayRows.push({
        dayNum: d,
        dayLabel: isAr ? `اليوم ${d}` : `Day ${d}`,
        focus: isAr ? focusAr : focusEn,
        food: foodHalf,
        activities: activityHalf,
        total: dailyPerPerson
      });
    }

    currentCsvFilename = 'clarix-travel-itinerary.csv';
    currentCsvRows = [
      ['Day', 'Plan', 'Food Budget', 'Activities & Transport', 'Daily Total / Person', 'Currency'],
      ...dayRows.map(r => [r.dayLabel, r.focus, r.food, r.activities, r.total, defaultCurrency])
    ];

    currentIcsFilename = 'clarix-trip-schedule.ics';
    currentIcsEvents = dayRows.map((r, idx) => ({
      dayOffset: idx,
      summary: `${rawDest} — ${r.dayLabel} (${r.total} ${defaultCurrency})`,
      description: r.focus
    }));

    const baseItems = isAr
      ? ['جواز السفر / الهوية وتذاكر الحجز', 'شاحن الهاتف + كابل احتياطي', 'حقيبة أدوية أساسية ومسكنات', 'ملابس مريحة + حذاء للمشي']
      : ['Passport / ID & booking confirmations', 'Phone charger + backup cable', 'Basic first-aid & pain relievers', 'Comfortable walking shoes'];

    if (tripType.includes('شتوي') || tripType.includes('winter')) baseItems.push(isAr ? 'معطف شتوي ثقيل + قفازات' : 'Heavy winter coat + gloves');
    else if (tripType.includes('عمل') || tripType.includes('business')) baseItems.push(isAr ? 'لابتوب + ملابس رسمية للاجتماعات' : 'Laptop + formal business attire');
    else baseItems.push(isAr ? 'نظارة شمسية + واقي شمس' : 'Sunglasses + sunscreen');

    if (finalInput) finalInput.split(/\n|،|,/).map(s => s.trim()).filter(Boolean).forEach(x => baseItems.push(x));

    checklistTasksState = baseItems.map(txt => ({ text: txt, done: false }));
    localStorage.setItem(CLARIX_TASKS_KEY, JSON.stringify(checklistTasksState));

    const waTripPlan = isAr
      ? `🧳 *خطة سفر ${rawDest} (${days} أيام)*\n• المصروف اليومي للفرد: *${dailyPerPerson} ${defaultCurrency}*\n• احتياطي الطوارئ: *${emergencyCut} ${defaultCurrency}*\n• توزيع اليوم: طعام (${foodHalf}) + مواصلات وأنشطة (${activityHalf})`
      : `🧳 *Trip Plan: ${rawDest} (${days} Days)*\n• Daily Budget/Person: *${dailyPerPerson} ${defaultCurrency}*\n• Emergency Buffer: *${emergencyCut} ${defaultCurrency}*`;

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `المصروف اليومي: ${dailyPerPerson} ${defaultCurrency}/شخص • احتياطي طوارئ: ${emergencyCut} ${defaultCurrency}` : `Daily Allowance: ${dailyPerPerson} ${defaultCurrency}/person • Buffer: ${emergencyCut}`}
      </span>
      <div class="result-block">
        <h4>${dest} — ${isAr ? 'الجدول اليومي وتوزيع الميزانية' : 'Day-by-Day Itinerary & Budget'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'اليوم' : 'Day'}</th>
                <th>${isAr ? 'البرنامج المقترح' : 'Suggested Plan'}</th>
                <th>${isAr ? 'طعام' : 'Food'}</th>
                <th>${isAr ? 'أنشطة ومواصلات' : 'Activities'}</th>
              </tr>
            </thead>
            <tbody>
              ${dayRows.map(r => `
                <tr>
                  <td><strong>${r.dayLabel}</strong></td>
                  <td>${escapeHtml(r.focus)}</td>
                  <td>${r.food} ${defaultCurrency}</td>
                  <td>${r.activities} ${defaultCurrency}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div id="travelChecklistWrap" class="result-block"></div>
      ${buildDirectWhatsAppHtml(waTripPlan)}
      ${fileNote}
    `;
    renderTravelChecklistSection();
  } else if (tool.id === 13) {
    const goalRaw = (document.getElementById('qf_goalType')?.value || 'lose').toLowerCase();
    const meals = Math.min(Math.max(Number(document.getElementById('qf_mealsCount')?.value) || 3, 2), 5);
    const weight = Math.max(Number(document.getElementById('hlWeightInput')?.value) || 80, 35);
    const height = Math.max(Number(document.getElementById('hlHeightInput')?.value) || 175, 120);
    const age = Math.max(Number(document.getElementById('hlAgeInput')?.value) || 28, 14);

    const bmr = (10 * weight) + (6.25 * height) - (5 * age) + 5;
    const tdee = Math.round(bmr * 1.375);

    let targetCalories = tdee;
    let goalLabel = isAr ? 'تثبيت الوزن' : 'Maintain Weight';
    let proteinFactor = 1.6;

    if (goalRaw.includes('تنحيف') || goalRaw.includes('تنشيف') || goalRaw.includes('lose')) {
      targetCalories = Math.max(tdee - 450, 1200);
      goalLabel = isAr ? 'تنحيف وخسارة دهون' : 'Fat Loss';
      proteinFactor = 1.8;
    } else if (goalRaw.includes('عضل') || goalRaw.includes('ضخامة') || goalRaw.includes('muscle')) {
      targetCalories = tdee + 350;
      goalLabel = isAr ? 'بناء عضل' : 'Muscle Gain';
      proteinFactor = 2.0;
    }

    const proteinGrams = Math.round(weight * proteinFactor);
    const waterLiters = +(weight * 0.035).toFixed(1);
    const waterCups = Math.round((waterLiters * 1000) / 250);

    const scheduleRows = [
      { time: isAr ? '08:30 صباحاً' : '08:30 AM', meal: isAr ? 'الفطور + كوبان ماء' : 'Breakfast + 2 Cups Water', cals: Math.round(targetCalories * 0.30), prot: Math.round(proteinGrams * 0.30) },
      { time: isAr ? '02:00 ظهراً' : '02:00 PM', meal: isAr ? 'الغداء الرئيسي + 3 أكواب ماء' : 'Main Lunch + 3 Cups Water', cals: Math.round(targetCalories * 0.40), prot: Math.round(proteinGrams * 0.40) },
      { time: isAr ? '07:30 مساءً' : '07:30 PM', meal: isAr ? 'العشاء الخفيف + كوبان ماء' : 'Light Dinner + 2 Cups Water', cals: Math.round(targetCalories * 0.30), prot: Math.round(proteinGrams * 0.30) }
    ];

    currentCsvFilename = 'clarix-daily-meal-plan.csv';
    currentCsvRows = [
      ['Time', 'Meal & Hydration', 'Calories (kcal)', 'Protein (g)'],
      ...scheduleRows.map(s => [s.time, s.meal, s.cals, s.prot])
    ];

    const waHealthMsg = isAr
      ? `🥗 *جدول السعرات والماء اليومي (${goalLabel})*\n• السعرات: *${targetCalories} سعرة*\n• البروتين: *${proteinGrams}g*\n• الماء: *${waterLiters} لتر (${waterCups} كوب)*`
      : `🥗 *Daily Nutrition Plan (${goalLabel})*\n• Calories: *${targetCalories} kcal*\n• Protein: *${proteinGrams}g*\n• Water: *${waterLiters}L (${waterCups} cups)*`;

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `${targetCalories} سعرة • ${proteinGrams}g بروتين • ${waterLiters} لتر ماء (${waterCups} كوب)` : `${targetCalories} kcal • ${proteinGrams}g Protein • ${waterLiters}L Water`}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'الجدول اليومي لتوزيع الوجبات وشرب الماء' : 'Daily Meal & Hydration Schedule'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'الوقت' : 'Time'}</th>
                <th>${isAr ? 'الوجبة والماء' : 'Meal & Water'}</th>
                <th>${isAr ? 'السعرات' : 'Calories'}</th>
                <th>${isAr ? 'البروتين' : 'Protein'}</th>
              </tr>
            </thead>
            <tbody>
              ${scheduleRows.map(s => `
                <tr>
                  <td><strong>${s.time}</strong></td>
                  <td>${s.meal}</td>
                  <td>${s.cals} kcal</td>
                  <td><strong>${s.prot}g</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="solution-tip-box">
          <strong>💡 ${isAr ? 'حل عملي للجوع بين الوجبات:' : 'Smart Hunger-Control Tip:'}</strong>
          ${isAr
            ? 'اشرب كوب ماء كبير قبل كل وجبة بـ 15 دقيقة وابدأ بالبروتين والسلطة أولاً لزيادة الشبع وتقليل الرغبة بالسكريات.'
            : 'Drink 1 full glass of water 15 minutes before meals and eat protein + fiber first to stay full longer.'}
        </div>
      </div>
      ${buildDirectWhatsAppHtml(waHealthMsg)}
      ${fileNote}
    `;
  } else if (tool.id === 15) {
    const subject = escapeHtml(document.getElementById('qf_subjectName')?.value || (isAr ? 'المنهج الدراسي' : 'Study Plan'));
    const rawSubject = document.getElementById('qf_subjectName')?.value || (isAr ? 'المنهج الدراسي' : 'Study Plan');
    const unit = escapeHtml(document.getElementById('qf_unitType')?.value || (isAr ? 'صفحة' : 'Pages'));
    const totalUnits = Math.max(Number(document.getElementById('stTotalUnitsInput')?.value) || 240, 1);
    const daysLeft = Math.min(Math.max(Number(document.getElementById('stDaysLeftInput')?.value) || 10, 1), 60);
    const reviewDays = Math.min(Math.max(Number(document.getElementById('stReviewDaysInput')?.value) || 2, 0), Math.max(daysLeft - 1, 0));

    const studyDays = Math.max(daysLeft - reviewDays, 1);
    const perDay = Math.ceil(totalUnits / studyDays);

    const scheduleRows = [];
    for (let d = 1; d <= daysLeft; d++) {
      if (d <= studyDays) {
        const startU = (d - 1) * perDay + 1;
        const endU = Math.min(d * perDay, totalUnits);
        const taskStr = startU <= totalUnits
          ? (isAr ? `من ${startU} إلى ${endU} ${unit}` : `${unit} ${startU} to ${endU}`)
          : (isAr ? 'مراجعة وتثبيت ما سبق' : 'Catch-up & Consolidation');
        scheduleRows.push({ dayLabel: isAr ? `اليوم ${d}` : `Day ${d}`, task: taskStr, phase: isAr ? 'دراسة جديدة' : 'New Study' });
      } else {
        scheduleRows.push({ dayLabel: isAr ? `اليوم ${d}` : `Day ${d}`, task: isAr ? 'مراجعة شاملة + حل نماذج أسئلة' : 'Full Revision & Practice Tests', phase: isAr ? 'مراجعة نهائية' : 'Final Review' });
      }
    }

    currentCsvFilename = 'clarix-study-schedule.csv';
    currentCsvRows = [
      ['Day', 'Daily Target', 'Phase'],
      ...scheduleRows.map(r => [r.dayLabel, r.task, r.phase])
    ];

    currentIcsFilename = 'clarix-study-plan.ics';
    currentIcsEvents = scheduleRows.map((r, idx) => ({
      dayOffset: idx,
      summary: `${rawSubject} — ${r.dayLabel}: ${r.task}`,
      description: r.phase
    }));

    const waStudyMsg = isAr
      ? `⏳ *جدول دراسة ${rawSubject} (${daysLeft} أيام)*\n• المعدل اليومي: *${perDay} ${unit}*\n` +
        scheduleRows.slice(0, 7).map(r => `- ${r.dayLabel}: ${r.task}`).join('\n')
      : `⏳ *Study Plan: ${rawSubject} (${daysLeft} Days)*\n• Daily Pace: *${perDay} ${unit}*\n` +
        scheduleRows.slice(0, 7).map(r => `- ${r.dayLabel}: ${r.task}`).join('\n');

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `المعدل اليومي: ${perDay} ${unit} • ${studyDays} أيام دراسة + ${reviewDays} مراجعة` : `Daily Pace: ${perDay} ${unit} • ${studyDays} Study + ${reviewDays} Review Days`}
      </span>
      <div class="result-block">
        <h4>${subject} — ${isAr ? 'الجدول اليومي المرقّم' : 'Numbered Daily Schedule'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'اليوم' : 'Day'}</th>
                <th>${isAr ? 'المطلوب إنجازه' : 'Daily Target'}</th>
                <th>${isAr ? 'المرحلة' : 'Phase'}</th>
              </tr>
            </thead>
            <tbody>
              ${scheduleRows.map(r => `
                <tr>
                  <td><strong>${r.dayLabel}</strong></td>
                  <td>${r.task}</td>
                  <td>${r.phase}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="solution-tip-box">
          <strong>💡 ${isAr ? 'قاعدة التركيز 50/10:' : '50/10 Focus Rule:'}</strong>
          ${isAr
            ? 'ادرس 50 دقيقة بتركيز كامل مع إبعاد الهاتف، ثم خذ 10 دقائق راحة—ستنجز ضعف الكمية بنصف الوقت.'
            : 'Study 50 minutes distraction-free followed by a 10-minute break to double retention.'}
        </div>
      </div>
      ${buildDirectWhatsAppHtml(waStudyMsg)}
      ${fileNote}
    `;
  } else if (tool.id === 16) {
    const route = escapeHtml(document.getElementById('qf_tripRoute')?.value || (isAr ? 'المشوار' : 'Road Trip'));
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const dist = Math.max(Number(document.getElementById('flDistInput')?.value) || 320, 1);
    const kmPer20L = Math.max(Number(document.getElementById('flEffInput')?.value) || 220, 1);
    const pricePerL = Math.max(Number(document.getElementById('flPriceInput')?.value) || 1.1, 0.01);
    const passengers = Math.max(Number(document.getElementById('flPassengersInput')?.value) || 1, 1);

    const litersNeeded = +((dist / kmPer20L) * 20).toFixed(1);
    const totalCost = +(litersNeeded * pricePerL).toFixed(2);
    const perPerson = +(totalCost / passengers).toFixed(2);

    currentCsvFilename = 'clarix-fuel-trip.csv';
    currentCsvRows = [
      ['Route', 'Distance (km)', 'Liters Needed', 'Total Fuel Cost', 'Per Passenger', 'Currency'],
      [route, dist, litersNeeded, totalCost, perPerson, cur]
    ];

    const waTripMsg = isAr
      ? `🚗 *حساب وقود ${route}*\n• المسافة: ${dist} كم\n• البنزين المطلوب: ${litersNeeded} لتر\n• التكلفة الكلية: *${totalCost} ${cur}*\n• حصة كل شخص (${passengers} ركاب): *${perPerson} ${cur}*`
      : `🚗 *Fuel Split: ${route}*\n• Distance: ${dist} km\n• Fuel: ${litersNeeded} L\n• Total Cost: *${totalCost} ${cur}*\n• Per Person (${passengers}): *${perPerson} ${cur}*`;

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `التكلفة الكلية: ${totalCost} ${cur} • حصة الراكب: ${perPerson} ${cur}` : `Total Cost: ${totalCost} ${cur} • Per Person: ${perPerson} ${cur}`}
      </span>
      <div class="result-block">
        <h4>${route} — ${isAr ? 'تفاصيل استهلاك الوقود' : 'Fuel Breakdown'}</h4>
        <ul>
          <li><strong>${isAr ? 'كمية البنزين المطلوبة:' : 'Fuel Required:'}</strong> ${litersNeeded} ${isAr ? 'لتر' : 'Liters'}</li>
          <li><strong>${isAr ? 'إجمالي تكلفة الوقود:' : 'Total Fuel Cost:'}</strong> ${totalCost} ${cur}</li>
          <li><strong>${isAr ? `حصة كل شخص (${passengers} ركاب):` : `Cost Per Passenger (${passengers}):`}</strong> <strong>${perPerson} ${cur}</strong></li>
        </ul>
      </div>
      ${buildDirectWhatsAppHtml(waTripMsg)}
      ${fileNote}
    `;
  } else if (tool.id === 1) {
    const gross = Number(document.getElementById('qf_revenue')?.value) || Number(document.getElementById('ueGrossInput')?.value) || 2500;
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const feePct = Number(document.getElementById('ueFeeInput')?.value) || 0;
    const varCost = Number(document.getElementById('ueVarInput')?.value) || 0;
    const fixedCost = Number(document.getElementById('ueFixedInput')?.value) || 0;

    const feeVal = +(gross * (feePct / 100)).toFixed(2);
    const contribution = +(gross - varCost - feeVal).toFixed(2);
    const netProfit = +(contribution - fixedCost).toFixed(2);
    const margin = Math.round((netProfit / Math.max(gross, 1)) * 100);
    const breakEvenRevenue = contribution > 0 ? Math.ceil((fixedCost / contribution) * gross) : 0;

    // 3 Pricing Tiers Table
    const tierFast = Math.round(gross * 0.90);
    const tierBalanced = gross;
    const tierPremium = Math.round(gross * 1.25);

    if (netProfit > 0) recordMonthlyMetric(0, netProfit);

    currentCsvFilename = 'clarix-profit-pricing-tiers.csv';
    currentCsvRows = [
      ['Metric / Tier', 'Amount', 'Currency'],
      ['Competitive Tier (-10%)', tierFast, cur],
      ['Recommended Balanced Tier', tierBalanced, cur],
      ['Premium VIP Tier (+25%)', tierPremium, cur],
      ['Net Profit at Balanced Price', netProfit, cur],
      ['Break-Even Target', breakEvenRevenue, cur]
    ];

    output.innerHTML = `
      <span class="result-badge ${netProfit > 0 ? 'badge-safe' : 'badge-danger'}">
        ${isAr ? `صافي الربح: ${netProfit} ${cur} (${margin}%) • نقطة التعادل: ${breakEvenRevenue} ${cur}` : `Net Profit: ${netProfit} ${cur} (${margin}%) • Break-Even: ${breakEvenRevenue} ${cur}`}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'جدول باقات التسعير الـ 3 المقترحة للعميل' : '3-Tier Client Pricing Table'}</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>${isAr ? 'الباقة' : 'Tier'}</th>
                <th>${isAr ? 'السعر المقترح' : 'Price'}</th>
                <th>${isAr ? 'متى تستخدمها؟' : 'Best Use'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>${isAr ? '1. الباقة السريعة' : '1. Fast Entry'}</td>
                <td><strong>${tierFast} ${cur}</strong></td>
                <td>${isAr ? 'نطاق أساسي بدون إضافات' : 'Core scope only'}</td>
              </tr>
              <tr style="background:#f0f9ff;">
                <td><strong>${isAr ? '2. المتوازنة (موصى بها)' : '2. Balanced (Best)'}</strong></td>
                <td><strong style="color:#0284c7;">${tierBalanced} ${cur}</strong></td>
                <td>${isAr ? 'تحقق صافي ربح ' + netProfit + ' ' + cur : 'Nets ' + netProfit + ' ' + cur}</td>
              </tr>
              <tr>
                <td>${isAr ? '3. الباقة المميزة VIP' : '3. Premium VIP'}</td>
                <td><strong>${tierPremium} ${cur}</strong></td>
                <td>${isAr ? 'تسليم مستعجل + أولوية دعم' : 'Priority delivery + support'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="engine-action-bar">
          <button type="button" class="btn-chain" onclick="transferProfitToInvoice(${gross}, '${cur}')">
            ${isAr ? `🧾 إصدار فاتورة بالسعر المتوازن (${gross} ${cur}) ←` : `🧾 Create Invoice for ${gross} ${cur} →`}
          </button>
        </div>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 9) {
    const fxRate = Math.max(Number(document.getElementById('qf_fxRate')?.value) || 11500, 1);
    const targetMargin = Math.min(Math.max(Number(document.getElementById('qf_targetMargin')?.value) || 25, 0), 90);
    const localCost = Math.max(Number(document.getElementById('fxLocalCostInput')?.value) || 0, 0);
    const usdCost = Math.max(Number(document.getElementById('fxUsdCostInput')?.value) || 0, 0);
    const feePct = Math.max(Number(document.getElementById('fxFeePctInput')?.value) || 0, 0);
    const bufferPct = Math.max(Number(document.getElementById('fxBufferInput')?.value) || 0, 0);

    const localInUsd = +(localCost / fxRate).toFixed(2);
    const usdWithFees = +(usdCost * (1 + feePct / 100)).toFixed(2);
    const baseTotalUsd = +(localInUsd + usdWithFees).toFixed(2);
    const protectedCostUsd = +(baseTotalUsd * (1 + bufferPct / 100)).toFixed(2);
    const safeSellUsd = +(protectedCostUsd / (1 - targetMargin / 100)).toFixed(2);
    const safeSellLocal = Math.round(safeSellUsd * fxRate);

    currentCsvFilename = 'clarix-fx-pricing.csv';
    currentCsvRows = [
      ['Item', 'Value'],
      ['Real FX Rate', fxRate],
      ['Local Cost in USD', localInUsd],
      ['USD Cost + Transfer Fees', usdWithFees],
      ['Protected Total Cost (USD)', protectedCostUsd],
      ['Safe Selling Price (USD)', safeSellUsd],
      ['Safe Selling Price (Local)', safeSellLocal]
    ];

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `السعر الآمن للبيع: $${safeSellUsd} (أو ${safeSellLocal.toLocaleString()} محلي)` : `Safe Selling Price: $${safeSellUsd} (${safeSellLocal.toLocaleString()} Local)`}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'تحليل التكلفة الحقيقية بعد فرق الصرف والعمولات' : 'Real Cost Breakdown After FX & Fees'}</h4>
        <ul>
          <li><strong>${isAr ? 'التكلفة المحلية معادلة بالدولار:' : 'Local Cost in USD:'}</strong> $${localInUsd} (على سعر صرف ${fxRate})</li>
          <li><strong>${isAr ? `مصاريف الدولار + عمولة (${feePct}%):` : `USD Costs + Fee (${feePct}%):`}</strong> $${usdWithFees}</li>
          <li><strong>${isAr ? `التكلفة الحقيقية مع هامش أمان الصرف (${bufferPct}%):` : `Protected Cost (+${bufferPct}% Buffer):`}</strong> $${protectedCostUsd}</li>
          <li><strong>${isAr ? `السعر الآمن لتحقيق ربح صافي ${targetMargin}%:` : `Safe Sell Price for ${targetMargin}% Margin:`}</strong> <strong>$${safeSellUsd}</strong></li>
        </ul>
        <div class="engine-action-bar">
          <button type="button" class="btn-chain" onclick="transferProfitToInvoice(${Math.ceil(safeSellUsd)}, 'USD')">
            ${isAr ? `🧾 إصدار فاتورة بالسعر الآمن ($${Math.ceil(safeSellUsd)}) ←` : `🧾 Create Invoice for $${Math.ceil(safeSellUsd)} →`}
          </button>
        </div>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 11) {
    const topic = escapeHtml(document.getElementById('qf_decisionTopic')?.value || (isAr ? 'مقارنة الخيارات' : 'Option Comparison'));
    const w1 = Math.max(Number(document.getElementById('mxW1')?.value) || 0, 0);
    const w2 = Math.max(Number(document.getElementById('mxW2')?.value) || 0, 0);
    const w3 = Math.max(Number(document.getElementById('mxW3')?.value) || 0, 0);
    const wSum = Math.max(w1 + w2 + w3, 1);

    const options = [1, 2, 3].map(idx => {
      const name = document.getElementById(`mxName${idx}`)?.value.trim() || `Option ${idx}`;
      const s1 = Number(document.getElementById(`mxS${idx}_1`)?.value) || 0;
      const s2 = Number(document.getElementById(`mxS${idx}_2`)?.value) || 0;
      const s3 = Number(document.getElementById(`mxS${idx}_3`)?.value) || 0;
      const score = +(((s1 * w1 + s2 * w2 + s3 * w3) / wSum) * 10).toFixed(1);
      return { name, s1, s2, s3, score };
    }).sort((a, b) => b.score - a.score);

    const winner = options[0];
    const lead = +(winner.score - options[1].score).toFixed(1);

    currentCsvFilename = 'clarix-decision-matrix.csv';
    currentCsvRows = [
      ['Rank', 'Option', 'Score 1', 'Score 2', 'Score 3', 'Weighted Total (100)'],
      ...options.map((o, i) => [i + 1, o.name, o.s1, o.s2, o.s3, o.score])
    ];

    output.innerHTML = `
      <div class="winner-banner">
        <h4>🏆 ${isAr ? `الفائز الحتمي: ${escapeHtml(winner.name)}` : `Clear Winner: ${escapeHtml(winner.name)}`}</h4>
        <div style="font-size:0.9rem; color:#065f46; font-weight:700;">
          ${isAr ? `النتيجة: ${winner.score} / 100 (يتفوق بفارق +${lead} نقطة عن المركز الثاني)` : `Score: ${winner.score} / 100 (+${lead} pts ahead of runner-up)`}
        </div>
      </div>
      <div class="result-block">
        <h4>${topic} — ${isAr ? 'الترتيب الكامل بالنقاط' : 'Full Ranked Breakdown'}</h4>
        ${options.map((o, idx) => `
          <div class="settlement-row">
            <span>#${idx + 1} <strong>${escapeHtml(o.name)}</strong></span>
            <span style="color:#0f766e;">${o.score} / 100</span>
          </div>
        `).join('')}
        <div class="flow-chain-banner">
          <span>🔄 ${isAr ? 'الخطوة التالية في مسار العمل:' : 'Next Workflow Step:'}</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-chain" onclick="openTool(17, false)">
              ${isAr ? '⏱️ تسعير الخيار الفائز بالساعة/الباقة ←' : '⏱️ Price Winning Option →'}
            </button>
            <button type="button" class="btn-sample" onclick="transferProfitToInvoice(1000, defaultCurrency)">
              ${isAr ? '🧾 إصدار عرض سعر / فاتورة' : '🧾 Create Quote / Invoice'}
            </button>
          </div>
        </div>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 2) {
    const sampleFallback = finalInput || tool[currentLang].sampleText;
    const audit = auditContractLocally(sampleFallback);
    const allFixesText = audit.findings.length
      ? audit.findings.map((f, idx) => `${idx + 1}. ${isAr ? f.fixAr : f.fixEn}`).join('\n')
      : (isAr
        ? '"يُعدّ التسليم معتمداً تلقائياً خلال 7 أيام عمل ما لم ترد ملاحظات مكتوبة، وتُدفع المستحقات خلال 14 يوماً كحد أقصى، ولا يتجدد العقد تلقائياً إلا بموافقة خطية صريحة."'
        : '"Deliverables are deemed accepted within 7 business days unless written revisions are submitted. Balance is due within 14 days with no silent auto-renewal."');

    output.innerHTML = `
      <span class="result-badge ${audit.findings.length ? 'badge-danger' : 'badge-safe'}">
        ${audit.findings.length
          ? (isAr ? `تم اكتشاف ${audit.findings.length} فخ/ثغرة خطرة في العقد` : `${audit.findings.length} Risky Trap(s) Found`)
          : (isAr ? 'لم يتم رصد فخاخ واضحة — راجع البنود بدقة' : 'No Obvious Traps Detected')}
      </span>
      <div class="result-block">
        <h4>${isAr ? 'النص مع تأشير البنود الخطرة بالبرتقالي' : 'Highlighted Risky Clauses'}</h4>
        <div class="contract-preview">${audit.safeHtml}</div>
      </div>
      ${audit.findings.length ? `
        <div class="result-block">
          <h4>${isAr ? 'شرح كل فخ والبديل الآمن الجاهز للنسخ' : 'Trap Breakdown & Safe Replacements'}</h4>
          ${audit.findings.map(f => {
            const fixStr = isAr ? f.fixAr : f.fixEn;
            return `
              <div class="trap-card">
                <div class="trap-card-title">⚠️ ${isAr ? f.titleAr : f.titleEn}</div>
                <div class="trap-card-why">${isAr ? f.whyAr : f.whyEn}</div>
                <div class="trap-fix-box">
                  <div><strong>${isAr ? '✅ البديل الآمن:' : '✅ Safe Clause:'}</strong> "${escapeHtml(fixStr)}"</div>
                  <div>
                    <button type="button" class="btn-sample" onclick="copyDirectText('${encodeURIComponent(fixStr)}', this)">
                      ${isAr ? '📋 نسخ البند البديل' : '📋 Copy Safe Clause'}
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="result-block">
          <h4>${isAr ? 'صياغة حماية موصى بها لإضافتها لأي عقد' : 'Recommended Protection Clause'}</h4>
          <div class="copy-box">${escapeHtml(allFixesText)}</div>
        </div>
      `}
      <div class="engine-action-bar">
        <button type="button" class="btn-sample" onclick="copyDirectText('${encodeURIComponent(allFixesText)}', this)">
          ${isAr ? '📋 نسخ جميع التعديلات المقترحة' : '📋 Copy All Suggested Clauses'}
        </button>
        <button type="button" class="btn-chain" onclick="openTool(4, false)">
          ${isAr ? '🧾 العقد جاهز؟ إصدار الفاتورة الرسمية ←' : '🧾 Contract Ready? Issue Invoice →'}
        </button>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 3) {
    const groupTitle = escapeHtml(document.getElementById('qf_groupTitle')?.value || (isAr ? 'تصفية مصاريف المجموعة' : 'Group Expense Ledger'));
    const cur = escapeHtml(document.getElementById('qf_currency')?.value || defaultCurrency);
    const rowEls = Array.from(document.querySelectorAll('#splitRowsList .dyn-row'));
    const people = rowEls
      .map(r => ({
        name: r.querySelector('.sp-name')?.value.trim() || (isAr ? 'مشارك' : 'Member'),
        paid: Math.max(Number(r.querySelector('.sp-paid')?.value) || 0, 0)
      }))
      .filter(p => p.name);

    const count = Math.max(people.length, 1);
    const totalSpent = +(people.reduce((s, p) => s + p.paid, 0)).toFixed(2);
    const fairShare = +(totalSpent / count).toFixed(2);

    const debtors = [];
    const creditors = [];
    people.forEach(p => {
      const diff = +(p.paid - fairShare).toFixed(2);
      if (diff < -0.01) debtors.push({ name: p.name, owe: Math.abs(diff) });
      else if (diff > 0.01) creditors.push({ name: p.name, get: diff });
    });

    const settlements = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amt = +Math.min(debtors[i].owe, creditors[j].get).toFixed(2);
      if (amt > 0) settlements.push({ from: debtors[i].name, to: creditors[j].name, amount: amt });
      debtors[i].owe = +(debtors[i].owe - amt).toFixed(2);
      creditors[j].get = +(creditors[j].get - amt).toFixed(2);
      if (debtors[i].owe <= 0.01) i++;
      if (creditors[j].get <= 0.01) j++;
    }

    currentCsvFilename = 'clarix-expense-split.csv';
    currentCsvRows = [
      ['From', 'To', 'Amount', 'Currency'],
      ...settlements.map(s => [s.from, s.to, s.amount, cur])
    ];

    const footerBranding = proActive ? '' : '\n\n_تم الحساب بدقة عبر Clarix AI_';
    const waSummary = isAr
      ? `📊 *${groupTitle}*\n• إجمالي المصاريف: *${totalSpent} ${cur}*\n• حصة كل شخص: *${fairShare} ${cur}*\n\n💸 *التحويلات المطلوبة:*\n` +
        (settlements.length ? settlements.map(s => `- *${s.from}* يحوّل إلى *${s.to}*: *${s.amount} ${cur}*`).join('\n') : 'الجميع متساوون، لا توجد تحويلات.') +
        footerBranding
      : `📊 *${groupTitle}*\n• Total Spent: *${totalSpent} ${cur}*\n• Fair Share: *${fairShare} ${cur}*\n\n💸 *Transfers Needed:*\n` +
        (settlements.length ? settlements.map(s => `- *${s.from}* pays *${s.to}*: *${s.amount} ${cur}*`).join('\n') : 'All settled!') +
        (proActive ? '' : '\n\n_Calculated via Clarix AI_');

    output.innerHTML = `
      <span class="result-badge badge-safe">${isAr ? `الإجمالي: ${totalSpent} ${cur} • حصة كل شخص: ${fairShare} ${cur}` : `Total: ${totalSpent} ${cur} • Fair Share: ${fairShare} ${cur}`}</span>
      <div class="result-block">
        <h4>${groupTitle} — ${isAr ? 'من يدفع لمن (بأقل عدد تحويلات)' : 'Minimum-Transfer Settlement'}</h4>
        ${settlements.length
          ? settlements.map(s => `
              <div class="settlement-row">
                <span>${isAr ? `<strong>${escapeHtml(s.from)}</strong> يدفع إلى <strong>${escapeHtml(s.to)}</strong>` : `<strong>${escapeHtml(s.from)}</strong> pays <strong>${escapeHtml(s.to)}</strong>`}</span>
                <span style="color:#0284c7;">${s.amount} ${cur}</span>
              </div>
            `).join('')
          : `<p>${isAr ? 'الجميع دفعوا حصتهم بالتساوي — لا توجد أي مبالغ مستحقة.' : 'Everyone paid equally—no transfers needed.'}</p>`}
      </div>
      ${buildDirectWhatsAppHtml(waSummary)}
      ${fileNote}
    `;
  } else if (tool.id === 4) {
    const client = escapeHtml(document.getElementById('qf_clientName')?.value || (isAr ? 'العميل' : 'Client'));
    const rawClient = document.getElementById('qf_clientName')?.value.trim() || (isAr ? 'العميل' : 'Client');
    const deposit = Number(document.getElementById('qf_firstDeposit')?.value) || 0;
    const docMode = document.getElementById('invDocMode')?.value || 'invoice';
    const docNo = "CLX-" + String(Date.now()).slice(-6);
    const dateStr = new Date().toISOString().slice(0, 10);

    const rowEls = Array.from(document.querySelectorAll('#invoiceRowsList .dyn-row'));
    const items = rowEls.map(r => {
      const desc = r.querySelector('.inv-desc')?.value.trim() || (isAr ? 'بند عمل' : 'Service Item');
      const qty = Math.max(Number(r.querySelector('.inv-qty')?.value) || 1, 1);
      const price = Math.max(Number(r.querySelector('.inv-price')?.value) || 0, 0);
      return { desc, qty, price, subtotal: +(qty * price).toFixed(2) };
    });

    const grandTotal = +(items.reduce((acc, it) => acc + it.subtotal, 0)).toFixed(2);
    const balanceDue = Math.max(+(grandTotal - deposit).toFixed(2), 0);
    const docHeading = docMode === 'quote'
      ? (isAr ? 'عرض سعر مالي رسمي' : 'Official Financial Quote')
      : (isAr ? 'فاتورة رسمية وإيصال قبض' : 'Official Invoice & Receipt');

    if (docMode === 'invoice' && grandTotal > 0) {
      recordMonthlyMetric(grandTotal, 0);
    }

    currentCsvFilename = `invoice-${docNo}.csv`;
    currentCsvRows = [
      ['Item', 'Qty', 'Unit Price', 'Subtotal', 'Currency'],
      ...items.map(it => [it.desc, it.qty, it.price, it.subtotal, defaultCurrency]),
      ['Grand Total', '', '', grandTotal, defaultCurrency],
      ['Deposit Paid', '', '', deposit, defaultCurrency],
      ['Balance Due', '', '', balanceDue, defaultCurrency]
    ];

    const customLogoHtml = (proActive && profile?.customLogo)
      ? `<img src="${profile.customLogo}" alt="Brand Logo" class="custom-inv-logo" />`
      : '';
    const poweredByHtml = proActive
      ? ''
      : `<div style="margin-top:10px; font-size:0.74rem; color:#94a3b8; text-align:end;">Generated by Clarix AI • clarix0_ai</div>`;

    const waFooter = proActive ? '' : '\n\n_تم الإصدار عبر Clarix AI_';
    const waInvoiceMsg = isAr
      ? `🧾 *${docHeading} (#${docNo})*\n• من: *${issuerName}*\n• إلى: *${rawClient}*\n• التاريخ: ${dateStr}\n\n📋 *التفاصيل:*\n` +
        items.map(it => `- ${it.desc} (${it.qty} × ${it.price}) = *${it.subtotal} ${defaultCurrency}*`).join('\n') +
        `\n\n💰 *الإجمالي:* ${grandTotal} ${defaultCurrency}\n✅ *الدفعة المستلمة:* ${deposit} ${defaultCurrency}\n⏳ *المتبقي المستحق:* *${balanceDue} ${defaultCurrency}*` + waFooter
      : `🧾 *${docHeading} (#${docNo})*\n• From: *${issuerName}*\n• To: *${rawClient}*\n• Date: ${dateStr}\n\n📋 *Items:*\n` +
        items.map(it => `- ${it.desc} (${it.qty} × ${it.price}) = *${it.subtotal} ${defaultCurrency}*`).join('\n') +
        `\n\n💰 *Total:* ${grandTotal} ${defaultCurrency}\n✅ *Deposit Paid:* ${deposit} ${defaultCurrency}\n⏳ *Balance Due:* *${balanceDue} ${defaultCurrency}*` + (proActive ? '' : '\n\n_Issued via Clarix AI_');

    output.innerHTML = `
      <span class="result-badge badge-safe">
        ${isAr ? `تم التوليد #${docNo} — جاهز للطباعة أو واتساب` : `Generated #${docNo} — Ready for Print or WhatsApp`}
        ${proActive ? ' • White-Label Pro ✓' : ''}
      </span>
      <div class="invoice-doc-box" style="border-color:${brandAccent}; border-top:6px solid ${brandAccent};">
        <div class="invoice-doc-top">
          <div>
            ${customLogoHtml}
            <strong style="font-size:1.1rem; display:block; color:${brandAccent};">${escapeHtml(issuerName)}</strong>
            <div style="font-size:0.84rem; color:#475569;">${docHeading} • #${docNo}</div>
            ${profile?.phone ? `<div style="font-size:0.8rem; color:#64748b;" dir="ltr">${escapeHtml(profile.phone)}</div>` : ''}
            ${profile?.taxId ? `<div style="font-size:0.78rem; color:#64748b;" dir="ltr">ID: ${escapeHtml(profile.taxId)}</div>` : ''}
          </div>
          <div style="text-align:end; font-size:0.86rem;">
            <div><strong>${isAr ? 'التاريخ:' : 'Date:'}</strong> ${dateStr}</div>
            <div><strong>${isAr ? 'إلى:' : 'Bill To:'}</strong> ${client}</div>
          </div>
        </div>

        <table class="invoice-table">
          <thead>
            <tr>
              <th>${isAr ? 'البند' : 'Item'}</th>
              <th>${isAr ? 'الكمية' : 'Qty'}</th>
              <th>${isAr ? 'سعر الوحدة' : 'Unit'}</th>
              <th>${isAr ? 'المجموع' : 'Total'}</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => `
              <tr>
                <td>${escapeHtml(it.desc)}</td>
                <td>${it.qty}</td>
                <td>${it.price} ${defaultCurrency}</td>
                <td><strong>${it.subtotal} ${defaultCurrency}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="receipt-row"><span>${isAr ? 'الإجمالي الكلي:' : 'Grand Total:'}</span><strong>${grandTotal} ${defaultCurrency}</strong></div>
        <div class="receipt-row"><span>${isAr ? 'الدفعة الأولى المستلمة:' : 'Deposit Paid:'}</span><span>${deposit} ${defaultCurrency}</span></div>
        <div class="receipt-total" style="color:${brandAccent};"><span>${isAr ? 'المبلغ المتبقي المستحق:' : 'Balance Due:'}</span><span>${balanceDue} ${defaultCurrency}</span></div>
        ${finalInput ? `<p style="margin-top:10px; font-size:0.82rem; color:#475569;">${escapeHtml(finalInput)}</p>` : ''}
        ${poweredByHtml}
      </div>
      ${buildDirectWhatsAppHtml(waInvoiceMsg)}
      <div class="engine-action-bar" style="margin-top:6px;">
        <button type="button" class="btn-sample" onclick="if(!isProUser()){openProSubModal();}else{saveCrmClient('${encodeURIComponent(rawClient)}'); this.textContent='${isAr ? '✓ تم حفظ العميل' : '✓ Client Saved'}';}">
          ${isAr ? '👤 حفظ العميل في الدفتر' : '👤 Save Client to Book'}
        </button>
      </div>
      ${fileNote}
    `;
  } else if (tool.id === 6) {
    const party = document.getElementById('qf_counterparty')?.value.trim() || (isAr ? 'العميل الكريم' : 'Valued Client');
    const detail = document.getElementById('qf_amountOrDetail')?.value.trim() || '';
    const lower = finalInput.toLowerCase();

    let replies = [];
    if (lower.includes('متأخرة') || lower.includes('دفعة') || lower.includes('overdue') || lower.includes('payment')) {
      const amtTag = detail ? ` (${detail} ${defaultCurrency})` : '';
      replies = isAr ? [
        { tone: "1️⃣ رد ودّي لطيف (تذكير أول)", text: `مرحباً ${party}، أتمنى أن تكونوا بخير. تذكير لطيف بخصوص الدفعة المستحقة${amtTag} لضمان استمرار العمل حسب الجدول المتفق عليه. شاكرين تعاونكم الدائم.` },
        { tone: "2️⃣ رد رسمي مباشر", text: `تحية طيبة ${party}، نود إعلامكم بأن الدفعة المستحقة${amtTag} قد تجاوزت موعد الاستحقاق. يُرجى التكرم بإتمام التحويل خلال 48 ساعة لمواصلة مراحل التنفيذ القادمة.` },
        { tone: "3️⃣ رد حازم (إيقاف مؤقت لحين السداد)", text: `مرحباً ${party}، حرصاً على التزامنا بالجدول، تم تعليق العمل مؤقتاً على المرحلة الحالية لحين تسوية الرصيد المتأخر${amtTag}. فور استلام الإشعار سنستأنف التنفيذ مباشرة.` }
      ] : [
        { tone: "1️⃣ Friendly Reminder", text: `Hi ${party}, hope you're doing well! Just a gentle reminder regarding the pending balance${amtTag} so we can keep everything on schedule. Thank you!` },
        { tone: "2️⃣ Formal Notice", text: `Dear ${party}, please note that the outstanding payment${amtTag} is now past due. Kindly arrange settlement within 48 hours to proceed with upcoming milestones.` },
        { tone: "3️⃣ Firm Hold Notice", text: `Hi ${party}, work on the current milestone is temporarily paused until the overdue balance${amtTag} is settled. We will resume immediately upon receipt.` }
      ];
    } else if (lower.includes('اعتذار') || lower.includes('تأجيل') || lower.includes('defer') || lower.includes('busy')) {
      replies = isAr ? [
        { tone: "1️⃣ اعتذار ودّي مع اقتراح موعد بديل", text: `مرحباً ${party}، نعتز بثقتكم جداً. نظراً لالتزامنا بمشاريع قائمة حالياً، يسعدنا استلام مشروعكم والبدء به بكل تركيز اعتباراً من الأسبوع القادم. هل يناسبكم هذا الموعد؟` },
        { tone: "2️⃣ اعتذار رسمي عن استلام الطلب حالياً", text: `تحية طيبة ${party}، نشكركم على تواصلكم. نعتذر عن قبول طلبات جديدة في الوقت الراهن حفاظاً على جودة التسليم لعملائنا الحاليين، وسنتواصل معكم فور توفر موعد متاح.` },
        { tone: "3️⃣ خيار التنفيذ المستعجل بتكلفة إضافية", text: `مرحباً ${party}، جدولنا ممتلئ حالياً، ولكن في حال رغبتكم بالتسليم العاجل يمكننا تخصيص فريق إضافي خارج ساعات العمل المعتادة بزيادة 25% على التسعيرة الأساسية.` }
      ] : [
        { tone: "1️⃣ Warm Deferral + New Date", text: `Hi ${party}, thank you for reaching out! Due to active commitments, we can dedicate full focus to your project starting next week. Would that timeline work for you?` },
        { tone: "2️⃣ Formal Decline", text: `Dear ${party}, thank you for considering us. We are currently at full capacity and unable to take on new projects right now to protect delivery quality.` },
        { tone: "3️⃣ Rush Priority Option", text: `Hi ${party}, our schedule is full, however we can accommodate an expedited delivery via priority scheduling with a 25% rush fee.` }
      ];
    } else if (lower.includes('إضافات') || lower.includes('خارج') || lower.includes('scope') || lower.includes('extra')) {
      replies = isAr ? [
        { tone: "1️⃣ توضيح لطيف لحدود الاتفاق", text: `مرحباً ${party}، يسعدنا جداً تنفيذ هذه الإضافة! بما أنها خارج البنود المتفق عليها مسبقاً، سأرسل لك تسعيرتها المستقلة ومدة تنفيذها لاعتمادها قبل البدء.` },
        { tone: "2️⃣ عرض باقة إضافية واضحة", text: `تحية طيبة ${party}، الطلب الجديد خارج نطاق الاتفاق الحالي. تكلفته الإضافية هي ${detail || '150'} ${defaultCurrency} ويضيف يومي عمل على موعد التسليم. هل نعتمدها؟` },
        { tone: "3️⃣ تأجيل الإضافات لمرحلة ثانية", text: `مرحباً ${party}، حتى لا يتأخر تسليم المشروع الأساسي في موعده، نقترح إتمام النسخة الحالية أولاً ثم فتح مرحلة ثانية مستقلة لجميع الإضافات الجديدة.` }
      ] : [
        { tone: "1️⃣ Polite Scope Boundary", text: `Hi ${party}, we'd love to build this addition! Since it falls outside our initial scope, I'll send over a quick quote and timeline for approval first.` },
        { tone: "2️⃣ Clear Add-On Quote", text: `Hi ${party}, this request is outside our current scope. Adding it costs ${detail || '150'} ${defaultCurrency} and adds 2 business days. Shall we proceed?` },
        { tone: "3️⃣ Phase 2 Proposal", text: `Hi ${party}, to keep our main launch on schedule, let's complete the current scope first and handle these additions in Phase 2.` }
      ];
    } else {
      replies = isAr ? [
        { tone: "1️⃣ رد ودّي يحافظ على السعر", text: `مرحباً ${party}، نشكر ثقتكم وتقديركم لعملنا. السعر المقدم مدروس بعناية ليضمن لكم أعلى جودة والتزام تام بالتسليم، لذلك نعتذر عن تخفيضه ونسعد بالبدء معكم فوراً.` },
        { tone: "2️⃣ رد رسمي بتقليل النطاق مقابل السعر", text: `تحية طيبة ${party}، نحرص على تقديم أفضل قيمة ممكنة. للالتزام بالميزانية التي طرحتموها، يمكننا تقليل بعض البنود الثانوية ليصبح السعر مناسباً لكم دون المساس بالجودة.` },
        { tone: "3️⃣ رد حازم يربط الخصم بحجم العمل", text: `مرحباً ${party}، التسعير الحالي هو السعر النهائي للمشروع الواحد. في حال اعتماد باقة من 3 مشاريع أو أكثر دفعة واحدة، يسعدنا منحكم خصماً خاصماً بنسبة 15%.` }
      ] : [
        { tone: "1️⃣ Warm Rate Hold", text: `Hi ${party}, thank you for valuing our work. Our pricing reflects the quality and dedicated timeline we deliver, so we hold our rate and are ready to start right away.` },
        { tone: "2️⃣ Adjust Scope to Fit Budget", text: `Dear ${party}, to match your target budget, we can trim a few secondary deliverables while keeping core quality intact. Let me know if you'd like that option.` },
        { tone: "3️⃣ Volume-Based Discount Only", text: `Hi ${party}, our quoted rate is final for a single project. If you commit to a bundle of 3+ projects upfront, we can apply a 15% volume discount.` }
      ];
    }

    output.innerHTML = `
      <span class="result-badge badge-safe">${isAr ? '3 ردود احترافية جاهزة للإرسال المباشر' : '3 Ready-to-Send Replies'}</span>
      ${replies.map(r => {
        const enc = encodeURIComponent(r.text);
        return `
          <div class="reply-option-card">
            <div class="reply-option-head">
              <span class="reply-tone-tag">${escapeHtml(r.tone)}</span>
              <div style="display:flex; gap:6px;">
                <a href="https://wa.me/?text=${enc}" target="_blank" rel="noopener" class="btn-wa-direct" style="padding:4px 10px; font-size:0.78rem;">
                  ${isAr ? '📲 واتساب ↗' : '📲 WhatsApp ↗'}
                </a>
                <button type="button" class="btn-sample" onclick="copyDirectText('${enc}', this)">
                  ${isAr ? '📋 نسخ' : '📋 Copy'}
                </button>
              </div>
            </div>
            <div class="reply-option-text">${escapeHtml(r.text)}</div>
          </div>
        `;
      }).join('')}
      ${fileNote}
    `;
  }

  const outHtml = document.getElementById('outputContent')?.innerHTML || '';
  if (outHtml && !outHtml.includes('empty-state') && !outHtml.includes('quota-lock-card')) {
    const titleCandidate =
      document.getElementById('qf_clientName')?.value ||
      document.getElementById('qf_destination')?.value ||
      document.getElementById('qf_subjectName')?.value ||
      document.getElementById('qf_tripRoute')?.value ||
      document.getElementById('qf_groupTitle')?.value ||
      document.getElementById('qf_decisionTopic')?.value ||
      (document.getElementById('toolInput')?.value || '').trim().slice(0, 42) ||
      tool[currentLang].title;

    saveToHistory({
      toolId: tool.id,
      engineLabel: tool[currentLang].title,
      title: titleCandidate,
      html: outHtml
    });
  }
}

function stopVoiceIfActive() {
  if (isRecording && recognition) {
    try { recognition.stop(); } catch (e) {}
  }
  isRecording = false;
  const vBtn = document.getElementById('voiceBtn');
  if (vBtn) {
    vBtn.classList.remove('recording');
    vBtn.textContent = UI_TEXT[currentLang].voiceStart;
  }
}

function toggleVoiceInput() {
  const t = UI_TEXT[currentLang];
  const statusEl = document.getElementById('voiceStatus');
  const vBtn = document.getElementById('voiceBtn');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) { statusEl.textContent = t.voiceUnsupported; return; }
  if (isRecording) { stopVoiceIfActive(); return; }

  recognition = new SpeechRecognition();
  recognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;

  const textarea = document.getElementById('toolInput');
  const baseText = textarea.value.trim();

  isRecording = true;
  vBtn.classList.add('recording');
  vBtn.textContent = t.voiceStop;
  statusEl.textContent = t.voiceListening;

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
    textarea.value = baseText ? `${baseText}\n${transcript}` : transcript;
  };
  recognition.onerror = () => { stopVoiceIfActive(); statusEl.textContent = t.voiceUnsupported; };
  recognition.onend = () => {
    const hadText = Boolean(textarea.value.trim());
    stopVoiceIfActive();
    if (hadText) statusEl.textContent = t.voiceDone;
  };
  recognition.start();
}

function speakAdvisorText(text) {
  if (!speakBotReplies || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
    window.speechSynthesis.speak(utter);
  } catch (e) {}
}

function handleAdvisorReply(userQuery) {
  const q = userQuery.toLowerCase();
  const box = document.getElementById('callTranscriptBox');
  box.innerHTML += `<div class="user-msg">${escapeHtml(userQuery)}</div>`;

  const suggestedToolId = detectToolFromProblem(q);
  const targetTool = TOOLS_DATA.find(t => t.id === suggestedToolId) || TOOLS_DATA[0];
  const reply = currentLang === 'ar'
    ? `الأنسب لمشكلتك هو: «${targetTool.ar.title}». اضغط بالأسفل لفتحه فوراً.`
    : `The best tool for this is "${targetTool.en.title}". Click below to open it.`;

  const btnLabel = currentLang === 'ar' ? 'فتح الأداة المناسبة الآن ←' : 'Open Tool Now →';
  box.innerHTML += `
    <div class="bot-msg">
      <div>${reply}</div>
      <button type="button" class="btn-sample" style="margin-top:8px;" onclick="document.getElementById('aiCallModal').classList.remove('open'); openTool(${suggestedToolId});">${btnLabel}</button>
    </div>
  `;
  box.scrollTop = box.scrollHeight;
  speakAdvisorText(reply);
}

function setAccountModalView(mode) {
  const form = document.getElementById('simpleAccountForm');
  const step1 = document.getElementById('accStep1Pane');
  const step2 = document.getElementById('accStep2Pane');
  const dash = document.getElementById('accCompletedDashboard');
  const s1Badge = document.querySelector('[data-step-badge="1"]');
  const s2Badge = document.querySelector('[data-step-badge="2"]');
  const s3Badge = document.querySelector('[data-step-badge="3"]');

  [s1Badge, s2Badge, s3Badge].forEach(el => el?.classList.remove('active', 'done'));

  if (mode === 'step1') {
    form.classList.remove('hidden-btn');
    step1.classList.remove('hidden-btn');
    step2.classList.add('hidden-btn');
    dash.classList.add('hidden-btn');
    s1Badge?.classList.add('active');
  } else if (mode === 'step2') {
    form.classList.remove('hidden-btn');
    step1.classList.add('hidden-btn');
    step2.classList.remove('hidden-btn');
    dash.classList.add('hidden-btn');
    s1Badge?.classList.add('done');
    s2Badge?.classList.add('active');
  } else if (mode === 'dashboard') {
    form.classList.add('hidden-btn');
    dash.classList.remove('hidden-btn');
    s1Badge?.classList.add('done');
    s2Badge?.classList.add('done');
    s3Badge?.classList.add('active', 'done');

    const acc = getUserProfile();
    if (acc) {
      const initials = (acc.brand || acc.name || 'CA').trim().slice(0, 2).toUpperCase();
      document.getElementById('accAvatarInitials').textContent = initials;
      document.getElementById('dashUserName').textContent = acc.brand ? `${acc.name} (${acc.brand})` : acc.name;
      document.getElementById('dashBrandMeta').textContent = `${acc.email} • ${acc.currency || defaultCurrency}`;
      document.getElementById('dashCurrencyVal').textContent = acc.currency || defaultCurrency;
      const planEl = document.getElementById('dashPlanName');
      const upgBtn = document.getElementById('dashUpgradeProBtn');
      if (isFounderAccount()) {
        if (planEl) planEl.innerHTML = '<span class="dev-pro-pill">👑 سوبر ألترا (دائم للمؤسس)</span>';
        if (upgBtn) upgBtn.classList.add('hidden-btn');
      } else if (isProUser()) {
        if (planEl) planEl.textContent = 'Clarix AI Pro ✓ (Unlimited)';
        if (upgBtn) upgBtn.classList.add('hidden-btn');
      } else {
        if (planEl) planEl.textContent = 'Free Plan (3 / 24h)';
        if (upgBtn) upgBtn.classList.remove('hidden-btn');
      }
    }
  }
}

function refreshAccountUI() {
  const profile = getUserProfile();
  const navBtn = document.getElementById('navAccountBtn');
  const greetingPill = document.getElementById('userGreetingPill');
  const curTier = getEffectiveTier();
  const proBadgeTag = isFounderAccount() ? ' 👑 سوبر ألترا' : (isProUser() ? ` (${getTierDisplayLabel(curTier, currentLang === 'ar')})` : '');

  if (profile && profile.name) {
    if (profile.currency) defaultCurrency = profile.currency;
    if (navBtn) navBtn.innerHTML = `<span>👤 ${escapeHtml(profile.brand || profile.name)}${proBadgeTag}</span>`;
    if (greetingPill) {
      greetingPill.textContent = currentLang === 'ar'
        ? `👋 أهلاً ${profile.name} — مساحة عملك (${defaultCurrency}${proBadgeTag}) جاهزة`
        : `👋 Welcome ${profile.name} — Workspace (${defaultCurrency}${proBadgeTag}) ready`;
    }
  } else {
    if (navBtn) navBtn.innerHTML = `<span>${UI_TEXT[currentLang].createAccountNav}</span>`;
    if (greetingPill) greetingPill.textContent = UI_TEXT[currentLang].heroPill;
  }
  updateHistoryNavCount();
}

// Event Listeners
document.getElementById('langToggle').addEventListener('click', () => {
  currentLang = currentLang === 'ar' ? 'en' : 'ar';
  applyLanguage();
setBillingCycle('monthly');
});

document.getElementById('toolSearch').addEventListener('input', (e) => renderGrid(e.target.value));

document.getElementById('toggleAllToolsBtn')?.addEventListener('click', () => {
  showAllToolsExpanded = !showAllToolsExpanded;
  renderGrid(document.getElementById('toolSearch').value);
});

// Category Tabs Events
document.querySelectorAll('.cat-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    activeCategory = tab.getAttribute('data-cat') || 'all';
    renderGrid(document.getElementById('toolSearch').value);
  });
});

// Smart Problem Router Events
document.getElementById('smartRouterGoBtn')?.addEventListener('click', () => {
  const val = document.getElementById('smartRouterInput')?.value.trim() || '';
  if (!val) {
    document.getElementById('smartRouterInput')?.focus();
    return;
  }
  routeProblemText(val);
});

document.getElementById('smartRouterInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('smartRouterGoBtn')?.click();
  }
});

document.getElementById('smartRouterVoiceBtn')?.addEventListener('click', () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const statusEl = document.getElementById('smartRouterVoiceStatus');
  const btn = document.getElementById('smartRouterVoiceBtn');
  const inp = document.getElementById('smartRouterInput');
  const t = UI_TEXT[currentLang];

  if (!SpeechRecognition) {
    if (statusEl) statusEl.textContent = t.voiceUnsupported;
    return;
  }
  if (isSmartRouterRecording && smartRouterRecognition) {
    try { smartRouterRecognition.stop(); } catch {}
    isSmartRouterRecording = false;
    btn.classList.remove('recording');
    btn.textContent = t.voiceStart;
    return;
  }

  smartRouterRecognition = new SpeechRecognition();
  smartRouterRecognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  smartRouterRecognition.interimResults = false;
  isSmartRouterRecording = true;
  btn.classList.add('recording');
  btn.textContent = t.voiceStop;
  if (statusEl) statusEl.textContent = t.voiceListening;

  smartRouterRecognition.onresult = (e) => {
    const spoken = e.results[0][0].transcript;
    if (inp) inp.value = spoken;
    if (statusEl) statusEl.textContent = t.voiceDone;
    routeProblemText(spoken);
  };
  smartRouterRecognition.onerror = () => {
    isSmartRouterRecording = false;
    btn.classList.remove('recording');
    btn.textContent = t.voiceStart;
    if (statusEl) statusEl.textContent = t.voiceUnsupported;
  };
  smartRouterRecognition.onend = () => {
    isSmartRouterRecording = false;
    btn.classList.remove('recording');
    btn.textContent = t.voiceStart;
  };
  smartRouterRecognition.start();
});

// Pro CRM & Dashboard Events
document.getElementById('navDashboardBtn')?.addEventListener('click', openProWorkspaceModal);
document.getElementById('closeProWorkspaceModal')?.addEventListener('click', () => {
  document.getElementById('proWorkspaceModal')?.classList.remove('open');
});
document.getElementById('saveCrmClientBtn')?.addEventListener('click', () => {
  const nameInp = document.getElementById('crmClientName');
  const phoneInp = document.getElementById('crmClientPhone');
  if (!nameInp || !nameInp.value.trim()) { nameInp?.focus(); return; }
  saveCrmClient(nameInp.value, phoneInp?.value || '');
  nameInp.value = '';
  if (phoneInp) phoneInp.value = '';
  openProWorkspaceModal();
});
document.getElementById('exportMonthlyReportBtn')?.addEventListener('click', () => {
  const m = getMonthlyMetrics();
  currentCsvFilename = 'clarix-monthly-report.csv';
  currentCsvRows = [
    ['Metric', 'Amount', 'Currency'],
    ['Total Invoiced', m.invoiced, defaultCurrency],
    ['Recorded Net Profit', m.profit, defaultCurrency],
    ['Total Operations', m.count, 'Count']
  ];
  exportCurrentResultCsv();
});

document.getElementById('attachFileBtn').addEventListener('click', () => document.getElementById('fileUploadInput').click());

document.getElementById('fileUploadInput').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []);
  for (const f of files) {
    if (!attachedFiles.find(x => x.name === f.name)) {
      attachedFiles.push({ name: f.name, mimeType: f.type });
    }
  }
  renderAttachedFiles();
  e.target.value = '';
});

document.getElementById('closeModal').addEventListener('click', () => {
  stopVoiceIfActive();
  if (quotaTimerInterval) { clearInterval(quotaTimerInterval); quotaTimerInterval = null; }
  activeToolId = null;
  const modal = document.getElementById('workspaceModal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
});

document.getElementById('workspaceModal').addEventListener('click', (e) => {
  if (e.target.id === 'workspaceModal') document.getElementById('closeModal').click();
});

document.getElementById('voiceBtn').addEventListener('click', toggleVoiceInput);
document.getElementById('fillSampleBtn').addEventListener('click', fillSampleData);
document.getElementById('runToolBtn').addEventListener('click', generateSmartDecision);
document.getElementById('clearInputBtn').addEventListener('click', () => {
  stopVoiceIfActive();
  document.getElementById('toolInput').value = '';
  document.querySelectorAll('#quickFields input').forEach(i => i.value = '');
  attachedFiles = [];
  currentCsvRows = [];
  currentIcsEvents = [];
  renderAttachedFiles();
  document.getElementById('voiceStatus').textContent = '';
  document.getElementById('outputContent').innerHTML = `<div class="empty-state">${UI_TEXT[currentLang].emptyOutput}</div>`;
});

document.getElementById('copyResultBtn').addEventListener('click', () => {
  const text = document.getElementById('outputContent').innerText;
  navigator.clipboard?.writeText(text).catch(() => {});
  const btn = document.getElementById('copyResultBtn');
  btn.textContent = UI_TEXT[currentLang].copiedBtn;
  setTimeout(() => { btn.textContent = UI_TEXT[currentLang].copyBtn; }, 1800);
});

document.getElementById('navHistoryBtn')?.addEventListener('click', () => {
  renderHistoryModal();
  document.getElementById('historyArchiveModal')?.classList.add('open');
});
document.getElementById('closeHistoryModal')?.addEventListener('click', () => {
  document.getElementById('historyArchiveModal')?.classList.remove('open');
});
document.getElementById('clearHistoryArchiveBtn')?.addEventListener('click', () => {
  localStorage.removeItem(CLARIX_HISTORY_KEY);
  updateHistoryNavCount();
  renderHistoryModal();
});

function openAiCallModal() {
  const m = document.getElementById('aiCallModal');
  m.classList.add('open');
  m.setAttribute('aria-hidden', 'false');
}
document.getElementById('openAiCallBtn').addEventListener('click', openAiCallModal);
document.getElementById('closeCallModal').addEventListener('click', () => {
  if (callRecognition && isCallActive) { try { callRecognition.stop(); } catch (e) {} }
  isCallActive = false;
  document.getElementById('callWave').classList.remove('active');
  document.getElementById('aiCallModal').classList.remove('open');
});

document.querySelectorAll('[data-call-topic]').forEach(btn => btn.addEventListener('click', () => handleAdvisorReply(btn.textContent)));

document.getElementById('sendCallTextBtn').addEventListener('click', () => {
  const inp = document.getElementById('callTextInput');
  if (!inp.value.trim()) return;
  handleAdvisorReply(inp.value.trim());
  inp.value = '';
});

document.getElementById('toggleLiveCallBtn').addEventListener('click', () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const wave = document.getElementById('callWave');
  const stateTxt = document.getElementById('callStateText');
  const btn = document.getElementById('toggleLiveCallBtn');

  if (!SpeechRecognition) {
    stateTxt.textContent = currentLang === 'ar' ? 'التحدث المباشر غير مدعوم في هذا المتصفح، اختر أحد الأزرار أو اكتب سؤالك بالأسفل.' : 'Live mic unavailable here; pick a topic button or type below.';
    return;
  }
  if (isCallActive) {
    try { callRecognition.stop(); } catch (e) {}
    isCallActive = false;
    wave.classList.remove('active');
    btn.textContent = UI_TEXT[currentLang].startSpeakBtn;
    return;
  }
  callRecognition = new SpeechRecognition();
  callRecognition.lang = currentLang === 'ar' ? 'ar-SA' : 'en-US';
  callRecognition.interimResults = false;
  isCallActive = true;
  wave.classList.add('active');
  btn.textContent = UI_TEXT[currentLang].stopSpeakBtn;
  stateTxt.textContent = currentLang === 'ar' ? '🎙️ المساعد يسمعك الآن... احكِ مشكلتك' : '🎙️ Assistant listening...';
  callRecognition.onresult = (e) => handleAdvisorReply(e.results[0][0].transcript);
  callRecognition.onend = () => {
    isCallActive = false;
    wave.classList.remove('active');
    btn.textContent = UI_TEXT[currentLang].startSpeakBtn;
    stateTxt.textContent = UI_TEXT[currentLang].callReadyState;
  };
  callRecognition.start();
});

document.getElementById('settingsBtn').addEventListener('click', () => document.getElementById('settingsModal').classList.add('open'));
document.getElementById('closeSettingsModal').addEventListener('click', () => document.getElementById('settingsModal').classList.remove('open'));

document.querySelectorAll('[data-font-size]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-font-size]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (btn.dataset.fontSize === 'large') document.documentElement.classList.add('font-large');
    else document.documentElement.classList.remove('font-large');
  });
});

document.querySelectorAll('[data-currency]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-currency]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    defaultCurrency = btn.dataset.currency;
    const prof = getUserProfile();
    if (prof) {
      prof.currency = defaultCurrency;
      localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(prof));
      refreshAccountUI();
    }
  });
});

document.getElementById('voiceReplyToggle').addEventListener('change', (e) => { speakBotReplies = e.target.checked; });

document.getElementById('navAccountBtn')?.addEventListener('click', () => {
  const acc = getUserProfile();
  if (acc && acc.name) setAccountModalView('dashboard');
  else {
    document.getElementById('simpleAccountForm').reset();
    document.getElementById('accCurrency').value = defaultCurrency;
    setAccountModalView('step1');
  }
  document.getElementById('accountModal').classList.add('open');
});

document.getElementById('accNextToStep2Btn')?.addEventListener('click', () => {
  const nameInp = document.getElementById('accName');
  const emailInp = document.getElementById('accEmail');
  if (!nameInp.value.trim()) { nameInp.focus(); return; }
  if (!emailInp.value.trim() || !emailInp.checkValidity()) { emailInp.reportValidity(); return; }
  setAccountModalView('step2');
});

document.getElementById('accBackToStep1Btn')?.addEventListener('click', () => setAccountModalView('step1'));

document.querySelectorAll('.role-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.role-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    selectedAccountRole = pill.getAttribute('data-role') || 'freelancer';
  });
});

document.getElementById('simpleAccountForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const existing = getUserProfile() || {};
  const logoInput = document.getElementById('accCustomLogo');
  const emailVal = document.getElementById('accEmail').value.trim();

  if (FOUNDER_PRO_EMAILS.includes(emailVal.toLowerCase())) {
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
  }

  const finishSave = (logoDataUrl) => {
    const accData = {
      name: document.getElementById('accName').value.trim(),
      brand: document.getElementById('accBrand').value.trim(),
      email: emailVal,
      phone: document.getElementById('accPhone').value.trim(),
      currency: document.getElementById('accCurrency').value,
      taxId: document.getElementById('accTaxId').value.trim(),
      invoiceColor: document.getElementById('accInvoiceColor')?.value || '#050508',
      role: selectedAccountRole,
      customLogo: logoDataUrl || existing.customLogo || ''
    };
    localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(accData));
    defaultCurrency = accData.currency;
    refreshAccountUI();
    setAccountModalView('dashboard');
  };

  if (logoInput && logoInput.files && logoInput.files[0]) {
    const reader = new FileReader();
    reader.onload = () => finishSave(String(reader.result || ''));
    reader.onerror = () => finishSave('');
    reader.readAsDataURL(logoInput.files[0]);
  } else {
    finishSave('');
  }
});

document.getElementById('editAccProfileBtn')?.addEventListener('click', () => {
  const acc = getUserProfile();
  if (acc) {
    document.getElementById('accName').value = acc.name || '';
    document.getElementById('accBrand').value = acc.brand || '';
    document.getElementById('accEmail').value = acc.email || '';
    document.getElementById('accPhone').value = acc.phone || '';
    document.getElementById('accCurrency').value = acc.currency || defaultCurrency;
    document.getElementById('accTaxId').value = acc.taxId || '';
    const colSel = document.getElementById('accInvoiceColor');
    if (colSel && acc.invoiceColor) colSel.value = acc.invoiceColor;
  }
  setAccountModalView('step1');
});

document.getElementById('dashUpgradeProBtn')?.addEventListener('click', () => {
  document.getElementById('accountModal').classList.remove('open');
  openProSubModal();
});

document.getElementById('closeAccountModal')?.addEventListener('click', () => document.getElementById('accountModal').classList.remove('open'));

document.getElementById('logoutAccBtn')?.addEventListener('click', () => {
  localStorage.removeItem(CLARIX_ACC_KEY);
  refreshAccountUI();
  document.getElementById('simpleAccountForm').reset();
  setAccountModalView('step1');
});

function openDirectContactModal() { document.getElementById('contactModal').classList.add('open'); }
document.getElementById('navContactBtn')?.addEventListener('click', openDirectContactModal);
document.getElementById('closeContactModal')?.addEventListener('click', () => document.getElementById('contactModal').classList.remove('open'));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    stopVoiceIfActive();
  }
});

const INFO_DOCS = {
  use_cases: {
    ar: { badge: "شركة • حالات الاستخدام", title: "كيف تحل أدوات Clarix AI مشاكلك في الشغل والحياة؟", sub: "جداول يومية وحلول عملية جاهزة فوراً", html: `<p>جمعنا 15 أداة متخصصة تغطي الشغل والحياة اليومية:</p><ul><li><strong>ميزانية البيت وتقسيم الراتب (#01):</strong> جدول 4 أسابيع وحلول لتوفير 15% شهرياً.</li><li><strong>مخطط السفر والحقائب (#02):</strong> جدول يومي للرحلة وقائمة حقائب + ملف تقويم .ics.</li><li><strong>جدول السعرات والوجبات (#03):</strong> توزيع الوجبات وشرب الماء بالساعات.</li></ul>` },
    en: { badge: "Company • Use Cases", title: "How Clarix AI Solves Work & Life Problems", sub: "Daily schedules & ready-to-use results", html: `<p>12 practical tools across work and everyday life:</p><ul><li><strong>Home Salary Budget (#01):</strong> 4-week spending table & savings tips.</li><li><strong>Travel & Packing Planner (#02):</strong> Day-by-day itinerary & calendar export.</li><li><strong>Meals & Hydration (#03):</strong> Timed daily meal & water schedule.</li></ul>` }
  },
  contact: {
    ar: { badge: "شركة • اتصال", title: "قنوات التواصل المباشر مع Clarix AI", sub: "راسلنا أو تواصل معنا مباشرة", html: `<ul><li><strong>منصة X:</strong> <a href="https://x.com/clarix0_ai" target="_blank" rel="noopener">@clarix0_ai</a></li><li><strong>واتساب / اتصال:</strong> <span dir="ltr">+1 217 308 3468</span></li></ul>` },
    en: { badge: "Company • Contact", title: "Direct Contact Channels", sub: "Reach the Clarix AI team directly", html: `<ul><li><strong>X Profile:</strong> <a href="https://x.com/clarix0_ai" target="_blank" rel="noopener">@clarix0_ai</a></li><li><strong>WhatsApp / Phone:</strong> <span dir="ltr">+1 217 308 3468</span></li></ul>` }
  },
  security: {
    ar: { badge: "شركة • حماية", title: "حماية البيانات والخصوصية", sub: "تخزين محلي آمن بدون تعقيد", html: `<p>تُحفظ تفضيلاتك وقوائم مهامك محلياً على جهازك لسرعة الوصول، ولا نطلب كلمات مرور معقدة أو بيانات بنكية حساسة لتشغيل الأدوات.</p>` },
    en: { badge: "Company • Security", title: "Data Security & Privacy", sub: "Fast local storage without complexity", html: `<p>Your preferences and checklists stay locally in your browser for instant access, with no sensitive banking passwords stored on the page.</p>` }
  },
  privacy: {
    ar: { badge: "شركة • سياسة الخصوصية", title: "سياسة الخصوصية", sub: "كيف تُستخدم تفضيلاتك", html: `<p>البيانات التي تدخلها تُستخدم لتخصيص الفواتير والعملة الافتراضية داخل المنصة فقط، ويمكنك حذفها بضغطة زر من نافذة الحساب.</p>` },
    en: { badge: "Company • Privacy Policy", title: "Privacy Policy", sub: "How your preferences are handled", html: `<p>Entered details personalize your invoices and default currency locally, and can be cleared anytime from the Account modal.</p>` }
  },
  terms: {
    ar: { badge: "قانوني • شروط الخدمة", title: "شروط الخدمة", sub: "قواعد استخدام أدوات Clarix AI", html: `<p>المخرجات والعقود والفواتير أدوات تنظيمية وحسابية مساعدة، ويُرجى دائماً مراجعة النسخة النهائية قبل اعتمادها رسمياً.</p>` },
    en: { badge: "Legal • Terms of Service", title: "Terms of Service", sub: "Usage guidelines for Clarix AI tools", html: `<p>Generated outputs, clauses, and invoices are decision-support tools; always review final documents before official execution.</p>` }
  },
  cookies: {
    ar: { badge: "قانوني • ملفات تعريف الارتباط", title: "سياسة ملفات تعريف الارتباط", sub: "تذكر اللغة والعملة وحالة المهام", html: `<p>نستخدم التخزين المحلي لحفظ اللغة المختارة وحجم الخط والعملة الافتراضية وحالة إنجاز المهام.</p>` },
    en: { badge: "Legal • Cookie Policy", title: "Cookie & Local Storage Policy", sub: "Remembering language, currency & tasks", html: `<p>Local storage keeps your selected language, font size, currency, and checklist completion state ready.</p>` }
  },
  subprocessors: {
    ar: { badge: "قانوني • المعالجات الفرعية", title: "المعالجات الفرعية والخدمات التقنية", sub: "البنية التقنية الداعمة", html: `<p>تعتمد المنصة على Google Fonts للخطوط واستضافة الويب السحابية السريعة لتقديم تجربة مستقرة.</p>` },
    en: { badge: "Legal • Subprocessors", title: "Subprocessors & Infrastructure", sub: "Supporting technical services", html: `<p>Powered by Google Fonts typography and modern static cloud hosting for fast, reliable performance.</p>` }
  },
  refund_policy: {
    ar: { badge: "سياسة الاشتراك والإلغاء", title: "سياسة الاشتراك والترقية والإلغاء", sub: "شفافية كاملة في إدارة باقتك", html: `<p>تتيح منصة Clarix AI اختيار الباقة المناسبة (البرو، الألترا، أو سوبر ألترا) شهرياً أو سنوياً، ويمكنك إلغاء الاشتراك في أي وقت من نافذة الباقات.</p>` },
    en: { badge: "Subscription & Cancellation Policy", title: "Subscription, Upgrade & Cancellation Policy", sub: "Clear control over your workspace plan", html: `<p>Clarix AI supports monthly and annual plans across Pro, Ultra, and Super Ultra, with instant cancellation controls inside the subscription modal.</p>` }
  },
  cookie_settings: {
    ar: { badge: "قانوني • إعدادات التخزين", title: "إعدادات التفضيلات المحلية", sub: "تحكّم ببياناتك المحلية", html: `<button type="button" class="btn-primary" onclick="document.getElementById('infoDocModal').classList.remove('open'); document.getElementById('settingsBtn').click();">فتح إعدادات الموقع ⚙️</button>` },
    en: { badge: "Legal • Storage Settings", title: "Local Preferences Settings", sub: "Manage your local browser data", html: `<button type="button" class="btn-primary" onclick="document.getElementById('infoDocModal').classList.remove('open'); document.getElementById('settingsBtn').click();">Open Site Settings ⚙️</button>` }
  }
};



let activePolicyKey = 'user_policy';
let activePolicyLang = 'en';

const ALL_POLICY_DOCS = {
  user_policy: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "User Policy & Terms of Use — Clarix AI",
      sub: "Welcome to Clarix AI. This User Policy governs your access to and use of our website, tools, features, and services.",
      html: `
        <p>Welcome to Clarix AI. This User Policy governs your access to and use of our website, tools, features, and services. By accessing the platform or creating an account, you agree to comply with these terms.</p>
        <h4>1. Scope of Service & AI Tools</h4>
        <ul>
          <li>Clarix AI provides curated AI utility tools and digital resources designed to support productivity, learning, and creative workflows.</li>
          <li>Certain tools or external integrations rely on third-party providers and may be updated, modified, or temporarily unavailable without prior notice.</li>
          <li>Outputs generated through AI tools are provided for informational and assistive purposes only. You are solely responsible for reviewing and verifying accuracy before relying on or publishing any output.</li>
        </ul>
        <h4>2. User Accounts & Security</h4>
        <ul>
          <li>Accessing certain features requires registering an account. You agree to provide accurate information and keep it up to date.</li>
          <li>You are responsible for safeguarding your login credentials and for all activities occurring under your account.</li>
          <li>You must notify us immediately if you suspect any unauthorized access or security breach involving your account.</li>
          <li>We reserve the right to suspend or terminate accounts that violate this policy or compromise platform integrity.</li>
        </ul>
        <h4>3. Acceptable Use & Prohibited Conduct</h4>
        <p>You agree to use Clarix AI strictly for lawful purposes. You must not:</p>
        <ul>
          <li>Use the platform or its tools for illegal, harmful, fraudulent, or abusive activities.</li>
          <li>Attempt to breach site security, bypass usage limits, reverse-engineer platform components, or overload servers through automated scraping or excessive requests.</li>
          <li>Upload, transmit, or generate malware, infringing materials, or content that violates third-party privacy or intellectual property rights.</li>
          <li>Sell, transfer, or sublicense access to your account without authorization.</li>
        </ul>
        <h4>4. Intellectual Property & Data Privacy</h4>
        <ul>
          <li>All branding, logos, UI designs, graphics, and source code of Clarix AI remain the exclusive property of the platform and are protected by applicable intellectual property laws.</li>
          <li>You retain ownership of the inputs and content you submit, while granting Clarix AI the limited technical right to process them solely to deliver the requested services.</li>
          <li>We respect user privacy and do not sell personal account information to third parties; collected data is used strictly for authentication, functionality, and security.</li>
        </ul>
        <h4>5. Disclaimer & Limitation of Liability</h4>
        <ul>
          <li>The platform and all tools are provided "As Is" and "As Available" without warranties of any kind, express or implied, regarding accuracy, reliability, or uninterrupted availability.</li>
          <li>To the fullest extent permitted by law, Clarix AI shall not be liable for any direct, indirect, incidental, or consequential damages resulting from your use of the platform or reliance on AI-generated outputs.</li>
        </ul>
        <h4>6. Policy Updates & Contact</h4>
        <ul>
          <li>We may revise this policy periodically. Continued use of the platform after changes are posted constitutes acceptance of the updated terms.</li>
          <li>For questions, feedback, or abuse reports, contact us at: [support@clarix-ai.com] (replace with your actual contact email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة المستخدم وشروط الاستخدام — Clarix AI",
      sub: "مرحباً بك في Clarix AI. تحكم سياسة المستخدم هذه وصولك إلى موقعنا وأدواتنا وميزاتنا وخدماتنا واستخدامك لها.",
      html: `
        <p>مرحباً بك في Clarix AI. تحكم سياسة المستخدم هذه وصولك إلى موقعنا وأدواتنا وميزاتنا وخدماتنا واستخدامك لها. بدخولك إلى المنصة أو إنشاء حساب، فإنك توافق على الالتزام بهذه الشروط.</p>
        <h4>1. نطاق الخدمة وأدوات الذكاء الاصطناعي</h4>
        <ul>
          <li>توفّر Clarix AI أدوات عملية ذكية وموارد رقمية مصممة لدعم الإنتاجية والتعلم وسير العمل الإبداعي.</li>
          <li>تعتمد بعض الأدوات أو التكاملات الخارجية على مزوّدين خارجيين وقد يتم تحديثها أو تعديلها أو إتاحتها بشكل مؤقت دون إشعار مسبق.</li>
          <li>تُقدَّم المخرجات الناتجة عن الأدوات لأغراض معلوماتية ومساعدة فقط، وتتحمّل وحدك مسؤولية مراجعتها والتحقق من دقتها قبل الاعتماد عليها أو نشرها.</li>
        </ul>
        <h4>2. حسابات المستخدمين والأمان</h4>
        <ul>
          <li>يتطلب الوصول إلى بعض الميزات تسجيل حساب، وتوافق على تقديم معلومات دقيقة وتحديثها باستمرار.</li>
          <li>أنت مسؤول عن حماية بيانات الدخول الخاصة بك وعن جميع الأنشطة التي تتم عبر حسابك.</li>
          <li>يجب إخطارنا فوراً إذا اشتبهت بوجود أي وصول غير مصرح به أو خرق أمني يتعلق بحسابك.</li>
          <li>نحتفظ بالحق في تعليق أو إنهاء الحسابات التي تنتهك هذه السياسة أو تضر بسلامة المنصة.</li>
        </ul>
        <h4>3. الاستخدام المقبول والسلوك المحظور</h4>
        <p>توافق على استخدام Clarix AI للأغراض المشروعة فقط، ويُحظر عليك:</p>
        <ul>
          <li>استخدام المنصة أو أدواتها في أنشطة غير قانونية أو ضارة أو احتيالية أو مسيئة.</li>
          <li>محاولة اختراق أمان الموقع أو تجاوز حدود الاستخدام أو إجراء هندسة عكسية لمكونات المنصة أو إرهاق الخوادم عبر الجمع الآلي أو الطلبات المفرطة.</li>
          <li>رفع أو إرسال أو توليد برمجيات خبيثة أو مواد منتهكة للحقوق أو محتوى ينتهك خصوصية الآخرين أو حقوق الملكية الفكرية.</li>
          <li>بيع الحساب أو نقله أو منحه للغير دون تفويض.</li>
        </ul>
        <h4>4. الملكية الفكرية وخصوصية البيانات</h4>
        <ul>
          <li>تظل جميع العلامات التجارية والشعارات وتصاميم الواجهة والرسومات والشفرة المصدرية لـ Clarix AI ملكاً حصرياً للمنصة ومحمية بموجب قوانين الملكية الفكرية المعمول بها.</li>
          <li>تحتفظ بملكية المدخلات والمحتوى الذي تقدّمه، مع منح Clarix AI حقاً تقنياً محدوداً لمعالجتها فقط لتقديم الخدمات المطلوبة.</li>
          <li>نحترم خصوصية المستخدم ولا نبيع بيانات الحساب الشخصية لأطراف ثالثة؛ وتُستخدم البيانات المجمّعة حصراً للمصادقة والوظائف والأمان.</li>
        </ul>
        <h4>5. إخلاء المسؤولية وحدودها</h4>
        <ul>
          <li>تُقدَّم المنصة وجميع الأدوات «كما هي» و«حسب التوفر» دون أي ضمانات صريحة أو ضمنية تتعلق بالدقة أو الموثوقية أو التوفر المتواصل.</li>
          <li>إلى أقصى حد يسمح به القانون، لا تتحمّل Clarix AI أي مسؤولية عن أضرار مباشرة أو غير مباشرة أو عرضية أو تبعية ناتجة عن استخدام المنصة أو الاعتماد على مخرجاتها.</li>
        </ul>
        <h4>6. تحديثات السياسة والتواصل</h4>
        <ul>
          <li>قد نراجع هذه السياسة دورياً، ويُعدّ استمرارك في استخدام المنصة بعد نشر التعديلات قبولاً بالشروط المحدّثة.</li>
          <li>للاستفسارات أو الملاحظات أو الإبلاغ عن إساءة استخدام، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريد التواصل الفعلي الخاص بك).</li>
        </ul>
      `
    }
  },
  terms: {
    en: {
      badge: "Clarix AI • Effective Date: December 2026",
      title: "Terms of Service — Clarix AI",
      sub: "These Terms of Service constitute a binding agreement between you and Clarix AI governing your access to and use of our platform and tools.",
      html: `
        <p>Welcome to Clarix AI. These Terms of Service ("Terms") constitute a binding agreement between you and Clarix AI governing your access to and use of our platform, tools, and related services. By accessing the website or creating an account, you agree to be bound by these Terms.</p>
        <h4>1. Eligibility & Account Registration</h4>
        <ul>
          <li>You must have the legal capacity to enter into these Terms under applicable law, or use the platform with the consent and supervision of a parent or legal guardian.</li>
          <li>When registering an account, you agree to provide accurate details and remain solely responsible for securing your credentials and all activities under your account.</li>
        </ul>
        <h4>2. License Grant & Usage Limits</h4>
        <ul>
          <li>Clarix AI grants you a personal, limited, non-exclusive, non-transferable license to access and use the platform's tools in accordance with your account tier and these Terms.</li>
          <li>We reserve the right to set or modify usage quotas, rate limits, and feature availability at any time to ensure fair access and system stability.</li>
        </ul>
        <h4>3. Free & Paid Services (If Applicable)</h4>
        <ul>
          <li>Certain tools are offered free of charge within defined limits, while advanced features may be offered under paid plans or future subscriptions.</li>
          <li>Where paid features apply, pricing, billing cycles, and cancellation terms will be clearly disclosed prior to purchase and processed through authorized payment providers.</li>
        </ul>
        <h4>4. Third-Party Services & External Links</h4>
        <ul>
          <li>Clarix AI may integrate third-party APIs or include links to external websites and AI resources.</li>
          <li>We do not control and are not responsible for the availability, content, accuracy, or practices of any third-party services.</li>
        </ul>
        <h4>5. Intellectual Property Rights</h4>
        <ul>
          <li>All copyrights, trademarks, logos, UI designs, source code, and platform compilations belonging to Clarix AI are the exclusive property of the platform.</li>
          <li>You may not duplicate, resell, white-label, or commercially exploit any part of the platform without prior written authorization.</li>
        </ul>
        <h4>6. Suspension & Termination</h4>
        <ul>
          <li>We may suspend or terminate your access or account, with or without prior notice, if you breach these Terms or our User Policy, or where required for security or operational reasons.</li>
          <li>You may stop using the platform and request account deletion at any time by contacting support.</li>
        </ul>
        <h4>7. Disclaimer of Warranties & Indemnification</h4>
        <ul>
          <li>All services and AI outputs are provided "As Is" without warranties of any kind, whether express or implied, including fitness for professional, legal, financial, or medical decisions.</li>
          <li>You agree to indemnify and hold Clarix AI harmless from any claims, liabilities, or expenses arising out of your violation of these Terms or infringement of third-party rights.</li>
        </ul>
        <h4>8. Changes to Terms & Contact</h4>
        <ul>
          <li>We may update these Terms from time to time. Updated Terms take effect upon posting on this page, and continued use constitutes acceptance.</li>
          <li>For inquiries regarding these Terms, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • تاريخ السريان: ديسمبر 2026",
      title: "شروط الخدمة — Clarix AI",
      sub: "تشكّل شروط الخدمة هذه اتفاقية ملزمة بينك وبين Clarix AI وتنظّم وصولك إلى المنصة والأدوات والخدمات المرتبطة بها.",
      html: `
        <p>مرحباً بك في Clarix AI. تشكّل شروط الخدمة هذه اتفاقية ملزمة بينك وبين Clarix AI وتنظّم وصولك إلى المنصة والأدوات والخدمات المرتبطة بها. بدخولك إلى الموقع أو إنشاء حساب، فإنك توافق على الالتزام بهذه الشروط.</p>
        <h4>1. الأهلية وتسجيل الحساب</h4>
        <ul>
          <li>يجب أن تتمتع بالأهلية القانونية لإبرام هذه الشروط بموجب القانون المعمول به، أو استخدام المنصة بموافقة وإشراف ولي الأمر أو الوصي القانوني.</li>
          <li>عند تسجيل الحساب، توافق على تقديم بيانات دقيقة وتظل مسؤولاً وحدك عن حماية بيانات اعتمادك وجميع الأنشطة التي تتم تحت حسابك.</li>
        </ul>
        <h4>2. منح الترخيص وحدود الاستخدام</h4>
        <ul>
          <li>تمنحك Clarix AI ترخيصاً شخصياً ومحدوداً وغير حصري وغير قابل للتحويل للوصول إلى أدوات المنصة واستخدامها وفق فئة حسابك وهذه الشروط.</li>
          <li>نحتفظ بالحق في تحديد أو تعديل حصص الاستخدام ومعدلات الطلبات وتوافر الميزات في أي وقت لضمان عدالة الوصول واستقرار النظام.</li>
        </ul>
        <h4>3. الخدمات المجانية والمدفوعة</h4>
        <ul>
          <li>تُقدَّم بعض الأدوات ضمن حدود محددة، بينما تتوفر الميزات المتقدمة ضمن الباقات المدفوعة أو الاشتراكات.</li>
          <li>عند تطبيق الميزات المدفوعة، يتم توضيح الأسعار ودورات الفوترة وشروط الإلغاء بوضوح قبل الشراء ومعالجتها عبر مزوّدي الدفع المعتمدين.</li>
        </ul>
        <h4>4. خدمات الطرف الثالث والروابط الخارجية</h4>
        <ul>
          <li>قد تدمج Clarix AI واجهات برمجية خارجية أو تتضمن روابط لمواقع وموارد ذكاء اصطناعي خارجية.</li>
          <li>نحن لا نتحكم في توافر أو محتوى أو دقة أو ممارسات أي خدمات تابعة لطرف ثالث ولا نتحمّل مسؤوليتها.</li>
        </ul>
        <h4>5. حقوق الملكية الفكرية</h4>
        <ul>
          <li>تُعدّ جميع حقوق النشر والعلامات التجارية والشعارات وتصاميم الواجهة والشفرة المصدرية وتجميعات المنصة ملكاً حصرياً لـ Clarix AI.</li>
          <li>لا يجوز نسخ أو إعادة بيع أو إعادة تسمية أو استغلال أي جزء من المنصة تجارياً دون إذن كتابي مسبق.</li>
        </ul>
        <h4>6. التعليق والإنهاء</h4>
        <ul>
          <li>يجوز تعليق أو إنهاء وصولك أو حسابك، بإشعار مسبق أو بدونه، في حال مخالفة هذه الشروط أو سياسة المستخدم أو لأسباب أمنية أو تشغيلية.</li>
          <li>يمكنك التوقف عن استخدام المنصة وطلب حذف الحساب في أي وقت عبر التواصل مع الدعم.</li>
        </ul>
        <h4>7. إخلاء المسؤولية والتعويض</h4>
        <ul>
          <li>تُقدَّم جميع الخدمات ومخرجات الذكاء الاصطناعي «كما هي» دون أي ضمانات صريحة أو ضمنية، بما في ذلك ملاءمتها للقرارات المهنية أو القانونية أو المالية أو الطبية.</li>
          <li>توافق على تعويض Clarix AI وإبراء ذمتها من أي مطالبات أو التزامات أو نفقات تنشأ عن مخالفتك لهذه الشروط أو انتهاك حقوق الغير.</li>
        </ul>
        <h4>8. التعديلات على الشروط والتواصل</h4>
        <ul>
          <li>قد نحدّث هذه الشروط من وقت لآخر، وتسري الشروط المحدّثة فور نشرها على هذه الصفحة، ويُعدّ استمرار الاستخدام قبولاً بها.</li>
          <li>للاستفسارات المتعلقة بهذه الشروط، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  cookies: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Cookie Policy — Clarix AI",
      sub: "This Cookie Policy explains how Clarix AI uses cookies and similar browser storage technologies when you visit or use our platform.",
      html: `
        <p>This Cookie Policy explains how Clarix AI uses cookies and similar browser storage technologies (such as LocalStorage and SessionStorage) when you visit or use our platform.</p>
        <h4>1. What Are Cookies?</h4>
        <ul>
          <li>Cookies are small text files stored on your device (computer or mobile phone) by your web browser when you visit a website.</li>
          <li>They help websites remember your preferences, keep you signed in, and deliver a smoother, more reliable browsing experience.</li>
        </ul>
        <h4>2. Types of Cookies & Storage We Use</h4>
        <ul>
          <li><strong>Strictly Necessary Cookies:</strong> Required for core platform operations, including user authentication, session management, and security protections. Disabling them may prevent parts of the site from functioning properly.</li>
          <li><strong>Preference & Functional Storage:</strong> Used to remember your settings in Clarix AI, such as your preferred language (Arabic or English), interface options, and recent tool configurations.</li>
          <li><strong>Performance & Analytics Cookies (If Applicable):</strong> Help us understand aggregate usage patterns, page performance, and popular tools so we can improve reliability and user experience.</li>
          <li><strong>Third-Party Cookies:</strong> When using integrated third-party tools or external links, those providers may set their own cookies governed by their respective privacy policies.</li>
        </ul>
        <h4>3. Managing or Disabling Cookies</h4>
        <ul>
          <li>You can view, manage, block, or delete cookies at any time through your web browser settings (such as Google Chrome, Firefox, Safari, or Edge).</li>
          <li>Please note that disabling essential cookies or clearing local browser storage may log you out of your account or reset saved language and interface preferences.</li>
        </ul>
        <h4>4. Updates & Contact</h4>
        <ul>
          <li>We may update this Cookie Policy periodically to reflect technical or operational changes. Continued use of the platform after updates are posted constitutes acceptance of the revised policy.</li>
          <li>For questions regarding our use of cookies, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة ملفات تعريف الارتباط — Clarix AI",
      sub: "توضح هذه السياسة كيفية استخدام Clarix AI لملفات تعريف الارتباط وتقنيات التخزين المحلية في المتصفح.",
      html: `
        <p>توضح هذه السياسة كيفية استخدام Clarix AI لملفات تعريف الارتباط وتقنيات التخزين المشابهة في المتصفح (مثل LocalStorage وSessionStorage) عند زيارتك أو استخدامك لمنصتنا.</p>
        <h4>1. ما هي ملفات تعريف الارتباط؟</h4>
        <ul>
          <li>ملفات تعريف الارتباط هي ملفات نصية صغيرة تُحفظ على جهازك (الحاسوب أو الهاتف المحمول) بواسطة متصفح الويب عند زيارة موقع إلكتروني.</li>
          <li>تساعد المواقع على تذكّر تفضيلاتك وإبقاء جلسة دخولك وتقديم تجربة تصفح أكثر سلاسة وموثوقية.</li>
        </ul>
        <h4>2. أنواع ملفات تعريف الارتباط والتخزين التي نستخدمها</h4>
        <ul>
          <li><strong>ملفات ضرورية للغاية:</strong> مطلوبة لتشغيل وظائف المنصة الأساسية، بما في ذلك المصادقة وإدارة الجلسات وحماية الأمان، وقد يؤدي تعطيلها إلى عدم عمل بعض أجزاء الموقع بالشكل المطلوب.</li>
          <li><strong>تخزين التفضيلات والوظائف:</strong> يُستخدم لتذكّر إعداداتك في Clarix AI مثل اللغة المفضلة (العربية أو الإنجليزية) وخيارات الواجهة وإعدادات الأدوات الأخيرة.</li>
          <li><strong>ملفات الأداء والتحليلات:</strong> تساعدنا على فهم أنماط الاستخدام الإجمالية وأداء الصفحات والأدوات الأكثر استخداماً لتحسين الموثوقية وتجربة المستخدم.</li>
          <li><strong>ملفات أطراف ثالثة:</strong> عند استخدام أدوات مدمجة أو روابط خارجية، قد يضبط مزوّدوها ملفات تعريف ارتباط خاصة بهم تخضع لسياسات الخصوصية الخاصة بكل منهم.</li>
        </ul>
        <h4>3. إدارة أو تعطيل ملفات تعريف الارتباط</h4>
        <ul>
          <li>يمكنك عرض أو إدارة أو حظر أو حذف ملفات تعريف الارتباط في أي وقت عبر إعدادات المتصفح (مثل Google Chrome أو Firefox أو Safari أو Edge).</li>
          <li>يرجى ملاحظة أن تعطيل الملفات الأساسية أو مسح التخزين المحلي قد يؤدي إلى تسجيل خروجك من الحساب أو إعادة ضبط اللغة وتفضيلات الواجهة.</li>
        </ul>
        <h4>4. التحديثات والتواصل</h4>
        <ul>
          <li>قد نحدّث سياسة ملفات تعريف الارتباط بشكل دوري لتعكس التغييرات التقنية أو التشغيلية، ويُعدّ استمرارك في استخدام المنصة بعد نشر التحديثات قبولاً بالسياسة المعدّلة.</li>
          <li>للاستفسارات حول استخدام ملفات تعريف الارتباط، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  subprocessors: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Sub-processors List — Clarix AI",
      sub: "Clarix AI engages select third-party service providers to support hosting, authentication, AI processing, and security.",
      html: `
        <p>Clarix AI engages select third-party service providers ("Sub-processors") to support platform hosting, user authentication, AI tool processing, and system security. We share only the minimum data necessary for each provider to perform its designated function.</p>
        <h4>1. Authorized Sub-processors</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Purpose of Processing</th>
                <th>Data Processed (As Applicable)</th>
                <th>Processing Location</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>[e.g., Vercel / Netlify / Cloudflare]</td><td>Web hosting, CDN delivery, and DDoS/network security</td><td>IP address, technical request logs, browser metadata</td><td>Global / US &amp; EU</td></tr>
              <tr><td>[e.g., Supabase / Firebase / MongoDB]</td><td>Database infrastructure and user authentication</td><td>Name, email address, user ID, account preferences</td><td>US / EU</td></tr>
              <tr><td>[e.g., OpenAI / Google Gemini / Anthropic]</td><td>AI tool inference and prompt processing</td><td>User-submitted prompts and tool inputs</td><td>United States</td></tr>
              <tr><td>[e.g., Resend / SendGrid]</td><td>Transactional emails (verification, password resets)</td><td>User email address and notification metadata</td><td>US / Global</td></tr>
              <tr><td>[e.g., Google Analytics / Plausible]</td><td>Platform performance and traffic analytics (if enabled)</td><td>Aggregated, anonymized usage statistics</td><td>Global</td></tr>
            </tbody>
          </table>
        </div>
        <h4>2. Security &amp; Data Protection Standards</h4>
        <ul>
          <li>All Sub-processors are selected based on their ability to maintain appropriate technical and organizational safeguards for data security.</li>
          <li>Sub-processors are prohibited from selling user data or using it for independent marketing purposes.</li>
        </ul>
        <h4>3. Updates &amp; Contact</h4>
        <ul>
          <li>We may update this list from time to time as our platform evolves and new integrations are introduced. Any updates will be published directly on this page.</li>
          <li>For questions regarding our Sub-processors or data protection practices, contact us at: [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "قائمة المعالجات الفرعية — Clarix AI",
      sub: "تستعين Clarix AI بمزوّدي خدمات خارجيين مختارين لدعم الاستضافة والمصادقة ومعالجة الذكاء الاصطناعي والأمان.",
      html: `
        <p>تستعين Clarix AI بمزوّدي خدمات خارجيين مختارين («المعالجات الفرعية») لدعم استضافة المنصة ومصادقة المستخدمين ومعالجة أدوات الذكاء الاصطناعي وأمن النظام، ونشارك الحد الأدنى من البيانات اللازمة لأداء كل خدمة لوظيفتها المحددة.</p>
        <h4>1. المعالجات الفرعية المعتمدة</h4>
        <div class="schedule-table-wrap">
          <table class="schedule-table">
            <thead>
              <tr>
                <th>المزوّد</th>
                <th>غرض المعالجة</th>
                <th>البيانات المعالجة</th>
                <th>موقع المعالجة</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>[مثل Vercel / Netlify / Cloudflare]</td><td>استضافة الويب وتوزيع CDN وحماية الشبكة وDDoS</td><td>عنوان IP وسجلات الطلبات التقنية وبيانات المتصفح</td><td>عالمي / أمريكا وأوروبا</td></tr>
              <tr><td>[مثل Supabase / Firebase / MongoDB]</td><td>البنية لقاعدة البيانات ومصادقة المستخدمين</td><td>الاسم والبريد الإلكتروني ومعرف المستخدم وتفضيلات الحساب</td><td>أمريكا / أوروبا</td></tr>
              <tr><td>[مثل OpenAI / Google Gemini / Anthropic]</td><td>تشغيل أدوات الذكاء الاصطناعي ومعالجة المدخلات</td><td>المدخلات والنصوص المقدمة من المستخدم</td><td>الولايات المتحدة</td></tr>
              <tr><td>[مثل Resend / SendGrid]</td><td>الرسائل البريدية المعاملاتية (التحقق واستعادة الحساب)</td><td>البريد الإلكتروني وبيانات الإشعارات</td><td>أمريكا / عالمي</td></tr>
              <tr><td>[مثل Google Analytics / Plausible]</td><td>تحليلات الأداء وحركة الزيارات (عند التفعيل)</td><td>إحصاءات استخدام مجمّعة ومجهولة الهوية</td><td>عالمي</td></tr>
            </tbody>
          </table>
        </div>
        <h4>2. معايير الأمان وحماية البيانات</h4>
        <ul>
          <li>يتم اختيار جميع المعالجات الفرعية بناءً على قدرتها على الحفاظ على ضمانات تقنية وتنظيمية مناسبة لأمن البيانات.</li>
          <li>يُحظر على المعالجات الفرعية بيع بيانات المستخدم أو استخدامها لأغراض تسويقية مستقلة.</li>
        </ul>
        <h4>3. التحديثات والتواصل</h4>
        <ul>
          <li>قد نحدّث هذه القائمة من وقت لآخر مع تطور المنصة وإضافة تكاملات جديدة، وتُنشر أي تحديثات مباشرة على هذه الصفحة.</li>
          <li>للاستفسارات حول المعالجات الفرعية أو ممارسات حماية البيانات، تواصل معنا عبر: [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  use_cases: {
    en: {
      badge: "Clarix AI • Use Cases",
      title: "Use Cases — Clarix AI",
      sub: "Discover how Clarix AI streamlines your daily workflow and boosts productivity—whether you are a student, content creator, developer, or business professional.",
      html: `
        <p>Discover how Clarix AI streamlines your daily workflow and boosts productivity—whether you are a student, content creator, developer, or business professional:</p>
        <h4>1. Content Creation &amp; Digital Marketing</h4>
        <ul>
          <li><strong>The Challenge:</strong> Spending hours brainstorming topics, drafting copy, and tailoring posts for different audiences.</li>
          <li><strong>How Clarix AI Helps:</strong> Generate fresh content angles, craft high-converting marketing copy in both Arabic and English, and refine your tone in seconds.</li>
        </ul>
        <h4>2. Studying, Research &amp; Summarization</h4>
        <ul>
          <li><strong>The Challenge:</strong> Navigating lengthy articles, dense study notes, or unfamiliar technical concepts.</li>
          <li><strong>How Clarix AI Helps:</strong> Condense long texts into clear, actionable takeaways, simplify complex topics, and organize structured notes for faster learning.</li>
        </ul>
        <h4>3. Coding &amp; Technical Development</h4>
        <ul>
          <li><strong>The Challenge:</strong> Repetitive boilerplate code, tricky bugs, and time-consuming documentation.</li>
          <li><strong>How Clarix AI Helps:</strong> Generate clean code snippets, break down complex logic, troubleshoot errors faster, and draft clear technical documentation.</li>
        </ul>
        <h4>4. Daily Productivity &amp; Business Workflows</h4>
        <ul>
          <li><strong>The Challenge:</strong> Juggling emails, reports, and planning across scattered tools.</li>
          <li><strong>How Clarix AI Helps:</strong> Draft professional emails, structure project plans, and access curated AI utility tools from one clean, centralized workspace.</li>
        </ul>
        <h4>5. Bilingual Translation &amp; Localization</h4>
        <ul>
          <li><strong>The Challenge:</strong> Literal translations that miss cultural nuance or professional tone.</li>
          <li><strong>How Clarix AI Helps:</strong> Translate and adapt content naturally between Arabic and English while preserving context across formal, technical, and creative formats.</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • حالات الاستخدام",
      title: "حالات الاستخدام — Clarix AI",
      sub: "اكتشف كيف تبسّط Clarix AI سير عملك اليومي وتعزز إنتاجيتك سواء كنت طالباً أو صانع محتوى أو مطوراً أو صاحب عمل.",
      html: `
        <p>اكتشف كيف تبسّط Clarix AI سير عملك اليومي وتعزز إنتاجيتك سواء كنت طالباً أو صانع محتوى أو مطوراً أو صاحب عمل:</p>
        <h4>1. صناعة المحتوى والتسويق الرقمي</h4>
        <ul>
          <li><strong>التحدي:</strong> قضاء ساعات في توليد الأفكار وصياغة النصوص وتكييف المنشورات للجماهير المختلفة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> توليد زوايا محتوى جديدة وصياغة نصوص تسويقية عالية التحويل بالعربية والإنجليزية وضبط النبرة خلال ثوانٍ.</li>
        </ul>
        <h4>2. الدراسة والبحث والتلخيص</h4>
        <ul>
          <li><strong>التحدي:</strong> التعامل مع المقالات الطويلة أو الملاحظات الدراسية الكثيفة أو المفاهيم التقنية غير المألوفة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> تكثيف النصوص الطويلة إلى خلاصات واضحة وعملية وتبسيط المواضيع المعقدة وتنظيم الملاحظات لتعلّم أسرع.</li>
        </ul>
        <h4>3. البرمجة والتطوير التقني</h4>
        <ul>
          <li><strong>التحدي:</strong> تكرار الأكواد التأسيسية والأخطاء البرمجية المعقدة وتوثيق المشاريع المستغرق للوقت.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> توليد مقاطع برمجية نظيفة وتفكيك المنطق المعقد وتسريع تشخيص الأخطاء وصياغة وثائق تقنية واضحة.</li>
        </ul>
        <h4>4. الإنتاجية اليومية وسير عمل الأعمال</h4>
        <ul>
          <li><strong>التحدي:</strong> تشتت الرسائل والتقارير والتخطيط عبر أدوات متعددة ومتفرقة.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> صياغة رسائل احترافية وهيكلة خطط المشاريع والوصول إلى الأدوات الذكية من مساحة عمل مركزية منظمة.</li>
        </ul>
        <h4>5. الترجمة والتعريب ثنائي اللغة</h4>
        <ul>
          <li><strong>التحدي:</strong> الترجمة الحرفية التي تفقد الدلالات الثقافية أو النبرة المهنية.</li>
          <li><strong>كيف تساعد Clarix AI:</strong> ترجمة وتكييف المحتوى بسلاسة بين العربية والإنجليزية مع الحفاظ على السياق في الصيغ الرسمية والتقنية والإبداعية.</li>
        </ul>
      `
    }
  },
  security: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Security & Data Protection — Clarix AI",
      sub: "At Clarix AI, protecting your account and safeguarding your data are core priorities built with modern security practices.",
      html: `
        <p>At Clarix AI, protecting your account and safeguarding your data are core priorities. Our platform is built with modern security practices to ensure confidentiality, integrity, and reliable access across all tools and workflows.</p>
        <h4>1. Encryption in Transit &amp; Credential Protection</h4>
        <ul>
          <li><strong>Encrypted Connections (HTTPS / TLS):</strong> All communications between your browser and Clarix AI are encrypted using industry-standard SSL/TLS protocols to prevent interception.</li>
          <li><strong>Password Security:</strong> User passwords are protected using strong cryptographic hashing and are never stored or accessible in plain text.</li>
        </ul>
        <h4>2. Account Security &amp; Access Controls</h4>
        <ul>
          <li><strong>Secure Authentication:</strong> Session tokens and authentication workflows are designed to prevent unauthorized account access.</li>
          <li><strong>Least-Privilege Principle:</strong> Administrative and system access is strictly restricted to essential operational functions.</li>
          <li><strong>Abuse &amp; Rate Limiting:</strong> Automated protections help block brute-force login attempts, excessive requests, and malicious traffic.</li>
        </ul>
        <h4>3. Infrastructure &amp; AI Processing Safeguards</h4>
        <ul>
          <li><strong>Network &amp; DDoS Protection:</strong> Our hosting and edge layers include firewall rules and traffic filtering to maintain service availability.</li>
          <li><strong>Responsible Data Handling:</strong> Tool inputs are transmitted over secure channels, and we never sell your personal data or prompts to third parties.</li>
        </ul>
        <h4>4. Best Practices for Users</h4>
        <ul>
          <li>Use a strong, unique password for your Clarix AI account and keep your credentials confidential.</li>
          <li>Log out after using shared devices and keep your browser updated to the latest security release.</li>
        </ul>
        <h4>5. Vulnerability Reporting &amp; Contact</h4>
        <ul>
          <li>If you identify a potential security issue or vulnerability on Clarix AI, please report it to us promptly so we can investigate and resolve it responsibly.</li>
          <li>Contact our security and support team at: [security@clarix-ai.com] or [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "الأمان وحماية البيانات — Clarix AI",
      sub: "في Clarix AI، تُعدّ حماية حسابك وصون بياناتك أولوية أساسية مبنية على ممارسات أمنية حديثة.",
      html: `
        <p>في Clarix AI، تُعدّ حماية حسابك وصون بياناتك أولوية أساسية. تم بناء منصتنا وفق ممارسات أمنية حديثة لضمان السرية والسلامة والوصول الموثوق عبر جميع الأدوات ومسارات العمل.</p>
        <h4>1. التشفير أثناء النقل وحماية بيانات الدخول</h4>
        <ul>
          <li><strong>الاتصالات المشفرة (HTTPS / TLS):</strong> تُشفَّر جميع الاتصالات بين متصفحك وClarix AI باستخدام بروتوكولات SSL/TLS المعتمدة لمنع الاعتراض.</li>
          <li><strong>أمان كلمات المرور:</strong> تُحمى كلمات مرور المستخدمين باستخدام تجزئة تشفيرية قوية ولا تُخزَّن أو تُتاح كنص واضح مطلقاً.</li>
        </ul>
        <h4>2. أمان الحساب وضوابط الوصول</h4>
        <ul>
          <li><strong>المصادقة الآمنة:</strong> صُممت رموز الجلسات ومسارات المصادقة لمنع الوصول غير المصرح به إلى الحسابات.</li>
          <li><strong>مبدأ أقل صلاحية:</strong> يُقتصر الوصول الإداري والنظامي بدقة على الوظائف التشغيلية الضرورية.</li>
          <li><strong>منع الإساءة وتحديد المعدل:</strong> تساعد الحماية الآلية على حظر محاولات الدخول المتكررة والطلبات المفرطة والمرور الضار.</li>
        </ul>
        <h4>3. ضمانات البنية التحتية ومعالجة الذكاء الاصطناعي</h4>
        <ul>
          <li><strong>حماية الشبكة وDDoS:</strong> تتضمن طبقات الاستضافة والحافة قواعد جدار حماية وتصفية للمرور للحفاظ على استمرارية الخدمة.</li>
          <li><strong>التعامل المسؤول مع البيانات:</strong> تُنقل مدخلات الأدوات عبر قنوات آمنة، ولا نبيع بياناتك الشخصية أو مدخلاتك لأي طرف ثالث.</li>
        </ul>
        <h4>4. أفضل الممارسات للمستخدمين</h4>
        <ul>
          <li>استخدم كلمة مرور قوية وفريدة لحسابك في Clarix AI وحافظ على سرية بيانات دخولك.</li>
          <li>سجّل الخروج بعد استخدام الأجهزة المشتركة واحرص على تحديث متصفحك إلى أحدث إصدار أمني.</li>
        </ul>
        <h4>5. الإبلاغ عن الثغرات والتواصل</h4>
        <ul>
          <li>إذا اكتشفت مشكلة أمنية أو ثغرة محتملة في Clarix AI، يُرجى الإبلاغ عنها فوراً لنتمكن من فحصها ومعالجتها بمسؤولية.</li>
          <li>تواصل مع فريق الأمان والدعم عبر: [security@clarix-ai.com] أو [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  },
  refund_policy: {
    en: {
      badge: "Clarix AI • Last Updated: December 2026",
      title: "Subscription & Cancellation Policy — Clarix AI",
      sub: "This policy outlines the terms governing free and paid plans, billing, subscription renewals, cancellations, and refunds on Clarix AI.",
      html: `
        <p>This policy outlines the terms governing free and paid plans, billing, subscription renewals, cancellations, and refunds on Clarix AI.</p>
        <h4>1. Subscription Plans</h4>
        <ul>
          <li><strong>Free Plan:</strong> Provides access to selected AI tools within defined daily or monthly usage limits at no cost.</li>
          <li><strong>Paid Plans (When Applicable):</strong> Unlock expanded usage quotas, priority access, and advanced features as detailed on our Pricing page at the time of purchase.</li>
        </ul>
        <h4>2. Billing &amp; Automatic Renewal</h4>
        <ul>
          <li>Subscription fees are billed in advance on a recurring basis (monthly or annually) according to the plan selected during checkout.</li>
          <li>Paid subscriptions automatically renew at the end of each billing cycle unless canceled prior to the renewal date.</li>
          <li>If we update subscription pricing in the future, you will be notified in advance before the new rate applies to your next renewal cycle.</li>
        </ul>
        <h4>3. How to Cancel Your Subscription</h4>
        <ul>
          <li>You may cancel your subscription at any time through your Account Settings or by contacting support at least 24 hours before your next scheduled billing date.</li>
          <li>Upon cancellation, you will not be charged again, and you will retain access to your paid features until the end of your current paid billing period, after which your account will revert to the Free Plan.</li>
        </ul>
        <h4>4. Refund Policy</h4>
        <ul>
          <li>Due to the immediate digital nature of AI services and compute resource consumption, subscription fees are generally non-refundable once a billing cycle has started and paid features have been accessed, except where required by applicable law.</li>
          <li><strong>Refund Exceptions:</strong> You may request a full refund within 7 days of purchase if you experienced a verified duplicate charge or a critical technical failure on our end that prevented you from using the paid service.</li>
        </ul>
        <h4>5. Termination for Policy Violations</h4>
        <ul>
          <li>We reserve the right to suspend or terminate any subscription without refund if the account is found to violate our Terms of Service, abuse platform limits, or engage in fraudulent activity.</li>
        </ul>
        <h4>6. Billing Support &amp; Contact</h4>
        <ul>
          <li>For questions regarding subscriptions, invoices, or cancellations, contact us at: [billing@clarix-ai.com] or [support@clarix-ai.com] (replace with your official email).</li>
        </ul>
      `
    },
    ar: {
      badge: "Clarix AI • آخر تحديث: ديسمبر 2026",
      title: "سياسة الاشتراك والإلغاء — Clarix AI",
      sub: "توضح هذه السياسة الشروط المنظّمة للباقات والفوترة وتجديد الاشتراكات والإلغاء والاسترداد في Clarix AI.",
      html: `
        <p>توضح هذه السياسة الشروط المنظّمة للباقات المجانية والمدفوعة، والفوترة، وتجديد الاشتراكات، والإلغاء، والاسترداد في Clarix AI.</p>
        <h4>1. باقات الاشتراك</h4>
        <ul>
          <li><strong>الباقة المجانية:</strong> تتيح الوصول إلى أدوات مختارة ضمن حدود استخدام يومية أو شهرية محددة دون تكلفة.</li>
          <li><strong>الباقات المدفوعة (عند التفعيل):</strong> تفتح حصص استخدام موسّعة، وأولوية في الوصول، وميزات متقدمة كما هو موضح في صفحة الأسعار وقت الشراء.</li>
        </ul>
        <h4>2. الفوترة والتجديد التلقائي</h4>
        <ul>
          <li>تُحصّل رسوم الاشتراك مسبقاً بشكل دوري (شهري أو سنوي) وفق الباقة المختارة أثناء الدفع.</li>
          <li>تتجدد الاشتراكات المدفوعة تلقائياً في نهاية كل دورة فوترة ما لم يتم إلغاؤها قبل تاريخ التجديد.</li>
          <li>في حال تحديث أسعار الاشتراك مستقبلاً، سيتم إشعارك مسبقاً قبل تطبيق السعر الجديد على دورة التجديد التالية.</li>
        </ul>
        <h4>3. كيفية إلغاء اشتراكك</h4>
        <ul>
          <li>يمكنك إلغاء اشتراكك في أي وقت من خلال إعدادات الحساب أو عبر التواصل مع الدعم قبل 24 ساعة على الأقل من موعد الفوترة القادم.</li>
          <li>عند الإلغاء، لن يتم خصم أي مبالغ إضافية، وستحتفظ بالوصول إلى الميزات المدفوعة حتى نهاية فترة الفوترة الحالية المدفوعة، وبعدها يعود الحساب إلى الوضع الأساسي.</li>
        </ul>
        <h4>4. سياسة الاسترداد</h4>
        <ul>
          <li>نظراً للطبيعة الرقمية الفورية لخدمات الذكاء الاصطناعي واستهلاك الموارد الحاسوبية، تكون رسوم الاشتراك غير قابلة للاسترداد عموماً بمجرد بدء دورة الفوترة واستخدام الميزات المدفوعة، باستثناء ما يفرضه القانون المعمول به.</li>
          <li><strong>استثناءات الاسترداد:</strong> يمكنك طلب استرداد كامل المبلغ خلال 7 أيام من الشراء في حال وجود خصم مكرر مُثبت أو عطل تقني جوهري من طرفنا منعك من استخدام الخدمة المدفوعة.</li>
        </ul>
        <h4>5. إنهاء الاشتراك لمخالفة السياسات</h4>
        <ul>
          <li>نحتفظ بالحق في تعليق أو إنهاء أي اشتراك دون استرداد إذا ثبت انتهاك الحساب لشروط الخدمة أو إساءة استخدام حدود المنصة أو القيام بنشاط احتيالي.</li>
        </ul>
        <h4>6. دعم الفوترة والتواصل</h4>
        <ul>
          <li>للاستفسارات المتعلقة بالاشتراكات أو الفواتير أو الإلغاء، تواصل معنا عبر: [billing@clarix-ai.com] أو [support@clarix-ai.com] (استبدله ببريدك الرسمي).</li>
        </ul>
      `
    }
  }
};

function renderPolicyDocModal() {
  const docGroup = ALL_POLICY_DOCS[activePolicyKey] || ALL_POLICY_DOCS.user_policy;
  const entry = docGroup[activePolicyLang] || docGroup.en;
  const badgeEl = document.getElementById('policyModalBadge');
  const titleEl = document.getElementById('policyModalTitle');
  const subEl = document.getElementById('policyModalSub');
  const bodyEl = document.getElementById('userPolicyContent');
  const toggleBtn = document.getElementById('policyLangToggleBtn');

  if (badgeEl) badgeEl.textContent = entry.badge;
  if (titleEl) titleEl.textContent = entry.title;
  if (subEl) subEl.textContent = entry.sub;
  if (bodyEl) {
    bodyEl.innerHTML = entry.html;
    bodyEl.dir = activePolicyLang === 'ar' ? 'rtl' : 'ltr';
  }
  if (toggleBtn) {
    toggleBtn.textContent = activePolicyLang === 'en' ? 'العربية' : 'English';
  }
}

function openPolicyDocModal(docKey) {
  activePolicyKey = ALL_POLICY_DOCS[docKey] ? docKey : 'user_policy';
  activePolicyLang = currentLang === 'ar' ? 'ar' : 'en';
  renderPolicyDocModal();
  const upm = document.getElementById('userPolicyModal'); if (upm) { upm.style.removeProperty('display'); upm.classList.add('open'); upm.setAttribute('aria-hidden', 'false'); }
}

function openContactChannelsModal() {
  const cm = document.getElementById('contactModal'); if (cm) { cm.style.removeProperty('display'); cm.classList.add('open'); cm.setAttribute('aria-hidden', 'false'); }
}

function togglePolicyModalLang() {
  activePolicyLang = (activePolicyLang === 'en') ? 'ar' : 'en';
  renderPolicyDocModal();
}

function openUserPolicyModal() {
  openPolicyDocModal('user_policy');
}

function openInfoDoc(docKey) {
  const entry = INFO_DOCS[docKey];
  if (!entry) return;
  const doc = entry[currentLang] || entry.ar;
  document.getElementById('infoDocBadge').textContent = doc.badge;
  document.getElementById('infoDocTitle').textContent = doc.title;
  document.getElementById('infoDocSub').textContent = doc.sub;
  document.getElementById('infoDocBody').innerHTML = doc.html;
  document.getElementById('infoDocModal').classList.add('open');
}

document.getElementById('closeInfoDocModal')?.addEventListener('click', () => document.getElementById('infoDocModal').classList.remove('open'));

(function initSubtleTechMotion() {
  const canvas = document.getElementById('clarixTechCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0;
  function resize() { width = canvas.width = window.innerWidth; height = canvas.height = window.innerHeight; }
  resize();
  window.addEventListener('resize', resize);
  const techChips = Array.from({ length: 14 }, (_, i) => ({
    x: Math.random() * 1400, y: Math.random() * 900,
    vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
    size: 8 + (i % 4) * 4, phase: i * 0.7,
    hue: i % 2 === 0 ? '2, 132, 199' : '15, 118, 110'
  }));
  function draw() {
    ctx.clearRect(0, 0, width, height);
    techChips.forEach(c => {
      c.x += c.vx; c.y += c.vy; c.phase += 0.015;
      if (c.x < -30) c.x = width + 30;
      if (c.x > width + 30) c.x = -30;
      if (c.y < -30) c.y = height + 30;
      if (c.y > height + 30) c.y = -30;
      const alpha = 0.14 + Math.sin(c.phase) * 0.05;
      ctx.strokeStyle = `rgba(${c.hue}, ${alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size, 4); ctx.stroke();
      ctx.fillStyle = `rgba(${c.hue}, ${alpha * 1.4})`;
      ctx.beginPath(); ctx.arc(c.x, c.y, 2, 0, Math.PI * 2); ctx.fill();
    });
    requestAnimationFrame(draw);
  }
  draw();
})();
function syncProPaymentLinks() {
  try {
    const saved = JSON.parse(localStorage.getItem(CLARIX_LINKS_KEY) || '{}');
    const mInp = document.getElementById('proMonthlyLinkInput');
    const yInp = document.getElementById('proYearlyLinkInput');
    if (mInp && saved.monthly) mInp.value = saved.monthly;
    if (yInp && saved.yearly) yInp.value = saved.yearly;
  } catch {}
}

function openProSubModal() {
  syncProPaymentLinks();
  const statusEl = document.getElementById('proCheckoutStatus');
  if (statusEl) statusEl.classList.add('hidden-btn');
  const m = document.getElementById('proSubModal');
  if (m) { m.classList.add('open'); m.setAttribute('aria-hidden', 'false'); }
}

document.getElementById('navProBtn')?.addEventListener('click', openProSubModal);
document.getElementById('closeProModal')?.addEventListener('click', () => document.getElementById('proSubModal')?.classList.remove('open'));

document.querySelectorAll('.select-plan-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.getAttribute('data-plan-key') || 'pro';
    applySelectedPaidTier(k);
  });
});

document.querySelectorAll('.pay-option-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.pay-option-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = true;
  });
});

function chooseModalTier(tierKey) {
  applySelectedPaidTier(tierKey);
  const statusEl = document.getElementById('proCheckoutStatus');
  if (statusEl) {
    const isAr = currentLang === 'ar';
    const priceVal = TIER_PRICES[tierKey]?.[billingCycle] || '$2';
    const cycleLabel = billingCycle === 'yearly' ? (isAr ? 'سنوي' : 'Yearly') : (isAr ? 'شهري' : 'Monthly');
    const nameLabel = getTierDisplayLabel(tierKey, isAr);
    statusEl.textContent = isAr
      ? `✅ تم اختيار ${nameLabel} (${priceVal} / ${cycleLabel}) وتفعيل مزاياها. اضغط «تأكيد طلب الاشتراك وحفظ الاختيار» لإتمام الدفع أو التفعيل.`
      : `✅ Selected ${nameLabel} (${priceVal} / ${cycleLabel}). Click confirm below to proceed.`;
    statusEl.classList.remove('hidden-btn');
  }
}

document.querySelectorAll('#proSubModal .select-plan-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tKey = btn.getAttribute('data-plan-key') || 'pro';
    chooseModalTier(tKey);
  });
});

document.getElementById('confirmProRequestBtn')?.addEventListener('click', () => {
  const payVal = document.querySelector('input[name="clarixPayMethod"]:checked')?.value || 'card';
  const monthlyUrl = (document.getElementById('proMonthlyLinkInput')?.value || '').trim();
  const yearlyUrl = (document.getElementById('proYearlyLinkInput')?.value || '').trim();
  localStorage.setItem(CLARIX_LINKS_KEY, JSON.stringify({ monthly: monthlyUrl, yearly: yearlyUrl }));

  const chosenUrl = selectedPlanKey === 'yearly' ? yearlyUrl : monthlyUrl;
  if (chosenUrl && /^https?:\/\//i.test(chosenUrl)) {
    const sep = chosenUrl.includes('?') ? '&' : '?';
    const returnUrl = encodeURIComponent(window.location.origin + window.location.pathname + '?payment=success');
    window.open(`${chosenUrl}${sep}success_url=${returnUrl}`, '_blank', 'noopener');
  }

  const statusEl = document.getElementById('proCheckoutStatus');
  if (statusEl) {
    const planLabel = currentLang === 'ar'
      ? (selectedPlanKey === 'yearly' ? 'الباقة السنوية ($20/سنة)' : 'الباقة الشهرية ($2/شهر)')
      : (selectedPlanKey === 'yearly' ? 'Annual Plan ($20/yr)' : 'Monthly Plan ($2/mo)');
    const payLabel = currentLang === 'ar'
      ? (payVal === 'direct' ? 'تأكيد مباشر عبر القنوات الرسمية' : 'بوابة دفع إلكترونية معتمدة')
      : (payVal === 'direct' ? 'Direct Official Verification' : 'Verified Online Gateway');

    statusEl.textContent = currentLang === 'ar'
      ? `✅ تم حفظ اختيارك (${planLabel}) عبر (${payLabel}). تابع التفعيل عبر القنوات الرسمية الموثقة لـ Clarix AI.`
      : `✅ Saved selection (${planLabel}) via (${payLabel}). Complete activation through verified Clarix AI channels.`;
    statusEl.classList.remove('hidden-btn');
  }
});

(function checkProReturnUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('payment') === 'success' || isProUser()) {
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
  }
})();

// Initialize
refreshAccountUI();
applyLanguage();
setBillingCycle('monthly');


function enterMainApp() {
  const gate = document.getElementById('entryGateModal');
  if (gate) {
    gate.classList.remove('open');
    gate.setAttribute('aria-hidden', 'true');
  }
}

function openEntryGateModal(showPlansDirectly = false) {
  const gate = document.getElementById('entryGateModal');
  const authPane = document.getElementById('gateAuthPane');
  const plansPane = document.getElementById('gatePlansPane');
  if (!gate) return;
  if (showPlansDirectly) {
    authPane?.classList.add('hidden-btn');
    plansPane?.classList.remove('hidden-btn');
  } else {
    authPane?.classList.remove('hidden-btn');
    plansPane?.classList.add('hidden-btn');
  }
  gate.classList.add('open');
  gate.setAttribute('aria-hidden', 'false');
}



function getEffectiveTier() {
  if (isFounderAccount()) return 'super';
  const storedTier = localStorage.getItem('clarix_tier_v10');
  if (storedTier && ['pro', 'ultra', 'super'].includes(storedTier) && isProUser()) {
    return storedTier;
  }
  return isProUser() ? 'pro' : 'pro';
}


function getTierDisplayLabel(tierKey, isAr = true) {
  if (tierKey === 'super') return isAr ? '👑 سوبر ألترا (Super Ultra)' : '👑 Super Ultra';
  if (tierKey === 'ultra') return isAr ? '🚀 الألترا (Ultra)' : '🚀 Ultra';
  return isAr ? '⭐ البرو (Pro)' : '⭐ Pro';
}

function openExternalPolicyView(docKey) {
  const entry = INFO_DOCS[docKey] || INFO_DOCS.privacy;
  const doc = entry[currentLang] || entry.ar;
  const dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  const popupHtml = `<!DOCTYPE html><html lang="${currentLang}" dir="${dir}"><head><meta charset="UTF-8"><title>${escapeHtml(doc.title)} — Clarix AI</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#eef2f6;color:#0f172a;margin:0;padding:32px;line-height:1.8}.box{max-width:760px;margin:0 auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:20px;padding:28px;box-shadow:0 16px 40px -12px rgba(15,23,42,.14)}h1{margin:0 0 6px;font-size:1.5rem}.meta{color:#0284c7;font-weight:700;font-size:.9rem;margin-bottom:18px}.sub{color:#475569;margin-bottom:20px}</style></head><body><div class="box"><div class="meta">${escapeHtml(doc.badge)} • Clarix AI</div><h1>${escapeHtml(doc.title)}</h1><p class="sub">${escapeHtml(doc.sub)}</p><div>${doc.html}</div></div></body></html>`;
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (win && win.document) {
    win.document.open();
    win.document.write(popupHtml);
    win.document.close();
  } else {
    openInfoDoc(docKey);
  }
}

function setBillingCycle(cycle) {
  billingCycle = cycle === 'yearly' ? 'yearly' : 'monthly';
  const isAr = currentLang === 'ar';
  const suffix = billingCycle === 'yearly' ? (isAr ? '/سنة' : '/yr') : (isAr ? '/شهر' : '/mo');

  document.querySelectorAll('[id$="CycleMonthly"]').forEach(el => {
    el.classList.toggle('active', billingCycle === 'monthly');
  });
  document.querySelectorAll('[id$="CycleYearly"]').forEach(el => {
    el.classList.toggle('active', billingCycle === 'yearly');
  });

  document.querySelectorAll('[id$="PricePro"]').forEach(el => {
    el.innerHTML = `${TIER_PRICES.pro[billingCycle]}<span>${suffix}</span>`;
  });
  document.querySelectorAll('[id$="PriceUltra"]').forEach(el => {
    el.innerHTML = `${TIER_PRICES.ultra[billingCycle]}<span>${suffix}</span>`;
  });
  document.querySelectorAll('[id$="PriceSuper"]').forEach(el => {
    el.innerHTML = `${TIER_PRICES.super[billingCycle]}<span>${suffix}</span>`;
  });
}

function applySelectedPaidTier(tierKey) {
  const validTier = ['pro', 'ultra', 'super'].includes(tierKey) ? tierKey : 'pro';
  activeTier = validTier;
  selectedPlanKey = validTier;
  localStorage.setItem(CLARIX_PRO_KEY, 'true');
  localStorage.setItem('clarix_tier_v10', validTier);
  updatePlanButtonTexts();
  refreshAccountUI();
}

function selectGatePlanAndEnter(tier) {
  const email = (getUserProfile()?.email || '').trim().toLowerCase();
  if (FOUNDER_PRO_EMAILS.includes(email)) {
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
    enterMainApp();
    refreshAccountUI();
    return;
  }

  applySelectedPaidTier(['pro', 'ultra', 'super'].includes(tier) ? tier : 'pro');
  enterMainApp();
}

function copyShareableResultLink(btnEl) {
  const toolPart = activeToolId ? `tool=${activeToolId}` : 'home=1';
  const shareUrl = `${window.location.origin}${window.location.pathname}?${toolPart}`;
  navigator.clipboard?.writeText(shareUrl).catch(() => {});

  const outHtml = document.getElementById('outputContent')?.innerHTML || '';
  const previewBody = document.getElementById('sharedPreviewBody');
  const previewModal = document.getElementById('sharedPreviewModal');
  if (previewBody && previewModal) {
    previewBody.innerHTML = outHtml || `<div class="empty-state">${UI_TEXT[currentLang].emptyOutput}</div>`;
    previewModal.classList.add('open');
  }

  if (btnEl) {
    const old = btnEl.textContent;
    btnEl.textContent = currentLang === 'ar' ? '✅ تم النسخ والمعاينة' : '✅ Copied & Previewed';
    setTimeout(() => { btnEl.textContent = old; }, 1600);
  }
}

document.getElementById('closeSharedPreviewModal')?.addEventListener('click', () => {
  document.getElementById('sharedPreviewModal')?.classList.remove('open');
});

document.getElementById('gateSkipBtn')?.addEventListener('click', enterMainApp);

document.getElementById('gateTabSignup')?.addEventListener('click', () => {
  gateMode = 'signup';
  document.getElementById('gateTabSignup')?.classList.add('active');
  document.getElementById('gateTabLogin')?.classList.remove('active');
  document.getElementById('gateSignupFields')?.classList.remove('hidden-btn');
});

document.getElementById('gateTabLogin')?.addEventListener('click', () => {
  gateMode = 'login';
  document.getElementById('gateTabLogin')?.classList.add('active');
  document.getElementById('gateTabSignup')?.classList.remove('active');
  document.getElementById('gateSignupFields')?.classList.add('hidden-btn');
});

document.getElementById('gateAuthForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const emailVal = (document.getElementById('gateEmail')?.value || '').trim();
  if (!emailVal) return;

  const existing = getUserProfile() || {};
  const nameVal = (document.getElementById('gateName')?.value || '').trim() || existing.name || emailVal.split('@')[0];
  const brandVal = (document.getElementById('gateBrand')?.value || '').trim() || existing.brand || '';
  const curVal = document.getElementById('gateCurrency')?.value || defaultCurrency;

  if (FOUNDER_PRO_EMAILS.includes(emailVal.toLowerCase())) {
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
  }

  const accData = {
    ...existing,
    name: nameVal,
    brand: brandVal,
    email: emailVal,
    currency: curVal
  };
  localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(accData));
  defaultCurrency = curVal;
  refreshAccountUI();

  if (FOUNDER_PRO_EMAILS.includes(emailVal.toLowerCase())) {
    enterMainApp();
  } else {
    openEntryGateModal(true);
  }
});

// Show Entry Gate on first load if no profile exists yet
if (!getUserProfile()) {
  openEntryGateModal(false);
}


function closeModalById(modalId) {
  const m = document.getElementById(modalId);
  if (!m) return;
  m.classList.remove('open');
  m.setAttribute('aria-hidden', 'true');
  if (modalId === 'workspaceModal') {
    try { stopVoiceIfActive(); } catch {}
    if (typeof quotaTimerInterval !== 'undefined' && quotaTimerInterval) {
      clearInterval(quotaTimerInterval);
      quotaTimerInterval = null;
    }
    activeToolId = null;
  }
  if (modalId === 'aiCallModal') {
    try { if (callRecognition && isCallActive) callRecognition.stop(); } catch {}
    isCallActive = false;
    document.getElementById('callWave')?.classList.remove('active');
  }
}

document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('.btn-close');
  if (closeBtn) {
    const backdrop = closeBtn.closest('.modal-backdrop');
    if (backdrop && backdrop.id) {
      e.preventDefault();
      e.stopPropagation();
      closeModalById(backdrop.id);
      return;
    }
  }
  // Clicking outside modal card on backdrop also closes it
  if (e.target && e.target.classList && e.target.classList.contains('modal-backdrop') && e.target.id !== 'entryGateModal') {
    closeModalById(e.target.id);
  }
});




// === Clarix AI v26 Clean Extensions (Persona Filter, Team Seats, Backup, Analytics, Deep Links) ===
const CLARIX_TEAM_KEY = 'clarix_team_seats_v26';

Object.assign(UI_TEXT.ar, {
  personaTitle: "🎯 اختر دورك لمسار جاهز:",
  pStore: "🏪 صاحب متجر / شركة",
  pFreelancer: "💼 مستقل / فريلانس",
  pStudent: "🎓 طالب / موظف",
  pReset: "عرض الكل",
  teamSeatsTitle: "👥 مقاعد الفريق والشركة (Team Seats — حتى 5 أعضاء)",
  teamSeatsSub: "أنشئ رابط دعوة لأعضاء فريقك للعمل بنفس ترويسة الشركة ودفتر العملاء.",
  addSeatBtn: "＋ إنشاء دعوة عضو"
});
Object.assign(UI_TEXT.en, {
  personaTitle: "🎯 Pick Your Role:",
  pStore: "🏪 Store / Company Owner",
  pFreelancer: "💼 Freelancer / Agency",
  pStudent: "🎓 Student / Employee",
  pReset: "Show All",
  teamSeatsTitle: "👥 Company Team Seats (Up to 5 Members)",
  teamSeatsSub: "Generate invite links for teammates to share your brand header & client book.",
  addSeatBtn: "＋ Add Team Seat"
});

const PERSONA_TOOL_MAP = {
  store: [1, 4, 9, 2, 6, 18],
  freelancer: [17, 4, 2, 6, 9, 18],
  student: [14, 15, 13, 12, 16, 11],
  all: null
};

function applyPersonaFilter(personaKey, btnEl) {
  document.querySelectorAll('.persona-pill').forEach(p => p.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const allowedIds = PERSONA_TOOL_MAP[personaKey];
  if (!allowedIds) {
    activeCategory = 'all';
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.toggle('active', t.getAttribute('data-cat') === 'all'));
    renderGrid(document.getElementById('toolSearch')?.value || '');
    return;
  }
  const grid = document.getElementById('toolsGrid');
  const expandWrap = document.getElementById('toolsExpandWrap');
  if (expandWrap) expandWrap.style.display = 'none';
  const t = UI_TEXT[currentLang];
  const arrowDir = currentLang === 'ar' ? '←' : '→';
  const filtered = TOOLS_DATA.filter(tool => allowedIds.includes(tool.id));
  grid.innerHTML = filtered.map(tool => {
    const content = tool[currentLang];
    return `
      <article class="tool-card" data-tool-id="${tool.id}" onclick="openTool(${tool.id})">
        <div>
          <div class="card-top-row">
            <span class="tool-number">#${tool.num}</span>
            <span class="tool-icon">${tool.icon}</span>
          </div>
          <h3 class="tool-title">${content.title}</h3>
          <p class="tool-simple-desc">${content.simpleDesc}</p>
        </div>
        <div class="card-cta">
          <span>${t.openTool} ${arrowDir}</span>
          <span class="magic-sparkle">${t.magicTag}</span>
        </div>
      </article>
    `;
  }).join('');
  document.querySelectorAll('.tool-card').forEach(card => {
    const id = Number(card.getAttribute('data-tool-id'));
    const tool = TOOLS_DATA.find(item => item.id === id);
    if (tool) applyCardTheme(card, tool.theme);
  });
}

function chainToContractFromQuote(projectTitle, amount, cur) {
  const isAr = currentLang === 'ar';
  openTool(2, false);
  const ta = document.getElementById('toolInput');
  if (ta) {
    ta.value = isAr
      ? `اتفاقية تنفيذ مشروع: ${projectTitle} بقيمة إجمالية ${amount} ${cur}. يلتزم الطرف الأول بالتسليم وفق المراحل المتفق عليها، وتُدفع دفعة أولى 50% عند البدء والباقي عند التسليم النهائي، وتنتقل الملكية الفكرية فور سداد كامل المستحقات.`
      : `Service Agreement for ${projectTitle} totaling ${amount} ${cur}. 50% upfront deposit upon kickoff and 50% upon final delivery. IP transfers strictly upon full payment.`;
  }
  generateSmartDecision();
}

function getTeamSeats() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLARIX_TEAM_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function renderTeamSeatsList() {
  const listEl = document.getElementById('teamSeatsList');
  if (!listEl) return;
  const seats = getTeamSeats();
  const isAr = currentLang === 'ar';
  const prof = getUserProfile() || {};
  const brandSlug = encodeURIComponent(prof.brand || prof.name || 'Clarix-Team');

  if (!seats.length) {
    listEl.innerHTML = `<div style="font-size:0.82rem; color:#64748b;">${isAr ? 'لا يوجد أعضاء مضافون بعد (الحد الأقصى 5 مقاعد في باقة الشركات).' : 'No team seats added yet (up to 5 seats).'}</div>`;
    return;
  }

  listEl.innerHTML = seats.map((s, idx) => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}?team=${brandSlug}&member=${encodeURIComponent(s.name)}`;
    return `
      <div class="team-seat-row">
        <div>
          <strong>👤 ${escapeHtml(s.name)}</strong>
          <span style="color:#475569; font-size:0.8rem;"> — ${escapeHtml(s.role || (isAr ? 'عضو فريق' : 'Team Member'))}</span>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          <button type="button" class="btn-sample" style="padding:4px 10px; font-size:0.78rem;" onclick="copyDirectText('${encodeURIComponent(inviteUrl)}', this)">
            ${isAr ? '🔗 نسخ رابط الدعوة' : '🔗 Copy Invite'}
          </button>
          <button type="button" class="btn-remove-row" style="width:28px; height:28px;" onclick="removeTeamSeat(${idx})">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

function addTeamSeatMember() {
  const isAr = currentLang === 'ar';
  if (!isProUser() && !isFounderAccount()) {
    openProSubModal();
    return;
  }
  const seats = getTeamSeats();
  if (seats.length >= 5) {
    alert(isAr ? 'الحد الأقصى هو 5 مقاعد فريق.' : 'Maximum 5 team seats allowed.');
    return;
  }
  const nameInp = document.getElementById('teamMemberName');
  const roleInp = document.getElementById('teamMemberRole');
  const nameVal = (nameInp?.value || '').trim();
  if (!nameVal) { nameInp?.focus(); return; }
  seats.push({ name: nameVal, role: (roleInp?.value || '').trim() });
  localStorage.setItem(CLARIX_TEAM_KEY, JSON.stringify(seats));
  if (nameInp) nameInp.value = '';
  if (roleInp) roleInp.value = '';
  renderTeamSeatsList();
}

function removeTeamSeat(idx) {
  const seats = getTeamSeats();
  seats.splice(idx, 1);
  localStorage.setItem(CLARIX_TEAM_KEY, JSON.stringify(seats));
  renderTeamSeatsList();
}

function exportClarixFullBackup() {
  const payload = {
    version: 'Clarix-AI-v26',
    exportedAt: new Date().toISOString(),
    profile: getUserProfile(),
    clients: getSavedClients(),
    metrics: getMonthlyMetrics(),
    history: getSavedHistory(),
    tasks: JSON.parse(localStorage.getItem(CLARIX_TASKS_KEY) || '[]'),
    links: JSON.parse(localStorage.getItem(CLARIX_LINKS_KEY) || '{}'),
    teamSeats: getTeamSeats()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clarix-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importClarixFullBackup(fileInput) {
  const file = fileInput?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || '{}'));
      if (data.profile) localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(data.profile));
      if (Array.isArray(data.clients)) localStorage.setItem(CLARIX_CRM_KEY, JSON.stringify(data.clients));
      if (data.metrics) localStorage.setItem(CLARIX_METRICS_KEY, JSON.stringify(data.metrics));
      if (Array.isArray(data.history)) localStorage.setItem(CLARIX_HISTORY_KEY, JSON.stringify(data.history));
      if (Array.isArray(data.tasks)) localStorage.setItem(CLARIX_TASKS_KEY, JSON.stringify(data.tasks));
      if (data.links) localStorage.setItem(CLARIX_LINKS_KEY, JSON.stringify(data.links));
      if (Array.isArray(data.teamSeats)) localStorage.setItem(CLARIX_TEAM_KEY, JSON.stringify(data.teamSeats));
      refreshAccountUI();
      openProWorkspaceModal();
      renderTeamSeatsList();
      alert(currentLang === 'ar' ? '✅ تم استعادة النسخة الاحتياطية بنجاح!' : '✅ Backup restored successfully!');
    } catch {
      alert(currentLang === 'ar' ? '⚠️ ملف النسخة الاحتياطية غير صالح.' : '⚠️ Invalid backup file.');
    }
    fileInput.value = '';
  };
  reader.readAsText(file);
}

// Enhance openProWorkspaceModal safely to also render Team Seats & Founder Panel
const _baseOpenProWorkspace = openProWorkspaceModal;
openProWorkspaceModal = function() {
  _baseOpenProWorkspace();
  renderTeamSeatsList();
  const founderPane = document.getElementById('founderAdminPane');
  if (founderPane) {
    if (isFounderAccount()) {
      founderPane.classList.remove('hidden-btn');
      founderPane.innerHTML = `
        <div class="founder-analytics-box">
          <h4>👑 ${currentLang === 'ar' ? 'لوحة تحكم المؤسس (إدارة الروابط والنسخ الاحتياطي)' : 'Founder Controls & Launch Management'}</h4>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-sample" onclick="document.getElementById('proWorkspaceModal').classList.remove('open'); openProSubModal();">
              ${currentLang === 'ar' ? '🔗 إدارة روابط الدفع (Stripe / LemonSqueezy)' : '🔗 Manage Checkout Links'}
            </button>
          </div>
        </div>
      `;
    } else {
      founderPane.classList.add('hidden-btn');
    }
  }
};

// Handle Deep Links (?tool=ID&demo=1 & ?team=BRAND)
(function initClarixDeepLinks() {
  const params = new URLSearchParams(window.location.search);
  const toolParam = params.get('tool');
  const demoParam = params.get('demo');
  const teamParam = params.get('team');
  const memberParam = params.get('member');

  if (teamParam) {
    const existing = getUserProfile() || {};
    const invitedProfile = {
      ...existing,
      name: memberParam ? decodeURIComponent(memberParam) : (existing.name || 'Team Member'),
      brand: decodeURIComponent(teamParam),
      email: existing.email || 'team@clarix.ai',
      currency: existing.currency || defaultCurrency
    };
    localStorage.setItem(CLARIX_ACC_KEY, JSON.stringify(invitedProfile));
    localStorage.setItem(CLARIX_PRO_KEY, 'true');
    enterMainApp();
    refreshAccountUI();
  }

  if (toolParam) {
    const tid = Number(toolParam);
    if (TOOLS_DATA.some(t => t.id === tid)) {
      enterMainApp();
      setTimeout(() => {
        openTool(tid, false);
        if (demoParam === '1') {
          fillSampleData();
          generateSmartDecision();
        }
      }, 100);
    }
  }
})();


// === Clarix AI v28 Practical UX Upgrades (Auto-Draft, Smart Autofill, Before/After & Combined Offer) ===
const CLARIX_DRAFTS_KEY = 'clarix_tool_drafts_v28';

function getToolDrafts() {
  try {
    return JSON.parse(localStorage.getItem(CLARIX_DRAFTS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveCurrentToolDraft() {
  if (!activeToolId) return;
  const drafts = getToolDrafts();
  const fieldVals = {};
  document.querySelectorAll('#quickFields input, #customToolStage input, #customToolStage select').forEach(inp => {
    if (inp.id) fieldVals[inp.id] = inp.value;
  });
  drafts[activeToolId] = {
    text: document.getElementById('toolInput')?.value || '',
    fields: fieldVals
  };
  localStorage.setItem(CLARIX_DRAFTS_KEY, JSON.stringify(drafts));
}

function restoreToolDraftIfExists(toolId) {
  const drafts = getToolDrafts();
  const d = drafts[toolId];
  if (!d) return false;
  let restoredAny = false;
  if (d.text) {
    const ta = document.getElementById('toolInput');
    if (ta) { ta.value = d.text; restoredAny = true; }
  }
  if (d.fields && typeof d.fields === 'object') {
    Object.entries(d.fields).forEach(([elId, val]) => {
      const el = document.getElementById(elId);
      if (el && val !== undefined && val !== '') {
        el.value = val;
        restoredAny = true;
      }
    });
  }
  return restoredAny;
}

function smartAutofillFromFreeText() {
  if (!activeToolId) return;
  const isAr = currentLang === 'ar';
  const raw = (document.getElementById('toolInput')?.value || '').trim();
  if (!raw) return;

  // Extract numbers in order
  const nums = (raw.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!nums.length) return;

  if (activeToolId === 14) {
    // Home budget: [income, fixedRent, savePct]
    const hbInc = document.getElementById('hbIncomeInput');
    const qfInc = document.getElementById('qf_monthlyIncome');
    if (nums[0]) { if (hbInc) hbInc.value = nums[0]; if (qfInc) qfInc.value = nums[0]; }
    const hbFix = document.getElementById('hbFixedInput');
    if (nums[1] !== undefined && hbFix) hbFix.value = nums[1];
    const hbSave = document.getElementById('hbSavePctInput');
    if (nums[2] !== undefined && hbSave) hbSave.value = nums[2];
  } else if (activeToolId === 12) {
    // Travel: [days, budget, people]
    const trDays = document.getElementById('trDaysInput');
    const trBud = document.getElementById('trBudgetInput');
    const trPpl = document.getElementById('trPeopleInput');
    if (nums[0] && trDays) trDays.value = nums[0];
    if (nums[1] && trBud) trBud.value = nums[1];
    if (nums[2] && trPpl) trPpl.value = nums[2];
  } else if (activeToolId === 15) {
    // Study: [totalUnits, daysLeft, reviewDays]
    const stTot = document.getElementById('stTotalUnitsInput');
    const stDays = document.getElementById('stDaysLeftInput');
    const stRev = document.getElementById('stReviewDaysInput');
    if (nums[0] && stTot) stTot.value = nums[0];
    if (nums[1] && stDays) stDays.value = nums[1];
    if (nums[2] !== undefined && stRev) stRev.value = nums[2];
  } else if (activeToolId === 17) {
    // Freelance: [targetMonth, weeklyHours, projectHours]
    const mInp = document.getElementById('frTargetMonthInput');
    const wInp = document.getElementById('frWeeklyHoursInput');
    const pInp = document.getElementById('frProjectHoursInput');
    if (nums[0] && mInp) mInp.value = nums[0];
    if (nums[1] && wInp) wInp.value = nums[1];
    if (nums[2] && pInp) pInp.value = nums[2];
  } else if (activeToolId === 1) {
    // Unit economics: [revenue, feePct, varCost, fixedCost]
    const gInp = document.getElementById('ueGrossInput');
    const qgInp = document.getElementById('qf_revenue');
    if (nums[0]) { if (gInp) gInp.value = nums[0]; if (qgInp) qgInp.value = nums[0]; }
    if (nums[1] !== undefined && document.getElementById('ueFeeInput')) document.getElementById('ueFeeInput').value = nums[1];
    if (nums[2] !== undefined && document.getElementById('ueVarInput')) document.getElementById('ueVarInput').value = nums[2];
    if (nums[3] !== undefined && document.getElementById('ueFixedInput')) document.getElementById('ueFixedInput').value = nums[3];
  }

  saveCurrentToolDraft();
  generateSmartDecision();
  const statusEl = document.getElementById('voiceStatus');
  if (statusEl) {
    statusEl.textContent = isAr ? '⚡ تم توزيع الأرقام من نصك وتوليد النتيجة تلقائياً' : '⚡ Auto-filled numbers from text & generated result';
  }
}

// Auto-save draft when typing or changing fields inside modal
document.addEventListener('input', (e) => {
  if (!activeToolId) return;
  if (e.target && (e.target.id === 'toolInput' || e.target.closest('#quickFields') || e.target.closest('#customToolStage'))) {
    saveCurrentToolDraft();
  }
});

// Hook openTool to restore draft when available
const _v28OrigOpenTool = openTool;
openTool = function(id, preserveInput = false) {
  _v28OrigOpenTool(id, preserveInput);
  if (!preserveInput) {
    const restored = restoreToolDraftIfExists(id);
    const ta = document.getElementById('toolInput');
    if (ta && !ta.dataset.autofillAttached) {
      ta.dataset.autofillAttached = '1';
      const helperBar = document.querySelector('#workspaceModal .input-helper-btns');
      if (helperBar && !document.getElementById('smartAutofillBtn')) {
        const autoBtn = document.createElement('button');
        autoBtn.id = 'smartAutofillBtn';
        autoBtn.type = 'button';
        autoBtn.className = 'btn-sample';
        autoBtn.textContent = currentLang === 'ar' ? '⚡ تعبئة من النص' : '⚡ From Text';
        autoBtn.title = currentLang === 'ar' ? 'يوزّع الأرقام المكتوبة في النص تلقائياً داخل الخانات' : 'Distribute numbers from text into fields';
        autoBtn.onclick = smartAutofillFromFreeText;
        helperBar.prepend(autoBtn);
      }
    }
    if (restored) {
      const statusEl = document.getElementById('voiceStatus');
      if (statusEl) {
        statusEl.textContent = currentLang === 'ar' ? '💾 تم استعادة مسودتك المحفوظة تلقائياً' : '💾 Restored your saved draft';
      }
    }
  }
};

// Enhance generateSmartDecision with Before/After summary card on key tools
const _v28OrigGenerate = generateSmartDecision;
generateSmartDecision = function() {
  const curId = activeToolId;
  _v28OrigGenerate();
  const outEl = document.getElementById('outputContent');
  if (!outEl || outEl.innerHTML.includes('quota-lock-card')) return;
  const isAr = currentLang === 'ar';

  if (curId === 14 && !outEl.innerHTML.includes('compare-grid')) {
    const inc = Math.max(Number(document.getElementById('qf_monthlyIncome')?.value) || Number(document.getElementById('hbIncomeInput')?.value) || 1000, 1);
    const savePct = Math.min(Math.max(Number(document.getElementById('hbSavePctInput')?.value) || 20, 0), 70);
    const savedNow = Math.round(inc * (savePct / 100));
    const extra15 = Math.round((inc * 0.5) * 0.15);
    outEl.innerHTML += `
      <div class="compare-grid">
        <div class="compare-box before">
          <span>${isAr ? 'قبل الخطة المنظمة' : 'Before Plan'}</span>
          <strong>${isAr ? 'صرف عشوائي وادخار غير مضمون' : 'Ad-hoc spending, low savings'}</strong>
        </div>
        <div class="compare-box after">
          <span>${isAr ? 'بعد الخطة (الأسبوع 1–4)' : 'After 4-Week Plan'}</span>
          <strong>+${savedNow} ${defaultCurrency} ${isAr ? 'ادخار + توفير محتمل +' : 'saved + up to +'}${extra15}</strong>
        </div>
      </div>
    `;
  } else if (curId === 17 && !outEl.innerHTML.includes('compare-grid')) {
    const projHours = Math.max(Number(document.getElementById('frProjectHoursInput')?.value) || 20, 1);
    const targetMonth = Math.max(Number(document.getElementById('frTargetMonthInput')?.value) || 2000, 100);
    const weeklyHours = Math.max(Number(document.getElementById('frWeeklyHoursInput')?.value) || 25, 1);
    const rawTotal = Math.round((targetMonth / (weeklyHours * 4)) * projHours);
    const safeTotal = Math.round(((targetMonth / (weeklyHours * 4)) * 1.25) * projHours);
    outEl.innerHTML += `
      <div class="compare-grid">
        <div class="compare-box before">
          <span>${isAr ? 'تسعير خام بدون هامش أمان' : 'Raw Rate (No Buffer)'}</span>
          <strong>${rawTotal} ${defaultCurrency}</strong>
        </div>
        <div class="compare-box after">
          <span>${isAr ? 'تسعير آمن (+25% مصاريف/تعديلات)' : 'Protected Rate (+25%)'}</span>
          <strong>${safeTotal} ${defaultCurrency} (+${safeTotal - rawTotal} ${defaultCurrency})</strong>
        </div>
      </div>
    `;
  }
};


(function enforceFounderSuperUltraNow() {
  try {
    const prof = getUserProfile();
    if (prof && prof.email && FOUNDER_PRO_EMAILS.includes(String(prof.email).trim().toLowerCase())) {
      localStorage.setItem(CLARIX_PRO_KEY, 'true');
      localStorage.setItem('clarix_tier_v10', 'super');
    }
  } catch (e) {}
})();
