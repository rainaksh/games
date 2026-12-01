import React, { useState } from 'react';
import { CheckCircle2, Clock, Coins, Flame, Gem, Lock, Sparkles, X } from 'lucide-react';
import { PlayerProfile, WEEKLY_REWARDS } from '../types/ioisplay';
import { claimDailyCheckIn, getDailyCheckInStatus, markWeeklyPopupClaimedLocal } from '../firebase/playerService';
import { useLiveApiTime } from '../services/liveTimeService';
import { audioFx } from '../utils/audioFx';
import { RGSEmblem, RGSWordmark } from './RGSBrandLogo';

interface DailyCheckInModalProps {
  player: PlayerProfile;
  open: boolean;
  onClose: () => void;
  onGoToStore: () => void;
}

export const DailyCheckInModal: React.FC<DailyCheckInModalProps> = ({
  player,
  open,
  onClose,
  onGoToStore,
}) => {
  const [claiming, setClaiming] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const liveTime = useLiveApiTime(open ? 1000 : 30000);

  if (!open) return null;

  const status = getDailyCheckInStatus(player, liveTime.nowMs);
  const shardBalance = player.cosmeticShards ?? 0;

  const handleClaim = async () => {
    if (status.checkedInToday || claiming) return;
    setClaiming(true);
    setFeedback(null);
    try {
      const res = await claimDailyCheckIn(player);
      if (res.ok && res.reward) {
        markWeeklyPopupClaimedLocal(player.uid);
        audioFx.victory();
        const shardPart = res.reward.shards > 0 ? ` + ${res.reward.shards} Rare Shards` : '';
        const framePart = res.nextDay === 7 ? ' + Cobalt Pulse Frame' : '';
        setFeedback({
          ok: true,
          text: `Day ${res.nextDay} claimed! +${res.reward.coins} Coins${shardPart}${framePart}`,
        });
        window.setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        audioFx.error();
        setFeedback({ ok: false, text: res.error || 'Could not claim check-in.' });
      }
    } catch (err) {
      audioFx.error();
      setFeedback({
        ok: false,
        text: err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to claim check-in right now. Please refresh and try again.',
      });
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-checkin-title"
    >
      <div className="relative w-full max-w-md pt-12 my-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2 right-0 z-30 w-9 h-9 rounded-full border-2 border-white/75 bg-slate-900/80 text-white hover:bg-slate-800 flex items-center justify-center shadow-lg transition-colors"
          aria-label="Close check-in dialog"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Celebratory Mascot & Coins Crest */}
        <div className="relative z-20 flex flex-col items-center -mb-5 pointer-events-none select-none">
          <div className="flex items-center gap-1.5 text-[11px] font-black tracking-wider uppercase text-amber-300 drop-shadow mb-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>RAINAKSH GAMING SYSTEM</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </div>
          <div className="relative flex items-end justify-center gap-3 px-6 pt-2 pb-4 rounded-t-full bg-white dark:bg-slate-900 border-t border-x border-amber-200/70 dark:border-slate-700 shadow-md">
            <span className="text-xl drop-shadow" aria-hidden="true">🪙</span>
            <div className="p-1.5 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 shadow-lg ring-4 ring-amber-300/60">
              <RGSEmblem size={34} />
            </div>
            <span className="text-xl drop-shadow" aria-hidden="true">🎁</span>
          </div>
        </div>

        {/* Coral-Orange Weekly Rewards Ribbon Banner */}
        <div className="relative z-20 mx-auto w-[92%] -mb-4">
          <div className="relative py-2.5 px-6 rounded-2xl bg-gradient-to-r from-[#ff8547] via-[#fb7142] to-[#f97316] text-white text-center shadow-lg border border-orange-300/60">
            <h2 id="daily-checkin-title" className="text-lg sm:text-xl font-black tracking-tight drop-shadow-sm">
              Weekly Rewards
            </h2>
            <p className="text-[10px] font-bold text-orange-50/95">
              RGS Daily Streak · Resets at 12:00 AM IST
            </p>
          </div>
        </div>

        {/* Main White/Dark Card */}
        <div className="relative z-10 rounded-[28px] border border-orange-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl pt-8 pb-5 px-4 sm:px-5 space-y-3.5">
          {/* Status & Balances Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 tabular-nums">
                <Flame className="w-3.5 h-3.5" />
                {status.effectiveStreak}/7 Streak
              </span>
              {status.checkedInToday ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Done Today
                </span>
              ) : status.wasReset ? (
                <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-500">
                  Reset to Day 1
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <Sparkles className="w-3 h-3" />
                  Day {status.nextDay} Ready
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 tabular-nums">
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Coins className="w-3.5 h-3.5" />
                {player.coins.toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400">
                <Gem className="w-3.5 h-3.5" />
                {shardBalance.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Live API Time & 12:00 AM Reset Countdown Bar */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>
                {liveTime.isLiveSynced ? 'Live Time' : 'Syncing Time'}: {liveTime.istClock12h} IST
              </span>
            </span>
            <span className="text-orange-600 dark:text-orange-400 font-bold tabular-nums">
              12:00 AM Reset in {liveTime.countdownFormatted}
            </span>
          </div>

          {feedback && (
            <div
              className={`p-2.5 rounded-xl border text-xs font-semibold text-center ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 4-Col Days 1-6 + Double-Wide Day 7 Mystery Gift */}
          <div className="grid grid-cols-4 gap-2">
            {WEEKLY_REWARDS.map((d) => {
              const claimed = status.effectiveClaimedDays.includes(String(d.day));
              const isTodayReady = !status.checkedInToday && status.nextDay === d.day;
              const isGrandDay = d.day === 7;

              if (isGrandDay) {
                return (
                  <div
                    key={d.day}
                    className={`col-span-2 p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                      claimed
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : isTodayReady
                          ? 'border-orange-500 bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md ring-2 ring-orange-400/50'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold">
                        <span>Day 7</span>
                        {claimed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        ) : !isTodayReady ? (
                          <Lock className="w-3 h-3 opacity-60" />
                        ) : null}
                      </div>
                      <div
                        className={`text-xs font-black leading-tight ${
                          isTodayReady ? 'text-white' : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        Mystery Gift
                      </div>
                      <div
                        className={`text-[10px] font-bold tabular-nums ${
                          isTodayReady ? 'text-orange-50' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        +{d.coins}c · +{d.shards} Shards
                      </div>
                      <div
                        className={`text-[9px] font-semibold truncate ${
                          isTodayReady ? 'text-white/95' : 'text-cyan-600 dark:text-cyan-400'
                        }`}
                      >
                        + Cobalt Frame
                      </div>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-2xl shadow-inner shrink-0">
                      🎁
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={d.day}
                  className={`p-2.5 rounded-2xl border text-center transition-all flex flex-col items-center justify-between gap-1 ${
                    claimed
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : isTodayReady
                        ? 'border-orange-500 bg-gradient-to-b from-[#ff8a47] to-[#fb7142] text-white shadow-md ring-2 ring-orange-400/40'
                        : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[11px] font-bold">
                    <span className={isTodayReady ? 'text-white' : claimed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                      Day {d.day}
                    </span>
                    {claimed && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                  </div>

                  {/* Crisp Gold Coin Emblem */}
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shadow-inner border-2 ${
                      isTodayReady
                        ? 'bg-amber-300 border-amber-100 text-amber-900'
                        : claimed
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-500'
                          : 'bg-amber-400/25 border-amber-400/60 text-amber-500'
                    }`}
                  >
                    <Coins className="w-4 h-4" />
                  </div>

                  <div className="tabular-nums">
                    <div
                      className={`text-xs font-extrabold ${
                        isTodayReady ? 'text-white' : 'text-orange-600 dark:text-orange-400'
                      }`}
                    >
                      +{d.coins}
                    </div>
                    {d.shards > 0 && (
                      <div
                        className={`text-[9px] font-bold ${
                          isTodayReady ? 'text-orange-50' : 'text-purple-500'
                        }`}
                      >
                        +{d.shards} Shard{d.shards > 1 ? 's' : ''}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Primary Orange Pill Claim Button */}
          <button
            type="button"
            disabled={status.checkedInToday || claiming}
            onClick={handleClaim}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#ff8a47] via-[#fb7142] to-[#f97316] hover:brightness-105 text-white font-black text-sm shadow-lg disabled:opacity-55 disabled:cursor-not-allowed transition-all"
          >
            {status.checkedInToday
              ? 'Checked In Today'
              : claiming
                ? 'Claiming Reward...'
                : `Claim Day ${status.nextDay} Reward`}
          </button>

          {/* Secondary Strip: Craft Cosmetics & Brand */}
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToStore();
              }}
              className="inline-flex items-center gap-1.5 text-purple-600 dark:text-purple-400 font-bold hover:underline"
            >
              <Gem className="w-3.5 h-3.5" />
              Craft Cosmetics ({shardBalance} Shards)
            </button>
            <RGSWordmark size="xs" />
          </div>
        </div>
      </div>
    </div>
  );
};
