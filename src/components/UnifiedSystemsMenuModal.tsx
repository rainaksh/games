import React, { useState } from 'react';
import {
  Award,
  CalendarCheck,
  Check,
  Compass,
  Copy,
  Gamepad2,
  HardDrive,
  Keyboard,
  MapPin,
  Mic,
  Palette,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PartyGameType, PlayerProfile } from '../types/ioisplay';
import { RGSBrandLogo } from './RGSBrandLogo';
import { copyToClipboard } from '../utils/clipboard';
import { audioFx } from '../utils/audioFx';

export type MenuDestination =
  | { kind: 'tab'; tab: 'games' | 'lobby' | 'social' | 'moments' | 'store' | 'map' | 'ranks' | 'tasks' | 'profile' | 'analytics' }
  | { kind: 'game'; game: Exclude<PartyGameType, 'NONE'> }
  | { kind: 'modal'; modal: 'checkin' | 'wallpaper' | 'workspace' | 'upgrade' };

interface UnifiedSystemsMenuModalProps {
  open: boolean;
  player: PlayerProfile;
  isAdmin: boolean;
  onClose: () => void;
  onSelect: (dest: MenuDestination) => void;
}

export const UnifiedSystemsMenuModal: React.FC<UnifiedSystemsMenuModalProps> = ({
  open,
  player,
  isAdmin,
  onClose,
  onSelect,
}) => {
  const [copiedId, setCopiedId] = useState<'code' | 'link' | null>(null);

  if (!open) return null;

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${player.playerCode}`
      : `/?ref=${player.playerCode}`;

  const handleCopy = async (kind: 'code' | 'link', val: string) => {
    const ok = await copyToClipboard(val);
    if (ok) {
      audioFx.coin();
      setCopiedId(kind);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const systems: {
    id: string;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    dest: MenuDestination;
  }[] = [
    {
      id: 'typing',
      title: 'EN / Hindi Typing Rainaksh',
      subtitle: 'Lessons, Speed Races & Boss Fights',
      icon: Keyboard,
      accent: 'text-indigo-500 bg-indigo-500/15',
      dest: { kind: 'game', game: 'TYPING_ARENA' },
    },
    {
      id: 'games',
      title: '12+ Party Mini-Games',
      subtitle: 'Who is the Spy, Ludo, Werewolf & Bingo',
      icon: Gamepad2,
      accent: 'text-amber-500 bg-amber-500/15',
      dest: { kind: 'tab', tab: 'games' },
    },
    {
      id: 'voice',
      title: '8-Seat Voice Rooms',
      subtitle: 'Live party stages, Mic Grab & Gifts',
      icon: Mic,
      accent: 'text-cyan-500 bg-cyan-500/15',
      dest: { kind: 'tab', tab: 'lobby' },
    },
    {
      id: 'weekly',
      title: 'Weekly Rewards & 12 AM Reset',
      subtitle: '7-Day Streak, Coins & Rare Shards',
      icon: CalendarCheck,
      accent: 'text-orange-500 bg-orange-500/15',
      dest: { kind: 'modal', modal: 'checkin' },
    },
    {
      id: 'avatar_store',
      title: '3D Avatar & Room Studio',
      subtitle: 'Craft frames, mounts & 3D decor',
      icon: Sparkles,
      accent: 'text-purple-500 bg-purple-500/15',
      dest: { kind: 'tab', tab: 'store' },
    },
    {
      id: 'wallpaper',
      title: 'Live Wallpaper Customizer',
      subtitle: 'Aurora, Cyber Grid & custom photo',
      icon: Palette,
      accent: 'text-sky-500 bg-sky-500/15',
      dest: { kind: 'modal', modal: 'wallpaper' },
    },
    {
      id: 'ranks_tasks',
      title: 'Leaderboards & Daily Quests',
      subtitle: 'Global rankings, chests & EXP',
      icon: Award,
      accent: 'text-emerald-500 bg-emerald-500/15',
      dest: { kind: 'tab', tab: 'ranks' },
    },
    {
      id: 'social',
      title: 'Chats, DMs & Guilds',
      subtitle: 'Direct messages, BFFs & Families',
      icon: Users,
      accent: 'text-pink-500 bg-pink-500/15',
      dest: { kind: 'tab', tab: 'social' },
    },
    {
      id: 'moments',
      title: 'Moments & Status Feed',
      subtitle: 'Posts, stories & community highlights',
      icon: Compass,
      accent: 'text-rose-500 bg-rose-500/15',
      dest: { kind: 'tab', tab: 'moments' },
    },
    {
      id: 'map',
      title: 'Live Rainaksh Hangout Map',
      subtitle: 'Explore venues, cafes & squad spots',
      icon: MapPin,
      accent: 'text-teal-500 bg-teal-500/15',
      dest: { kind: 'tab', tab: 'map' },
    },
    {
      id: 'workspace',
      title: 'Google Drive & Docs Sync',
      subtitle: 'Save notes & sheets to Workspace',
      icon: HardDrive,
      accent: 'text-emerald-600 bg-emerald-500/15',
      dest: { kind: 'modal', modal: 'workspace' },
    },
    {
      id: 'profile_admin',
      title: isAdmin ? 'Admin Control & Analytics' : 'My Profile & RGS Pass',
      subtitle: isAdmin ? 'Manage users, approvals & config' : 'Bio, streak tracker & upgrade plans',
      icon: isAdmin ? ShieldCheck : UserCheck,
      accent: 'text-amber-600 bg-amber-500/15',
      dest: { kind: 'tab', tab: isAdmin ? 'analytics' : 'profile' },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="RAINAKSH Unified Systems Menu"
    >
      <div className="w-full max-w-3xl rounded-3xl border border-cyan-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Top Banner */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#101c3a] to-[#0b202f] text-white flex items-center justify-between gap-3">
          <RGSBrandLogo
            variant="banner"
            darkSurface
            subtitle="Unified Platform Menu · All Games, Voice, Typing & Controls"
          />
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Close Systems Menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Invite & Sponsor Pass Quick Strip */}
          <div className="p-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                Invite &amp; Add Member Pass (+150 Bonus Coins)
              </div>
              <div className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300 truncate mt-0.5">
                ID: <strong>{player.playerCode}</strong> · @{player.username} · Room #{player.roomId}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('code', player.playerCode)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold min-h-[38px]"
              >
                {copiedId === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-amber-500" />}
                <span>{copiedId === 'code' ? 'Copied ID' : 'Copy ID'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('link', inviteUrl)}
                className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold min-h-[38px]"
              >
                {copiedId === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
              </button>
            </div>
          </div>

          {/* Uniform Multi-Column System Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {systems.map((sys) => {
              const Icon = sys.icon;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    onClose();
                    onSelect(sys.dest);
                  }}
                  className="rgs-btn-3d p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500/60 text-left flex items-start gap-3 min-h-[72px] transition-all"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sys.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                      {sys.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {sys.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
