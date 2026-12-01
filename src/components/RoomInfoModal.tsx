import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Crown,
  Gamepad2,
  Radio,
  Users,
  X,
} from 'lucide-react';
import { PartyRoom, PlayerProfile, RoomSeat } from '../types/ioisplay';
import { toggleWatchRoomNotification } from '../firebase/playerService';
import { AvatarFrameBadge } from './AvatarFrameBadge';
import { audioFx } from '../utils/audioFx';

interface RoomInfoModalProps {
  open: boolean;
  room: PartyRoom | null;
  player: PlayerProfile;
  seats?: RoomSeat[];
  onClose: () => void;
  onEnterRoom?: (roomId: string) => void;
}

export const RoomInfoModal: React.FC<RoomInfoModalProps> = ({
  open,
  room,
  player,
  seats = [],
  onClose,
  onEnterRoom,
}) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  if (!open || !room) return null;

  const isWatching = (player.watchedRoomIds || []).includes(room.roomId);
  const occupiedSeats = seats.filter((s) => Boolean(s.occupantUid));

  const handleToggleNotify = async () => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await toggleWatchRoomNotification(player, room.roomId);
      if (res.watched && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => undefined);
      }
      audioFx.tap();
      setNotice(
        res.watched
          ? `Alerts enabled! You will be notified when a friend or guild member joins Room #${room.roomId}.`
          : `Notifications turned off for Room #${room.roomId}.`
      );
    } catch {
      setNotice('Could not update room alert preference. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Room #${room.roomId} Info`}
    >
      <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#101C3B] to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono-num text-amber-400 font-bold">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              <span>Room #{room.roomId}</span>
              <span>· {room.topic}</span>
            </div>
            <h2 className="text-base font-extrabold rgs-wrap-safe mt-0.5">{room.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Room Info"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs">
          {/* Room Metadata */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] text-slate-500 uppercase">Room Host</div>
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1 mt-0.5 rgs-wrap-safe">
                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{room.hostName}</span>
              </div>
              <div className="text-[10px] font-mono-num text-slate-400">{room.hostCode}</div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] text-slate-500 uppercase">Active Game &amp; Charm</div>
              <div className="font-bold text-cyan-600 dark:text-cyan-400 inline-flex items-center gap-1 mt-0.5">
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span>{room.activeGame === 'NONE' ? 'Voice Party' : room.activeGame}</span>
              </div>
              <div className="text-[10px] font-mono-num text-amber-500">
                {(room.charmTotal || 0).toLocaleString()} Charm · {room.onlineCount || 0} Online
              </div>
            </div>
          </div>

          {/* GET NOTIFIED TOGGLE */}
          <div className="p-3.5 rounded-2xl border border-cyan-500/35 bg-cyan-500/10 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                {isWatching ? (
                  <Bell className="w-4 h-4 text-cyan-500 shrink-0" />
                ) : (
                  <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span>Get Notified</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 rgs-wrap-safe">
                Receive an in-app &amp; push alert whenever a friend or guild member joins this active voice room.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isWatching}
              disabled={busy}
              onClick={handleToggleNotify}
              className={`px-3.5 py-2 rounded-xl font-extrabold text-xs transition-all shrink-0 disabled:opacity-50 ${
                isWatching
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
              }`}
            >
              {busy ? 'Saving...' : isWatching ? 'Notifying ON' : 'Notify Me'}
            </button>
          </div>

          {notice && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold flex items-start gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="rgs-wrap-safe">{notice}</span>
            </div>
          )}

          {/* Live Seated Players */}
          {occupiedSeats.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                <span>Seated on Stage ({occupiedSeats.length}/8)</span>
              </div>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                {occupiedSeats.map((s) => (
                  <div
                    key={s.seatIndex}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <AvatarFrameBadge
                      name={s.occupantName}
                      frameId={s.occupantFrame}
                      photoUrl={s.occupantAvatar?.photoDataUrl}
                      size="xs"
                    />
                    <span className="font-semibold text-[11px]">{s.occupantName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {onEnterRoom && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEnterRoom(room.roomId);
              }}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs"
            >
              Enter Voice Room #{room.roomId}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
