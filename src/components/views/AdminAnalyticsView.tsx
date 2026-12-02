import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Bell,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  AdminAccountVaultEntry,
  computeLeaderboardPoints,
  computePlayerRating,
  DEFAULT_RGS_SYSTEM_CONFIG,
  EXTENDED_SHOP_CATALOG,
  HomePromoSlide,
  ModerationReport,
  MomentPost,
  NotificationPrefs,
  PartyRoom,
  PlayerPrivateInfo,
  PlayerProfile,
  RegistrationSheetRow,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  RgsSystemConfig,
  STORE_CATALOG,
  SupportInquiry,
} from '../../types/ioisplay';
import {
  adminDeleteMoment,
  adminFlagMoment,
  adminGrantCoins,
  adminToggleBan,
  adminToggleMute,
  adminUpdateUserRecord,
  saveRgsSystemConfig,
  syncEncryptedProfile,
} from '../../firebase/playerService';
import {
  adminCreateDemoUserProfile,
  adminSaveProfilePicAndDetails,
  deletePromoSlide,
  savePromoSlide,
  subscribeAllPromoSlidesForAdmin,
  subscribeSupportInquiries,
  updateSupportInquiryStatus,
} from '../../firebase/authPortalService';
import {
  connectGoogleWorkspace,
  getWorkspaceToken,
} from '../../services/googleWorkspaceService';
import {
  autoExportNewRegistrationsToSheet,
  createDedicatedRegistrationSheet,
  fetchDedicatedSheetRecords,
  syncUserRecordBackToSheet,
} from '../../services/registrationSheetService';
import {
  AdminRegisteredUser,
  buildAdminRegisteredUsers,
  checkPhoneEmailUniqueness,
  fetchAllUsers,
  subscribeAllUsers,
  updateUserStatus,
} from '../../services/adminService';
import {
  decryptCredentialWithVaultKey,
  generateStrongPassword,
  provisionTop30RankedProfiles,
  rotateVaultEntryPassword,
  verifyPasswordPBKDF2,
} from '../../firebase/adminVaultService';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { RGSEmblem, RGSWordmark } from '../RGSBrandLogo';
import { audioFx } from '../../utils/audioFx';
import { copyToClipboard } from '../../utils/clipboard';

interface AdminAnalyticsViewProps {
  player: PlayerProfile;
  isAdmin: boolean;
  allPlayers: PlayerProfile[];
  rooms: PartyRoom[];
  notifPrefs: NotificationPrefs;
  onUpdatePrefs: (prefs: NotificationPrefs) => void;
  systemConfig?: RgsSystemConfig;
  onUnlockAdmin?: (password: string) => Promise<{ ok: boolean; error?: string }>;
}

type AdminSectionTab = 'approvals' | 'users' | 'profiles_slider' | 'system' | 'vault_analytics';

function compressImagePreservingAspect(
  file: File,
  maxDimension: number,
  quality: number,
  maxBytes = 205000
): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupt image format.'));
      img.onload = () => {
        const natW = Math.max(1, img.naturalWidth || img.width);
        const natH = Math.max(1, img.naturalHeight || img.height);
        let targetMax = maxDimension;
        let q = quality;
        let bestDataUrl = '';

        // Iteratively fit under maxBytes without corrupting base64 by slicing strings mid-stream
        for (let attempt = 0; attempt < 8; attempt++) {
          const scale = Math.min(1, targetMax / Math.max(natW, natH));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(natW * scale));
          canvas.height = Math.max(1, Math.round(natH * scale));
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          bestDataUrl = canvas.toDataURL('image/jpeg', q);
          if (bestDataUrl.length <= maxBytes) break;
          q = Math.max(0.32, q - 0.1);
          if (attempt >= 2) {
            targetMax = Math.round(targetMax * 0.78);
          }
        }

        if (bestDataUrl.length > maxBytes) {
          reject(new Error(`Image still exceeds ${Math.round(maxBytes / 1024)}KB after compression. Please pick a smaller image.`));
          return;
        }

        resolve({
          dataUrl: bestDataUrl,
          naturalWidth: natW,
          naturalHeight: natH,
        });
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  });
}

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  player,
  isAdmin,
  allPlayers,
  rooms,
  notifPrefs,
  onUpdatePrefs,
  systemConfig,
  onUnlockAdmin,
}) => {
  const [adminTab, setAdminTab] = useState<AdminSectionTab>('approvals');
  const [unlockPassInput, setUnlockPassInput] = useState('');
  const [showUnlockPass, setShowUnlockPass] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [flaggedMoments, setFlaggedMoments] = useState<MomentPost[]>([]);
  const [vaultEntries, setVaultEntries] = useState<Record<string, AdminAccountVaultEntry>>({});
  const [adminUsers, setAdminUsers] = useState<AdminRegisteredUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Approvals, Users Sheet, Rejection Prompt & Google Sheets Sync
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});
  const [approvalBusyUid, setApprovalBusyUid] = useState('');
  const [statusBusyUid, setStatusBusyUid] = useState('');
  const [rejectingUid, setRejectingUid] = useState('');
  const [rejectReasonDraft, setRejectReasonDraft] = useState('');
  const [sheetSyncing, setSheetSyncing] = useState(false);
  const [syncedSheetUrl, setSyncedSheetUrl] = useState('');
  const [sheetError, setSheetError] = useState('');
  const [liveSheetRows, setLiveSheetRows] = useState<RegistrationSheetRow[]>([]);
  const [loadingSheetRows, setLoadingSheetRows] = useState(false);
  const [sheetAutoStatusNote, setSheetAutoStatusNote] = useState('');
  const [adminFeedback, setAdminFeedback] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<
    'all' | 'pending' | 'active' | 'free_gaming' | 'earning_plan' | 'rejected' | 'banned' | 'duplicates'
  >('all');
  const [editingUid, setEditingUid] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCoins, setEditCoins] = useState(0);
  const [editPlanId, setEditPlanId] = useState('free_gaming');
  const [editAccountType, setEditAccountType] = useState<'free_gaming' | 'earning_plan'>('free_gaming');
  const [editApprovalStatus, setEditApprovalStatus] = useState<'active' | 'pending' | 'rejected'>('active');
  const [editPhone, setEditPhone] = useState('');
  const [editUpi, setEditUpi] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPayRef, setEditPayRef] = useState('');
  const [editAdminNote, setEditAdminNote] = useState('');
  const [editIsMuted, setEditIsMuted] = useState(false);
  const [editIsBanned, setEditIsBanned] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Super Admin & Demo User Profile Studio
  const [selectedProfileUid, setSelectedProfileUid] = useState(player.uid);
  const [profDisplayName, setProfDisplayName] = useState(player.displayName);
  const [profBio, setProfBio] = useState(player.bio || '');
  const [profFrame, setProfFrame] = useState(player.activeFrame || 'frame_gold_crest');
  const [profCountry, setProfCountry] = useState(player.country || 'India');
  const [profCoins, setProfCoins] = useState(player.coins || 0);
  const [profPhoto, setProfPhoto] = useState(player.avatarConfig?.photoDataUrl || '');
  const [profCover, setProfCover] = useState(player.avatarConfig?.coverPhotoDataUrl || '');
  const [profDirty, setProfDirty] = useState(false);
  const [savingProfileStudio, setSavingProfileStudio] = useState(false);
  const [profileStudioMsg, setProfileStudioMsg] = useState('');
  const [profileStudioIsError, setProfileStudioIsError] = useState(false);
  const [showCreateDemo, setShowCreateDemo] = useState(false);
  const [demoDisplayName, setDemoDisplayName] = useState('');
  const [demoUsername, setDemoUsername] = useState('');
  const [demoBio, setDemoBio] = useState('RGS Featured Rainaksh Challenger!');
  const [demoCountry, setDemoCountry] = useState('India');
  const [demoCoins, setDemoCoins] = useState(1500);
  const [demoPhoto, setDemoPhoto] = useState('');
  const [creatingDemo, setCreatingDemo] = useState(false);

  // 7-Photo Home Slider Manager
  const [promoSlidesBySlot, setPromoSlidesBySlot] = useState<Record<number, HomePromoSlide>>({});
  const [promoMetaDrafts, setPromoMetaDrafts] = useState<
    Record<number, { title: string; linkUrl: string }>
  >({});
  const [promoBusySlot, setPromoBusySlot] = useState<number | null>(null);
  const [promoNotice, setPromoNotice] = useState('');
  const [promoIsError, setPromoIsError] = useState(false);

  // Support Inquiries Inbox
  const [supportInquiries, setSupportInquiries] = useState<SupportInquiry[]>([]);

  // Live System Control State (with dirty lock so live snapshots don't overwrite unsaved admin typing)
  const [sysDraft, setSysDraft] = useState<RgsSystemConfig>(
    systemConfig || DEFAULT_RGS_SYSTEM_CONFIG
  );
  const [sysDirty, setSysDirty] = useState(false);
  const [savingSys, setSavingSys] = useState(false);
  const [sysNotice, setSysNotice] = useState('');
  const [sysError, setSysError] = useState('');
  const [syncCheckBusy, setSyncCheckBusy] = useState(false);
  const [syncCheckResult, setSyncCheckResult] = useState<{
    ok: boolean;
    latencyMs: number;
    message: string;
  } | null>(null);

  // Vault Passphrase held strictly in memory (never persisted or hardcoded)
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [unlockedPasswords, setUnlockedPasswords] = useState<Record<string, string>>({});
  const [revealedUids, setRevealedUids] = useState<Record<string, boolean>>({});
  const [provisioning, setProvisioning] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [vaultNotice, setVaultNotice] = useState('');
  const [vaultError, setVaultError] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [rotatingUid, setRotatingUid] = useState('');
  const [customRotatePass, setCustomRotatePass] = useState('');
  const [verifyUid, setVerifyUid] = useState('');
  const [verifyCandidate, setVerifyCandidate] = useState('');
  const [verifyStatus, setVerifyStatus] = useState('');

  const [pushNotice, setPushNotice] = useState('');

  useEffect(() => {
    if (systemConfig && !sysDirty) {
      setSysDraft({ ...DEFAULT_RGS_SYSTEM_CONFIG, ...systemConfig });
    }
  }, [systemConfig, sysDirty]);

  useEffect(() => {
    if (!isAdmin) return;

    setLoadingUsers(true);
    const unsubUsers = subscribeAllUsers(
      (users) => {
        setAdminUsers(users);
        setLoadingUsers(false);
      },
      () => setLoadingUsers(false)
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), where('status', 'in', ['open', 'resolved', 'dismissed']), limit(40)),
      (snap) => {
        setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ModerationReport, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const unsubMoments = onSnapshot(
      query(collection(db, 'moments'), where('isFlagged', 'in', [false, true]), limit(30)),
      (snap) => {
        setFlaggedMoments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MomentPost, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moments')
    );

    const unsubVault = onSnapshot(
      query(collection(db, 'admin_account_vault'), limit(50)),
      (snap) => {
        const next: Record<string, AdminAccountVaultEntry> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as AdminAccountVaultEntry;
        });
        setVaultEntries(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_account_vault')
    );

    const unsubSlides = subscribeAllPromoSlidesForAdmin((map) => {
      setPromoSlidesBySlot(map);
    });

    const unsubInquiries = subscribeSupportInquiries((inqs) => {
      setSupportInquiries(inqs);
    });

    return () => {
      unsubUsers();
      unsubReports();
      unsubMoments();
      unsubVault();
      unsubSlides();
      unsubInquiries();
    };
  }, [isAdmin]);

  const effectiveUsers = useMemo<AdminRegisteredUser[]>(() => {
    if (adminUsers.length > 0) return adminUsers;
    return buildAdminRegisteredUsers(allPlayers, {});
  }, [adminUsers, allPlayers]);

  const effectiveAdminPlayers = useMemo(
    () => effectiveUsers.map((u) => u.player),
    [effectiveUsers]
  );

  const privateMap = useMemo(() => {
    const map: Record<string, PlayerPrivateInfo> = {};
    effectiveUsers.forEach((u) => {
      if (u.priv) map[u.uid] = u.priv;
    });
    return map;
  }, [effectiveUsers]);

  const privateEmails = useMemo(() => {
    const map: Record<string, string> = {};
    effectiveUsers.forEach((u) => {
      if (u.email) map[u.uid] = u.email;
    });
    return map;
  }, [effectiveUsers]);

  const pendingApprovals = useMemo(
    () => effectiveAdminPlayers.filter((p) => p.approvalStatus === 'pending'),
    [effectiveAdminPlayers]
  );

  const duplicateCount = useMemo(
    () => effectiveUsers.filter((u) => u.duplicatePhone || u.duplicateEmail).length,
    [effectiveUsers]
  );

  const filteredDirectory = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return effectiveUsers.filter((row) => {
      const p = row.player;
      const priv = row.priv;
      if (userFilter === 'pending' && p.approvalStatus !== 'pending') return false;
      if (userFilter === 'active' && p.approvalStatus !== 'active') return false;
      if (userFilter === 'rejected' && p.approvalStatus !== 'rejected') return false;
      if (userFilter === 'banned' && !p.isBanned) return false;
      if (userFilter === 'free_gaming' && p.accountType === 'earning_plan') return false;
      if (userFilter === 'earning_plan' && p.accountType !== 'earning_plan') return false;
      if (userFilter === 'duplicates' && !row.duplicatePhone && !row.duplicateEmail) return false;

      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.playerCode.toLowerCase().includes(q) ||
        p.roomId.includes(q) ||
        (p.sponsorId || '').toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        (priv?.upiAddress || '').toLowerCase().includes(q) ||
        (priv?.paymentRef || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveUsers, userSearch, userFilter]);

  const handleManualRefreshUsers = async () => {
    if (loadingUsers) return;
    setLoadingUsers(true);
    try {
      const fresh = await fetchAllUsers();
      setAdminUsers(fresh);
      audioFx.tap();
      setAdminFeedback(`Synced ${fresh.length} registered user records from Firestore.`);
      window.setTimeout(() => setAdminFeedback(''), 2500);
    } catch {
      audioFx.error();
      setAdminFeedback('Unable to refresh user directory right now.');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleInlineStatusChange = async (
    target: PlayerProfile,
    nextStatus: 'active' | 'pending' | 'rejected',
    explicitReason?: string
  ) => {
    if (statusBusyUid) return;
    if (nextStatus === 'rejected' && explicitReason === undefined) {
      setRejectingUid(target.uid);
      setRejectReasonDraft(approvalNotes[target.uid] || target.adminNote || '');
      return;
    }
    setStatusBusyUid(target.uid);
    try {
      const resolvedPlan = (
        nextStatus === 'active'
          ? target.requestedPlanId || target.selectedPlanId
          : target.selectedPlanId || target.requestedPlanId
      ) as RgsPlanId;
      await updateUserStatus({
        target,
        status: nextStatus,
        planId: resolvedPlan || 'free_gaming',
        adminNote:
          explicitReason !== undefined
            ? explicitReason
            : approvalNotes[target.uid] || target.adminNote || '',
      });
      // Mirror updated status back into dedicated Google Sheet row if connected
      const sheetId = sysDraft.registrationSheetId || systemConfig?.registrationSheetId || '';
      if (sheetId && getWorkspaceToken()) {
        const matchedRow = effectiveUsers.find((r) => r.uid === target.uid);
        if (matchedRow) {
          const updatedTarget: PlayerProfile = {
            ...target,
            approvalStatus: nextStatus,
            selectedPlanId: resolvedPlan || 'free_gaming',
            adminNote:
              explicitReason !== undefined
                ? explicitReason
                : approvalNotes[target.uid] || target.adminNote || '',
          };
          const syncedBack = await syncUserRecordBackToSheet({
            spreadsheetId: sheetId,
            record: {
              ...matchedRow,
              player: updatedTarget,
            },
          });
          if (syncedBack) {
            const refreshed = await fetchDedicatedSheetRecords(sheetId).catch(() => null);
            if (refreshed) setLiveSheetRows(refreshed.rows);
          }
        }
      }
      setRejectingUid('');
      setRejectReasonDraft('');
      audioFx.victory();
      setAdminFeedback(
        `${target.displayName} (${target.playerCode}) status updated to ${nextStatus.toUpperCase()}.`
      );
      window.setTimeout(() => setAdminFeedback(''), 2800);
    } catch {
      audioFx.error();
      setAdminFeedback('Unable to update user status right now. Please try again.');
    } finally {
      setStatusBusyUid('');
    }
  };

  // Automatic Google Sheet export & live record refresh when dedicated sheet + Workspace OAuth are active
  useEffect(() => {
    const sheetId = sysDraft.registrationSheetId || systemConfig?.registrationSheetId || '';
    if (!isAdmin || !sheetId || !getWorkspaceToken() || effectiveUsers.length === 0) return;
    if (sysDraft.registrationSheetAutoExport === false) return;

    let cancelled = false;
    const runAutoSync = async () => {
      try {
        const res = await autoExportNewRegistrationsToSheet({
          spreadsheetId: sheetId,
          systemConfig: sysDraft,
          records: effectiveUsers,
        });
        if (!cancelled) {
          setLiveSheetRows(res.rows);
          setSyncedSheetUrl(res.spreadsheetUrl);
          if (res.newlyExportedCount > 0) {
            setSheetAutoStatusNote(
              `Auto-exported ${res.newlyExportedCount} new registration(s) to Google Sheet!`
            );
          }
        }
      } catch {
        // Non-blocking background sync
      }
    };

    runAutoSync();
    const timer = window.setInterval(runAutoSync, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    isAdmin,
    sysDraft.registrationSheetId,
    sysDraft.registrationSheetAutoExport,
    systemConfig?.registrationSheetId,
    effectiveUsers.length,
  ]);

  const buildUsersSheetMatrix = (): (string | number)[][] => {
    const header = [
      'User ID',
      'Username',
      'Display Name',
      'Full Name',
      'Room ID',
      'Mobile Number',
      'Email Address',
      'Track',
      'Selected Plan',
      'Requested Plan',
      'Approval Status',
      'Rejection / Admin Note',
      'Sponsor ID',
      'User Payout UPI',
      'Payment UTR',
      'City/State',
      'Coins',
      'Banned',
    ];
    const rows = effectiveUsers.map((row) => {
      const u = row.player;
      const priv = row.priv;
      return [
        u.playerCode,
        `@${u.username}`,
        u.displayName,
        priv?.fullName || u.displayName,
        u.roomId,
        row.phone || '',
        row.email || '',
        u.accountType || 'free_gaming',
        u.selectedPlanId || 'free_gaming',
        u.requestedPlanId || '',
        u.approvalStatus || 'active',
        u.adminNote || '',
        u.sponsorId || priv?.sponsorInput || '',
        priv?.upiAddress || '',
        priv?.paymentRef || '',
        priv?.cityState || u.country || '',
        u.coins,
        u.isBanned ? 'YES' : 'NO',
      ];
    });
    return [header, ...rows];
  };

  const handleSyncGoogleSheet = async () => {
    if (sheetSyncing) return;
    setSheetSyncing(true);
    setSheetError('');
    setSheetAutoStatusNote('');
    try {
      if (!getWorkspaceToken()) {
        await connectGoogleWorkspace();
      }
      const existingSheetId = sysDraft.registrationSheetId || systemConfig?.registrationSheetId || '';
      if (existingSheetId) {
        const res = await autoExportNewRegistrationsToSheet({
          spreadsheetId: existingSheetId,
          systemConfig: sysDraft,
          records: effectiveUsers,
        });
        setLiveSheetRows(res.rows);
        setSyncedSheetUrl(res.spreadsheetUrl);
        audioFx.victory();
        setAdminFeedback(
          res.newlyExportedCount > 0
            ? `Auto-exported ${res.newlyExportedCount} new registrations & refreshed ${res.rows.length} Google Sheet rows!`
            : `Loaded ${res.rows.length} live records from Dedicated Google Sheet.`
        );
      } else {
        const res = await createDedicatedRegistrationSheet(sysDraft, effectiveUsers);
        setLiveSheetRows(res.rows);
        setSyncedSheetUrl(res.spreadsheetUrl);
        setSysDraft((prev) => ({
          ...prev,
          registrationSheetId: res.spreadsheetId,
          registrationSheetUrl: res.spreadsheetUrl,
          registrationSheetAutoExport: true,
        }));
        audioFx.victory();
        setAdminFeedback(
          `Created Dedicated Auto-Export Google Sheet with ${res.exportedCount} user records!`
        );
      }
    } catch (err) {
      audioFx.error();
      setSheetError(err instanceof Error ? err.message : 'Unable to sync with Google Sheets.');
    } finally {
      setSheetSyncing(false);
    }
  };

  const handleRefreshSheetRows = async () => {
    const existingSheetId = sysDraft.registrationSheetId || systemConfig?.registrationSheetId || '';
    if (!existingSheetId) {
      await handleSyncGoogleSheet();
      return;
    }
    setLoadingSheetRows(true);
    setSheetError('');
    try {
      if (!getWorkspaceToken()) {
        await connectGoogleWorkspace();
      }
      const res = await autoExportNewRegistrationsToSheet({
        spreadsheetId: existingSheetId,
        systemConfig: sysDraft,
        records: effectiveUsers,
      });
      setLiveSheetRows(res.rows);
      setSyncedSheetUrl(res.spreadsheetUrl);
      setSheetAutoStatusNote(
        res.newlyExportedCount > 0
          ? `Auto-exported ${res.newlyExportedCount} new user(s) · ${res.rows.length} total rows in Sheet.`
          : `${res.rows.length} rows synced directly from Google Sheets.`
      );
      audioFx.coin();
    } catch (err) {
      audioFx.error();
      setSheetError(err instanceof Error ? err.message : 'Could not fetch Google Sheet records.');
    } finally {
      setLoadingSheetRows(false);
    }
  };

  const handleToggleAutoExport = async () => {
    const nextVal = sysDraft.registrationSheetAutoExport === false;
    const nextCfg: RgsSystemConfig = {
      ...sysDraft,
      registrationSheetAutoExport: nextVal,
    };
    setSysDraft(nextCfg);
    setSysError('');
    try {
      await saveRgsSystemConfig(nextCfg);
      setSysDirty(false);
      audioFx.tap();
    } catch (err) {
      audioFx.error();
      setSysError(err instanceof Error ? err.message : 'Unable to save auto-export setting.');
    }
  };

  const handleExportCsv = () => {
    const matrix = buildUsersSheetMatrix();
    const csv = matrix
      .map((row) =>
        row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rgs_registered_users_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    audioFx.coin();
  };

  // Profile Studio Target Loader
  const studioCandidates = useMemo(() => {
    const map = new Map<string, PlayerProfile>();
    map.set(player.uid, player);
    effectiveAdminPlayers.forEach((p) => {
      if (p.role === 'admin' || p.uid.startsWith('demo_') || p.adminNote === 'Demo Profile') {
        map.set(p.uid, p);
      }
    });
    effectiveAdminPlayers.slice(0, 40).forEach((p) => {
      if (!map.has(p.uid)) map.set(p.uid, p);
    });
    return Array.from(map.values());
  }, [player, effectiveAdminPlayers]);

  useEffect(() => {
    if (profDirty) return;
    const found = studioCandidates.find((c) => c.uid === selectedProfileUid);
    if (!found) return;
    setProfDisplayName(found.displayName || '');
    setProfBio(found.bio || '');
    setProfFrame(found.activeFrame || 'frame_gold_crest');
    setProfCountry(found.country || 'India');
    setProfCoins(found.coins || 0);
    setProfPhoto(found.avatarConfig?.photoDataUrl || '');
    setProfCover(found.avatarConfig?.coverPhotoDataUrl || '');
  }, [selectedProfileUid, studioCandidates, profDirty]);

  const loadProfileIntoStudio = (uid: string) => {
    setSelectedProfileUid(uid);
    const found = studioCandidates.find((c) => c.uid === uid) || player;
    setProfDisplayName(found.displayName || '');
    setProfBio(found.bio || '');
    setProfFrame(found.activeFrame || 'frame_gold_crest');
    setProfCountry(found.country || 'India');
    setProfCoins(found.coins || 0);
    setProfPhoto(found.avatarConfig?.photoDataUrl || '');
    setProfCover(found.avatarConfig?.coverPhotoDataUrl || '');
    setProfDirty(false);
    setProfileStudioMsg('');
    setProfileStudioIsError(false);
  };

  const handleSaveProfileStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfileStudio) return;
    const target = studioCandidates.find((c) => c.uid === selectedProfileUid) || player;
    setSavingProfileStudio(true);
    setProfileStudioMsg('');
    setProfileStudioIsError(false);
    try {
      const updated = await adminSaveProfilePicAndDetails(target, {
        displayName: profDisplayName,
        bio: profBio,
        activeFrame: profFrame,
        country: profCountry,
        coins: profCoins,
        photoDataUrl: profPhoto,
        coverPhotoDataUrl: profCover,
      });
      setProfDirty(false);
      setAdminUsers((prev) =>
        prev.map((row) => (row.uid === updated.uid ? { ...row, player: updated } : row))
      );
      fetchAllUsers().then(setAdminUsers).catch(() => {});
      audioFx.victory();
      setProfileStudioMsg(`Saved ${updated.displayName}'s profile picture, cover & details permanently!`);
    } catch (err) {
      audioFx.error();
      setProfileStudioIsError(true);
      setProfileStudioMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfileStudio(false);
    }
  };

  const handleCreateDemoProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingDemo) return;
    setCreatingDemo(true);
    setProfileStudioMsg('');
    setProfileStudioIsError(false);
    try {
      const res = await adminCreateDemoUserProfile({
        displayName: demoDisplayName,
        username: demoUsername,
        bio: demoBio,
        country: demoCountry,
        coins: demoCoins,
        photoDataUrl: demoPhoto,
      });
      if (res.ok) {
        audioFx.victory();
        setShowCreateDemo(false);
        setDemoDisplayName('');
        setDemoUsername('');
        setDemoPhoto('');
        fetchAllUsers().then(setAdminUsers).catch(() => {});
        setProfileStudioMsg(`Created Demo Profile (${res.playerCode})!`);
      } else {
        audioFx.error();
        setProfileStudioIsError(true);
        setProfileStudioMsg(res.error || 'Could not create demo user.');
      }
    } catch (err) {
      audioFx.error();
      setProfileStudioIsError(true);
      setProfileStudioMsg(err instanceof Error ? err.message : 'Could not create demo user.');
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleUploadPromoPhoto = async (slot: number, file: File) => {
    setPromoBusySlot(slot);
    setPromoNotice('');
    setPromoIsError(false);
    try {
      const { dataUrl, naturalWidth, naturalHeight } = await compressImagePreservingAspect(
        file,
        1080,
        0.78,
        235000
      );
      const existing = promoSlidesBySlot[slot];
      const draft = promoMetaDrafts[slot];
      await savePromoSlide({
        slot,
        title: draft?.title ?? existing?.title ?? '',
        linkUrl: draft?.linkUrl ?? existing?.linkUrl ?? '',
        imageDataUrl: dataUrl,
        naturalWidth,
        naturalHeight,
        active: true,
      });
      setPromoMetaDrafts((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      audioFx.victory();
      setPromoNotice(`Slide ${slot} (${naturalWidth}×${naturalHeight}) uploaded & saved live on Home page!`);
    } catch (err) {
      audioFx.error();
      setPromoIsError(true);
      setPromoNotice(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setPromoBusySlot(null);
    }
  };

  const handleSavePromoMeta = async (slot: number, toggleActive = false) => {
    const existing = promoSlidesBySlot[slot];
    if (!existing || promoBusySlot === slot) return;
    const draft = promoMetaDrafts[slot];
    const titleVal = draft?.title ?? existing.title ?? '';
    const linkVal = draft?.linkUrl ?? existing.linkUrl ?? '';
    const nextActive = toggleActive ? !existing.active : existing.active;
    setPromoBusySlot(slot);
    setPromoNotice('');
    setPromoIsError(false);
    try {
      await savePromoSlide({
        slot,
        title: titleVal,
        linkUrl: linkVal,
        imageDataUrl: existing.imageDataUrl,
        naturalWidth: existing.naturalWidth,
        naturalHeight: existing.naturalHeight,
        active: nextActive,
      });
      setPromoMetaDrafts((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      audioFx.victory();
      setPromoNotice(
        toggleActive
          ? `Slide ${slot} is now ${nextActive ? 'Active' : 'Paused'}.`
          : `Slide ${slot} text & link saved permanently!`
      );
    } catch (err) {
      audioFx.error();
      setPromoIsError(true);
      setPromoNotice(err instanceof Error ? err.message : `Unable to update Slide ${slot}.`);
    } finally {
      setPromoBusySlot(null);
    }
  };

  const handleDeletePromoSlot = async (slot: number) => {
    if (promoBusySlot === slot) return;
    setPromoBusySlot(slot);
    setPromoNotice('');
    setPromoIsError(false);
    try {
      await deletePromoSlide(slot);
      setPromoMetaDrafts((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      audioFx.tap();
      setPromoNotice(`Slide ${slot} deleted.`);
    } catch (err) {
      audioFx.error();
      setPromoIsError(true);
      setPromoNotice(err instanceof Error ? err.message : `Unable to delete Slide ${slot}.`);
    } finally {
      setPromoBusySlot(null);
    }
  };

  const openUserEditor = (u: PlayerProfile) => {
    const priv = privateMap[u.uid];
    setEditingUid(u.uid);
    setEditError('');
    setEditDisplayName(u.displayName || '');
    setEditFullName(priv?.fullName || u.displayName || '');
    setEditBio(u.bio || '');
    setEditCoins(u.coins || 0);
    setEditPlanId(u.selectedPlanId || 'free_gaming');
    setEditAccountType(u.accountType || 'free_gaming');
    setEditApprovalStatus(u.approvalStatus || 'active');
    setEditPhone(priv?.phone || '');
    setEditUpi(priv?.upiAddress || '');
    setEditCity(priv?.cityState || u.country || '');
    setEditPayRef(priv?.paymentRef || '');
    setEditAdminNote(u.adminNote || '');
    setEditIsMuted(Boolean(u.isMuted));
    setEditIsBanned(Boolean(u.isBanned));
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUid || savingEdit) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const cleanPhone = editPhone.replace(/\D/g, '').slice(0, 15);
      if (cleanPhone) {
        const uniqueness = await checkPhoneEmailUniqueness({
          phone: cleanPhone,
          excludeUid: editingUid,
          existingUsers: effectiveUsers,
        });
        if (!uniqueness.ok) {
          audioFx.error();
          setEditError(uniqueness.error || 'Duplicate phone detected across another RGS account.');
          return;
        }
      }

      const res = await adminUpdateUserRecord(
        editingUid,
        {
          displayName: editDisplayName,
          bio: editBio,
          coins: editCoins,
          approvalStatus: editApprovalStatus,
          selectedPlanId: editPlanId,
          accountType: editAccountType,
          adminNote: editAdminNote,
          isMuted: editIsMuted,
          isBanned: editIsBanned,
        },
        {
          phone: cleanPhone,
          upiAddress: editUpi,
          cityState: editCity,
          paymentRef: editPayRef,
          fullName: editFullName,
        }
      );
      if (!res.ok) {
        audioFx.error();
        setEditError(res.error || 'Could not update user record.');
        return;
      }
      const savedUid = editingUid;
      const sheetId = sysDraft.registrationSheetId || systemConfig?.registrationSheetId || '';
      const freshUsers = await fetchAllUsers().catch(() => null);
      if (freshUsers) {
        setAdminUsers(freshUsers);
        if (sheetId && getWorkspaceToken()) {
          const matchedRow = freshUsers.find((r) => r.uid === savedUid);
          if (matchedRow) {
            await syncUserRecordBackToSheet({ spreadsheetId: sheetId, record: matchedRow }).catch(() => {});
          }
        }
      }
      audioFx.victory();
      setAdminFeedback('Saved user record permanently & synced directory!');
      setEditingUid('');
      window.setTimeout(() => setAdminFeedback(''), 3500);
    } catch (err) {
      audioFx.error();
      setEditError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to save user record right now. Please try again.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickGrantCoins = async (target: PlayerProfile, delta = 500) => {
    try {
      const nextCoins = await adminGrantCoins(target.uid, delta);
      audioFx.coin();
      setAdminUsers((prev) =>
        prev.map((row) =>
          row.uid === target.uid
            ? { ...row, player: { ...row.player, coins: nextCoins } }
            : row
        )
      );
      setAdminFeedback(`Added +${delta} Coins to ${target.displayName} (Total: ${nextCoins.toLocaleString()}c).`);
      window.setTimeout(() => setAdminFeedback(''), 2800);
    } catch (err) {
      audioFx.error();
      setAdminFeedback(
        err instanceof Error ? err.message : `Could not grant coins to ${target.displayName}.`
      );
    }
  };

  const handleApprovalDecision = async (
    target: PlayerProfile,
    decision: 'approve' | 'reject'
  ) => {
    if (approvalBusyUid) return;
    setApprovalBusyUid(target.uid);
    try {
      const targetPlan = (target.requestedPlanId || target.selectedPlanId || 'plan_01') as RgsPlanId;
      await updateUserStatus({
        target,
        status: decision === 'approve' ? 'active' : 'rejected',
        planId: targetPlan,
        adminNote: approvalNotes[target.uid] || '',
      });
      fetchAllUsers().then(setAdminUsers).catch(() => {});
      audioFx.victory();
      setAdminFeedback(
        decision === 'approve'
          ? `Approved ${target.displayName} (${target.playerCode})!`
          : `Marked ${target.displayName} (${target.playerCode}) as rejected.`
      );
      window.setTimeout(() => setAdminFeedback(''), 3000);
    } catch {
      audioFx.error();
      setAdminFeedback('Unable to process approval right now. Please try again.');
    } finally {
      setApprovalBusyUid('');
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSys) return;
    setSavingSys(true);
    setSysNotice('');
    setSysError('');
    try {
      await saveRgsSystemConfig(sysDraft);
      setSysDirty(false);
      audioFx.victory();
      setSysNotice('Live RGS system settings permanently saved & published to all devices!');
      window.setTimeout(() => setSysNotice(''), 3500);
    } catch (err) {
      audioFx.error();
      setSysError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to publish live system settings. Please check field lengths or permissions.'
      );
    } finally {
      setSavingSys(false);
    }
  };

  const rankedRoster = useMemo(() => {
    const sorted = [...allPlayers].sort(
      (a, b) => computeLeaderboardPoints(b) - computeLeaderboardPoints(a)
    );
    const q = rosterSearch.trim().toLowerCase();
    return sorted
      .map((p, idx) => {
        const vault = vaultEntries[p.uid];
        const loginAddress = vault?.loginAddress || privateEmails[p.uid] || '';
        return {
          rank: idx + 1,
          player: p,
          points: computeLeaderboardPoints(p),
          rating: computePlayerRating(p),
          vault,
          loginAddress,
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          String(row.rank).includes(q) ||
          row.player.displayName.toLowerCase().includes(q) ||
          row.player.username.toLowerCase().includes(q) ||
          row.player.playerCode.toLowerCase().includes(q) ||
          row.player.roomId.includes(q) ||
          row.loginAddress.toLowerCase().includes(q)
        );
      });
  }, [allPlayers, vaultEntries, privateEmails, rosterSearch]);

  const vaultCount = Object.keys(vaultEntries).length;
  const unlockedCount = Object.keys(unlockedPasswords).length;

  const totalCoins = allPlayers.reduce((sum, p) => sum + p.coins, 0);
  const totalCharm = allPlayers.reduce((sum, p) => sum + p.charm, 0);
  const totalMatches = allPlayers.reduce((sum, p) => sum + p.gamesPlayed, 0);
  const maxActiveness = Math.max(1, ...allPlayers.map((p) => p.activeness));

  const [soundBounceTick, setSoundBounceTick] = useState(0);

  const togglePref = async (key: keyof NotificationPrefs) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    onUpdatePrefs(next);
    if (key === 'sound') {
      audioFx.muted = !next.sound;
      setSoundBounceTick((t) => t + 1);
      if (next.sound) {
        audioFx.tap();
      }
    }
    await syncEncryptedProfile(player, next);
  };

  const requestPushSupport = async () => {
    if (typeof Notification === 'undefined') {
      setPushNotice('Browser notifications not supported in this context.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('RAINAKSH GAMING SYSTEM (RGS) Tournament Alert', {
        body: `Alerts enabled for ${player.displayName} (Room #${player.roomId})!`,
      });
      setPushNotice('Push notifications active!');
    } else {
      setPushNotice(`Notification permission: ${perm}`);
    }
  };

  const resolveReport = async (repId: string, status: 'resolved' | 'dismissed') => {
    try {
      await updateDoc(doc(db, 'reports', repId), {
        status,
        updatedAt: serverTimestamp(),
      });
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${repId}`);
    }
  };

  const handleProvisionTop30 = async () => {
    if (!isAdmin || provisioning) return;
    setVaultError('');
    setVaultNotice('');
    if (vaultPassphrase.trim().length < 6) {
      setVaultError('Enter an Admin Vault Passphrase (6+ characters) to encrypt the 30 ranked credentials.');
      return;
    }
    setProvisioning(true);
    try {
      const res = await provisionTop30RankedProfiles(vaultPassphrase);
      if (res.ok) {
        audioFx.victory();
        setVaultNotice(`Provisioned ${res.count} high-ranked profiles with PBKDF2-SHA256 & AES-GCM encrypted vault records.`);
      } else {
        setVaultError(res.error || 'Could not provision ranked profiles.');
      }
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Provisioning failed.');
    } finally {
      setProvisioning(false);
    }
  };

  const handleUnlockVault = async () => {
    if (!isAdmin || unlocking) return;
    setVaultError('');
    setVaultNotice('');
    if (vaultPassphrase.trim().length < 6) {
      setVaultError('Enter your Admin Vault Passphrase (6+ chars) to unlock passwords.');
      return;
    }
    setUnlocking(true);
    try {
      const entries = Object.values(vaultEntries) as AdminAccountVaultEntry[];
      const decryptedMap: Record<string, string> = {};
      for (const entry of entries) {
        const plain = await decryptCredentialWithVaultKey(vaultPassphrase.trim(), entry);
        if (plain) {
          decryptedMap[entry.uid] = plain.password;
        }
      }
      if (Object.keys(decryptedMap).length === 0) {
        setVaultError('Passphrase did not match any encrypted vault entries.');
      } else {
        setUnlockedPasswords(decryptedMap);
        audioFx.coin();
        setVaultNotice(`Unlocked ${Object.keys(decryptedMap).length} vault credential(s) in session memory.`);
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockVault = () => {
    setUnlockedPasswords({});
    setRevealedUids({});
    setVaultPassphrase('');
    setVaultNotice('Admin Credential Vault locked and cleared from memory.');
  };

  const handleCopy = async (key: string, val: string) => {
    if (!val) return;
    const copied = await copyToClipboard(val);
    if (copied) {
      audioFx.tap();
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    }
  };

  const handleRotatePassword = async (entry: AdminAccountVaultEntry) => {
    setVaultError('');
    const nextPass = customRotatePass.trim() || generateStrongPassword(12);
    const res = await rotateVaultEntryPassword(entry, nextPass, vaultPassphrase);
    if (res.ok && res.newPassword) {
      setUnlockedPasswords((prev) => ({ ...prev, [entry.uid]: res.newPassword! }));
      setRevealedUids((prev) => ({ ...prev, [entry.uid]: true }));
      setRotatingUid('');
      setCustomRotatePass('');
      audioFx.victory();
      setVaultNotice(`Password rotated & re-hashed for ${entry.displayName} (@${entry.username}).`);
    } else {
      setVaultError(res.error || 'Could not rotate password.');
    }
  };

  const handleVerifyHash = async (entry: AdminAccountVaultEntry) => {
    const ok = await verifyPasswordPBKDF2(
      verifyCandidate,
      entry.passwordSalt,
      entry.passwordHash
    );
    setVerifyStatus(
      ok
        ? `MATCH: PBKDF2-SHA256 verified for ${entry.loginAddress}`
        : `MISMATCH: Password does not match stored hash for ${entry.username}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Admin Command Navigation Tabs */}
      {isAdmin && (
        <section className="p-4 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-slate-950 via-[#101C3B] to-slate-900 text-white space-y-3 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RGSEmblem size={26} />
              <div>
                <div className="text-sm font-extrabold flex items-center gap-2">
                  <span>RAINAKSH GAMING SYSTEM</span>
                  <RGSWordmark size="xs" />
                  <span>Admin Control Center</span>
                </div>
                <div className="text-[11px] text-slate-300">
                  {effectiveAdminPlayers.length} Total Users · {pendingApprovals.length} Pending Approvals · Live Cross-Device Control
                </div>
              </div>
            </div>
            {adminFeedback && (
              <span className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-300">
                {adminFeedback}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  id: 'approvals' as const,
                  label: `Approvals Queue (${pendingApprovals.length})`,
                  icon: CheckCircle2,
                },
                {
                  id: 'users' as const,
                  label: `Registered Sheet (${effectiveAdminPlayers.length})`,
                  icon: FileSpreadsheet,
                },
                {
                  id: 'profiles_slider' as const,
                  label: 'Profiles & 7-Photo Slider',
                  icon: ImageIcon,
                },
                {
                  id: 'system' as const,
                  label: 'System & Contact',
                  icon: Sliders,
                },
                {
                  id: 'vault_analytics' as const,
                  label: 'Analytics & Vault',
                  icon: KeyRound,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAdminTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                  adminTab === t.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <t.icon className="w-3.5 h-3.5 shrink-0" />
                <span className="rgs-wrap-safe text-left">{t.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ADMIN TAB 1: PENDING PLAN APPROVALS QUEUE */}
      {isAdmin && adminTab === 'approvals' && (
        <section className="p-5 rounded-2xl border border-amber-500/35 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-amber-500" />
                Membership &amp; Plan Payment Approvals ({pendingApprovals.length})
              </h2>
              <p className="text-xs text-slate-500">
                Verify UPI ID, Sponsor ID, and UTR / Payment Reference before activating Earning Plans.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdminTab('users')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-cyan-500 hover:text-white transition-colors"
            >
              Open Full Directory ({effectiveAdminPlayers.length})
            </button>
          </div>

          {pendingApprovals.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-bold">All Caught Up!</div>
              <p className="text-xs text-slate-500">
                Zero pending Earning Plan payment requests right now. New registrations appear here instantaneously.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingApprovals.map((u) => {
                const priv = privateMap[u.uid];
                const reqPlan =
                  RGS_PLANS_CATALOG.find(
                    (p) => p.id === (u.requestedPlanId || u.selectedPlanId)
                  ) || RGS_PLANS_CATALOG[1];
                return (
                  <div
                    key={u.uid}
                    className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold">{u.displayName}</span>
                          <span className="text-xs font-mono-num text-slate-500">
                            @{u.username} · {u.playerCode} · Room #{u.roomId}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 font-black">
                            {reqPlan.code}: {reqPlan.name} (₹{reqPlan.priceInr})
                          </span>
                          <span className="text-slate-500">
                            Sponsor: <strong className="font-mono-num">{u.sponsorId || priv?.sponsorInput || 'None'}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={approvalBusyUid === u.uid}
                          onClick={() => handleApprovalDecision(u, 'approve')}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve Plan
                        </button>
                        <button
                          type="button"
                          disabled={approvalBusyUid === u.uid}
                          onClick={() => handleApprovalDecision(u, 'reject')}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">Mobile</div>
                        <div className="font-mono-num font-bold">{priv?.phone || 'Not provided'}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">Email</div>
                        <div className="font-mono-num truncate">{priv?.email || '—'}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">User UPI / Payout Address</div>
                        <div className="font-mono-num font-bold text-cyan-600 dark:text-cyan-400 break-all">
                          {priv?.upiAddress || 'Not provided'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">Payment UTR / Ref</div>
                        <div className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                          {priv?.paymentRef || 'Not entered'}
                        </div>
                      </div>
                    </div>

                    <input
                      value={approvalNotes[u.uid] || ''}
                      onChange={(e) =>
                        setApprovalNotes((prev) => ({ ...prev, [u.uid]: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="Optional Admin verification note / rejection reason..."
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ADMIN TAB 2: REGISTERED USERS SHEET (GOOGLE SHEETS SYNC + APPROVE/REJECT) */}
      {isAdmin && adminTab === 'users' && (
        <section className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>Registered RGS Users Sheet ({filteredDirectory.length})</span>
              </h2>
              <p className="text-xs text-slate-500 rgs-wrap-safe">
                Permanent member registry (never deletes old or rejected accounts). Approve, Reject with reason, or sync live to Google Sheets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {duplicateCount > 0 && (
                <span className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-bold tabular-nums">
                  {duplicateCount} Contact Collision{duplicateCount > 1 ? 's' : ''}
                </span>
              )}
              <button
                type="button"
                disabled={sheetSyncing}
                onClick={handleSyncGoogleSheet}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {sheetSyncing
                    ? 'Syncing Sheet...'
                    : sysDraft.registrationSheetId || systemConfig?.registrationSheetId
                      ? 'Sync Dedicated Sheet'
                      : 'Create Auto-Export Sheet'}
                </span>
              </button>
              {(sysDraft.registrationSheetId || systemConfig?.registrationSheetId) && (
                <button
                  type="button"
                  disabled={loadingSheetRows}
                  onClick={handleRefreshSheetRows}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500 hover:text-white text-indigo-600 dark:text-indigo-300 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{loadingSheetRows ? 'Reading Sheet...' : 'Load Live Sheet Rows'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={loadingUsers}
                onClick={handleManualRefreshUsers}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 text-cyan-600 dark:text-cyan-400 text-xs font-bold transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                <span>{loadingUsers ? 'Syncing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Dedicated Google Sheet Auto-Export & Live Sheet Records View */}
          <div className="p-3.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5 min-w-0">
                <div className="font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>
                    Dedicated Auto-Export Google Sheet{' '}
                    {sysDraft.registrationSheetId || systemConfig?.registrationSheetId
                      ? 'Active'
                      : 'Not Bound Yet'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 rgs-wrap-safe">
                  Every new RGS registration is automatically exported to this dedicated Sheet. Approve or Reject records below to update both Firestore and the Sheet row live.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAutoExport}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                    sysDraft.registrationSheetAutoExport !== false
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Auto-Export: {sysDraft.registrationSheetAutoExport !== false ? 'ON' : 'OFF'}
                </button>
                {(syncedSheetUrl || sysDraft.registrationSheetUrl || systemConfig?.registrationSheetUrl) && (
                  <a
                    href={syncedSheetUrl || sysDraft.registrationSheetUrl || systemConfig?.registrationSheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-[11px]"
                  >
                    <span>Open Google Sheet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {sheetAutoStatusNote && (
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                {sheetAutoStatusNote}
              </div>
            )}

            {liveSheetRows.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-emerald-500/20">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <span>
                    Live Google Sheet Records ({liveSheetRows.length} rows fetched from Sheets API)
                  </span>
                  <span className="text-slate-500">
                    Sheet Row → Firestore Live Sync
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {liveSheetRows.map((sRow) => {
                    const liveRec = effectiveUsers.find((u) => u.uid === sRow.uid);
                    const liveStatus = liveRec?.player.approvalStatus || sRow.approvalStatus || 'active';
                    const isBusy = statusBusyUid === sRow.uid;
                    return (
                      <div
                        key={`${sRow.uid}_${sRow.rowNumber}`}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-extrabold text-slate-900 dark:text-white rgs-wrap-safe">
                            Row #{sRow.rowNumber} · {sRow.displayName || sRow.fullName} ({sRow.playerCode}) · {sRow.username}
                          </div>
                          <div className="text-slate-500 rgs-wrap-safe">
                            {sRow.phone || 'No Phone'} · {sRow.email || 'No Email'} · Plan:{' '}
                            <span className="font-semibold text-amber-600 dark:text-amber-300">
                              {sRow.requestedPlanId || sRow.selectedPlanId}
                            </span>{' '}
                            {sRow.paymentRef ? `· UTR: ${sRow.paymentRef}` : ''}
                          </div>
                          {sRow.adminNote && (
                            <div className="text-rose-500 font-semibold rgs-wrap-safe">
                              Note: {sRow.adminNote}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              liveStatus === 'pending'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                : liveStatus === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-500'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {liveStatus}
                          </span>
                          {liveRec && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || liveStatus === 'active'}
                                onClick={() => handleInlineStatusChange(liveRec.player, 'active')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold disabled:opacity-45"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectingUid(liveRec.uid);
                                  setRejectReasonDraft(liveRec.player.adminNote || '');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500 hover:text-white text-rose-500 font-extrabold disabled:opacity-45"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {sheetError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 rgs-wrap-safe">
              {sheetError}
            </div>
          )}

          {rejectingUid && (
            <div className="p-3.5 rounded-2xl border border-rose-500/45 bg-rose-500/10 space-y-2 text-xs">
              <div className="font-bold text-rose-700 dark:text-rose-300">
                Enter Rejection Reason (shown to member in popup on every login):
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={rejectReasonDraft}
                  onChange={(e) => setRejectReasonDraft(e.target.value)}
                  maxLength={200}
                  placeholder="e.g. Invalid UTR or mismatched UPI ID — please re-verify and resubmit"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-rose-300 dark:border-rose-700"
                />
                <button
                  type="button"
                  onClick={() => {
                    const row = effectiveUsers.find((r) => r.uid === rejectingUid);
                    if (row) {
                      handleInlineStatusChange(
                        row.player,
                        'rejected',
                        rejectReasonDraft.trim() || 'Rejected by Admin — please check UPI/UTR details and resubmit.'
                      );
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold"
                >
                  Confirm Reject
                </button>
                <button
                  type="button"
                  onClick={() => setRejectingUid('')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, @username, User ID, Room #, Phone, Email, UPI, or UTR..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
            </div>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value as typeof userFilter)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
            >
              <option value="all">All Accounts</option>
              <option value="pending">Pending Approval</option>
              <option value="active">Active</option>
              <option value="free_gaming">Free Gaming</option>
              <option value="earning_plan">Earning Plans</option>
              <option value="rejected">Rejected</option>
              <option value="banned">Banned</option>
              <option value="duplicates">Duplicate Contact Flags</option>
            </select>
          </div>

          {/* Inline Complete Record Editor */}
          {editingUid && (
            <form
              onSubmit={handleSaveUserEdit}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-cyan-500/45 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  Editing Member Record (Locked UID: {editingUid})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingUid('');
                    setEditError('');
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  Close Editor
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Display Name</label>
                  <input
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    maxLength={40}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Registered Full Name</label>
                  <input
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    maxLength={80}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Unique Mobile Number</label>
                  <input
                    value={editPhone}
                    onChange={(e) => {
                      setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 15));
                      setEditError('');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">UPI ID / Payout Address</label>
                  <input
                    value={editUpi}
                    onChange={(e) => setEditUpi(e.target.value)}
                    maxLength={120}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment UTR / Ref</label>
                  <input
                    value={editPayRef}
                    onChange={(e) => setEditPayRef(e.target.value)}
                    maxLength={80}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">City / State</label>
                  <input
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    maxLength={80}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Plan</label>
                  <select
                    value={editPlanId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditPlanId(val);
                      setEditAccountType(val === 'free_gaming' ? 'free_gaming' : 'earning_plan');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    {RGS_PLANS_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name} (₹{p.priceInr})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Approval Status</label>
                  <select
                    value={editApprovalStatus}
                    onChange={(e) =>
                      setEditApprovalStatus(e.target.value as typeof editApprovalStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Coins Balance</label>
                  <input
                    type="number"
                    min={0}
                    value={editCoins}
                    onChange={(e) => setEditCoins(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Bio</label>
                  <input
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    maxLength={200}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Admin Note</label>
                  <input
                    value={editAdminNote}
                    onChange={(e) => setEditAdminNote(e.target.value)}
                    maxLength={200}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 font-semibold">
                  {editError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIsMuted}
                      onChange={(e) => setEditIsMuted(e.target.checked)}
                    />
                    Muted
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-rose-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIsBanned}
                      onChange={(e) => setEditIsBanned(e.target.checked)}
                    />
                    Banned
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingEdit ? 'Saving...' : 'Save Complete Record'}
                </button>
              </div>
            </form>
          )}

          {/* Real-Time Registered Users Data Table */}
          {loadingUsers && filteredDirectory.length === 0 ? (
            <div className="space-y-2 py-4">
              {[0, 1, 2, 3].map((rowIdx) => (
                <div
                  key={rowIdx}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredDirectory.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-sm font-bold">No matching registered users found</div>
              <p className="text-xs text-slate-500">
                Adjust your search or status filter to inspect all RGS member records.
              </p>
              {(userSearch || userFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setUserSearch('');
                    setUserFilter('all');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Responsive Cards (< md) */}
              <div className="md:hidden space-y-3">
                {filteredDirectory.map((row) => {
                  const u = row.player;
                  const priv = row.priv;
                  const isEditing = editingUid === u.uid;
                  const isUpdatingStatus = statusBusyUid === u.uid;
                  const planObj =
                    RGS_PLANS_CATALOG.find(
                      (p) =>
                        p.id ===
                        (u.approvalStatus === 'pending' && u.requestedPlanId
                          ? u.requestedPlanId
                          : u.selectedPlanId)
                    ) || RGS_PLANS_CATALOG[0];
                  const currentStatus = u.approvalStatus || 'active';

                  return (
                    <div
                      key={u.uid}
                      className={`p-3.5 rounded-2xl border space-y-2.5 text-xs ${
                        isEditing
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm text-slate-900 dark:text-white rgs-wrap-safe">
                            {u.displayName}
                          </div>
                          <div className="font-mono-num text-[11px] text-amber-500 font-bold rgs-wrap-safe">
                            {u.playerCode} · Room #{u.roomId} · @{u.username}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                            currentStatus === 'pending'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : currentStatus === 'rejected'
                                ? 'bg-rose-500/15 text-rose-500'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {currentStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1 text-[11px] bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800 rgs-wrap-safe">
                        <div>
                          <strong>Plan:</strong> {planObj.code} · {planObj.name} (
                          {u.accountType === 'earning_plan' ? `₹${planObj.priceInr}` : 'Free ₹0'}) · {u.coins.toLocaleString()}c
                        </div>
                        <div>
                          <strong>Phone:</strong>{' '}
                          <span className={row.duplicatePhone ? 'text-rose-500 font-bold' : ''}>
                            {row.phone || '—'}
                          </span>{' '}
                          {row.duplicatePhone && <span className="text-rose-500 font-black">[DUP]</span>}
                        </div>
                        <div>
                          <strong>Email:</strong>{' '}
                          <span className={row.duplicateEmail ? 'text-rose-500 font-bold' : ''}>
                            {row.email || '—'}
                          </span>
                        </div>
                        <div>
                          <strong>UPI:</strong> {priv?.upiAddress || '—'} · <strong>UTR:</strong> {priv?.paymentRef || '—'}
                        </div>
                        <div>
                          <strong>Sponsor:</strong> {u.sponsorId || priv?.sponsorInput || '—'}
                        </div>
                        {u.adminNote && (
                          <div className="text-rose-500 font-semibold">
                            Note: {u.adminNote}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={`Mobile status for ${u.displayName}`}
                          value={currentStatus}
                          disabled={isUpdatingStatus}
                          onChange={(e) =>
                            handleInlineStatusChange(
                              u,
                              e.target.value as 'active' | 'pending' | 'rejected'
                            )
                          }
                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold uppercase"
                        >
                          <option value="active">Active</option>
                          <option value="pending">Pending</option>
                          <option value="rejected">Rejected</option>
                        </select>
                        <button
                          type="button"
                          disabled={isUpdatingStatus || currentStatus === 'active'}
                          onClick={() => handleInlineStatusChange(u, 'active', 'Approved via Users Sheet')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold disabled:opacity-40"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => {
                            setRejectingUid(u.uid);
                            setRejectReasonDraft(u.adminNote || '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-500 text-[11px] font-extrabold"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingUid('') : openUserEditor(u))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-[11px] font-bold"
                        >
                          <Edit3 className="w-3 h-3" />
                          {isEditing ? 'Close' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickGrantCoins(u, 500)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-bold"
                        >
                          <Coins className="w-3 h-3" />
                          +500c
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Real-Time Registered Users Data Table (md+) */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-3.5 font-bold whitespace-nowrap">Member &amp; IDs</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">Plan / Track</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">Unique Phone &amp; Email</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">UPI / UTR / Sponsor</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">Status Control</th>
                    <th className="py-3 px-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDirectory.map((row) => {
                    const u = row.player;
                    const priv = row.priv;
                    const isEditing = editingUid === u.uid;
                    const isUpdatingStatus = statusBusyUid === u.uid;
                    const planObj =
                      RGS_PLANS_CATALOG.find(
                        (p) =>
                          p.id ===
                          (u.approvalStatus === 'pending' && u.requestedPlanId
                            ? u.requestedPlanId
                            : u.selectedPlanId)
                      ) || RGS_PLANS_CATALOG[0];
                    const currentStatus = u.approvalStatus || 'active';

                    return (
                      <tr
                        key={u.uid}
                        className={`align-top transition-colors ${
                          isEditing
                            ? 'bg-cyan-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-950/60'
                        }`}
                      >
                        <td className="py-3 px-3.5">
                          <div className="font-extrabold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                            {u.displayName}
                          </div>
                          <div className="font-mono-num text-[11px] text-amber-500 font-bold whitespace-nowrap">
                            {u.playerCode} · Room #{u.roomId}
                          </div>
                          <div className="font-mono-num text-[11px] text-slate-500 whitespace-nowrap">
                            @{u.username} · {u.coins.toLocaleString()}c
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-800 dark:text-slate-100">
                            {planObj.code} · {planObj.name}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {u.accountType === 'earning_plan' ? `Earning ₹${planObj.priceInr}` : 'Free Gaming ₹0'}
                          </div>
                          {u.isBanned && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                              BANNED
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono-num">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span className={row.duplicatePhone ? 'text-rose-500 font-bold' : ''}>
                              {row.phone || '—'}
                            </span>
                            {row.duplicatePhone && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-black">
                                DUP PHONE
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                            <span className={`truncate max-w-[180px] ${row.duplicateEmail ? 'text-rose-500 font-bold' : ''}`}>
                              {row.email || '—'}
                            </span>
                            {row.duplicateEmail && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-black whitespace-nowrap">
                                DUP EMAIL
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 font-mono-num text-[11px]">
                          <div className="text-cyan-600 dark:text-cyan-400 font-semibold truncate max-w-[160px]">
                            {priv?.upiAddress || '—'}
                          </div>
                          <div className="text-slate-500 truncate max-w-[160px]">
                            UTR: {priv?.paymentRef || '—'}
                          </div>
                          <div className="text-slate-400 whitespace-nowrap">
                            Sponsor: {u.sponsorId || priv?.sponsorInput || '—'}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Status for ${u.displayName}`}
                              value={currentStatus}
                              disabled={isUpdatingStatus}
                              onChange={(e) =>
                                handleInlineStatusChange(
                                  u,
                                  e.target.value as 'active' | 'pending' | 'rejected'
                                )
                              }
                              className={`px-2 py-1.5 rounded-lg border text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-50 ${
                                currentStatus === 'pending'
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                                  : currentStatus === 'rejected'
                                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              <option value="active">Active</option>
                              <option value="pending">Pending</option>
                              <option value="rejected">Rejected</option>
                            </select>
                            <button
                              type="button"
                              disabled={isUpdatingStatus || currentStatus === 'active'}
                              onClick={() => handleInlineStatusChange(u, 'active', 'Approved via Users Sheet')}
                              className="px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-extrabold disabled:opacity-40"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isUpdatingStatus}
                              onClick={() => {
                                setRejectingUid(u.uid);
                                setRejectReasonDraft(u.adminNote || '');
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-[10px] font-extrabold hover:bg-rose-500 hover:text-white"
                            >
                              Reject
                            </button>
                          </div>
                          {u.adminNote && (
                            <div className="mt-1 text-[10px] text-slate-500 rgs-wrap-safe max-w-[190px]">
                              Note: {u.adminNote}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingUid('') : openUserEditor(u))}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {isEditing ? 'Close' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickGrantCoins(u, 500)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold hover:bg-amber-500 hover:text-slate-950 transition-colors"
                              title="Grant +500 Gold Coins"
                            >
                              <Coins className="w-3.5 h-3.5" />
                              +500c
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      )}

      {/* ADMIN TAB 2B: RGS SUPER ADMIN & DEMO PROFILE STUDIO + 7-PHOTO HOME SLIDER */}
      {isAdmin && adminTab === 'profiles_slider' && (
        <div className="space-y-6">
          {/* RGS Super Admin & Demo User Profile Studio */}
          <section className="p-4 sm:p-5 rounded-2xl border border-amber-500/35 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCog className="w-5 h-5 text-amber-500 shrink-0" />
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold">
                    RGS Super Admin &amp; Demo Profile Studio
                  </h2>
                  <p className="text-xs text-slate-500 rgs-wrap-safe">
                    Add, edit, or update profile photos, cover banners, names, frames &amp; details for Super Admin and Demo members.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateDemo((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showCreateDemo ? 'Close Demo Creator' : 'New Demo Profile'}</span>
              </button>
            </div>

            {showCreateDemo && (
              <form
                onSubmit={handleCreateDemoProfile}
                className="p-4 rounded-2xl border border-cyan-500/35 bg-cyan-500/5 space-y-3 text-xs"
              >
                <div className="font-extrabold text-cyan-600 dark:text-cyan-400">
                  Create Featured Demo User Profile
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <input
                    required
                    value={demoDisplayName}
                    onChange={(e) => setDemoDisplayName(e.target.value)}
                    placeholder="Display Name *"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    required
                    value={demoUsername}
                    onChange={(e) => setDemoUsername(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16))}
                    placeholder="Unique Username *"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    value={demoCountry}
                    onChange={(e) => setDemoCountry(e.target.value)}
                    placeholder="City / Country"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="number"
                    min={0}
                    value={demoCoins}
                    onChange={(e) => setDemoCoins(Number(e.target.value))}
                    placeholder="Initial Coins"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                  <input
                    value={demoBio}
                    onChange={(e) => setDemoBio(e.target.value)}
                    placeholder="Profile Bio"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 cursor-pointer font-bold">
                    <Upload className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{demoPhoto ? 'Demo Photo Selected ✓' : 'Upload Demo Avatar Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const { dataUrl } = await compressImagePreservingAspect(file, 420, 0.78, 140000);
                          setDemoPhoto(dataUrl);
                        } catch (err) {
                          setProfileStudioIsError(true);
                          setProfileStudioMsg(err instanceof Error ? err.message : 'Unable to process image.');
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={creatingDemo}
                    className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold disabled:opacity-50"
                  >
                    {creatingDemo ? 'Creating...' : 'Create Demo Profile'}
                  </button>
                </div>
              </form>
            )}

            <form onSubmit={handleSaveProfileStudio} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Select Super Admin or Demo / Member Account</label>
                <select
                  value={selectedProfileUid}
                  onChange={(e) => loadProfileIntoStudio(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  {studioCandidates.map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.role === 'admin' ? '[SUPER ADMIN] ' : c.uid.startsWith('demo_') ? '[DEMO] ' : ''}
                      {c.displayName} (@{c.username} · {c.playerCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <AvatarFrameBadge
                  name={profDisplayName || 'RGS'}
                  frameId={profFrame}
                  photoUrl={profPhoto}
                  size="lg"
                />
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer font-bold">
                    <Upload className="w-3.5 h-3.5 text-amber-500" />
                    <span>Upload Profile Pic</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const { dataUrl } = await compressImagePreservingAspect(file, 420, 0.78, 140000);
                          setProfPhoto(dataUrl);
                          setProfDirty(true);
                          setProfileStudioIsError(false);
                          setProfileStudioMsg('');
                        } catch (err) {
                          setProfileStudioIsError(true);
                          setProfileStudioMsg(err instanceof Error ? err.message : 'Unable to process profile photo.');
                        }
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer font-bold">
                    <ImageIcon className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{profCover ? 'Change Cover Pic' : 'Upload Cover Pic'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const { dataUrl } = await compressImagePreservingAspect(file, 960, 0.76, 140000);
                          setProfCover(dataUrl);
                          setProfDirty(true);
                          setProfileStudioIsError(false);
                          setProfileStudioMsg('');
                        } catch (err) {
                          setProfileStudioIsError(true);
                          setProfileStudioMsg(err instanceof Error ? err.message : 'Unable to process cover photo.');
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Display Name</label>
                  <input
                    value={profDisplayName}
                    onChange={(e) => {
                      setProfDisplayName(e.target.value);
                      setProfDirty(true);
                    }}
                    maxLength={40}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">City / Country</label>
                  <input
                    value={profCountry}
                    onChange={(e) => {
                      setProfCountry(e.target.value);
                      setProfDirty(true);
                    }}
                    maxLength={40}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Coins</label>
                  <input
                    type="number"
                    min={0}
                    value={profCoins}
                    onChange={(e) => {
                      setProfCoins(Number(e.target.value));
                      setProfDirty(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Avatar Frame</label>
                  <select
                    value={profFrame}
                    onChange={(e) => {
                      setProfFrame(e.target.value);
                      setProfDirty(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  >
                    {[
                      ...STORE_CATALOG.filter((item) => item.category === 'frame'),
                      ...EXTENDED_SHOP_CATALOG.filter((item) => item.subType === 'frame'),
                    ].map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Profile Bio</label>
                <input
                  value={profBio}
                  onChange={(e) => {
                    setProfBio(e.target.value);
                    setProfDirty(true);
                  }}
                  maxLength={200}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                />
              </div>

              {profileStudioMsg && (
                <div
                  className={`text-xs font-bold rgs-wrap-safe ${
                    profileStudioIsError ? 'text-rose-500' : 'text-emerald-500'
                  }`}
                >
                  {profileStudioMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfileStudio}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingProfileStudio ? 'Saving Profile...' : 'Save Profile Pic & Details'}</span>
              </button>
            </form>
          </section>

          {/* 7-Photo Home Page Slider Manager */}
          <section className="p-4 sm:p-5 rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-500 shrink-0" />
              <div>
                <h2 className="text-base sm:text-lg font-extrabold">
                  7-Photo Home Slider Popup Manager
                </h2>
                <p className="text-xs text-slate-500 rgs-wrap-safe">
                  Photos uploaded here appear ONLY on the Home page with zoom-out-in motion, fitting each photo&apos;s exact natural aspect size. If 0 active photos are uploaded, NO popup shows on Home.
                </p>
              </div>
            </div>

            {promoNotice && (
              <div
                className={`p-2.5 rounded-xl border text-xs font-bold ${
                  promoIsError
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                {promoNotice}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[1, 2, 3, 4, 5, 6, 7].map((slot) => {
                const existing = promoSlidesBySlot[slot];
                const draft = promoMetaDrafts[slot];
                const titleVal = draft?.title ?? existing?.title ?? '';
                const linkVal = draft?.linkUrl ?? existing?.linkUrl ?? '';
                const busy = promoBusySlot === slot;
                return (
                  <div
                    key={slot}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-amber-500">
                        Photo Slot #{slot}
                        {existing ? ` (${existing.naturalWidth}×${existing.naturalHeight})` : ' · Empty'}
                      </span>
                      {existing && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSavePromoMeta(slot, true)}
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] disabled:opacity-50 ${
                              existing.active
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {existing.active ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePromoSlot(slot)}
                            className="p-1 rounded-md bg-rose-500/15 text-rose-500 disabled:opacity-50"
                            aria-label={`Delete slide ${slot}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {existing?.imageDataUrl && (
                      <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[16/10] flex items-center justify-center p-1">
                        <img
                          src={existing.imageDataUrl}
                          alt={existing.title || `Slide ${slot}`}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={titleVal}
                        onChange={(e) =>
                          setPromoMetaDrafts((prev) => ({
                            ...prev,
                            [slot]: { title: e.target.value, linkUrl: linkVal },
                          }))
                        }
                        placeholder="Optional caption title"
                        maxLength={80}
                        className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        value={linkVal}
                        onChange={(e) =>
                          setPromoMetaDrafts((prev) => ({
                            ...prev,
                            [slot]: { title: titleVal, linkUrl: e.target.value },
                          }))
                        }
                        placeholder="Optional https:// link"
                        maxLength={200}
                        className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{busy ? 'Saving...' : existing ? 'Replace Photo' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadPromoPhoto(slot, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {existing && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSavePromoMeta(slot, false)}
                          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold disabled:opacity-50"
                        >
                          {busy ? 'Saving...' : 'Save Text'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ADMIN TAB 3: LIVE SYSTEM CONTROL, TELEGRAM, ABOUT US & SUPPORT INBOX */}
      {isAdmin && adminTab === 'system' && (
        <div className="space-y-6">
          <section className="p-4 sm:p-5 rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-cyan-500 shrink-0" />
              <div>
                <h2 className="text-base sm:text-lg font-extrabold">RGS Live System, Contact &amp; About Control</h2>
                <p className="text-xs text-slate-500 rgs-wrap-safe">
                  Updates Telegram links, Office address, About Us story/photo, UPI ID, and Welcome banners across all sessions.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSystemSettings} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Welcome Showcase Title</label>
                  <input
                    value={sysDraft.welcomeTitle}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, welcomeTitle: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={120}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Official Receiving UPI ID</label>
                  <input
                    value={sysDraft.officialUpiId}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, officialUpiId: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={120}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Telegram Username</label>
                  <input
                    value={sysDraft.telegramUsername}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, telegramUsername: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={64}
                    placeholder="@RainakshGamingSystem"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Telegram Channel / Support Link</label>
                  <input
                    value={sysDraft.telegramUrl}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, telegramUrl: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={200}
                    placeholder="https://t.me/RainakshGamingSystem"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Office Address</label>
                  <input
                    value={sysDraft.officeAddress}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, officeAddress: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={200}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">24x7 Support Email</label>
                  <input
                    value={sysDraft.supportContact}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, supportContact: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={120}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Super Admin Display Name</label>
                  <input
                    value={sysDraft.adminDisplayName}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, adminDisplayName: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={60}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">About Us Heading</label>
                  <input
                    value={sysDraft.aboutTitle}
                    onChange={(e) => {
                      setSysDraft((s) => ({ ...s, aboutTitle: e.target.value }));
                      setSysDirty(true);
                    }}
                    maxLength={120}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Welcome Showcase Message</label>
                <textarea
                  rows={2}
                  value={sysDraft.welcomeMessage}
                  onChange={(e) => {
                    setSysDraft((s) => ({ ...s, welcomeMessage: e.target.value }));
                    setSysDirty(true);
                  }}
                  maxLength={600}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">About Us Story / Company Overview</label>
                <textarea
                  rows={3}
                  value={sysDraft.aboutDescription}
                  onChange={(e) => {
                    setSysDraft((s) => ({ ...s, aboutDescription: e.target.value }));
                    setSysDirty(true);
                  }}
                  maxLength={1200}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 cursor-pointer font-bold">
                  <Upload className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{sysDraft.aboutPhotoDataUrl ? 'Replace About Us Team Photo' : 'Upload About Us Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const { dataUrl } = await compressImagePreservingAspect(file, 720, 0.76, 225000);
                        setSysDraft((s) => ({ ...s, aboutPhotoDataUrl: dataUrl }));
                        setSysDirty(true);
                        setSysError('');
                      } catch (err) {
                        setSysError(err instanceof Error ? err.message : 'Unable to process About Us photo.');
                      }
                    }}
                  />
                </label>
                {sysDraft.aboutPhotoDataUrl && (
                  <img
                    src={sysDraft.aboutPhotoDataUrl}
                    alt="About Us preview"
                    className="h-12 w-auto rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                )}
              </div>

              <div>
                <label className="block font-bold mb-1">Top Notice Banner</label>
                <input
                  value={sysDraft.noticeBanner}
                  onChange={(e) => {
                    setSysDraft((s) => ({ ...s, noticeBanner: e.target.value }));
                    setSysDirty(true);
                  }}
                  maxLength={300}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {(
                  [
                    { key: 'allowRegistrations', label: 'Allow Registrations' },
                    { key: 'allowFreeGaming', label: 'Allow Free Gaming ₹0' },
                    { key: 'allowEarningPlans', label: 'Allow Earning Plans' },
                    { key: 'maintenanceMode', label: 'Maintenance Mode' },
                  ] as const
                ).map((sw) => {
                  const enabled = Boolean(sysDraft[sw.key]);
                  return (
                    <button
                      key={sw.key}
                      type="button"
                      onClick={() => {
                        setSysDraft((s) => ({ ...s, [sw.key]: !s[sw.key] }));
                        setSysDirty(true);
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        sw.key === 'maintenanceMode' && enabled
                          ? 'border-rose-500 bg-rose-500/15'
                          : enabled
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-slate-200 dark:border-slate-800 opacity-75'
                      }`}
                    >
                      <div className="font-bold">{sw.label}</div>
                      <div className="text-[11px] mt-1 font-semibold">
                        {enabled ? 'ON' : 'OFF'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {sysNotice && (
                <div className="text-xs font-bold text-emerald-500">{sysNotice}</div>
              )}
              {sysError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-500">
                  {sysError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingSys}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingSys ? 'Publishing...' : 'Save & Publish Live System Settings'}
              </button>
            </form>
          </section>

          {/* Live Cloud Sync & GitHub Pages Deployment Readiness Check */}
          <section className="p-4 sm:p-5 rounded-2xl border border-emerald-500/35 bg-white dark:bg-slate-900 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-emerald-500 shrink-0" />
                <div>
                  <h3 className="text-base font-extrabold">
                    Live Cloud Sync &amp; GitHub Pages Readiness
                  </h3>
                  <p className="text-slate-500">
                    Verifies instant Firestore sync between your live GitHub Pages site and this Admin Panel.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncCheckBusy}
                onClick={async () => {
                  setSyncCheckBusy(true);
                  const started = performance.now();
                  try {
                    const snap = await getDocFromServer(doc(db, 'system_config', 'rgs_platform'));
                    const latencyMs = Math.max(1, Math.round(performance.now() - started));
                    setSyncCheckResult({
                      ok: true,
                      latencyMs,
                      message: snap.exists()
                        ? `Live Cloud Firestore connected (${latencyMs}ms) — system_config & ${effectiveAdminPlayers.length} member records synced in real time.`
                        : `Live Cloud Firestore connected (${latencyMs}ms) — ready to publish system settings.`,
                    });
                    audioFx.victory();
                  } catch (err) {
                    const latencyMs = Math.max(1, Math.round(performance.now() - started));
                    setSyncCheckResult({
                      ok: false,
                      latencyMs,
                      message:
                        err instanceof Error
                          ? err.message
                          : 'Unable to reach Firestore server right now.',
                    });
                    audioFx.error();
                  } finally {
                    setSyncCheckBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold disabled:opacity-50"
              >
                <Activity className={`w-3.5 h-3.5 ${syncCheckBusy ? 'animate-pulse' : ''}`} />
                <span>{syncCheckBusy ? 'Checking Live Server...' : 'Test Live Cloud Sync'}</span>
              </button>
            </div>

            {syncCheckResult && (
              <div
                className={`p-3 rounded-xl border font-semibold ${
                  syncCheckResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                }`}
              >
                {syncCheckResult.message}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-bold text-slate-500">Firebase Project &amp; DB</div>
                <div className="font-mono-num font-extrabold truncate">
                  {firebaseConfig.projectId}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num truncate">
                  DB: {(firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-bold text-slate-500">Current Domain Hostname</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-extrabold truncate">
                    {typeof window !== 'undefined' ? window.location.hostname : 'localhost'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const host = typeof window !== 'undefined' ? window.location.hostname : '';
                      if (!host) return;
                      copyToClipboard(host);
                      setCopiedKey('live_host');
                      window.setTimeout(() => setCopiedKey(''), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold shrink-0"
                  >
                    {copiedKey === 'live_host' ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'live_host' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="text-[11px] text-slate-500">
                  {typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')
                    ? 'Running on Live GitHub Pages'
                    : 'Preview / Local Origin'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-bold text-slate-500">Google Sheets Auto-Sync</div>
                <div className="font-extrabold">
                  {sysDraft.registrationSheetId || systemConfig?.registrationSheetId
                    ? getWorkspaceToken()
                      ? 'Workspace Connected (Live Sync Ready)'
                      : 'Sheet Linked — Authorize Workspace in Browser'
                    : 'Not Linked Yet (Use Users Sheet Tab)'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Uses isolated OAuth so Admin login stays active.
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-extrabold">External Console Checklist (Verify Once):</div>
              <div>
                1. <strong>Firebase Console:</strong> Authentication → Sign-in method → enable <strong>Email/Password</strong>, and Authentication → Settings → Authorized domains → add <code>&lt;username&gt;.github.io</code>.
              </div>
              <div>
                2. <strong>GitHub Repository:</strong> Settings → Pages → Source set to <strong>GitHub Actions</strong> or branch <strong>main /docs</strong>.
              </div>
            </div>
          </section>

          {/* Support & Contact Us Inquiries Inbox */}
          <section className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-indigo-500" />
              <h3 className="text-base font-extrabold">
                Contact Us &amp; Support Inquiries ({supportInquiries.length})
              </h3>
            </div>
            {supportInquiries.length === 0 ? (
              <p className="text-slate-500">No support inquiries submitted yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {supportInquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-extrabold">
                        [{inq.status.toUpperCase()}] {inq.subject}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        From: {inq.name} ({inq.email})
                        {inq.telegramOrPhone ? ` · ${inq.telegramOrPhone}` : ''}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 rgs-wrap-safe">
                        {inq.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateSupportInquiryStatus(
                          inq.id,
                          inq.status === 'open' ? 'resolved' : 'open'
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg font-bold shrink-0 ${
                        inq.status === 'open'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {inq.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* EXISTING ANALYTICS, NOTIFICATIONS & CREDENTIAL VAULT (Visible to all on analytics, or when Admin selects vault_analytics) */}
      {(!isAdmin || adminTab === 'vault_analytics') && (
        <>
      {/* Analytics Overview */}
      <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <RGSEmblem size={24} />
          <h2 className="text-lg font-bold inline-flex items-center gap-2 flex-wrap">
            <span>RAINAKSH GAMING SYSTEM</span>
            <RGSWordmark size="xs" />
            <span>Live Analytics</span>
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Active Players', value: allPlayers.length },
            { label: 'Live Voice Rooms', value: rooms.length },
            { label: 'Total Coins Pool', value: totalCoins.toLocaleString() },
            { label: 'Matches & Charm', value: `${totalMatches} / ${totalCharm.toLocaleString()}` },
          ].map((stat) => (
            <div key={stat.label} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{stat.label}</div>
              <div className="text-xl font-bold font-mono-num mt-1">{stat.value}</div>
            </div>
          ))}
        </div>

        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold text-slate-500">Top Player Activeness Distribution</div>
          {allPlayers
            .slice()
            .sort((a, b) => b.activeness - a.activeness)
            .slice(0, 6)
            .map((p) => {
              const pct = Math.max(6, Math.round((p.activeness / maxActiveness) * 100));
              return (
                <div key={p.uid} className="flex items-center gap-3 text-xs">
                  <span className="w-28 truncate font-medium">{p.displayName}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-16 text-right font-mono-num">{p.activeness}</span>
                </div>
              );
            })}
        </div>
      </section>

      {/* Customizable Notification & Tournament Alert Controls */}
      <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-cyan-500" />
            <h3 className="text-lg font-bold">Notifications &amp; Tournament Alerts</h3>
          </div>
          <button
            type="button"
            onClick={requestPushSupport}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/15 text-cyan-500 text-xs font-semibold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
          >
            Enable Push Alerts
          </button>
        </div>
        {pushNotice && <div className="text-xs text-cyan-500 font-medium">{pushNotice}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(
            [
              { key: 'tournaments', label: 'Tournament Alerts' },
              { key: 'gifts', label: 'Gift & Charm Alerts' },
              { key: 'relationships', label: 'Relationship Invites' },
              { key: 'guild', label: 'Guild Updates' },
              { key: 'sound', label: 'Game Sound FX' },
            ] as { key: keyof NotificationPrefs; label: string }[]
          ).map((item) => {
            const isSound = item.key === 'sound';
            const enabled = notifPrefs[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => togglePref(item.key)}
                className={`p-3 rounded-xl border text-left transition-colors min-h-[64px] ${
                  enabled
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold">{item.label}</div>
                  {isSound && (
                    <span
                      key={soundBounceTick}
                      className={`inline-flex items-center justify-center shrink-0 ${
                        soundBounceTick > 0 ? 'animate-sound-bounce' : ''
                      }`}
                    >
                      {enabled ? (
                        <Volume2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <VolumeX className="w-4 h-4 text-slate-400" />
                      )}
                    </span>
                  )}
                </div>
                <div
                  className={`text-[11px] mt-1 font-medium ${
                    enabled ? 'text-emerald-500' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {enabled ? 'Enabled' : 'Muted'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Admin Moderation Console & Secure Top 30 Credential Vault */}
      {isAdmin ? (
        <div className="space-y-6">
          {/* Admin-Only Top 30 Ranked Credential & Login Address Vault */}
          <section className="p-5 rounded-2xl border border-amber-500/40 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-amber-500" />
                  <h3 className="text-lg font-bold">
                    Ranked Roster &amp; Secure Credential Vault ({vaultCount}/30 Ranked Accounts)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Admin-only registry displaying every Leaderboard player&apos;s Login Address, @Username, and AES-256-GCM / PBKDF2-SHA256 secured password.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                {unlockedCount > 0 ? `Vault Unlocked (${unlockedCount})` : 'Vault Encrypted'}
              </span>
            </div>

            {/* Passphrase Gate + Provisioning Bar */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[220px]">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={vaultPassphrase}
                    onChange={(e) => setVaultPassphrase(e.target.value)}
                    placeholder="Admin Vault Passphrase (in-memory only, 6+ chars)..."
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={provisioning}
                  onClick={handleProvisionTop30}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  {provisioning ? 'Provisioning 30 Profiles...' : 'Provision 30 Ranked Profiles'}
                </button>
                {vaultCount > 0 && (
                  unlockedCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleLockVault}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Lock Vault
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={unlocking}
                      onClick={handleUnlockVault}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      {unlocking ? 'Decrypting...' : 'Unlock Passwords'}
                    </button>
                  )
                )}
              </div>

              {vaultNotice && (
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {vaultNotice}
                </div>
              )}
              {vaultError && (
                <div className="text-xs font-semibold text-rose-500">
                  {vaultError}
                </div>
              )}
            </div>

            {/* Search Ranked Roster */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Search rank #, display name, @username, player code, room ID, or login address..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
            </div>

            {/* Synchronized Leaderboard Roster with Login Address & Encrypted Password */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[560px] overflow-y-auto pr-1">
              {rankedRoster.map(({ rank, player: p, points, vault, loginAddress }) => {
                const decryptedPass = unlockedPasswords[p.uid];
                const isRevealed = Boolean(revealedUids[p.uid]) && Boolean(decryptedPass);
                return (
                  <div key={p.uid} className="py-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-black text-amber-500">
                            #{String(rank).padStart(2, '0')}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {p.displayName}
                          </span>
                          <span className="font-mono-num text-slate-500">
                            @{p.username} · {p.playerCode} · Room #{p.roomId}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300 font-mono-num">
                          <span>
                            Login Address:{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {loginAddress || 'Not registered yet'}
                            </strong>
                          </span>
                          {loginAddress && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`email_${p.uid}`, loginAddress)}
                              className="inline-flex items-center gap-1 text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline"
                            >
                              {copiedKey === `email_${p.uid}` ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy Login
                                </>
                              )}
                            </button>
                          )}
                          <span className="text-amber-600 dark:text-amber-400">
                            {points.toLocaleString()} pts
                          </span>
                        </div>
                      </div>

                      {vault && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-num">
                            {isRevealed ? decryptedPass : '••••••••••••'}
                          </span>
                          {decryptedPass && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedUids((prev) => ({ ...prev, [p.uid]: !prev[p.uid] }))
                                }
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                aria-label={isRevealed ? 'Hide password' : 'Reveal password'}
                              >
                                {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(`pass_${p.uid}`, decryptedPass)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                              >
                                {copiedKey === `pass_${p.uid}` ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    Copy Pass
                                  </>
                                )}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRotatingUid(rotatingUid === p.uid ? '' : p.uid);
                              setCustomRotatePass('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Rotate
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyUid(verifyUid === p.uid ? '' : p.uid);
                              setVerifyCandidate('');
                              setVerifyStatus('');
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                          >
                            Verify Hash
                          </button>
                        </div>
                      )}
                    </div>

                    {vault && rotatingUid === p.uid && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center gap-2">
                        <input
                          type="password"
                          value={customRotatePass}
                          onChange={(e) => setCustomRotatePass(e.target.value)}
                          placeholder="New password (blank = auto-generate 12-char)..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRotatePassword(vault)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold"
                        >
                          Save &amp; Re-Encrypt
                        </button>
                      </div>
                    )}

                    {vault && verifyUid === p.uid && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="password"
                            value={verifyCandidate}
                            onChange={(e) => setVerifyCandidate(e.target.value)}
                            placeholder="Test candidate password against PBKDF2-SHA256 hash..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleVerifyHash(vault)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Check PBKDF2
                          </button>
                        </div>
                        {verifyStatus && (
                          <div className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                            {verifyStatus}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Player Moderation & Reports */}
          <section className="p-5 rounded-2xl border border-rose-500/30 bg-white dark:bg-slate-900 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-500" />
              <h3 className="text-lg font-bold">Admin Moderation Console</h3>
            </div>

            {/* Player Moderation Table */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500">Player Roster &amp; Controls</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto pr-1">
                {allPlayers.map((p) => (
                  <div key={p.uid} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-sm">
                        {p.displayName}{' '}
                        <span className="font-mono-num text-amber-500">({p.playerCode})</span>
                      </div>
                      <div className="text-slate-500 font-mono-num">
                        @{p.username} · Room #{p.roomId} · {p.coins}c · {p.isMuted ? 'Muted' : 'Voice OK'} · {p.isBanned ? 'BANNED' : 'Active'}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickGrantCoins(p, 500)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 font-semibold"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        +500c
                      </button>
                      <button
                        type="button"
                        onClick={() => adminToggleMute(p.uid, !p.isMuted)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                      >
                        {p.isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                        {p.isMuted ? 'Unmute' : 'Mute'}
                      </button>
                      <button
                        type="button"
                        onClick={() => adminToggleBan(p.uid, !p.isBanned)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-500 font-semibold"
                      >
                        {p.isBanned ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                        {p.isBanned ? 'Unban' : 'Ban'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reports Queue */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Moderation Reports ({reports.length})</div>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-500">No open community reports.</p>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold">
                        [{rep.status.toUpperCase()}] {rep.targetType}: {rep.targetName}
                      </div>
                      <div className="text-slate-500">{rep.reason}</div>
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => resolveReport(rep.id, 'resolved')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveReport(rep.id, 'dismissed')}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Content Moderation */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Recent Moments Moderation</div>
              {flaggedMoments.slice(0, 8).map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{m.authorName}: </span>
                    <span className="text-slate-500 truncate">{m.content}</span>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => adminFlagMoment(m.id, !m.isFlagged)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700"
                    >
                      {m.isFlagged ? 'Unflag' : 'Hide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => adminDeleteMoment(m.id)}
                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500"
                      aria-label="Delete moment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="p-5 rounded-2xl border border-amber-500/35 bg-white dark:bg-slate-900 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-extrabold text-sm">
            <Lock className="w-4 h-4 shrink-0" />
            <span>Admin Panel Password Required</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Enter the Admin Password to unlock the RAINAKSH GAMING SYSTEM (RGS) Admin Control Panel.
          </p>
          {onUnlockAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (unlockBusy) return;
                setUnlockError('');
                setUnlockBusy(true);
                try {
                  const res = await onUnlockAdmin(unlockPassInput);
                  if (!res.ok) {
                    setUnlockError(res.error || 'Incorrect Admin Password.');
                  } else {
                    setUnlockPassInput('');
                  }
                } finally {
                  setUnlockBusy(false);
                }
              }}
              className="flex flex-col sm:flex-row gap-2 max-w-md"
            >
              <div className="relative flex-1">
                <input
                  required
                  type={showUnlockPass ? 'text' : 'password'}
                  value={unlockPassInput}
                  onChange={(e) => {
                    setUnlockPassInput(e.target.value);
                    if (unlockError) setUnlockError('');
                  }}
                  placeholder="Enter Admin Password"
                  className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => setShowUnlockPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showUnlockPass ? 'Hide password' : 'Show password'}
                >
                  {showUnlockPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={unlockBusy}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs disabled:opacity-50"
              >
                {unlockBusy ? 'Unlocking...' : 'Unlock Admin Panel'}
              </button>
            </form>
          )}
          {unlockError && (
            <div className="text-rose-500 font-semibold">{unlockError}</div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
