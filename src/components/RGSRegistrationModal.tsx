import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gamepad2,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  GenderType,
  PlayerPrivateInfo,
  PlayerProfile,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  RgsSystemConfig,
} from '../types/ioisplay';
import {
  completePlayerRegistration,
  requestPlanUpgrade,
} from '../firebase/playerService';
import { checkPhoneEmailUniqueness } from '../services/adminService';
import { RGSEmblem } from './RGSBrandLogo';
import { audioFx } from '../utils/audioFx';
import { copyToClipboard } from '../utils/clipboard';

interface RGSCompleteRegistrationModalProps {
  player: PlayerProfile;
  privInfo: PlayerPrivateInfo | null;
  authEmail: string;
  systemConfig: RgsSystemConfig;
  initialPlanId: RgsPlanId;
  initialSponsor: string;
  onSignOut: () => void;
}

export const RGSCompleteRegistrationModal: React.FC<RGSCompleteRegistrationModalProps> = ({
  player,
  privInfo,
  authEmail,
  systemConfig,
  initialPlanId,
  initialSponsor,
  onSignOut,
}) => {
  const paidPlans = useMemo(
    () => RGS_PLANS_CATALOG.filter((p) => p.id !== 'free_gaming'),
    []
  );

  const [planId, setPlanId] = useState<RgsPlanId>(initialPlanId || 'free_gaming');
  const [fullName, setFullName] = useState(player.displayName || '');
  const [username, setUsername] = useState(player.username || '');
  const [phone, setPhone] = useState(privInfo?.phone || '');
  const [email, setEmail] = useState(privInfo?.email || authEmail || '');
  const [gender, setGender] = useState<GenderType>(player.gender || 'other');
  const [cityState, setCityState] = useState(privInfo?.cityState || player.country || 'India');
  const [sponsorInput, setSponsorInput] = useState(player.sponsorId || initialSponsor || '');
  const [upiAddress, setUpiAddress] = useState(privInfo?.upiAddress || '');
  const [paymentRef, setPaymentRef] = useState(privInfo?.paymentRef || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [phoneCheckMsg, setPhoneCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [emailCheckMsg, setEmailCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isPaidPlan = planId !== 'free_gaming';
  const selectedPlan = RGS_PLANS_CATALOG.find((p) => p.id === planId) || RGS_PLANS_CATALOG[0];

  const handleVerifyPhoneBlur = async (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (digits.length < 10) {
      setPhoneCheckMsg(null);
      return;
    }
    const res = await checkPhoneEmailUniqueness({ phone: digits, excludeUid: player.uid });
    setPhoneCheckMsg(
      res.phoneAvailable
        ? { ok: true, text: 'Unique Mobile verified' }
        : { ok: false, text: res.error || 'Already linked to another RGS account' }
    );
  };

  const handleVerifyEmailBlur = async (val: string) => {
    const clean = val.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setEmailCheckMsg(null);
      return;
    }
    const res = await checkPhoneEmailUniqueness({ email: clean, excludeUid: player.uid });
    setEmailCheckMsg(
      res.emailAvailable
        ? { ok: true, text: 'Unique Email verified' }
        : { ok: false, text: res.error || 'Already linked to another RGS account' }
    );
  };

  const handleCopyOfficialUpi = async () => {
    const ok = await copyToClipboard(systemConfig.officialUpiId);
    if (ok) {
      audioFx.tap();
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const uniqueness = await checkPhoneEmailUniqueness({
        phone,
        email,
        excludeUid: player.uid,
      });
      if (!uniqueness.ok) {
        audioFx.error();
        setError(uniqueness.error || 'Mobile number or Email already exists on another device.');
        return;
      }

      const res = await completePlayerRegistration(player, privInfo, {
        fullName,
        username,
        phone,
        email,
        upiAddress,
        paymentRef,
        cityState,
        sponsorInput,
        planId,
        gender,
      });
      if (res.ok) {
        audioFx.victory();
      } else {
        audioFx.error();
        setError(res.error || 'Could not complete registration. Please check all fields.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Complete RAINAKSH GAMING SYSTEM (RGS) Registration"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#101C3B] to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RGSEmblem size={28} />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                Complete Your RAINAKSH GAMING SYSTEM (RGS) Account
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                One-time setup · Syncs automatically across every phone &amp; PC
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Account</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* Locked Auto-Assigned Unique IDs */}
          <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Permanent User ID (Locked)
              </div>
              <div className="font-mono-num font-black text-amber-500 mt-0.5">
                {player.playerCode}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Personal Room ID (Locked)
              </div>
              <div className="font-mono-num font-black text-cyan-500 mt-0.5">
                #{player.roomId}
              </div>
            </div>
          </div>

          {/* Account Mode Choice */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Select Account Track
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!systemConfig.allowFreeGaming}
                onClick={() => setPlanId('free_gaming')}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  planId === 'free_gaming'
                    ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                    <Gamepad2 className="w-4 h-4" /> Free Gaming Pass
                  </span>
                  <span className="text-emerald-500">₹0 · Instant</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Activates immediately. No Admin approval needed.
                </div>
              </button>

              <button
                type="button"
                disabled={!systemConfig.allowEarningPlans}
                onClick={() => {
                  if (planId === 'free_gaming') setPlanId('plan_01');
                }}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  isPaidPlan
                    ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Crown className="w-4 h-4" /> Earning Plan (01–07)
                  </span>
                  <span className="text-amber-500">₹10 – ₹999</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Requires Sponsor ID, UPI ID &amp; Admin payment verification.
                </div>
              </button>
            </div>
          </div>

          {isPaidPlan && (
            <div className="p-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Choose Earning Plan</label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value as RgsPlanId)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  {paidPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name} — ₹{p.priceInr} (₹{p.payoutInr} Instant Payout)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <span>
                  Pay <strong>₹{selectedPlan.priceInr}</strong> to Official UPI:{' '}
                  <strong className="font-mono-num text-amber-600 dark:text-amber-400">
                    {systemConfig.officialUpiId}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleCopyOfficialUpi}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold"
                >
                  {copiedUpi ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedUpi ? 'Copied' : 'Copy UPI'}
                </button>
              </div>
            </div>
          )}

          {/* Core Identity Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Full Name *</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={40}
                required
                placeholder="Your full name"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Unique Username * (3–16 alphanumeric)</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                maxLength={16}
                required
                placeholder="UniqueUsername"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Unique Mobile Number * (10+ digits)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, '').slice(0, 15));
                  setPhoneCheckMsg(null);
                }}
                onBlur={(e) => handleVerifyPhoneBlur(e.target.value)}
                required
                placeholder="10-digit WhatsApp / Mobile No"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
              {phoneCheckMsg && (
                <div
                  className={`mt-1 text-[11px] font-semibold ${
                    phoneCheckMsg.ok ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {phoneCheckMsg.text}
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold mb-1">Unique Email Address *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailCheckMsg(null);
                }}
                onBlur={(e) => handleVerifyEmailBlur(e.target.value)}
                maxLength={120}
                required
                placeholder="you@gmail.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
              />
              {emailCheckMsg && (
                <div
                  className={`mt-1 text-[11px] font-semibold ${
                    emailCheckMsg.ok ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {emailCheckMsg.text}
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderType)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">City / State</label>
              <input
                value={cityState}
                onChange={(e) => setCityState(e.target.value)}
                maxLength={80}
                placeholder="e.g. Indore, MP"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          {/* Sponsor ID & UPI ID */}
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">
                Sponsor ID {isPaidPlan ? '* (Required for Earning Plan)' : '(Optional)'}
              </label>
              {player.sponsorId ? (
                <div className="px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                  Locked Sponsor ID: {player.sponsorId}
                </div>
              ) : (
                <input
                  value={sponsorInput}
                  onChange={(e) => setSponsorInput(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                  maxLength={16}
                  required={isPaidPlan}
                  placeholder="Enter valid Sponsor ID e.g. PLAYERRK01"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <strong>चेतावनी / Important Notice:</strong> अपना <strong>UPI ID या Payment Received Address</strong>{' '}
                जहाँ आप पेमेंट प्राप्त करना चाहते हैं, बिल्कुल सही-सही भरें। गलत UPI ID डालने पर रेफरल पेआउट अटक सकता है।
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">
                  Your UPI ID / Payment Received Address {isPaidPlan ? '*' : '(Optional)'}
                </label>
                <input
                  value={upiAddress}
                  onChange={(e) => setUpiAddress(e.target.value)}
                  maxLength={120}
                  required={isPaidPlan}
                  placeholder="e.g. yourname@okaxis / 9876543210@ybl"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              </div>

              {isPaidPlan && (
                <div>
                  <label className="block font-bold mb-1">
                    Payment UTR / Transaction Reference ID
                  </label>
                  <input
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    maxLength={80}
                    placeholder="Enter 12-digit UTR or Ref No"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-3.5 px-4 rounded-xl font-extrabold text-sm transition-all disabled:opacity-50 ${
              isPaidPlan
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
            }`}
          >
            {submitting
              ? 'Verifying & Saving to RGS Cloud...'
              : isPaidPlan
                ? `Submit ${selectedPlan.code} Registration for Admin Approval`
                : 'Activate Free Gaming Pass Now (₹0)'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface RGSPlanUpgradeModalProps {
  open: boolean;
  player: PlayerProfile;
  privInfo: PlayerPrivateInfo | null;
  systemConfig: RgsSystemConfig;
  onClose: () => void;
}

export const RGSPlanUpgradeModal: React.FC<RGSPlanUpgradeModalProps> = ({
  open,
  player,
  privInfo,
  systemConfig,
  onClose,
}) => {
  const paidPlans = useMemo(
    () => RGS_PLANS_CATALOG.filter((p) => p.id !== 'free_gaming'),
    []
  );

  const defaultPlan =
    (paidPlans.find((p) => p.id === player.requestedPlanId)?.id as RgsPlanId | undefined) ||
    'plan_01';

  const [planId, setPlanId] = useState<RgsPlanId>(defaultPlan);
  const [phone, setPhone] = useState(privInfo?.phone || '');
  const [sponsorInput, setSponsorInput] = useState(player.sponsorId || privInfo?.sponsorInput || '');
  const [upiAddress, setUpiAddress] = useState(privInfo?.upiAddress || '');
  const [paymentRef, setPaymentRef] = useState(privInfo?.paymentRef || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  if (!open) return null;

  const selectedPlan = paidPlans.find((p) => p.id === planId) || paidPlans[0];

  const handleCopyUpi = async () => {
    const ok = await copyToClipboard(systemConfig.officialUpiId);
    if (ok) {
      audioFx.tap();
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const uniqueness = await checkPhoneEmailUniqueness({
        phone,
        excludeUid: player.uid,
      });
      if (!uniqueness.ok) {
        audioFx.error();
        setError(uniqueness.error || 'This Mobile Number is already registered to another RGS user.');
        return;
      }

      const res = await requestPlanUpgrade(player, privInfo, {
        planId,
        upiAddress,
        paymentRef,
        phone,
        sponsorInput,
      });
      if (res.ok) {
        audioFx.victory();
        setSuccess(
          `${selectedPlan.code} request submitted! Admin will verify your payment & activate it shortly.`
        );
        window.setTimeout(() => {
          setSuccess('');
          onClose();
        }, 1600);
      } else {
        audioFx.error();
        setError(res.error || 'Could not submit plan request.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upgrade failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade RGS Membership Plan"
    >
      <div className="w-full max-w-lg rounded-3xl border border-amber-500/40 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-extrabold">Upgrade / Activate RGS Earning Plan</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close Upgrade Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">Choose Plan (Plan 01 – Plan 07)</label>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value as RgsPlanId)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {paidPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} — ₹{p.priceInr} (₹{p.payoutInr} Payout)
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2">
            <span>
              Pay <strong>₹{selectedPlan.priceInr}</strong> to Official UPI:{' '}
              <strong className="font-mono-num">{systemConfig.officialUpiId}</strong>
            </span>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
            >
              {copiedUpi ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              {copiedUpi ? 'Copied' : 'Copy UPI'}
            </button>
          </div>

          <div>
            <label className="block font-bold mb-1">Unique Mobile Number *</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 15))}
              required
              placeholder="10+ digit mobile number"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Sponsor ID</label>
            {player.sponsorId ? (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                Locked Sponsor ID: {player.sponsorId}
              </div>
            ) : (
              <input
                value={sponsorInput}
                onChange={(e) => setSponsorInput(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                maxLength={16}
                required
                placeholder="Enter Sponsor ID e.g. PLAYERRK01"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            )}
          </div>

          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>चेतावनी:</strong> अपना सही UPI ID / Payment Received Address भरें जहाँ आप पेमेंट प्राप्त करना चाहते हैं।
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Your UPI ID / Payment Received Address *</label>
            <input
              value={upiAddress}
              onChange={(e) => setUpiAddress(e.target.value)}
              maxLength={120}
              required
              placeholder="e.g. yourname@okaxis"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Payment UTR / Transaction Reference ID *</label>
            <input
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              maxLength={80}
              required
              placeholder="Enter UTR / Payment Transaction Ref"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 font-semibold text-rose-500">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 font-semibold text-emerald-500 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-sm disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : `Submit ${selectedPlan.code} for Admin Approval`}
          </button>
        </form>
      </div>
    </div>
  );
};
