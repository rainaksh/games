import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  HelpCircle,
  Mail,
  MapPin,
  Package,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  isSafeHttpUrl,
  PlayerProfile,
  RGS_PLANS_CATALOG,
  RgsSystemConfig,
  TOKEN_CURRENCY_PACKS,
} from '../types/ioisplay';
import { submitSupportInquiry } from '../firebase/authPortalService';
import { RGSEmblem } from './RGSBrandLogo';
import { audioFx } from '../utils/audioFx';
import { RGS_MEDIA } from '../assets/mediaCatalog';

export type TrustPageTab =
  | 'about'
  | 'products'
  | 'contact'
  | 'faq'
  | 'privacy'
  | 'terms'
  | 'disclaimer';

interface TrustAndLegalModalProps {
  open: boolean;
  initialTab?: TrustPageTab;
  systemConfig: RgsSystemConfig;
  player?: PlayerProfile | null;
  superAdminPhoto?: string;
  onClose: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'What is the difference between Free Gaming Pass (₹0) and RGS Plans (01–07)?',
    a: 'Free Gaming Pass (₹0) activates immediately upon registration and unlocks all 12+ multiplayer games, 3D/4D voice rooms, and bilingual typing. Plans 01–07 (₹10–₹999) include skill/learning bundles and Admin-verified referral payouts sent directly to your registered UPI ID.',
  },
  {
    q: 'How do I recover my forgotten User ID, Username, or Password?',
    a: 'Open the Login screen and click "Forgot ID / Username / Password". Enter your registered Mobile Number, Email, User ID, or Username, answer your Security Question to view your permanent User ID & Username immediately, and trigger a password reset link.',
  },
  {
    q: 'Why can a Mobile Number or Email only be used once?',
    a: 'Every RAINAKSH GAMING SYSTEM (RGS) account enforces strict global uniqueness for Mobile Numbers, Emails, User IDs, and Usernames so payouts, rankings, and gift ledgers remain fair and secure across all devices.',
  },
  {
    q: 'How do Gift Combo Cashback and Shop Rings / Tokens work?',
    a: 'Sending combo gifts (x2, x5, x10, x30) or rapid-tapping gifts in Voice Rooms automatically returns 10%–25% Coins cashback with an instant alert. Rings, Mounts, Frames, and Token Exchange Packs are available inside the Store tab.',
  },
  {
    q: 'What happens if my Earning Plan submission is marked Rejected?',
    a: 'Your account data is never deleted. Every time you log in, a clear popup explains the exact Admin rejection reason so you can correct your UTR or UPI ID and resubmit right away.',
  },
];

export const TrustAndLegalModal: React.FC<TrustAndLegalModalProps> = ({
  open,
  initialTab = 'about',
  systemConfig,
  player,
  superAdminPhoto,
  onClose,
}) => {
  const [tab, setTab] = useState<TrustPageTab>(initialTab);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Contact form state
  const [contactName, setContactName] = useState(player?.displayName || '');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTelePhone, setContactTelePhone] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [contactNotice, setContactNotice] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const tgUsername = systemConfig.telegramUsername || '@RainakshGamingSystem';
  const rawTgUrl = systemConfig.telegramUrl || `https://t.me/${tgUsername.replace(/^@/, '')}`;
  const tgHref = isSafeHttpUrl(rawTgUrl) ? rawTgUrl : 'https://t.me/RainakshGamingSystem';
  const aboutPhoto = systemConfig.aboutPhotoDataUrl || superAdminPhoto || '';

  const tabs: { id: TrustPageTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'about', label: 'About Us', icon: Building2 },
    { id: 'products', label: 'Products & Plans', icon: Package },
    { id: 'contact', label: 'Contact Us', icon: Mail },
    { id: 'faq', label: 'FAQ', icon: HelpCircle },
    { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
    { id: 'terms', label: 'Terms & Conditions', icon: FileText },
    { id: 'disclaimer', label: 'Disclaimer', icon: AlertTriangle },
  ];

  const handleSendContactForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingMsg) return;
    setContactNotice(null);

    if (!player?.uid) {
      // Visitor before login: open email client or guide to Telegram for immediate support
      const mailto = `mailto:${encodeURIComponent(systemConfig.supportContact || 'santosh09patidar@gmail.com')}?subject=${encodeURIComponent(
        contactSubject || 'RGS Support Inquiry'
      )}&body=${encodeURIComponent(
        `Name: ${contactName}\nTelegram/Phone: ${contactTelePhone}\n\n${contactMsg}`
      )}`;
      window.location.href = mailto;
      setContactNotice({
        ok: true,
        text: 'Opened your email app to send directly to RGS Support. Logged-in users can also save tickets directly to Admin Panel.',
      });
      return;
    }

    setSendingMsg(true);
    try {
      const res = await submitSupportInquiry({
        uid: player.uid,
        name: contactName || player.displayName,
        email: contactEmail,
        telegramOrPhone: contactTelePhone,
        subject: contactSubject,
        message: contactMsg,
      });
      if (res.ok) {
        audioFx.victory();
        setContactNotice({
          ok: true,
          text: 'Your message was sent straight to RGS Admin Support! We will respond via Telegram/Email shortly.',
        });
        setContactSubject('');
        setContactMsg('');
      } else {
        setContactNotice({ ok: false, text: res.error || 'Please fill in all fields.' });
      }
    } catch {
      setContactNotice({ ok: false, text: 'Unable to send inquiry right now. Message us on Telegram.' });
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="RAINAKSH GAMING SYSTEM Trust, About & Legal Center"
    >
      <div className="w-full max-w-4xl rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-950 via-[#101C3B] to-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <RGSEmblem size={28} />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold rgs-wrap-safe">
                RAINAKSH GAMING SYSTEM (RGS) · Information &amp; Legal Hub
              </h2>
              <p className="text-[11px] text-slate-300 rgs-wrap-safe">
                {systemConfig.companyTagline || 'Transparent Gaming, Products, Support & Privacy Compliance'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Information Hub"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile-friendly wrapping navigation tabs (no clipped labels) */}
        <div className="px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setTab(t.id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors ${
                  active
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-cyan-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          {/* 1. ABOUT US */}
          {tab === 'about' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5">
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-amber-500/35 bg-slate-950 shadow-md">
                    <img
                      src={aboutPhoto || RGS_MEDIA.teamStudio}
                      alt={systemConfig.aboutTitle || 'RGS Leadership & Team Studio'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center gap-2 text-white">
                      <RGSEmblem size={24} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          {systemConfig.adminDisplayName || 'RGS Super Admin Team'}
                        </div>
                        <div className="text-[10px] text-slate-300 truncate">
                          Verified Leadership &amp; Community Hub
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-7 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-[11px] font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>हमारे बारे में · About RGS</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white rgs-wrap-safe">
                    {systemConfig.aboutTitle || 'About RAINAKSH GAMING SYSTEM (RGS)'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                    {systemConfig.aboutDescription ||
                      'RAINAKSH GAMING SYSTEM (RGS) brings together 12+ interactive party games, live 3D/4D voice rooms, bilingual English & Hindi typing mastery, social Moments, and transparent skill memberships under one secure roof.'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="font-bold text-slate-900 dark:text-white">Cloud Security</div>
                      <div className="text-[11px] text-slate-500">Per-User UID Isolation &amp; Unique Contact Locks</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="font-bold text-slate-900 dark:text-white">Verified Payouts</div>
                      <div className="text-[11px] text-slate-500">Direct UPI &amp; Admin Sheet Transparency</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. PRODUCTS & SERVICES */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  उत्पाद और सेवाएं · RGS Digital Passes &amp; Plans
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Clear pricing, instant benefits, and transparent referral payout structure.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {RGS_PLANS_CATALOG.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-extrabold text-sm" style={{ color: plan.accent }}>
                        {plan.code} · {plan.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-black tabular-nums">
                        ₹{plan.priceInr}
                      </span>
                    </div>
                    {plan.payoutInr > 0 && (
                      <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Verified Referral Payout: ₹{plan.payoutInr}
                      </div>
                    )}
                    <ul className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="rgs-wrap-safe">
                          • {perk}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Virtual Shop Services: Rings, Mounts &amp; Token Packs
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {TOKEN_CURRENCY_PACKS.map((pk) => (
                    <div
                      key={pk.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                    >
                      <div className="font-bold">
                        {pk.emoji} {pk.name}
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                        {pk.costAmount} {pk.costCurrency} → {pk.badgeText}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. CONTACT US */}
          {tab === 'contact' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 space-y-3">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  संपर्क पेज · Contact Support
                </h3>
                <div className="p-3.5 rounded-2xl border border-sky-500/35 bg-sky-500/10 space-y-1.5 text-xs">
                  <div className="font-bold text-sky-700 dark:text-sky-300">Official Telegram</div>
                  <div className="font-mono-num font-bold text-sm text-slate-900 dark:text-white rgs-wrap-safe">
                    {tgUsername}
                  </div>
                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                  >
                    <span>Message on Telegram</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <Mail className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-bold">Support Email</div>
                      <div className="font-mono-num rgs-wrap-safe text-slate-600 dark:text-slate-300">
                        {systemConfig.supportContact || 'santosh09patidar@gmail.com'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-bold">Office Address</div>
                      <div className="rgs-wrap-safe text-slate-600 dark:text-slate-300">
                        {systemConfig.officeAddress ||
                          'Rainaksh Gaming System HQ, Vijay Nagar, Indore, Madhya Pradesh, India'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSendContactForm}
                className="md:col-span-7 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs"
              >
                <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Send a Support Message
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Your Name *</label>
                    <input
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      maxLength={60}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      maxLength={120}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Telegram / Mobile</label>
                    <input
                      value={contactTelePhone}
                      onChange={(e) => setContactTelePhone(e.target.value)}
                      maxLength={64}
                      placeholder="@username or 10-digit mobile"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Subject *</label>
                    <input
                      required
                      value={contactSubject}
                      onChange={(e) => setContactSubject(e.target.value)}
                      maxLength={100}
                      placeholder="Plan Approval / Account / Bug"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Message *</label>
                  <textarea
                    required
                    rows={3}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    maxLength={1000}
                    placeholder="Write your question or feedback clearly..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                {contactNotice && (
                  <div
                    className={`p-2.5 rounded-xl font-semibold flex items-start gap-1.5 ${
                      contactNotice.ok
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="rgs-wrap-safe">{contactNotice.text}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={sendingMsg}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingMsg ? 'Sending...' : 'Submit Support Message'}</span>
                </button>
              </form>
            </div>
          )}

          {/* 4. FAQ */}
          {tab === 'faq' && (
            <div className="space-y-2.5">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                अक्सर पूछे जाने वाले सवाल · Frequently Asked Questions
              </h3>
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white text-xs sm:text-sm"
                    >
                      <span className="rgs-wrap-safe">{item.q}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 shrink-0 text-cyan-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-slate-800 pt-2 rgs-wrap-safe">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 5. PRIVACY POLICY */}
          {tab === 'privacy' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                गोपनीयता नीति · Privacy Policy &amp; AdSense Disclosure
              </h3>
              <p className="rgs-wrap-safe">
                At <strong>RAINAKSH GAMING SYSTEM (RGS)</strong>, protecting your personal data is our top priority. This policy clearly outlines what information we collect and how advertising partners use cookies.
              </p>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">1. Data We Collect</div>
                <p className="text-xs rgs-wrap-safe">
                  We store your chosen User ID, Username, Display Name, Email Address, Mobile Number, City/State, UPI ID (for optional Earning Plan payouts), encrypted authentication sync blobs, and in-game progress securely in per-user isolated Cloud Firestore records.
                </p>
                <div className="font-bold text-slate-900 dark:text-white pt-1">
                  2. Cookies, Local Storage &amp; Google AdSense Ads
                </div>
                <p className="text-xs rgs-wrap-safe">
                  We use browser cookies and local storage to keep your login session, theme preferences, and incomplete registration checkpoints safe across reloads. Third-party vendors, including <strong>Google AdSense</strong>, may use cookies (such as the DoubleClick DART cookie) to serve relevant advertisements based on your prior visits to this platform or other websites.
                </p>
                <p className="text-xs rgs-wrap-safe">
                  Users may opt out of personalized advertising anytime by visiting{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-600 dark:text-cyan-400 underline font-semibold"
                  >
                    Google Ads Settings
                  </a>{' '}
                  or{' '}
                  <a
                    href="https://www.aboutads.info"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-600 dark:text-cyan-400 underline font-semibold"
                  >
                    aboutads.info
                  </a>
                  .
                </p>
                <div className="font-bold text-slate-900 dark:text-white pt-1">
                  3. Data Retention &amp; Security
                </div>
                <p className="text-xs rgs-wrap-safe">
                  Passwords and security recovery answers are hashed using PBKDF2-SHA256 / Firebase Auth. Private contact fields are accessible strictly to the account owner and verified platform administrators.
                </p>
              </div>
            </div>
          )}

          {/* 6. TERMS & CONDITIONS */}
          {tab === 'terms' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                नियम और शर्तें · Terms &amp; Conditions
              </h3>
              <ul className="space-y-2 text-xs p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <li className="rgs-wrap-safe">
                  <strong>1. Unique Account Policy:</strong> Each member may register only one active identity per unique Mobile Number and Email Address. Duplicate or automated spam accounts may be suspended.
                </li>
                <li className="rgs-wrap-safe">
                  <strong>2. Community Conduct:</strong> Voice rooms, Moments, Guestbooks, and Chats must remain respectful. Harassment, hate speech, or fraudulent payment references (fake UTRs) result in immediate rejection or ban.
                </li>
                <li className="rgs-wrap-safe">
                  <strong>3. Plan &amp; Payout Verification:</strong> All Plan 01–07 activations and referral payouts require valid Sponsor IDs and accurate receiving UPI IDs verified by RGS Admin.
                </li>
                <li className="rgs-wrap-safe">
                  <strong>4. Virtual Currencies:</strong> Gold Coins, Diamonds, Blue/Orange Tokens, Shards, Rings, and BFF badges are virtual in-platform items used for entertainment and social status inside RGS.
                </li>
              </ul>
            </div>
          )}

          {/* 7. DISCLAIMER */}
          {tab === 'disclaimer' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                अस्वीकरण · Platform Disclaimer
              </h3>
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2 text-xs">
                <p className="rgs-wrap-safe">
                  <strong>RAINAKSH GAMING SYSTEM (RGS)</strong> provides skill-based multiplayer party games, educational study resources, typing challenges, and community referral programs for entertainment and digital skill growth.
                </p>
                <p className="rgs-wrap-safe">
                  Virtual Coins, Diamonds, Charm, and Weekly Rewards earned in free party games hold no cash value outside the platform. Referral payouts apply exclusively to Admin-verified optional Plan 01–07 memberships and do not represent guaranteed fixed or passive income.
                </p>
                <p className="rgs-wrap-safe">
                  Users are responsible for verifying all payment details (such as their own receiving UPI ID and UTR) before submitting forms. For assistance, reach out via our official Telegram or Support Email listed under Contact Us.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
