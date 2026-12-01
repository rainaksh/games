import heroShowcaseImg from './images/rgs_hero_showcase_1796090753061.jpg';
import voiceStageImg from './images/rgs_voice_stage_1796090753513.jpg';
import oceanYachtImg from './images/rgs_ocean_yacht_1796090754069.jpg';
import royalPalaceImg from './images/rgs_royal_palace_1796090754708.jpg';
import typingCyberImg from './images/rgs_typing_cyber_1796090755439.jpg';
import teamStudioImg from './images/rgs_team_studio_1796090756105.jpg';
import partyLoungeImg from './images/ioisplay_party_lounge_1795361181501.jpg';
import ludoArenaImg from './images/game_ludo_arena_1795361181098.jpg';
import drawGuessImg from './images/game_draw_guess_1795361181162.jpg';
import undercoverSpyImg from './images/game_undercover_spy_1795361181362.jpg';

export const RGS_MEDIA = {
  heroShowcase: heroShowcaseImg,
  voiceStage: voiceStageImg,
  oceanYacht: oceanYachtImg,
  royalPalace: royalPalaceImg,
  typingCyber: typingCyberImg,
  teamStudio: teamStudioImg,
  partyLounge: partyLoungeImg,
  ludoArena: ludoArenaImg,
  drawGuess: drawGuessImg,
  undercoverSpy: undercoverSpyImg,
} as const;

export interface RGSShowcaseSlideItem {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  accent: string;
  imageUrl: string;
  actionTarget?: 'WHO_SPY' | 'LUDO' | 'DRAW_GUESS' | 'TYPING_ARENA' | 'VOICE_LOBBY' | 'EXTERNAL';
  linkUrl?: string;
}

export const RGS_SHOWCASE_SLIDES: RGSShowcaseSlideItem[] = [
  {
    id: 'rgs_showcase_arena',
    title: 'RAINAKSH 3D & Party Stage',
    subtitle: '8-seat live voice rooms, real-time multiplayer tables & custom 3D/4D avatars',
    tag: 'Live Arena',
    accent: '#22d3ee',
    imageUrl: RGS_MEDIA.heroShowcase,
    actionTarget: 'VOICE_LOBBY',
  },
  {
    id: 'rgs_showcase_voice',
    title: 'Purple Heart 3D Voice Stage',
    subtitle: 'Crystal WebRTC stage audio, synced DJ deck, 2P emotes & combo gift cashback',
    tag: 'Voice Rooms',
    accent: '#c084fc',
    imageUrl: RGS_MEDIA.voiceStage,
    actionTarget: 'VOICE_LOBBY',
  },
  {
    id: 'rgs_showcase_ludo',
    title: 'Royal Ludo & Strategy Tables',
    subtitle: 'Cross-device synced boards, clan tournaments & Gold Coin rewards',
    tag: 'Multiplayer',
    accent: '#f59e0b',
    imageUrl: RGS_MEDIA.ludoArena,
    actionTarget: 'LUDO',
  },
  {
    id: 'rgs_showcase_typing',
    title: 'EN & Hindi Typing Rainaksh',
    subtitle: 'Bilingual speed drills, combo streaks & boss challenges saved to your RGS ID',
    tag: 'Skill Rainaksh',
    accent: '#38bdf8',
    imageUrl: RGS_MEDIA.typingCyber,
    actionTarget: 'TYPING_ARENA',
  },
  {
    id: 'rgs_showcase_ocean',
    title: 'Ocean Moon Party Deck',
    subtitle: 'Moonlit lounge atmosphere with ambient live wallpapers & friend alerts',
    tag: 'Room Theme',
    accent: '#06b6d4',
    imageUrl: RGS_MEDIA.oceanYacht,
    actionTarget: 'VOICE_LOBBY',
  },
  {
    id: 'rgs_showcase_royal',
    title: 'Grand Royal Championship Hall',
    subtitle: 'VIP frames, BFF/Couple rings, Guild crowns & verified Plan 01–07 payouts',
    tag: 'VIP Lounge',
    accent: '#fbbf24',
    imageUrl: RGS_MEDIA.royalPalace,
    actionTarget: 'WHO_SPY',
  },
];
