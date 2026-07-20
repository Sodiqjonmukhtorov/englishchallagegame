export interface User {
  id: string;
  email: string;
  name: string;
  isVerified: boolean;
  level: number;
  xp: number;
  coins: number;
  league: string; // 'Rookie' | 'Bronze' | 'Silver' | 'Gold' | 'Champion' | 'Legend'
  readingXp: number;
  listeningXp: number;
  writingXp: number;
  speakingXp: number;
  vocabularyXp: number;
  grammarXp: number;
  currentStreak: number;
  freezeShields: number;
  lastActiveDate: string | null;
  inviteCode: string;
  referredBy: string | null;
  isTeacher: boolean;
  selectedTheme: string; // 'Default' | 'Cyber' | 'Galaxy' | 'Neon' | 'Forest' | 'Ocean'
  selectedFrame: string; // 'None' | 'Diamond' | 'Fire' | 'Gold' | 'Lightning'
  selectedEffect: string; // 'None' | 'Snow' | 'Confetti' | 'Glow'
  selectedTitle: string; // 'None' | 'Reading Master' | 'Grammar Hero' | 'Vocabulary Hunter' | 'Champion' | 'Legend'
  inventory: string[];

  // Adaptive CEFR Learning fields
  readingDifficulty: number;
  readingPasses: number;
  readingFails: number;

  listeningDifficulty: number;
  listeningPasses: number;
  listeningFails: number;

  grammarDifficulty: number;
  grammarPasses: number;
  grammarFails: number;

  vocabularyDifficulty: number;
  vocabularyPasses: number;
  vocabularyFails: number;

  speakingDifficulty: number;
  speakingPasses: number;
  speakingFails: number;
}

export interface Reward {
  id: string;
  name: string;
  imageUrl: string;
  xpRequired: number;
  claimed: boolean;
}

export interface TeacherComment {
  id: string;
  teacherName: string;
  studentId: string;
  comment: string;
  createdAt: string;
}

export interface Achievement {
  id: string;
  titleUz: string;
  titleEn: string;
  descriptionUz: string;
  descriptionEn: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  level: number;
  xp: number;
  league: string;
  selectedTitle: string;
  selectedFrame: string;
  selectedEffect: string;
  isCurrentUser?: boolean;
}

export interface MarketItem {
  id: string;
  nameUz: string;
  nameEn: string;
  descriptionUz: string;
  descriptionEn: string;
  cost: number;
  category: 'Themes' | 'Frames' | 'Avatar Effects' | 'Profile Titles' | 'Boosters';
  value: string;
}

export interface Quest {
  id: string;
  titleUz: string;
  titleEn: string;
  xp: number;
  coins: number;
}

export interface SubmissionResponse {
  success: boolean;
  scorePercentage: number;
  feedback: string;
  xpEarned: number;
  coinsEarned: number;
  xpAnim: boolean;
  levelUp: boolean;
  newLevel?: number;
  newAchievements: string[];
}
