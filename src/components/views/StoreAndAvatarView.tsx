import React, { useEffect, useState } from 'react';
import { Check, Coins, Crown, Gem, Gift, Palette, RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Ticket } from 'lucide-react';
import {
  AvatarConfig,
  AvatarEmote3DType,
  AvatarEmotionType,
  AvatarPoseState,
  COIN_PACKS,
  computeLevelFromExp,
  DecorationSubType,
  DEFAULT_AVATAR_POSE,
  EXTENDED_SHOP_CATALOG,
  ExtendedShopItem,
  ExtendedShopTab,
  PlayerProfile,
  STORE_CATALOG,
  StoreItem,
  TOKEN_CURRENCY_PACKS,
  TokenCurrencyPack,
} from '../../types/ioisplay';
import { craftCosmeticWithShards, safeUpdatePlayerDoc, saveAvatarAndProfileDetails } from '../../firebase/playerService';
import {
  buyOrEquipExtendedShopItem,
  buyTokenCurrencyPack,
  giftRelationshipToken,
} from '../../firebase/giftAndBffService';
import { Avatar3D } from '../Avatar3D';
import { audioFx } from '../../utils/audioFx';
import { recordDailyActivity } from '../../utils/dailyActivityTracker';
import { RGSEmblem, RGSWordmark } from '../RGSBrandLogo';

interface StoreAndAvatarViewProps {
  player: PlayerProfile;
  allPlayers?: PlayerProfile[];
}

const SKIN_TONES = ['#f3c6a5', '#d99b78', '#b87654', '#855138', '#523222'];
const HAIR_COLORS = ['#1e293b', '#78350f', '#eab308', '#dc2626', '#2563eb', '#ec4899'];
const OUTFIT_COLORS = ['#2563eb', '#0f172a', '#10b981', '#dc2626', '#8b5cf6', '#f59e0b'];

export const StoreAndAvatarView: React.FC<StoreAndAvatarViewProps> = ({ player, allPlayers = [] }) => {
  const [subTab, setSubTab] = useState<'store' | 'avatar' | 'coins'>('store');
  const [shopTab, setShopTab] = useState<ExtendedShopTab>('relationship');
  const [decorFilter, setDecorFilter] = useState<'all' | DecorationSubType>('all');
  const [relFilter, setRelFilter] = useState<'all' | 'token' | 'ring'>('all');
  const [giftTargetUid, setGiftTargetUid] = useState<string>('');

  const [draftConfig, setDraftConfig] = useState<AvatarConfig>(player.avatarConfig);
  const [draftFrame, setDraftFrame] = useState<string>(player.activeFrame || 'frame_bronze');
  const [previewPose, setPreviewPose] = useState<AvatarPoseState>(DEFAULT_AVATAR_POSE);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Keep draftConfig synced when profile photos or frame change remotely so saving 3D look never wipes photos!
  useEffect(() => {
    setDraftConfig((prev) => ({
      ...prev,
      ...player.avatarConfig,
      photoDataUrl: player.avatarConfig?.photoDataUrl ?? prev.photoDataUrl ?? '',
      coverPhotoDataUrl: player.avatarConfig?.coverPhotoDataUrl ?? prev.coverPhotoDataUrl ?? '',
    }));
    setDraftFrame(player.activeFrame || 'frame_bronze');
  }, [player.avatarConfig, player.activeFrame]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  const otherPlayers = allPlayers.filter((p) => p.uid !== player.uid);
  const selectedRecipient =
    otherPlayers.find((p) => p.uid === giftTargetUid) || otherPlayers[0] || player;

  const handleSaveAvatar = async () => {
    setSaving(true);
    try {
      await saveAvatarAndProfileDetails(player.uid, {
        displayName: player.displayName,
        bio: player.bio,
        gender: player.gender,
        avatarConfig: {
          ...draftConfig,
          photoDataUrl: player.avatarConfig?.photoDataUrl ?? draftConfig.photoDataUrl ?? '',
          coverPhotoDataUrl: player.avatarConfig?.coverPhotoDataUrl ?? draftConfig.coverPhotoDataUrl ?? '',
        },
        activeFrame: draftFrame,
      });
      audioFx.coin();
      showToast('3D/4D Avatar & Frame saved safely (photos preserved)!');
    } finally {
      setSaving(false);
    }
  };

  const handleBuyClassicStoreItem = async (item: StoreItem) => {
    const alreadyOwned =
      item.category === 'frame'
        ? player.ownedFrames.includes(item.id)
        : item.category === 'skin'
          ? player.ownedSkins.includes(item.id)
          : false;

    if (alreadyOwned) {
      if (item.category === 'frame') {
        setDraftFrame(item.id);
        await safeUpdatePlayerDoc(player.uid, {
          activeFrame: item.id.slice(0, 32),
        });
        audioFx.tap();
        showToast(`Equipped ${item.name}!`);
      }
      return;
    }

    if (player.coins < item.priceCoins) {
      audioFx.error();
      showToast('Insufficient Coins! Visit Buy Coins tab.');
      return;
    }

    try {
      const updates: Record<string, unknown> = {
        coins: Math.max(0, Math.round((player.coins || 0) - item.priceCoins)),
      };
      if (item.category === 'frame') {
        updates.ownedFrames = [...player.ownedFrames, item.id].slice(0, 40);
        updates.activeFrame = item.id.slice(0, 32);
        setDraftFrame(item.id);
      } else if (item.category === 'skin') {
        updates.ownedSkins = [...player.ownedSkins, item.id].slice(0, 40);
      } else if (item.id === 'power_2x_exp') {
        const nextExp = Math.max(0, Math.round((player.exp || 0) + 180));
        updates.exp = nextExp;
        updates.level = computeLevelFromExp(nextExp);
        updates.activeness = Math.max(0, Math.round((player.activeness || 0) + 40));
      } else if (item.id === 'power_lucky_dice') {
        updates.charm = Math.max(0, Math.round((player.charm || 0) + 120));
        updates.activeness = Math.max(0, Math.round((player.activeness || 0) + 60));
      }

      await safeUpdatePlayerDoc(player.uid, updates);
      audioFx.victory();
      showToast(`Purchased ${item.name}!`);
    } catch {
      audioFx.error();
      showToast('Unable to complete purchase right now. Please try again.');
    }
  };

  const handleCraftWithShards = async (item: StoreItem) => {
    const res = await craftCosmeticWithShards(player, item);
    if (res.ok) {
      if (item.category === 'frame') {
        setDraftFrame(item.id);
      }
      audioFx.victory();
      showToast(`Crafted ${item.name} with ${item.shardCost} Rare Shards!`);
    } else {
      audioFx.error();
      showToast(res.error || 'Unable to craft item.');
    }
  };

  const handleExtendedBuyOrEquip = async (item: ExtendedShopItem, useShards = false) => {
    const res = await buyOrEquipExtendedShopItem(player, item, useShards);
    if (res.ok) {
      if (item.subType === 'frame') {
        setDraftFrame(item.id);
      }
      audioFx.victory();
      showToast(res.action === 'equipped' ? `Equipped ${item.name}!` : `Purchased & equipped ${item.name}!`);
    } else {
      audioFx.error();
      showToast(res.error || 'Purchase failed.');
    }
  };

  const handleGiftToken = async (item: ExtendedShopItem) => {
    const res = await giftRelationshipToken(player, selectedRecipient, item);
    if (res.ok) {
      audioFx.gift();
      showToast(`Sent ${item.name} token to ${selectedRecipient.displayName}!`);
    } else {
      audioFx.error();
      showToast(res.error || 'Unable to send token.');
    }
  };

  const handleBuyCoinPack = async (packCoins: number, bonusCoins: number, label: string) => {
    const total = packCoins + bonusCoins;
    try {
      await safeUpdatePlayerDoc(player.uid, {
        coins: Math.max(0, Math.round((player.coins || 0) + total)),
        diamonds: Math.max(0, Math.round((player.diamonds || 0) + Math.floor(total / 100))),
        activeness: Math.max(0, Math.round((player.activeness || 0) + 25)),
      });
      recordDailyActivity(player.uid, 'BUY_GOLD');
      audioFx.coin();
      showToast(`${label} credited: +${total.toLocaleString()} Gold & +${Math.floor(total / 100)} Diamonds!`);
    } catch {
      audioFx.error();
      showToast('Unable to credit coin pack right now. Please try again.');
    }
  };

  const handleBuyTokenPack = async (pack: TokenCurrencyPack) => {
    const res = await buyTokenCurrencyPack(player, pack);
    if (res.ok) {
      audioFx.victory();
      showToast(`${pack.name} complete: ${pack.badgeText} added!`);
    } else {
      audioFx.error();
      showToast(res.error || 'Unable to exchange tokens.');
    }
  };

  const extendedShopItems = EXTENDED_SHOP_CATALOG.filter((item) => {
    if (item.tab !== shopTab) return false;
    if (shopTab === 'decorations' && decorFilter !== 'all') {
      return item.subType === decorFilter;
    }
    if (shopTab === 'relationship' && relFilter !== 'all') {
      return item.subType === relFilter;
    }
    return true;
  });

  const ownedShopItems = Array.isArray(player.ownedShopItems) ? player.ownedShopItems : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {[
            { id: 'store' as const, label: 'RGS Shop', icon: ShoppingBag },
            { id: 'avatar' as const, label: '3D/4D Avatar Studio', icon: Palette },
            { id: 'coins' as const, label: 'Buy Coins & Tokens', icon: Coins },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setSubTab(t.id);
                }}
                className={`rgs-btn-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  subTab === t.id
                    ? 'rgs-btn-3d-active bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.id === 'store' ? (
                  <span className="inline-flex items-center gap-1.5">
                    <RGSEmblem size={16} />
                    <RGSWordmark size="xs" framed={false} />
                    <span>Shop</span>
                  </span>
                ) : (
                  <>
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3.5 text-xs font-semibold tabular-nums">
          <span className="text-amber-500">{player.coins.toLocaleString()} Gold</span>
          <span className="text-sky-500">{(player.blueCoins ?? 0).toLocaleString()} Blue Coins</span>
          <span className="text-orange-500">{(player.orangeCoins ?? 0).toLocaleString()} Orange Coins</span>
          <span className="text-cyan-500">{player.diamonds.toLocaleString()} Diamonds</span>
          <span className="inline-flex items-center gap-1 text-purple-500">
            <Gem className="w-3.5 h-3.5" />
            {(player.cosmeticShards ?? 0).toLocaleString()} Rare Shards
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-500">
            <Ticket className="w-3.5 h-3.5" />
            {(player.giveawayTickets ?? 0).toLocaleString()} Tickets
          </span>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-500">
          {toast}
        </div>
      )}

      {subTab === 'store' && (
        <div className="space-y-5">
          {/* 6 Shop Tabs: Relationship | Decorations | Voice Room | Items | Games | Family */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'relationship' as const, label: 'Rings & Tokens' },
                { id: 'decorations' as const, label: 'Decorations' },
                { id: 'voice_room' as const, label: 'Voice Room' },
                { id: 'items' as const, label: 'Items' },
                { id: 'games' as const, label: 'Games' },
                { id: 'family' as const, label: 'Family' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setShopTab(st.id);
                  }}
                  className={`rgs-btn-3d px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    shopTab === st.id
                      ? 'rgs-btn-3d-active bg-cyan-500 text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {shopTab === 'relationship' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex gap-1.5">
                  {[
                    { id: 'all' as const, label: 'All Rings & Tokens' },
                    { id: 'ring' as const, label: '💍 Rings' },
                    { id: 'token' as const, label: '🎫 Tokens' },
                  ].map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setRelFilter(rf.id)}
                      className={`rgs-btn-3d px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                        relFilter === rf.id
                          ? 'rgs-btn-3d-active bg-pink-500 text-white border-pink-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSubTab('coins')}
                    className="rgs-btn-3d px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30"
                  >
                    + Buy Token Packs
                  </button>
                </div>
                {otherPlayers.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-medium">To:</span>
                    <select
                      value={selectedRecipient.uid}
                      onChange={(e) => setGiftTargetUid(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      {otherPlayers.map((p) => (
                        <option key={p.uid} value={p.uid}>
                          {p.displayName} ({p.playerCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {shopTab === 'decorations' && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'All' },
                  { id: 'frame' as const, label: 'Frames' },
                  { id: 'mount' as const, label: 'Mounts' },
                  { id: 'chat_bubble' as const, label: 'Chat Bubbles' },
                  { id: 'profile_effect' as const, label: 'Profile Effects' },
                  { id: 'profile_theme' as const, label: 'Themes' },
                  { id: 'chat_badge' as const, label: 'Chat Badges' },
                ].map((df) => (
                  <button
                    key={df.id}
                    type="button"
                    onClick={() => setDecorFilter(df.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border ${
                      decorFilter === df.id
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {df.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Extended Shop Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {extendedShopItems.map((item) => {
              const isEquipableCat = item.tab === 'decorations' || item.subType === 'room_bg';
              const isOwned =
                item.subType === 'frame'
                  ? player.ownedFrames.includes(item.id) || ownedShopItems.includes(item.id)
                  : isEquipableCat && ownedShopItems.includes(item.id);

              const isEquipped =
                (item.equipKey === 'activeFrame' && player.activeFrame === item.id) ||
                (item.equipKey === 'activeMount' && player.activeMount === item.id) ||
                (item.equipKey === 'activeChatBubble' && player.activeChatBubble === item.id) ||
                (item.equipKey === 'activeProfileEffect' && player.activeProfileEffect === item.id) ||
                (item.equipKey === 'activeRoomBackground' && player.activeRoomBackground === item.id) ||
                (item.equipKey === 'activeProfileTheme' && player.activeProfileTheme === item.id) ||
                (item.equipKey === 'activeChatBadge' && player.activeChatBadge === item.id);

              return (
                <div
                  key={item.id}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: item.accent }}>
                        {item.subType.replace('_', ' ')}
                      </span>
                      <span className="text-2xl">{item.emoji}</span>
                    </div>
                    <h4 className="font-bold text-base">{item.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.description}</p>
                  </div>

                  <div className="space-y-2">
                    {item.tab === 'relationship' ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleExtendedBuyOrEquip(item, false)}
                          className="py-2.5 px-3 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-bold tabular-nums"
                        >
                          Buy · {item.priceCoins.toLocaleString()}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGiftToken(item)}
                          className="py-2.5 px-3 rounded-xl bg-pink-500 text-white hover:bg-pink-400 text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          Gift Friend
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleExtendedBuyOrEquip(item, false)}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            isEquipped
                              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                              : isOwned
                                ? 'bg-slate-800 text-white hover:bg-slate-700'
                                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          }`}
                        >
                          {isEquipped ? (
                            <>
                              <Check className="w-4 h-4" />
                              Equipped
                            </>
                          ) : isOwned ? (
                            'Equip'
                          ) : item.currency === 'blueCoins' ? (
                            `Buy · ${item.priceCoins.toLocaleString()} Blue Coins`
                          ) : (
                            `Buy · ${item.priceCoins.toLocaleString()} Gold`
                          )}
                        </button>

                        {!isOwned && item.shardCost && item.shardCost > 0 && (
                          <button
                            type="button"
                            onClick={() => handleExtendedBuyOrEquip(item, true)}
                            className="w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-purple-500/40 bg-purple-500/10 text-purple-500 hover:bg-purple-500/20"
                          >
                            <Gem className="w-3.5 h-3.5" />
                            Craft · {item.shardCost} Rare Shards
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Classic Frames, 3D Gear & Powerups inside Items & Classic */}
          {shopTab === 'items' && (
            <div className="space-y-3 pt-2">
              <h4 className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Classic Frames, 3D Accessories &amp; Powerups
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {STORE_CATALOG.map((item) => {
                  const owned =
                    (item.category === 'frame' && player.ownedFrames.includes(item.id)) ||
                    (item.category === 'skin' && player.ownedSkins.includes(item.id));
                  const equipped = player.activeFrame === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-medium uppercase tracking-wide" style={{ color: item.accent }}>
                            {item.category}
                          </span>
                          {item.category === 'frame' ? (
                            <Crown className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Sparkles className="w-4 h-4 text-cyan-500" />
                          )}
                        </div>
                        <h4 className="font-bold text-base">{item.name}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.description}</p>
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => handleBuyClassicStoreItem(item)}
                          className={`w-full py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            equipped
                              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                              : owned
                                ? 'bg-slate-800 text-white hover:bg-slate-700'
                                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="w-4 h-4" />
                              Equipped
                            </>
                          ) : owned ? (
                            'Equip'
                          ) : (
                            `Buy · ${item.priceCoins} Coins`
                          )}
                        </button>

                        {!owned && item.shardCost && item.shardCost > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCraftWithShards(item)}
                            className="w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-purple-500/40 bg-purple-500/10 text-purple-500 hover:bg-purple-500/20 transition-colors"
                          >
                            <Gem className="w-3.5 h-3.5" />
                            Craft · {item.shardCost} Rare Shards
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'avatar' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <Avatar3D
              config={draftConfig}
              frameId={draftFrame}
              pose={previewPose}
              heightClass="h-80 sm:h-[26rem]"
              caption={`${player.displayName} · 3D/4D High-DPI Studio`}
            />
            {/* Live 3D/4D Emotion & Emote Tester */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-500">4D Body Emotes &amp; Facial Emotions</span>
                <button
                  type="button"
                  onClick={() => setPreviewPose(DEFAULT_AVATAR_POSE)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-cyan-400"
                >
                  <RefreshCw className="w-3 h-3" /> Reset Pose
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['happy', 'love', 'angry', 'shocked', 'cool', 'shy', 'wink'] as AvatarEmotionType[]).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setPreviewPose((p) => ({ ...p, emotion: em }))}
                    className={`rgs-btn-3d px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize ${
                      previewPose.emotion === em
                        ? 'rgs-btn-3d-active bg-pink-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['idle', 'wave', 'dance', 'jump', 'sit', 'victory', 'power'] as AvatarEmote3DType[]).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setPreviewPose((p) => ({ ...p, emote: act }))}
                    className={`rgs-btn-3d px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize ${
                      previewPose.emote === act
                        ? 'rgs-btn-3d-active bg-cyan-500 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {act}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <label className="space-y-1">
                  <span className="text-slate-400">Head Turn</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.1}
                    value={previewPose.headYaw}
                    onChange={(e) => setPreviewPose((p) => ({ ...p, headYaw: Number(e.target.value) }))}
                    className="w-full accent-cyan-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Torso Lean</span>
                  <input
                    type="range"
                    min={-0.8}
                    max={0.8}
                    step={0.1}
                    value={previewPose.torsoLean}
                    onChange={(e) => setPreviewPose((p) => ({ ...p, torsoLean: Number(e.target.value) }))}
                    className="w-full accent-cyan-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Left Arm Raise</span>
                  <input
                    type="range"
                    min={-0.3}
                    max={1.4}
                    step={0.1}
                    value={previewPose.leftArmRaise}
                    onChange={(e) => setPreviewPose((p) => ({ ...p, leftArmRaise: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Right Arm Raise</span>
                  <input
                    type="range"
                    min={-0.3}
                    max={1.4}
                    step={0.1}
                    value={previewPose.rightArmRaise}
                    onChange={(e) => setPreviewPose((p) => ({ ...p, rightArmRaise: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-base font-bold">Customize Real-Look 3D/4D Avatar</h3>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">Skin Tone</div>
              <div className="flex gap-2">
                {SKIN_TONES.map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    aria-label={`Skin ${tone}`}
                    onClick={() => setDraftConfig({ ...draftConfig, skinTone: tone })}
                    className={`w-8 h-8 rounded-full border-2 ${draftConfig.skinTone === tone ? 'border-amber-500 scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: tone }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">Hair Style</div>
              <div className="flex flex-wrap gap-2">
                {(['fade', 'spiky', 'bob', 'bun', 'sleek'] as AvatarConfig['hairStyle'][]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setDraftConfig({ ...draftConfig, hairStyle: style })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border ${
                      draftConfig.hairStyle === style
                        ? 'border-amber-500 bg-amber-500 text-slate-950 font-semibold'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">Hair &amp; Outfit Colors</div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex gap-1.5">
                  {HAIR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Hair ${c}`}
                      onClick={() => setDraftConfig({ ...draftConfig, hairColor: c })}
                      className={`w-6 h-6 rounded-full border-2 ${draftConfig.hairColor === c ? 'border-amber-500 scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex gap-1.5">
                  {OUTFIT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Outfit ${c}`}
                      onClick={() => setDraftConfig({ ...draftConfig, outfitColor: c })}
                      className={`w-6 h-6 rounded-md border-2 ${draftConfig.outfitColor === c ? 'border-amber-500 scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Outfit Style</label>
                <select
                  value={draftConfig.outfitStyle}
                  onChange={(e) => setDraftConfig({ ...draftConfig, outfitStyle: e.target.value as AvatarConfig['outfitStyle'] })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <option value="varsity">Varsity Jacket</option>
                  <option value="hoodie">Street Hoodie</option>
                  <option value="jacket">Bomber Jacket</option>
                  <option value="blazer">Party Blazer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Headgear / Accessory</label>
                <select
                  value={draftConfig.accessory}
                  onChange={(e) => setDraftConfig({ ...draftConfig, accessory: e.target.value as AvatarConfig['accessory'] })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <option value="none">None</option>
                  <option value="headphones">Studio Headphones</option>
                  <option value="glasses">Aviator Glasses</option>
                  <option value="crown">Royal Crown</option>
                  <option value="visor">Cyber Visor</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Stage Aura</label>
                <select
                  value={draftConfig.aura}
                  onChange={(e) => setDraftConfig({ ...draftConfig, aura: e.target.value as AvatarConfig['aura'] })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <option value="gold">Royal Gold</option>
                  <option value="cyan">Electric Cyan</option>
                  <option value="emerald">Emerald Pulse</option>
                  <option value="crimson">Phoenix Crimson</option>
                  <option value="none">Minimal Slate</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Active Frame</label>
                <select
                  value={draftFrame}
                  onChange={(e) => setDraftFrame(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {player.ownedFrames.map((f) => (
                    <option key={f} value={f}>
                      {f.replace('frame_', '').toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAvatar}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? 'Saving Avatar...' : 'Save 3D Avatar Look'}
            </button>
          </div>
        </div>
      )}

      {subTab === 'coins' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {COIN_PACKS.map((pack) => (
              <div
                key={pack.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-500">{pack.label}</span>
                    {pack.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-bold mt-1.5 font-mono-num">
                    {pack.coins.toLocaleString()} Gold
                  </div>
                  <div className="text-xs text-emerald-500 font-medium mt-0.5 tabular-nums">
                    {pack.bonusCoins > 0 ? `+${pack.bonusCoins.toLocaleString()} Bonus Gold` : 'Instant Gold Credit'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleBuyCoinPack(pack.coins, pack.bonusCoins, pack.label)}
                  className="rgs-btn-3d w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400"
                >
                  {pack.priceDisplay}
                </button>
              </div>
            ))}
          </div>

          {/* Token & Currency Exchange Shop Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-500" />
                Token &amp; Currency Exchange Packs
              </h3>
              <span className="text-xs text-slate-500">Blue Coins · Orange Tokens · Rare Shards · Diamonds</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {TOKEN_CURRENCY_PACKS.map((pack) => (
                <div
                  key={pack.id}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: pack.accent }}>
                        {pack.badgeText}
                      </span>
                      <span className="text-2xl">{pack.emoji}</span>
                    </div>
                    <h4 className="font-bold text-sm">{pack.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{pack.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBuyTokenPack(pack)}
                    className="rgs-btn-3d w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold text-xs"
                  >
                    Exchange {pack.costAmount.toLocaleString()} {pack.costCurrency === 'coins' ? 'Gold' : pack.costCurrency === 'diamonds' ? 'Diamonds' : 'Orange Tokens'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 flex-wrap">
                <span>RAINAKSH GAMING SYSTEM</span>
                <RGSWordmark size="xs" />
                <span>Gold Shop Policy</span>
              </div>
              <p>
                Contact RAINAKSH GAMING SYSTEM (RGS) customer service for any missing coins. Unofficial top-up channels are strictly prohibited. Under-18 users need legal guardian or parent consent before making purchases.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
