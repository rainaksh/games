import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Gamepad2,
  HelpCircle,
  KeyRound,
  Keyboard,
  Loader2,
  Lock,
  LogIn,
  Megaphone,
  Mic,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  GenderType,
  HomePromoSlide,
  IncompleteRegistrationDraft,
  PLAYER_CODE_REGEX,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  RgsSystemConfig,
  USERNAME_REGEX,
} from '../types/ioisplay';
import {
  checkRegistrationFieldAvailability,
  loadIncompleteRegDraft,
  lookupRecoveryAccount,
  SECURITY_QUESTIONS,
  syncRegistrationDraftToFirestore,
  verifySecurityAnswerAndRecover,
} from '../firebase/authPortalService';
import { auth } from '../firebase/firebaseClient';
import { hashPasswordPBKDF2 } from '../firebase/adminVaultService';
import { AuthLookupRecord } from '../types/ioisplay';
import { RGSBrandLogo, RGSEmblem } from './RGSBrandLogo';
import { ArenaMapView } from './views/ArenaMapView';
import { LiveWallpaper } from './LiveWallpaper';
import { HomePromoSliderModal } from './HomePromoSliderModal';
import { RGSShowcaseSlider } from './RGSShowcaseSlider';
import { TrustAndLegalModal, TrustPageTab } from './TrustAndLegalModal';
import { copyToClipboard } from '../utils/clipboard';
import { audioFx } from '../utils/audioFx';

interface RGSGatewayPortalProps {
  systemConfig: RgsSystemConfig;
  promoSlides: HomePromoSlide[];
  superAdminPhoto?: string;
  pendingSponsor: string;
  onChangePendingSponsor: (val: string) => void;
  selectedPlanId: RgsPlanId;
  onSelectPlanId: (planId: RgsPlanId) => void;
  signInError: string;
  onClearSignInError?: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onPasswordLogin: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPasswordRegisterWithDraft: (
    draft: Omit<
      IncompleteRegistrationDraft,
      'uid' | 'authEmail' | 'passwordHash' | 'passwordSalt' | 'savedAt'
    >,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdminPasswordLogin: (password: string) => Promise<{ ok: boolean; error?: string }>;
}

type ActiveModal =
  | null
  | 'welcome'
  | 'login'
  | 'recovery'
  | 'join'
  | 'admin'
  | 'visitor'
  | 'more';

type VisitorTopic =
  | 'plans'
  | 'free_gaming'
  | 'party_voice'
  | 'typing'
  | 'calculator'
  | 'verify_sponsor';

type MoreSectionId =
  | 'plans'
  | 'map'
  | 'calculator'
  | 'free_gaming'
  | 'typing'
  | 'notice'
  | 'safety'
  | 'support'
  | 'legal';

export const RGSGatewayPortal: React.FC<RGSGatewayPortalProps> = ({
  systemConfig,
  promoSlides,
  superAdminPhoto,
  pendingSponsor,
  onChangePendingSponsor,
  selectedPlanId,
  onSelectPlanId,
  signInError,
  onClearSignInError,
  darkMode,
  onToggleDarkMode,
  onPasswordLogin,
  onPasswordRegisterWithDraft,
  onAdminPasswordLogin,
}) => {
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [trustModalTab, setTrustModalTab] = useState<TrustPageTab | null>(null);

  const [joinTrack, setJoinTrack] = useState<'free_gaming' | 'earning_plan'>('free_gaming');
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [visitorTopic, setVisitorTopic] = useState<VisitorTopic>('plans');
  const [moreSearch, setMoreSearch] = useState('');
  const [selectedMoreId, setSelectedMoreId] = useState<MoreSectionId>('plans');

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Forgot / Recovery state
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryRecord, setRecoveryRecord] = useState<AuthLookupRecord | null>(null);
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Registration form state
  const [customPlayerCode, setCustomPlayerCode] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regGender, setRegGender] = useState<GenderType>('other');
  const [regCityState, setRegCityState] = useState('India');
  const [regUpiAddress, setRegUpiAddress] = useState('');
  const [regPaymentRef, setRegPaymentRef] = useState('');
  const [regSecQuestion, setRegSecQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [regSecAnswer, setRegSecAnswer] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regSyncPending, setRegSyncPending] = useState(false);
  const [regError, setRegError] = useState('');
  const [availHints, setAvailHints] = useState<{
    code?: boolean;
    username?: boolean;
    phone?: boolean;
    email?: boolean;
  }>({});

  // Calculator / helper state
  const [calcPlanId, setCalcPlanId] = useState<RgsPlanId>('plan_02');
  const [calcReferrals, setCalcReferrals] = useState(10);
  const [sponsorCheckInput, setSponsorCheckInput] = useState(pendingSponsor || '');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Admin modal state
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  // Show Home Promo Slider Popup ONLY on Home screen AND ONLY when >= 1 uploaded photo exists
  const activePromoSlides = useMemo(
    () => promoSlides.filter((s) => s.active && Boolean(s.imageDataUrl)),
    [promoSlides]
  );
  const isHomeVisible = activeModal === null && trustModalTab === null;
  const showHomePromoPopup = isHomeVisible && activePromoSlides.length > 0 && !promoDismissed;

  useEffect(() => {
    if (!activeModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeModal]);

  const paidPlans = useMemo(
    () => RGS_PLANS_CATALOG.filter((p) => p.id !== 'free_gaming'),
    []
  );
  const freePlan = RGS_PLANS_CATALOG[0];
  const currentSelectedPaid =
    paidPlans.find((p) => p.id === selectedPlanId) || paidPlans[0];

  const calcPlan = paidPlans.find((p) => p.id === calcPlanId) || paidPlans[1] || paidPlans[0];
  const calcDirectTotal = calcPlan.payoutInr * Math.max(0, calcReferrals);

  const handleCopyOfficialUpi = async () => {
    const ok = await copyToClipboard(systemConfig.officialUpiId);
    if (ok) {
      audioFx.tap();
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    }
  };

  const openJoinPopup = (initialTrack: 'choose' | 'free_gaming' | 'earning_plan' = 'free_gaming') => {
    const resolvedTrack = initialTrack === 'earning_plan' ? 'earning_plan' : 'free_gaming';
    setJoinTrack(resolvedTrack);
    setRegStep(1);
    setRegError('');
    setRegSyncPending(false);
    onClearSignInError?.();
    if (resolvedTrack === 'free_gaming') {
      onSelectPlanId('free_gaming');
    } else if (selectedPlanId === 'free_gaming') {
      onSelectPlanId('plan_01');
    }
    setActiveModal('join');
  };

  const checkFieldAvailability = async (field: 'code' | 'username' | 'phone' | 'email') => {
    const res = await checkRegistrationFieldAvailability({
      playerCode: field === 'code' ? customPlayerCode : undefined,
      username: field === 'username' ? regUsername : undefined,
      phone: field === 'phone' ? regPhone : undefined,
      email: field === 'email' ? regEmail : undefined,
    });
    setAvailHints((prev) => ({
      ...prev,
      ...(field === 'code' ? { code: res.codeAvailable } : {}),
      ...(field === 'username' ? { username: res.usernameAvailable } : {}),
      ...(field === 'phone' ? { phone: res.phoneAvailable } : {}),
      ...(field === 'email' ? { email: res.emailAvailable } : {}),
    }));
  };

  const handleLookupRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryBusy) return;
    setRecoveryBusy(true);
    setRecoveryFeedback(null);
    setRecoveryRecord(null);
    setRecoveryVerified(false);
    try {
      const res = await lookupRecoveryAccount(recoveryIdentifier);
      if (!res.ok || !res.record) {
        audioFx.error();
        setRecoveryFeedback({ ok: false, text: res.error || 'Account not found.' });
        return;
      }
      audioFx.tap();
      setRecoveryRecord(res.record);
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleVerifySecurityAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryRecord || recoveryBusy) return;
    setRecoveryBusy(true);
    setRecoveryFeedback(null);
    try {
      const res = await verifySecurityAnswerAndRecover(recoveryRecord, recoveryAnswer);
      if (!res.ok) {
        audioFx.error();
        setRecoveryFeedback({ ok: false, text: res.error || 'Incorrect answer.' });
        return;
      }
      audioFx.victory();
      setRecoveryVerified(true);
      setRecoveryFeedback({
        ok: true,
        text: `Verified! Your permanent RGS User ID is ${recoveryRecord.playerCode}, Username is @${recoveryRecord.username}, and Registered Email is ${recoveryRecord.authEmail}.`,
      });
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleMemberLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginError('');
    onClearSignInError?.();

    const cleanId = loginIdentifier.trim();
    if (!cleanId) {
      setLoginError('Enter your registered User ID, Email, Username, or Mobile Number.');
      return;
    }
    if (!loginPassword) {
      setLoginError('Enter your account Password.');
      return;
    }

    setLoginBusy(true);
    try {
      const res = await onPasswordLogin(cleanId, loginPassword);
      if (!res.ok) {
        setLoginError(res.error || 'User ID, Email, or Password does not match.');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminBusy) return;
    setAdminError('');
    onClearSignInError?.();
    if (!adminPassword.trim()) {
      setAdminError('Enter the Admin Password to unlock the Admin Panel.');
      return;
    }
    setAdminBusy(true);
    try {
      const res = await onAdminPasswordLogin(adminPassword);
      if (!res.ok) {
        setAdminError(res.error || 'Incorrect Admin Password.');
      }
    } finally {
      setAdminBusy(false);
    }
  };

  const handleValidateStep1 = () => {
    setRegError('');
    const cleanCode = customPlayerCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode && !PLAYER_CODE_REGEX.test(cleanCode)) {
      setRegError('Custom User ID must be 4–16 uppercase letters/numbers (or leave blank for auto-ID).');
      return;
    }
    if (!USERNAME_REGEX.test(regUsername.trim())) {
      setRegError('Username must be 3–16 letters/numbers with no spaces.');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Password must be at least 6 characters.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Password and Confirm Password do not match.');
      return;
    }
    if (regSecAnswer.trim().length < 2) {
      setRegError('Please provide an answer to your Security Question (used if you forget your RGS ID).');
      return;
    }
    audioFx.tap();
    setRegStep(2);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleCompletePasswordRegistration();
  };

  const handleCompletePasswordRegistration = async () => {
    if (regBusy) return;
    setRegError('');

    const cleanCode = customPlayerCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cleanUsername = regUsername.trim();
    const cleanName = regFullName.trim().slice(0, 40);
    const cleanPhone = regPhone.replace(/\D/g, '').slice(0, 15);
    const cleanEmail = regEmail.trim().toLowerCase().slice(0, 120);
    const cleanSponsor = pendingSponsor.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
    const cleanUpi = regUpiAddress.trim().slice(0, 120);
    const cleanPayRef = regPaymentRef.trim().slice(0, 80);

    const activePlanId: RgsPlanId =
      joinTrack === 'free_gaming'
        ? 'free_gaming'
        : selectedPlanId === 'free_gaming'
          ? 'plan_01'
          : selectedPlanId;
    const isPaid = activePlanId !== 'free_gaming';

    if (cleanCode && !PLAYER_CODE_REGEX.test(cleanCode)) {
      setRegError('Custom User ID must be 4–16 uppercase letters/digits (or leave blank for auto-ID).');
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      setRegError('Username must be 3–16 alphanumeric characters with no spaces (check Step 1).');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Password must be at least 6 characters (check Step 1).');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Password and Confirm Password do not match (check Step 1).');
      return;
    }
    if (cleanName.length < 2) {
      setRegError('Please enter your Full Name (at least 2 characters).');
      return;
    }
    if (cleanPhone.length < 10) {
      setRegError('Please enter a valid 10+ digit Mobile Number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegError('Please enter a valid Email Address.');
      return;
    }
    if (regSecAnswer.trim().length < 2) {
      setRegError('Please enter an Answer to your Security Question in Step 1.');
      return;
    }
    if (isPaid && !cleanSponsor) {
      setRegError('Sponsor ID is required for Earning Plan registration.');
      return;
    }
    if (isPaid && cleanUpi.length < 5) {
      setRegError('Please enter your accurate UPI ID for receiving payouts.');
      return;
    }

    setRegBusy(true);
    try {
      const avail = await checkRegistrationFieldAvailability({
        playerCode: cleanCode || undefined,
        username: cleanUsername,
        phone: cleanPhone,
        email: cleanEmail,
      });
      if (cleanCode && !avail.codeAvailable) {
        setRegError(`User ID "${cleanCode}" is already registered. Choose another or leave blank.`);
        return;
      }
      if (!avail.usernameAvailable) {
        setRegError(`Username "@${cleanUsername}" is already taken.`);
        return;
      }
      if (!avail.phoneAvailable) {
        setRegError('This Mobile Number is already registered to another RGS account.');
        return;
      }
      if (!avail.emailAvailable) {
        setRegError('This Email Address is already registered. Use Login instead.');
        return;
      }

      const secHash = await hashPasswordPBKDF2(regSecAnswer.trim().toLowerCase());
      const res = await onPasswordRegisterWithDraft(
        {
          playerCode: cleanCode,
          username: cleanUsername,
          fullName: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          gender: regGender,
          cityState: regCityState,
          planId: activePlanId,
          sponsorInput: cleanSponsor,
          upiAddress: cleanUpi,
          paymentRef: cleanPayRef,
          securityQuestion: regSecQuestion,
          secAnswerHash: secHash.hashHex,
          secAnswerSalt: secHash.saltHex,
        },
        regPassword
      );
      if (!res.ok && res.error) {
        audioFx.error();
        setRegError(res.error);
      }
    } finally {
      setRegBusy(false);
    }
  };

  const handleRetrySyncDraft = async () => {
    const user = auth.currentUser;
    if (!user || regBusy) return;
    const draft = loadIncompleteRegDraft(user.uid);
    if (!draft) {
      setRegSyncPending(false);
      return;
    }
    setRegBusy(true);
    setRegError('');
    try {
      await syncRegistrationDraftToFirestore(user, {
        ...draft,
        username: regUsername.trim() || draft.username,
      });
      audioFx.victory();
    } catch (err) {
      audioFx.error();
      setRegError(err instanceof Error ? err.message : 'Retry sync failed. Please try again.');
    } finally {
      setRegBusy(false);
    }
  };

  const moreItems: {
    id: MoreSectionId;
    title: string;
    subtitle: string;
    keywords: string;
  }[] = [
    {
      id: 'plans',
      title: 'All 7 RGS Membership Plans',
      subtitle: 'Plan 01 (₹10) to Plan 07 (₹999) perks & payouts',
      keywords: 'plans membership 10 49 99 199 299 499 999 payout',
    },
    {
      id: 'map',
      title: 'Live RGS Hangout Map',
      subtitle: 'Search cafes, lounges & directions via Google Maps',
      keywords: 'map google maps location directions cafe meetup arena near me',
    },
    {
      id: 'calculator',
      title: 'Live RGS Payout Calculator',
      subtitle: 'Calculate referral payout estimates instantly',
      keywords: 'calculator income payout estimate earnings',
    },
    {
      id: 'free_gaming',
      title: 'Free Gaming Pass (₹0)',
      subtitle: '12+ Party Games, 3D Voice Rooms & Instant Play',
      keywords: 'free gaming pass ludo spy bingo werewolf voice',
    },
    {
      id: 'typing',
      title: 'English & Hindi Typing Rainaksh',
      subtitle: 'Lessons, WPM Speed Races & Boss Battles',
      keywords: 'typing hindi english wpm speed test lessons',
    },
    {
      id: 'notice',
      title: 'Official RGS Notice Board',
      subtitle: 'Live announcements & official receiving UPI ID',
      keywords: 'notice announcement news upi banner',
    },
    {
      id: 'safety',
      title: 'Safety, UPI Warning & Account Rules',
      subtitle: 'Accurate UPI entry, Sponsor rules & cross-device security',
      keywords: 'safety rules upi sponsor warning duplicate',
    },
    {
      id: 'support',
      title: '24x7 RGS Support & Telegram Help',
      subtitle: `Contact ${systemConfig.supportContact}`,
      keywords: 'support helpline contact email telegram verification approval',
    },
    {
      id: 'legal',
      title: 'About, Privacy, Terms & Disclaimer',
      subtitle: 'Company info, AdSense cookie disclosure & policies',
      keywords: 'legal privacy terms policy security adsense about contact faq',
    },
  ];

  const filteredMoreItems = moreItems.filter((item) => {
    const q = moreSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.keywords.includes(q)
    );
  });

  const sponsorFormatValid =
    sponsorCheckInput.trim().length >= 3 &&
    /^[a-zA-Z0-9]{3,16}$/.test(sponsorCheckInput.trim());

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
      <LiveWallpaper subtle={false} darkMode={darkMode} />

      {/* Clean Responsive Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('welcome')}
            className="text-left focus:outline-none min-w-0 shrink"
            title="About RAINAKSH GAMING SYSTEM"
          >
            <RGSBrandLogo variant="header" />
          </button>

          <nav aria-label="Gateway Navigation" className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => openJoinPopup('free_gaming')}
              className="rgs-btn-3d rgs-btn-3d-active inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-cyan-500 text-slate-950 text-xs font-extrabold min-h-[36px]"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Register</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('login')}
              className="rgs-btn-3d inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold min-h-[36px]"
            >
              <LogIn className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Login</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClearSignInError?.();
                setActiveModal('admin');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold min-h-[36px]"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Admin</span>
            </button>

            <button
              type="button"
              onClick={() => setTrustModalTab('about')}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold min-h-[36px]"
            >
              <Building2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span>About</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </nav>
        </div>

        {/* Live Notice Strip */}
        {systemConfig.noticeBanner && (
          <div className="border-t border-slate-200/70 dark:border-slate-800/80 bg-slate-900 text-white px-3 py-1">
            <div className="max-w-5xl mx-auto flex items-center justify-center gap-2 text-[11px] font-medium text-center">
              <Megaphone className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="rgs-wrap-safe">{systemConfig.noticeBanner}</span>
            </div>
          </div>
        )}
      </header>

      {/* Main Gateway Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-3 sm:p-6">
        <div className="max-w-5xl w-full rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl grid grid-cols-1 lg:grid-cols-12">
          {/* Visual Showcase Column */}
          <div className="lg:col-span-5 p-3.5 sm:p-5 bg-slate-950 flex flex-col justify-between gap-3">
            <RGSShowcaseSlider
              promoSlides={activePromoSlides}
              aspectClassName="aspect-[16/10] sm:aspect-[16/9] lg:aspect-[4/3]"
              compact
              onSlideAction={() => setActiveModal('welcome')}
            />

            <div className="flex items-center justify-between gap-2">
              <RGSBrandLogo
                variant="hero"
                darkSurface
                subtitle="Voice Rooms · 12+ Games · EN/Hindi Typing"
              />
              {activePromoSlides.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPromoDismissed(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white shrink-0 transition-colors"
                >
                  Offers ({activePromoSlides.length})
                </button>
              )}
            </div>
          </div>

          {/* Gateway Action Controls */}
          <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-center space-y-5">
            {systemConfig.maintenanceMode && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-semibold rgs-wrap-safe">Maintenance active. Admin login still available.</span>
              </div>
            )}

            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white rgs-wrap-safe">
                {systemConfig.welcomeTitle}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 rgs-wrap-safe">
                {systemConfig.welcomeMessage}
              </p>
            </div>

            {signInError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 rgs-wrap-safe">
                {signInError}
              </div>
            )}

            {/* Primary Action Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveModal('login')}
                className="rgs-btn-3d flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-cyan-500/35 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500 text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                    <LogIn className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Member Login
                    </div>
                    <div className="text-[11px] text-slate-500">
                      User ID, Email &amp; Password
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openJoinPopup('free_gaming')}
                className="rgs-btn-3d rgs-btn-3d-active flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 text-slate-950 text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5 text-slate-950" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black">
                      Create Account
                    </div>
                    <div className="text-[11px] font-semibold text-slate-900/85">
                      Free ₹0 or Plan 01–07
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-950 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('recovery')}
                className="rgs-btn-3d flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-500/60 text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Find My User ID
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Recover ID &amp; Email
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('visitor')}
                className="rgs-btn-3d flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500/60 text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Plans &amp; Calculator
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Explore 7 Plans &amp; payouts
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  onClearSignInError?.();
                  setActiveModal('admin');
                }}
                className="inline-flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400 hover:underline"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Control</span>
              </button>
              <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => setActiveModal('more')}
                  className="font-semibold hover:text-cyan-500"
                >
                  Directory
                </button>
                <button
                  type="button"
                  onClick={() => setTrustModalTab('contact')}
                  className="font-semibold hover:text-cyan-500"
                >
                  Contact
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Public Trust, Company & Legal Footer Bar */}
      <footer className="relative z-10 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md px-3 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="font-semibold text-center sm:text-left rgs-wrap-safe">
            © {new Date().getFullYear()} RAINAKSH GAMING SYSTEM (RGS)
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {(
              [
                { id: 'about', label: 'About Us' },
                { id: 'products', label: 'Products & Services' },
                { id: 'contact', label: 'Contact Us' },
                { id: 'faq', label: 'FAQ' },
                { id: 'privacy', label: 'Privacy Policy' },
                { id: 'terms', label: 'Terms & Conditions' },
                { id: 'disclaimer', label: 'Disclaimer' },
              ] as { id: TrustPageTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTrustModalTab(item.id)}
                className="font-bold hover:text-cyan-500 underline-offset-2 hover:underline px-1 py-0.5"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* ============================================================ */}
      {/* HOME 7-PHOTO SLIDER POPUP (ONLY ON HOME, ONLY IF UPLOADED)   */}
      {/* ============================================================ */}
      <HomePromoSliderModal
        open={showHomePromoPopup}
        slides={activePromoSlides}
        onClose={() => setPromoDismissed(true)}
      />

      {/* ============================================================ */}
      {/* MODAL 1: WELCOME SHOWCASE                                    */}
      {/* ============================================================ */}
      {activeModal === 'welcome' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to RAINAKSH GAMING SYSTEM (RGS)"
        >
          <div className="w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-amber-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-[#101C3B] to-slate-900 text-white flex items-start justify-between gap-3">
              <RGSBrandLogo
                variant="banner"
                darkSurface
                subtitle="Play · Connect · Type · Earn Referral Payouts"
              />
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
                aria-label="Close Welcome Popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white rgs-wrap-safe">
                  {systemConfig.welcomeTitle}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                  {systemConfig.welcomeMessage}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 space-y-1">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-cyan-600 dark:text-cyan-400">
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                    <span>Free Gaming Pass (₹0)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                    Instant activation! Enjoy 12+ Party Games, 3D/4D Voice Rooms, EN/Hindi Typing Rainaksh, and FB-Style Moments.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-1">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400">
                    <Wallet className="w-4 h-4 shrink-0" />
                    <span>RGS Earning Plans (₹10–₹999)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                    Choose Plan 01–07 with Sponsor ID &amp; UPI ID for instant ₹7 to ₹499 verified referral payouts.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                {[
                  { icon: Mic, label: '8-Seat Voice' },
                  { icon: Keyboard, label: 'EN/Hindi Typing' },
                  { icon: Users, label: '3D/4D Avatars' },
                  { icon: ShieldCheck, label: 'Encrypted Cloud Sync' },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center gap-1"
                  >
                    <f.icon className="w-4 h-4 text-cyan-500" />
                    <span className="font-semibold rgs-wrap-safe">{f.label}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openJoinPopup('free_gaming')}
                  className="rgs-btn-3d flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-cyan-400 text-slate-950 font-black text-xs sm:text-sm"
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('login')}
                  className="rgs-btn-3d flex-1 min-w-[120px] py-2.5 px-4 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs sm:text-sm"
                >
                  Member Login
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 2: USER ID / EMAIL & PASSWORD MEMBER LOGIN             */}
      {/* ============================================================ */}
      {activeModal === 'login' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Member Login"
        >
          <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-cyan-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="p-4 sm:p-5 bg-slate-950 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RGSEmblem size={24} />
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold">Member Login</h2>
                  <p className="text-[11px] text-cyan-300/80">User ID / Registered Email &amp; Password</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoginError('');
                  onClearSignInError?.();
                  setActiveModal(null);
                }}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
                aria-label="Close Login"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMemberLoginSubmit} className="p-5 space-y-4 text-xs">
              {(loginError || signInError) && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 rgs-wrap-safe">
                  {loginError || signInError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Registered User ID, Email, Username or Mobile *
                </label>
                <input
                  required
                  value={loginIdentifier}
                  onChange={(e) => {
                    setLoginIdentifier(e.target.value);
                    if (loginError) setLoginError('');
                  }}
                  placeholder="e.g. PLAYERRK01 or you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Account Password *
                </label>
                <div className="relative">
                  <input
                    required
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Enter your registered password"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="rgs-btn-3d rgs-btn-3d-active w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loginBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>{loginBusy ? 'Verifying & Signing In...' : 'Login with ID & Password'}</span>
              </button>

              <div className="flex items-center justify-between gap-2 text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryFeedback(null);
                    setRecoveryRecord(null);
                    setRecoveryVerified(false);
                    setActiveModal('recovery');
                  }}
                  className="font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Find My User ID
                </button>
                <button
                  type="button"
                  onClick={() => openJoinPopup('free_gaming')}
                  className="font-bold text-amber-500 hover:underline"
                >
                  Create Account →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 2B: RGS USER ID & LINKED GOOGLE EMAIL LOOKUP           */}
      {/* ============================================================ */}
      {activeModal === 'recovery' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Find RGS User ID & Linked Account"
        >
          <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-indigo-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#15183e] to-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound className="w-5 h-5 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold rgs-wrap-safe">
                    Find RGS User ID &amp; Username
                  </h2>
                  <p className="text-[11px] text-indigo-200/80 rgs-wrap-safe">
                    Verify with your Security Question to view your linked account
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
                aria-label="Close Recovery Popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
              <form onSubmit={handleLookupRecovery} className="space-y-2.5">
                <label className="block font-bold text-slate-700 dark:text-slate-200">
                  1. Enter registered Mobile, Email, User ID, or Username
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    required
                    value={recoveryIdentifier}
                    onChange={(e) => setRecoveryIdentifier(e.target.value)}
                    placeholder="Mobile / Email / PLAYERRK01 / username"
                    className="flex-1 min-w-[180px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={recoveryBusy}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold disabled:opacity-50"
                  >
                    {recoveryBusy ? 'Finding...' : 'Find Account'}
                  </button>
                </div>
              </form>

              {recoveryRecord && (
                <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
                  <div className="font-bold text-indigo-600 dark:text-indigo-400">
                    2. Security Verification
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] uppercase text-slate-400 font-bold">
                      Security Question
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5 rgs-wrap-safe">
                      {recoveryRecord.securityQuestion || 'Answer your saved Security Question'}
                    </div>
                  </div>

                  {!recoveryVerified ? (
                    <form onSubmit={handleVerifySecurityAnswer} className="space-y-2">
                      <input
                        required
                        value={recoveryAnswer}
                        onChange={(e) => setRecoveryAnswer(e.target.value)}
                        placeholder="Type your security answer..."
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={recoveryBusy}
                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 text-slate-950 font-extrabold"
                      >
                        Verify &amp; Reveal ID / Registered Email
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                        <div>
                          <div className="text-[10px] uppercase text-slate-500">Permanent User ID</div>
                          <div className="font-mono-num font-black text-amber-500 text-sm">
                            {recoveryRecord.playerCode}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-500">Username</div>
                          <div className="font-bold text-cyan-500 text-sm">
                            @{recoveryRecord.username}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-[10px] uppercase text-slate-500">Registered Email</div>
                          <div className="font-bold text-slate-900 dark:text-white rgs-wrap-safe">
                            {recoveryRecord.authEmail}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setLoginIdentifier(recoveryRecord.playerCode || recoveryRecord.authEmail);
                          setLoginError('');
                          setActiveModal('login');
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-cyan-500 text-slate-950 font-extrabold"
                      >
                        Continue to Member Login
                      </button>
                    </div>
                  )}
                </div>
              )}

              {recoveryFeedback && (
                <div
                  className={`p-3 rounded-xl border font-semibold rgs-wrap-safe ${
                    recoveryFeedback.ok
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/35 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {recoveryFeedback.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 3: PREMIUM STEPPED REGISTRATION FORM                   */}
      {/* ============================================================ */}
      {activeModal === 'join' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Register for RAINAKSH GAMING SYSTEM (RGS)"
        >
          <div className="w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-amber-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
            <div className="p-4 sm:p-5 bg-slate-950 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <RGSEmblem size={24} />
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold">Create Account</h2>
                  <p className="text-[11px] text-cyan-300/80">Step {regStep} of 2</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
                aria-label="Close Registration"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
              {!systemConfig.allowRegistrations ? (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-600 dark:text-rose-400 rgs-wrap-safe">
                  New registrations are temporarily paused by Admin.
                </div>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  {/* Track Toggle */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={!systemConfig.allowFreeGaming}
                      onClick={() => {
                        setJoinTrack('free_gaming');
                        onSelectPlanId('free_gaming');
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all disabled:opacity-50 ${
                        joinTrack === 'free_gaming'
                          ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-extrabold">
                        <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                          <Gamepad2 className="w-4 h-4 shrink-0" />
                          <span>Free Pass</span>
                        </span>
                        <span className="text-[11px] text-emerald-500 font-black">₹0</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!systemConfig.allowEarningPlans}
                      onClick={() => {
                        setJoinTrack('earning_plan');
                        if (selectedPlanId === 'free_gaming') {
                          onSelectPlanId('plan_01');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all disabled:opacity-50 ${
                        joinTrack === 'earning_plan'
                          ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-extrabold">
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Crown className="w-4 h-4 shrink-0" />
                          <span>Earning Plan</span>
                        </span>
                        <span className="text-[11px] text-amber-500 font-black">₹10–₹999</span>
                      </div>
                    </button>
                  </div>

                  {/* Step Indicator */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRegStep(1)}
                      className={`flex-1 py-2 px-2.5 rounded-xl font-bold border transition-colors ${
                        regStep === 1
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      1. Identity &amp; Password
                    </button>
                    <button
                      type="button"
                      onClick={handleValidateStep1}
                      className={`flex-1 py-2 px-2.5 rounded-xl font-bold border transition-colors ${
                        regStep === 2
                          ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      2. Profile &amp; Plan
                    </button>
                  </div>

                  {regStep === 1 ? (
                    <div className="space-y-3.5 p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between mb-1 gap-1">
                            <label className="font-bold text-slate-700 dark:text-slate-200">
                              Custom User ID (Optional)
                            </label>
                            {availHints.code !== undefined && (
                              <span className={availHints.code ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                {availHints.code ? 'Available' : 'Already taken'}
                              </span>
                            )}
                          </div>
                          <input
                            value={customPlayerCode}
                            onChange={(e) => {
                              setCustomPlayerCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16));
                              setAvailHints((p) => ({ ...p, code: undefined }));
                            }}
                            onBlur={() => customPlayerCode && checkFieldAvailability('code')}
                            placeholder="Leave blank for auto PLAYERRKxx"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1 gap-1">
                            <label className="font-bold text-slate-700 dark:text-slate-200">
                              Unique Username *
                            </label>
                            {availHints.username !== undefined && (
                              <span className={availHints.username ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                {availHints.username ? 'Available' : 'Taken'}
                              </span>
                            )}
                          </div>
                          <input
                            required
                            value={regUsername}
                            onChange={(e) => {
                              setRegUsername(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16));
                              setAvailHints((p) => ({ ...p, username: undefined }));
                            }}
                            onBlur={() => regUsername && checkFieldAvailability('username')}
                            placeholder="e.g. RajaGamer99"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Create Password * (min 6 chars)
                          </label>
                          <div className="relative">
                            <input
                              required
                              type={showRegPass ? 'text' : 'password'}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              minLength={6}
                              placeholder="Enter strong password"
                              className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPass((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              aria-label={showRegPass ? 'Hide password' : 'Show password'}
                            >
                              {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Confirm Password *
                          </label>
                          <input
                            required
                            type={showRegPass ? 'text' : 'password'}
                            value={regConfirmPassword}
                            onChange={(e) => setRegConfirmPassword(e.target.value)}
                            minLength={6}
                            placeholder="Re-enter password"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Recovery Security Question *
                          </label>
                          <select
                            value={regSecQuestion}
                            onChange={(e) => setRegSecQuestion(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            {SECURITY_QUESTIONS.map((q) => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Security Answer (Remember for Forgot ID) *
                          </label>
                          <input
                            required
                            value={regSecAnswer}
                            onChange={(e) => setRegSecAnswer(e.target.value)}
                            placeholder="Your secret answer"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>
                      </div>

                      {regError && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 rgs-wrap-safe">
                          {regError}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleValidateStep1}
                        className="rgs-btn-3d rgs-btn-3d-active w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
                      >
                        <span>Continue to Profile &amp; Plan Details</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Full Name *
                          </label>
                          <input
                            required
                            value={regFullName}
                            onChange={(e) => setRegFullName(e.target.value)}
                            maxLength={40}
                            placeholder="Your full name"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Gender
                          </label>
                          <select
                            value={regGender}
                            onChange={(e) => setRegGender(e.target.value as GenderType)}
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          >
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="other">Other</option>
                          </select>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1 gap-1">
                            <label className="font-bold text-slate-700 dark:text-slate-200">
                              Unique Mobile Number *
                            </label>
                            {availHints.phone !== undefined && (
                              <span className={availHints.phone ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                {availHints.phone ? 'Unique ✓' : 'Already Registered'}
                              </span>
                            )}
                          </div>
                          <input
                            required
                            type="tel"
                            value={regPhone}
                            onChange={(e) => {
                              setRegPhone(e.target.value.replace(/[^0-9+\- ]/g, ''));
                              setAvailHints((p) => ({ ...p, phone: undefined }));
                            }}
                            onBlur={() => regPhone && checkFieldAvailability('phone')}
                            placeholder="10+ digit mobile number"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1 gap-1">
                            <label className="font-bold text-slate-700 dark:text-slate-200">
                              Unique Email Address *
                            </label>
                            {availHints.email !== undefined && (
                              <span className={availHints.email ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                {availHints.email ? 'Unique ✓' : 'Already Registered'}
                              </span>
                            )}
                          </div>
                          <input
                            required
                            type="email"
                            value={regEmail}
                            onChange={(e) => {
                              setRegEmail(e.target.value);
                              setAvailHints((p) => ({ ...p, email: undefined }));
                            }}
                            onBlur={() => regEmail && checkFieldAvailability('email')}
                            placeholder="you@example.com"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            City &amp; State
                          </label>
                          <input
                            value={regCityState}
                            onChange={(e) => setRegCityState(e.target.value)}
                            maxLength={80}
                            placeholder="e.g. Indore, MP"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            {joinTrack === 'earning_plan' ? 'Sponsor ID (Required) *' : 'Sponsor ID (Optional +150 Coins)'}
                          </label>
                          <input
                            required={joinTrack === 'earning_plan'}
                            value={pendingSponsor}
                            onChange={(e) =>
                              onChangePendingSponsor(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16))
                            }
                            placeholder="e.g. PLAYERRK01"
                            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                          />
                        </div>
                      </div>

                      {joinTrack === 'earning_plan' && (
                        <div className="p-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-3">
                          <div className="font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                            Select Earning Plan (Plan 01 – Plan 07)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {paidPlans.map((plan) => {
                              const active = currentSelectedPaid.id === plan.id;
                              return (
                                <button
                                  key={plan.id}
                                  type="button"
                                  onClick={() => onSelectPlanId(plan.id)}
                                  className={`p-2 rounded-xl border text-left transition-all ${
                                    active
                                      ? 'border-amber-500 bg-amber-500/20 ring-1 ring-amber-500'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                                  }`}
                                >
                                  <div className="text-[10px] font-black text-amber-600 dark:text-amber-400">
                                    {plan.code}
                                  </div>
                                  <div className="text-[11px] font-bold rgs-wrap-safe">{plan.name}</div>
                                  <div className="text-xs font-mono-num font-black mt-0.5">
                                    ₹{plan.priceInr}{' '}
                                    <span className="text-[10px] text-emerald-500">
                                      (₹{plan.payoutInr})
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                              Official RGS UPI:{' '}
                              <strong className="font-mono-num text-slate-900 dark:text-white">
                                {systemConfig.officialUpiId}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyOfficialUpi}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold"
                            >
                              {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedUpi ? 'Copied' : 'Copy UPI'}</span>
                            </button>
                          </div>

                          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span className="rgs-wrap-safe">
                              अपना <strong>UPI ID</strong> बिल्कुल सही भरें ताकि आपके रेफरल पेआउट समय पर मिलें।
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block font-bold mb-1">Your Payout UPI ID *</label>
                              <input
                                required
                                value={regUpiAddress}
                                onChange={(e) => setRegUpiAddress(e.target.value)}
                                placeholder="e.g. yourname@okicici"
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                              />
                            </div>
                            <div>
                              <label className="block font-bold mb-1">Payment UTR / Transaction Ref</label>
                              <input
                                value={regPaymentRef}
                                onChange={(e) => setRegPaymentRef(e.target.value)}
                                placeholder="12-digit UTR (if already paid)"
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {(regError || signInError) && (
                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 space-y-2.5 rgs-wrap-safe">
                          <div>{regError || signInError}</div>
                          {regSyncPending && (
                            <button
                              type="button"
                              onClick={handleRetrySyncDraft}
                              disabled={regBusy}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Retry Cloud Sync Now</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setRegStep(1)}
                          className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
                        >
                          ← Back
                        </button>
                        <button
                          type="submit"
                          disabled={regBusy}
                          className="rgs-btn-3d rgs-btn-3d-active flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {regBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>
                            {regBusy
                              ? 'Creating & Syncing Account...'
                              : joinTrack === 'free_gaming'
                                ? 'Create Account & Activate Free Pass'
                                : `Create Account & Submit ${currentSelectedPaid.code}`}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 4: ADMIN CONTROL PASSWORD GATE                         */}
      {/* ============================================================ */}
      {activeModal === 'admin' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="RGS Admin Control"
        >
          <form
            onSubmit={handleAdminPasswordSubmit}
            className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-amber-500/40 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-500 shrink-0" />
                <h2 className="text-base sm:text-lg font-extrabold">RGS Admin Control Center</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdminPassword('');
                  setAdminError('');
                  onClearSignInError?.();
                  setActiveModal(null);
                }}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close Admin Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
              Enter the Admin Password to unlock and open the Admin Panel.
            </p>

            {(adminError || signInError) && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 rgs-wrap-safe">
                {adminError || signInError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Admin Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type={showAdminPass ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    if (adminError) setAdminError('');
                  }}
                  placeholder="Enter Admin Password"
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showAdminPass ? 'Hide admin password' : 'Show admin password'}
                >
                  {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={adminBusy}
              className="rgs-btn-3d rgs-btn-3d-active w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {adminBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{adminBusy ? 'Unlocking Admin Panel...' : 'Unlock Admin Panel'}</span>
            </button>
          </form>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 5: NEW VISITOR INTERACTIVE GUIDE                       */}
      {/* ============================================================ */}
      {activeModal === 'visitor' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="New Visitor Guide"
        >
          <div className="w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-cyan-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-cyan-500 shrink-0" />
                <h2 className="text-base sm:text-lg font-extrabold">RGS New Visitor Guide</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close Visitor Guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'plans', label: 'All 7 RGS Plans' },
                    { id: 'free_gaming', label: 'Free Gaming ₹0' },
                    { id: 'party_voice', label: 'Games & Voice Rooms' },
                    { id: 'typing', label: 'EN/Hindi Typing' },
                    { id: 'calculator', label: 'Payout Calculator' },
                    { id: 'verify_sponsor', label: 'Verify Sponsor ID' },
                  ] as { id: VisitorTopic; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVisitorTopic(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      visitorTopic === t.id
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {visitorTopic === 'plans' && (
                <div className="space-y-2.5">
                  {paidPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold">
                          <span className="text-amber-500">{plan.code}</span> · {plan.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 rgs-wrap-safe">
                          {plan.perks.join(' · ')}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-black font-mono-num">₹{plan.priceInr}</div>
                        <div className="text-[11px] font-bold text-emerald-500">
                          ₹{plan.payoutInr} Payout
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {visitorTopic === 'free_gaming' && (
                <div className="p-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 space-y-3 text-xs">
                  <div className="text-sm font-extrabold text-cyan-600 dark:text-cyan-400">
                    Free Gaming Pass (₹0) — Zero Wait!
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                    Start immediately with your permanent RGS User ID (`PLAYERRK...`), personal 6-digit Voice Room, and 3D Avatar. Play Ludo, Draw &amp; Guess, Who&apos;s the Spy, Space Werewolf, Bingo, and Typing Rainaksh without paying anything.
                  </p>
                  <button
                    type="button"
                    onClick={() => openJoinPopup('free_gaming')}
                    className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold"
                  >
                    Create Free Gaming Account
                  </button>
                </div>
              )}

              {visitorTopic === 'party_voice' && (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs">
                  <div className="text-sm font-extrabold">Real-Time Party Games &amp; 8-Seat 3D/4D Voice Rooms</div>
                  <p className="text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                    Every RGS account receives an automatic numeric Voice Room ID with 8 mic seats, 2-player 3D/4D kiss/hug/fight actions, DJ Song Playlist, Gift Combo Cashback, and Guild squads.
                  </p>
                </div>
              )}

              {visitorTopic === 'typing' && (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs">
                  <div className="text-sm font-extrabold">English &amp; Hindi Typing Rainaksh</div>
                  <p className="text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                    Practice beginner to pro lessons in English &amp; Hindi, race players live for WPM records, and defeat Typing Bosses to earn Coins &amp; Badges.
                  </p>
                </div>
              )}

              {visitorTopic === 'calculator' && (
                <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <Calculator className="w-4 h-4 text-amber-500" />
                    <span>Live RGS Payout Calculator</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Choose Plan</label>
                      <select
                        value={calcPlanId}
                        onChange={(e) => setCalcPlanId(e.target.value as RgsPlanId)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                      >
                        {paidPlans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name} (₹{p.priceInr} → ₹{p.payoutInr})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Direct Referrals ({calcReferrals})</label>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={calcReferrals}
                        onChange={(e) => setCalcReferrals(Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-500">Estimated Instant Direct Payout</span>
                    <span className="text-xl font-black font-mono-num text-emerald-500">
                      ₹{calcDirectTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {visitorTopic === 'verify_sponsor' && (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
                  <div className="font-extrabold text-sm">Check Sponsor ID Format</div>
                  <input
                    value={sponsorCheckInput}
                    onChange={(e) => setSponsorCheckInput(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                    maxLength={16}
                    placeholder="Enter Sponsor ID e.g. PLAYERRK01"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                  {sponsorCheckInput && (
                    <div className={`font-semibold rgs-wrap-safe ${sponsorFormatValid ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {sponsorFormatValid
                        ? `Valid Sponsor ID format ("${sponsorCheckInput.toUpperCase()}").`
                        : 'Sponsor ID must be 3–16 alphanumeric characters without spaces.'}
                    </div>
                  )}
                  {sponsorFormatValid && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangePendingSponsor(sponsorCheckInput);
                        openJoinPopup('earning_plan');
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold"
                    >
                      Use This Sponsor ID &amp; Register
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 6: MORE SYSTEM MENU WITH SEARCH                        */}
      {/* ============================================================ */}
      {activeModal === 'more' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="RGS System Menu"
        >
          <div className="w-full max-w-3xl rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RGSBrandLogo variant="inline" />
                <span className="text-xs font-bold text-slate-500">System Directory</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close System Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={moreSearch}
                  onChange={(e) => setMoreSearch(e.target.value)}
                  placeholder="Search RGS plans, calculator, UPI rules, typing, support..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5 space-y-1.5">
                  {filteredMoreItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMoreId(item.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${
                        selectedMoreId === item.id
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="text-xs font-bold rgs-wrap-safe">{item.title}</div>
                      <div className="text-[11px] text-slate-500 rgs-wrap-safe">{item.subtitle}</div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setTrustModalTab('about');
                    }}
                    className="w-full text-left p-3 rounded-xl border border-cyan-500/30 bg-cyan-500/5 text-xs font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>Open About, Products, Contact &amp; Legal Center</span>
                  </button>
                </div>

                <div className="md:col-span-7 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
                  {selectedMoreId === 'plans' && (
                    <>
                      <div className="text-sm font-extrabold flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-500" />
                        All 7 RGS Membership Plans
                      </div>
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {paidPlans.map((p) => (
                          <div key={p.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold rgs-wrap-safe">{p.code}: {p.name}</div>
                              <div className="text-[11px] text-slate-500 rgs-wrap-safe">{p.perks[0]}</div>
                            </div>
                            <span className="font-mono-num font-black text-amber-500 shrink-0">₹{p.priceInr}</span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => openJoinPopup('earning_plan')}
                        className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold"
                      >
                        Register for an RGS Plan
                      </button>
                    </>
                  )}

                  {selectedMoreId === 'map' && (
                    <div className="space-y-2.5">
                      <div className="text-sm font-extrabold">Live RGS Hangout Map</div>
                      <ArenaMapView darkMode={darkMode} compact />
                    </div>
                  )}

                  {selectedMoreId === 'calculator' && (
                    <div className="space-y-3">
                      <div className="text-sm font-extrabold">Live RGS Payout Calculator</div>
                      <select
                        value={calcPlanId}
                        onChange={(e) => setCalcPlanId(e.target.value as RgsPlanId)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        {paidPlans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name} (₹{p.payoutInr}/referral)
                          </option>
                        ))}
                      </select>
                      <div>
                        <div className="font-semibold mb-1">Referrals: {calcReferrals}</div>
                        <input
                          type="range"
                          min={1}
                          max={100}
                          value={calcReferrals}
                          onChange={(e) => setCalcReferrals(Number(e.target.value))}
                          className="w-full accent-cyan-500"
                        />
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                        <span>Estimated Payout</span>
                        <span className="text-lg font-black text-emerald-500">₹{calcDirectTotal.toLocaleString()}</span>
                      </div>
                    </div>
                  )}

                  {selectedMoreId === 'free_gaming' && (
                    <div className="space-y-3">
                      <div className="text-sm font-extrabold">Free Gaming Pass (₹0)</div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                        Zero cost and zero waiting. Enjoy Ludo, Who&apos;s the Spy, Space Werewolf, Draw &amp; Guess, Voice Rooms, Moments, and WhatsApp-style Status instantly.
                      </p>
                      <button
                        type="button"
                        onClick={() => openJoinPopup('free_gaming')}
                        className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold"
                      >
                        Start Free Gaming
                      </button>
                    </div>
                  )}

                  {selectedMoreId === 'typing' && (
                    <div className="space-y-2">
                      <div className="text-sm font-extrabold">English &amp; Hindi Typing Rainaksh</div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                        Register or Login to access full bilingual Typing Lessons, Speed Races, and Boss Battles synced to your RGS Identity Card.
                      </p>
                    </div>
                  )}

                  {selectedMoreId === 'notice' && (
                    <div className="space-y-3">
                      <div className="text-sm font-extrabold">Official RGS Notice Board</div>
                      <p className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rgs-wrap-safe">
                        {systemConfig.noticeBanner}
                      </p>
                      <div className="text-slate-500 rgs-wrap-safe">
                        Official Receiving UPI ID: <strong className="font-mono-num text-slate-900 dark:text-white">{systemConfig.officialUpiId}</strong>
                      </div>
                    </div>
                  )}

                  {selectedMoreId === 'safety' && (
                    <div className="space-y-2">
                      <div className="text-sm font-extrabold">Safety &amp; UPI Guidelines</div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                        Double-check your UPI ID before submitting a Plan registration. Every member gets a permanent User ID, cross-device cloud sync, and Room ID.
                      </p>
                    </div>
                  )}

                  {selectedMoreId === 'support' && (
                    <div className="space-y-2">
                      <div className="text-sm font-extrabold flex items-center gap-1.5">
                        <HelpCircle className="w-4 h-4 text-cyan-500" />
                        24x7 RGS Support
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                        Support Email: <strong>{systemConfig.supportContact}</strong>
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                        Telegram: <strong>{systemConfig.telegramUsername}</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          setTrustModalTab('contact');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold"
                      >
                        Open Contact &amp; Telegram Form
                      </button>
                    </div>
                  )}

                  {selectedMoreId === 'legal' && (
                    <div className="space-y-2.5">
                      <div className="text-sm font-extrabold">Company, Privacy, Terms &amp; Disclaimer</div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed rgs-wrap-safe">
                        View our complete About Us profile, Products &amp; Services breakdown, FAQ, Google AdSense Privacy Policy, Terms &amp; Conditions, and Disclaimer.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          setTrustModalTab('privacy');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-extrabold"
                      >
                        Open Trust &amp; Legal Center
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Public Trust, About Us, Products, Contact/Telegram, FAQ, Privacy, Terms, Disclaimer Modal */}
      <TrustAndLegalModal
        open={trustModalTab !== null}
        initialTab={trustModalTab || 'about'}
        systemConfig={systemConfig}
        superAdminPhoto={superAdminPhoto}
        onClose={() => setTrustModalTab(null)}
      />
    </div>
  );
};
