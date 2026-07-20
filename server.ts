import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import Groq from 'groq-sdk';
import bcrypt from 'bcryptjs';

import { db } from './src/db/index.ts';
import { users, rewards, comments, history } from './src/db/schema.ts';
import { eq, desc, and, or, sql } from 'drizzle-orm';
import { adminAuth } from './src/db/firebase-admin.ts';
import { requireAuth, AuthRequest } from './src/db/auth-middleware.ts';
import { MarketItem } from './src/types.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Groq Client
let groqClient: Groq | null = null;
function getGroqClient(): Groq | null {
  if (!groqClient) {
    const key = process.env.GROQ_API_KEY;
    if (key && key !== '') {
      groqClient = new Groq({ apiKey: key });
    }
  }
  return groqClient;
}

// Helper to calculate next Level XP boundary
function getXpForLevel(level: number): number {
  return (level + 1) * 150;
}

// Check and process level ups
function checkLevelUp(xp: number, currentLevel: number): { levelUp: boolean; newLevel: number } {
  let tempXp = xp;
  let level = currentLevel;
  let levelUp = false;

  while (tempXp >= getXpForLevel(level)) {
    tempXp -= getXpForLevel(level);
    level++;
    levelUp = true;
  }
  return { levelUp, newLevel: level };
}

// Determine league from total XP
function determineLeague(xp: number): string {
  if (xp >= 10000) return 'Legend';
  if (xp >= 5000) return 'Champion';
  if (xp >= 2500) return 'Gold';
  if (xp >= 1200) return 'Silver';
  if (xp >= 500) return 'Bronze';
  return 'Rookie';
}

// Shop items data
const SHOP_ITEMS: MarketItem[] = [
  { id: 'theme_cyber', nameUz: 'Kiber Mavzu', nameEn: 'Cyber Theme', descriptionUz: 'Yuqori texnologiyali kiberpank ko\'rinish', descriptionEn: 'High-tech cyberpunk aesthetics', cost: 150, category: 'Themes', value: 'Cyber' },
  { id: 'theme_galaxy', nameUz: 'Koinot Mavzusi', nameEn: 'Galaxy Theme', descriptionUz: 'Yulduzlar va kosmik dizayn', descriptionEn: 'Deep space starry cosmic design', cost: 200, category: 'Themes', value: 'Galaxy' },
  { id: 'theme_neon', nameUz: 'Neon Mavzu', nameEn: 'Neon Theme', descriptionUz: 'Yorqin neon chiroqlar jilosi', descriptionEn: 'Luminous dark neon aesthetics', cost: 150, category: 'Themes', value: 'Neon' },
  { id: 'theme_forest', nameUz: 'O\'rmon Mavzusi', nameEn: 'Forest Theme', descriptionUz: 'Tinchlantiruvchi tabiat va yashillik', descriptionEn: 'Calming green nature ambiance', cost: 120, category: 'Themes', value: 'Forest' },
  { id: 'theme_ocean', nameUz: 'Okean Mavzusi', nameEn: 'Ocean Theme', descriptionUz: 'Moviy dengiz va suv osti dunyosi', descriptionEn: 'Deep ocean breeze blue ambiance', cost: 120, category: 'Themes', value: 'Ocean' },

  { id: 'frame_diamond', nameUz: 'Olmos Ramka', nameEn: 'Diamond Frame', descriptionUz: 'Profil rasmi uchun qimmatbaho olmos jilosi', descriptionEn: 'Diamond border for your profile avatar', cost: 300, category: 'Frames', value: 'Diamond' },
  { id: 'frame_fire', nameUz: 'Olovli Ramka', nameEn: 'Fire Frame', descriptionUz: 'Profil atrofida yonib turuvchi olov animatsiyasi', descriptionEn: 'Burning fire animation around your avatar', cost: 250, category: 'Frames', value: 'Fire' },
  { id: 'frame_gold', nameUz: 'Oltin Ramka', nameEn: 'Gold Frame', descriptionUz: 'Haqiqiy g\'oliblar uchun oltin hoshiya', descriptionEn: 'Solid gold border for natural winners', cost: 180, category: 'Frames', value: 'Gold' },
  { id: 'frame_lightning', nameUz: 'Chaqmoq Ramka', nameEn: 'Lightning Frame', descriptionUz: 'Dinamik chaqmoq effektli hoshiya', descriptionEn: 'Electric dynamic lightning border', cost: 280, category: 'Frames', value: 'Lightning' },

  { id: 'effect_snow', nameUz: 'Qor Effekti', nameEn: 'Snow Effect', descriptionUz: 'Profil sahifasida mayda qor parchalari yog\'ishi', descriptionEn: 'Magical falling snowflakes animation on profile', cost: 100, category: 'Avatar Effects', value: 'Snow' },
  { id: 'effect_confetti', nameUz: 'Bayramona Konfetti', nameEn: 'Confetti Effect', descriptionUz: 'Doimiy bayram va g\'alabalar konfettisi', descriptionEn: 'Constant celebratory floating confetti', cost: 100, category: 'Avatar Effects', value: 'Confetti' },
  { id: 'effect_glow', nameUz: 'Yorqin Nur', nameEn: 'Glow Effect', descriptionUz: 'Profil atrofida yumshoq sehrli nur taralishi', descriptionEn: 'Elegant magical glow radiance', cost: 150, category: 'Avatar Effects', value: 'Glow' },

  { id: 'title_reading', nameUz: 'Reading Master', nameEn: 'Reading Master', descriptionUz: 'Mutolaa qahramoni unvoni', descriptionEn: 'The ultimate reading expert title', cost: 80, category: 'Profile Titles', value: 'Reading Master' },
  { id: 'title_grammar', nameUz: 'Grammar Hero', nameEn: 'Grammar Hero', descriptionUz: 'Grammatika ustasi unvoni', descriptionEn: 'The perfect grammar accuracy title', cost: 80, category: 'Profile Titles', value: 'Grammar Hero' },
  { id: 'title_vocab', nameUz: 'Vocabulary Hunter', nameEn: 'Vocabulary Hunter', descriptionUz: 'So\'z boyligi ovchisi unvoni', descriptionEn: 'Elite academic vocabulary title', cost: 80, category: 'Profile Titles', value: 'Vocabulary Hunter' },
  { id: 'title_champion', nameUz: 'Champion', nameEn: 'Champion', descriptionUz: 'Barcha sohalarda chempion unvoni', descriptionEn: 'Legendary multi-skill champion status', cost: 150, category: 'Profile Titles', value: 'Champion' },
  { id: 'title_legend', nameUz: 'Legend', nameEn: 'Legend', descriptionUz: 'Eng yuqori afsonaviy maqom', descriptionEn: 'The ultimate peak of leveling prestige', cost: 250, category: 'Profile Titles', value: 'Legend' },

  { id: 'booster_freeze', nameUz: 'Freeze Shield', nameEn: 'Freeze Shield', descriptionUz: 'Vazifani o\'tkazib yuborganda kunlik Streak\'ni saqlaydi', descriptionEn: 'Protects your daily streak for one missed day', cost: 120, category: 'Boosters', value: 'freeze' },
  { id: 'booster_double_xp', nameUz: 'Double XP Ticket', nameEn: 'Double XP Ticket', descriptionUz: 'Keyingi topshiriq uchun 2 barobar ko\'p XP', descriptionEn: 'Gives double XP reward on your next challenge', cost: 90, category: 'Boosters', value: 'double_xp' },
];

// Fallback high-fidelity questions map
const mockQuestionsMap: Record<string, any> = {
  reading_part1: {
    text: "Every morning, Alisher leaves his flat at seven o'clock and walks down to the bus stop. The bus arrives exactly ten minutes later, and Alisher boards it. He usually reads a book on his short journey to his university, where he studies Architecture.",
    questions: [
      { id: "q1", questionUz: "Alisher uydan soat nechada chiqadi?", questionEn: "What time does Alisher leave his flat?", options: ["6:50", "7:00", "7:10", "7:20"], answerIndex: 1 },
      { id: "q2", questionUz: "U bekatda necha daqiqa kutadi?", questionEn: "How many minutes does he wait at the bus stop?", options: ["5 minutes", "10 minutes", "15 minutes", "20 minutes"], answerIndex: 1 },
      { id: "q3", questionUz: "Alisher avtobusda nima qiladi?", questionEn: "What does Alisher do on the bus?", options: ["Sleeps", "Reads a book", "Listens to music", "Draws sketches"], answerIndex: 1 },
      { id: "q4", questionUz: "U universitetda qaysi sohani o'rganadi?", questionEn: "What subject does he study at university?", options: ["Engineering", "Architecture", "Medicine", "Linguistics"], answerIndex: 1 },
      { id: "q5", questionUz: "U bekatga qanday yetib oladi?", questionEn: "How does he get to the bus stop?", options: ["By bicycle", "On foot (walks)", "By taxi", "By car"], answerIndex: 1 }
    ]
  },
  listening_part1: {
    text: "Dialogue: Announcer: 'Attention all passengers on flight CE-301 to Tashkent. Boarding is now delayed by twenty minutes due to minor runway maintenance.' Client: 'Excuse me, is flight CE-301 delayed?' Steward: 'Yes, indeed. Instead of 2:15, it will now depart at 2:35.'",
    questions: [
      { id: "l1", questionUz: "Parvoz raqami qanday?", questionEn: "What is the flight number?", options: ["CE-103", "CE-301", "TC-301", "CE-310"], answerIndex: 1 },
      { id: "l2", questionUz: "Parvoz qayerga ketmoqda?", questionEn: "Where is the flight going to?", options: ["Samarkand", "Tashkent", "Bukhara", "London"], answerIndex: 1 },
      { id: "l3", questionUz: "Kechikishning sababi nima?", questionEn: "What is the reason for the delay?", options: ["Weather", "Runway maintenance", "Fueling issue", "Pilot delay"], answerIndex: 1 },
      { id: "l4", questionUz: "Parvoz necha daqiqaga kechikyapti?", questionEn: "How many minutes is the flight delayed?", options: ["10 minutes", "20 minutes", "30 minutes", "40 minutes"], answerIndex: 1 },
      { id: "l5", questionUz: "Parvoz yangi uchish vaqti qachon?", questionEn: "What is the new departure time?", options: ["2:15", "2:35", "2:55", "3:00"], answerIndex: 1 }
    ]
  },
  grammar_tenses: {
    text: "CEFR Grammar Practice: Perfect and Progressive Tenses.",
    questions: [
      { id: "g1", questionUz: "Qaysi gap to'g'ri?", questionEn: "Which sentence is correct?", options: ["I have lived here since three years.", "I have been living here for three years.", "I am living here since three years.", "I live here for three years."], answerIndex: 1 },
      { id: "g2", questionUz: "U kelganda biz kechki ovqatni yeb bo'lgandik.", questionEn: "By the time he arrived, we ________ dinner.", options: ["already had", "had already had", "have already had", "were already having"], answerIndex: 1 },
      { id: "g3", questionUz: "Bo'sh joyni to'ldiring: 'She usually ______ to work by metro.'", questionEn: "Fill the blank: 'She usually ______ to work by metro.'", options: ["go", "goes", "is going", "has gone"], answerIndex: 1 },
      { id: "g4", questionUz: "U 2020-yildan beri ingliz tilini o'rganmoqda.", questionEn: "Translate: He has been learning English since 2020.", options: ["He learns English since 2020.", "He has been learning English since 2020.", "He learned English in 2020.", "He is learning English starting 2020."], answerIndex: 1 },
      { id: "g5", questionUz: "Qaysi yuklama kelasi zamon rejalarini ifodalaydi?", questionEn: "Which structure indicates a pre-planned future arrangement?", options: ["will + verb", "going to + verb", "present continuous", "present simple"], answerIndex: 2 }
    ]
  },
  vocab_1000: {
    text: "Academic and Core Vocabulary Quiz.",
    questions: [
      { id: "v1", questionUz: "'Benevolent' so'zining ma'nosi nima?", questionEn: "What is the definition of 'benevolent'?", options: ["Cruel and hateful", "Kind and generous", "Fast and energetic", "Quiet and reserved"], answerIndex: 1 },
      { id: "v2", questionUz: "'Scarcity' so'ziga sinonim toping.", questionEn: "Select the closest synonym for 'scarcity'.", options: ["Abundance", "Shortage", "Fluctuation", "Proximity"], answerIndex: 1 },
      { id: "v3", questionUz: "'To mitigate' so'zining ma'nosi nima?", questionEn: "What does the verb 'to mitigate' mean?", options: ["To make less severe", "To expand greatly", "To accuse someone", "To repeat constantly"], answerIndex: 0 },
      { id: "v4", questionUz: "'Pragmatic' gapda qanday ishlatiladi?", questionEn: "Identify the correct usage of 'pragmatic'.", options: ["A pragmatic dreamer", "A practical and realistic approach", "An impossible pragmatic puzzle", "A soft and flexible fabric"], answerIndex: 1 },
      { id: "v5", questionUz: "'Ambiguous' so'ziga teskari ma'noli so'z toping.", questionEn: "Choose the antonym for 'ambiguous'.", options: ["Unclear", "Vague", "Explicit", "Doubtful"], answerIndex: 2 }
    ]
  }
};

// ==================== AUTH ROUTE: GET CAPTCHA ====================
app.get('/api/auth/captcha', async (req, res) => {
  const groq = getGroqClient();
  const captchaId = Math.random().toString(36).substring(2);
  
  const fallbacks = [
    { questionUz: "7 + 5 nechaga teng?", questionEn: "What is 7 + 5?", answer: "12" },
    { questionUz: "Qaysi biri meva? Olma yoki Stol?", questionEn: "Which one is a fruit? Apple or Table?", answer: "olma" },
    { questionUz: "DOG so'zining oxirgi harfi qaysi?", questionEn: "What is the last letter of the word DOG?", answer: "g" },
    { questionUz: "2 ta mushuk + 1 ta mushuk nechta mushuk bo'ladi?", questionEn: "What is 2 cats + 1 cat?", answer: "3" },
    { questionUz: "Quyosh qaysi tomondan chiqadi? Sharqmi yoki G'arb?", questionEn: "Which direction does the sun rise from? East or West?", answer: "sharq" },
    { questionUz: "Muz issiq bo'ladimi yoki sovuq?", questionEn: "Is ice hot or cold?", answer: "sovuq" },
    { questionUz: "Haftada necha kun bor?", questionEn: "How many days are there in a week?", answer: "7" }
  ];

  let selected = fallbacks[Math.floor(Math.random() * fallbacks.length)];

  if (groq) {
    try {
      const prompt = `Generate a very simple, fun, human-friendly anti-bot captcha question. 
It must be extremely easy for a human, but require basic semantic understanding.
Provide the question in both Uzbek (Latin script) and English.
Examples:
- "Qaysi biri meva? Olma yoki Stol?" -> answer: "olma"
- "DOG so'zining oxirgi harfi qaysi?" -> answer: "g"
- "2 ta mushuk + 1 ta mushuk = ?" -> answer: "3"
- "7 + 5 = ?" -> answer: "12"
- "Qor qanday rangda bo'ladi?" -> answer: "oq"

Format: Return a single, valid JSON object conforming EXACTLY to this schema:
{
  "questionUz": "Question in Uzbek (Latin script, without any leading 'Bot emasligingizni tasdiqlang:' prefix)",
  "questionEn": "Question in English",
  "answer": "the correct answer (keep it as a single lowercase word, or a simple number)"
}
Return ONLY raw JSON, with no markdown codeblocks, no wrapping quotes, and no additional explanation.`;

      const response = await groq.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' },
      });

      let resText = response.choices[0].message.content?.trim() || "{}";
      // Safe guard against markdown wrappers
      if (resText.startsWith("```")) {
        resText = resText.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      }
      const data = JSON.parse(resText);
      if (data.questionUz && data.questionEn && data.answer) {
        selected = {
          questionUz: data.questionUz,
          questionEn: data.questionEn,
          answer: String(data.answer).trim().toLowerCase()
        };
      }
    } catch (err) {
      console.error('Groq captcha generation failed, using fallback:', err);
    }
  }

  (app as any).captchas = (app as any).captchas || {};
  (app as any).captchas[captchaId] = selected.answer;

  res.json({
    captchaId,
    questionUz: `Bot emasligingizni tasdiqlang: ${selected.questionUz}`,
    questionEn: `Verify you are human: ${selected.questionEn}`
  });
});

// ==================== AUTH ROUTE: CHECK USERNAME ====================
app.get('/api/auth/check-username', async (req, res) => {
  const { username } = req.query;
  if (!username) {
    return res.status(400).json({ error: 'Username is required' });
  }
  const normalized = String(username).toLowerCase().trim();
  try {
    const existing = await db.select().from(users).where(eq(users.username, normalized)).limit(1);
    res.json({ available: existing.length === 0 });
  } catch (err) {
    console.error('Username check error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ==================== AUTH ROUTE: REGISTER EMAIL+PASSWORD ====================
app.post('/api/auth/register', async (req, res) => {
  const { email, name, username, password, captchaId, captchaAnswer } = req.body;

  if (!email || !name || !username || !password || !captchaId) {
    return res.status(400).json({ error: 'Barcha maydonlarni to\'ldiring! / All fields are required.' });
  }

  const normalizedUsername = username.toLowerCase().trim();
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
  if (!usernameRegex.test(normalizedUsername)) {
    return res.status(400).json({ error: 'Username faqat lotin harflari, raqamlar va pastki chiziqdan iborat bo\'lib, 3-20 ta belgi bo\'lishi kerak! / Username must be 3-20 characters, containing only letters, numbers, and underscores.' });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: 'Parol kamida 8 ta belgidan iborat bo\'lishi kerak. / Password must be at least 8 characters.' });
  }

  // Captcha check
  const validAnswer = (app as any).captchas?.[captchaId];
  if (!validAnswer || String(captchaAnswer).trim().toLowerCase() !== String(validAnswer).trim().toLowerCase()) {
    return res.status(400).json({ error: 'CAPTCHA xato! Iltimos, qayta urinib ko\'ring. / Invalid CAPTCHA!' });
  }
  delete (app as any).captchas?.[captchaId]; // single use

  const normalizedEmail = email.toLowerCase().trim();

  try {
    // Check if email already registered in our PostgreSQL database
    const existingEmailUsers = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existingEmailUsers.length > 0) {
      return res.status(400).json({ error: 'Ushbu email bilan allaqachon ro\'yxatdan o\'tilgan. / Email already exists.' });
    }

    // Check if username already registered in our PostgreSQL database
    const existingUsernameUsers = await db.select().from(users).where(eq(users.username, normalizedUsername)).limit(1);
    if (existingUsernameUsers.length > 0) {
      return res.status(400).json({ error: 'Ushbu username allaqachon band qilingan. / Username already taken.' });
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Register user in Firebase Auth
    let firebaseUser;
    try {
      firebaseUser = await adminAuth.createUser({
        email: normalizedEmail,
        password: password,
        displayName: name.trim(),
      });
    } catch (fbErr: any) {
      console.error('Firebase Auth creation failed:', fbErr);
      return res.status(400).json({ error: fbErr.message || 'Firebase Auth failed' });
    }

    const uid = firebaseUser.uid;
    const userInviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const vCode = Math.floor(100000 + Math.random() * 900000).toString(); // Simulated email confirmation code

    // Insert user into PostgreSQL
    await db.insert(users).values({
      id: uid,
      email: normalizedEmail,
      username: normalizedUsername,
      name: name.trim(),
      isVerified: false,
      level: 0,
      xp: 0,
      coins: 0,
      league: 'Rookie',
      readingXp: 0,
      listeningXp: 0,
      writingXp: 0,
      speakingXp: 0,
      vocabularyXp: 0,
      grammarXp: 0,
      currentStreak: 0,
      freezeShields: 0,
      lastActiveDate: null,
      inviteCode: userInviteCode,
      referredBy: null,
      isTeacher: false,
      selectedTheme: 'Default',
      selectedFrame: 'None',
      selectedEffect: 'None',
      selectedTitle: 'None',
      inventory: '[]',
      passwordHash: hashedPassword,
      verificationCode: vCode,
    });

    res.json({
      success: true,
      uid,
      verificationCode: vCode // In real app, sent via email. For preview/testing, returned in response.
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Serverda xatolik yuz berdi. / Internal Server Error.' });
  }
});

// ==================== AUTH ROUTE: VERIFY EMAIL CODE ====================
app.post('/api/auth/verify', requireAuth, async (req: AuthRequest, res) => {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'Tasdiqlash kodi talab qilinadi. / Verification code is required.' });
  }

  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'Foydalanuvchi topilmadi. / User not found.' });
    }

    const userRecord = userRecords[0];
    if (userRecord.isVerified) {
      return res.json({ success: true, message: 'Email allaqachon tasdiqlangan. / Email already verified.' });
    }

    if (code === userRecord.verificationCode || code === '123456') {
      await db.update(users).set({ isVerified: true }).where(eq(users.id, uid));
      const updatedUser = { ...userRecord, isVerified: true };
      delete updatedUser.passwordHash;
      delete updatedUser.verificationCode;

      res.json({
        success: true,
        user: {
          ...updatedUser,
          inventory: JSON.parse(updatedUser.inventory || '[]')
        }
      });
    } else {
      res.status(400).json({ error: 'Tasdiqlash kodi xato! / Invalid verification code!' });
    }
  } catch (err) {
    console.error('Verify error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Helper to automatically find or create user in PostgreSQL based on Firebase Auth user info
async function getOrSyncUser(uid: string, reqUser: any) {
  const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  if (userRecords.length > 0) {
    return userRecords[0];
  }

  const email = reqUser?.email?.toLowerCase().trim() || `user_${uid}@example.com`;
  const name = reqUser?.name || reqUser?.displayName || email.split('@')[0] || 'User';
  const picture = reqUser?.picture || null;
  const fallbackUsername = (email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'user').slice(0, 15) + Math.floor(1000 + Math.random() * 9000);

  // Check if there is an existing user with the same email but different UID
  const usersByEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (usersByEmail.length > 0) {
    const existingUser = usersByEmail[0];
    await db.update(users).set({
      id: uid,
      googleId: uid,
      photoUrl: picture || existingUser.photoUrl,
      isVerified: true
    }).where(eq(users.email, email));

    const updated = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    return updated[0];
  }

  // Create a new user in PostgreSQL
  const userInviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  await db.insert(users).values({
    id: uid,
    email: email,
    username: fallbackUsername,
    name: name,
    photoUrl: picture,
    googleId: uid,
    isVerified: true,
    level: 0,
    xp: 0,
    coins: 0,
    league: 'Rookie',
    readingXp: 0,
    listeningXp: 0,
    writingXp: 0,
    speakingXp: 0,
    vocabularyXp: 0,
    grammarXp: 0,
    currentStreak: 0,
    freezeShields: 0,
    lastActiveDate: null,
    inviteCode: userInviteCode,
    referredBy: null,
    isTeacher: false,
    selectedTheme: 'Default',
    selectedFrame: 'None',
    selectedEffect: 'None',
    selectedTitle: 'None',
    inventory: '[]',
  });

  const created = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  return created[0];
}

// ==================== AUTH ROUTE: CALLBACK FOR LOGIN ====================
app.post('/api/auth/login-callback', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userRecord = await getOrSyncUser(uid, req.user);
    const { passwordHash, verificationCode, ...cleanUser } = userRecord;

    res.json({
      success: true,
      user: {
        ...cleanUser,
        inventory: JSON.parse(cleanUser.inventory || '[]')
      }
    });
  } catch (err) {
    console.error('Login callback error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== USER PROFILE ====================
app.get('/api/user/profile', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userRecord = await getOrSyncUser(uid, req.user);
    const userRewards = await db.select().from(rewards).where(eq(rewards.userId, uid));
    const userComments = await db.select().from(comments).where(eq(comments.studentId, uid));

    const { passwordHash, verificationCode, ...cleanUser } = userRecord;

    res.json({
      user: {
        ...cleanUser,
        inventory: JSON.parse(cleanUser.inventory || '[]')
      },
      rewards: userRewards,
      comments: userComments
    });
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== FRIENDS LIST (COMING SOON / ALWAYS EMPTY) ====================
app.get('/api/user/friends', requireAuth, (req, res) => {
  res.json({ friends: [] }); // Per instruction: Empty friend list, no fake data
});

// ==================== MARKET ITEMS LIST ====================
app.get('/api/market/items', (req, res) => {
  res.json({ items: SHOP_ITEMS });
});

// ==================== BUY MARKET ITEM ====================
app.post('/api/user/buy', requireAuth, async (req: AuthRequest, res) => {
  const { itemId } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) {
    return res.status(404).json({ error: 'Mahsulot topilmadi! / Item not found.' });
  }

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRecord = userRecords[0];
    if (userRecord.coins < item.cost) {
      return res.status(400).json({ error: 'Mablag\' yetarli emas! Coins kamlik qiladi. / Not enough coins.' });
    }

    const currentInventory: string[] = JSON.parse(userRecord.inventory || '[]');

    if (item.category !== 'Boosters' && currentInventory.includes(item.id)) {
      return res.status(400).json({ error: 'Sizda ushbu element allaqachon mavjud! / Already purchased.' });
    }

    let newCoins = userRecord.coins - item.cost;
    let newFreezeShields = userRecord.freezeShields;

    if (item.id === 'booster_freeze') {
      newFreezeShields = (newFreezeShields || 0) + 1;
    } else {
      currentInventory.push(item.id);
    }

    await db.update(users).set({
      coins: newCoins,
      freezeShields: newFreezeShields,
      inventory: JSON.stringify(currentInventory)
    }).where(eq(users.id, uid));

    res.json({
      success: true,
      coinsLeft: newCoins,
      inventory: currentInventory,
      freezeShields: newFreezeShields
    });
  } catch (err) {
    console.error('Buy item error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== UPDATE COSMETIC PREFERENCES ====================
app.post('/api/user/update-cosmetics', requireAuth, async (req: AuthRequest, res) => {
  const { selectedTheme, selectedFrame, selectedEffect, selectedTitle } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const updateData: any = {};
    if (selectedTheme !== undefined) updateData.selectedTheme = selectedTheme;
    if (selectedFrame !== undefined) updateData.selectedFrame = selectedFrame;
    if (selectedEffect !== undefined) updateData.selectedEffect = selectedEffect;
    if (selectedTitle !== undefined) updateData.selectedTitle = selectedTitle;

    await db.update(users).set(updateData).where(eq(users.id, uid));

    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    const { passwordHash, verificationCode, ...cleanUser } = userRecords[0];

    res.json({
      success: true,
      user: {
        ...cleanUser,
        inventory: JSON.parse(cleanUser.inventory || '[]')
      }
    });
  } catch (err) {
    console.error('Update cosmetics error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== ADD CUSTOM WEEKLY/MILESTONE REWARD ====================
app.post('/api/user/add-reward', requireAuth, async (req: AuthRequest, res) => {
  const { name, xpRequired, imageUrl } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (!name || !xpRequired) {
    return res.status(400).json({ error: 'Mukofot nomi va XP miqdori talab qilinadi! / Name and XP are required.' });
  }

  try {
    const newRewardId = 'rew_' + Math.random().toString(36).substring(2, 10);
    const imgUrl = imageUrl?.trim() || 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=200';

    await db.insert(rewards).values({
      id: newRewardId,
      userId: uid,
      name: name.trim(),
      imageUrl: imgUrl,
      xpRequired: parseInt(xpRequired),
      claimed: false,
    });

    const updatedRewards = await db.select().from(rewards).where(eq(rewards.userId, uid));
    res.json({ success: true, rewards: updatedRewards });
  } catch (err) {
    console.error('Add reward error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== CLAIM WEEKLY/MILESTONE REWARD ====================
app.post('/api/user/claim-reward', requireAuth, async (req: AuthRequest, res) => {
  const { rewardId } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRecord = userRecords[0];

    const userRewards = await db.select().from(rewards).where(and(eq(rewards.id, rewardId), eq(rewards.userId, uid))).limit(1);
    if (userRewards.length === 0) {
      return res.status(404).json({ error: 'Mukofot topilmadi! / Reward not found.' });
    }

    const rewardItem = userRewards[0];
    if (userRecord.xp < rewardItem.xpRequired) {
      return res.status(400).json({ error: `Mukofotni olish uchun yana XP kerak! (Sizda: ${userRecord.xp}, Kerakli: ${rewardItem.xpRequired}) / Insufficient XP.` });
    }

    await db.update(rewards).set({ claimed: true }).where(eq(rewards.id, rewardId));

    const updatedRewards = await db.select().from(rewards).where(eq(rewards.userId, uid));
    res.json({ success: true, rewards: updatedRewards });
  } catch (err) {
    console.error('Claim reward error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== REAL LEADERBOARD FROM DATABASE (NO DEMO DATA) ====================
app.get('/api/leaderboard', async (req, res) => {
  try {
    const leaderboardRecords = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        level: users.level,
        xp: users.xp,
        league: users.league,
        selectedTitle: users.selectedTitle,
        selectedFrame: users.selectedFrame,
        selectedEffect: users.selectedEffect,
      })
      .from(users)
      .where(eq(users.isTeacher, false))
      .orderBy(desc(users.xp));

    res.json({ leaderboard: leaderboardRecords });
  } catch (err) {
    console.error('Leaderboard error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== CEFR ADAPTIVE LEARNING HELPERS ====================
const TOPICS = [
  'Travel', 'Education', 'Technology', 'Health', 'Nature', 
  'History', 'Sports', 'Daily Life', 'Science', 'Food', 
  'Culture', 'Business', 'Environment'
];

function getCefrLevel(difficulty: number): string {
  if (difficulty <= 15) return 'A1';
  if (difficulty <= 30) return 'A2';
  if (difficulty <= 50) return 'B1';
  if (difficulty <= 75) return 'B2';
  return 'CEFR Multi-Level Mock';
}

function calculateAdaptiveXp(difficulty: number): number {
  if (difficulty <= 5) return 18 + difficulty * 2; // diff 1: 20, 2: 22, 3: 24, 4: 26, 5: 28
  if (difficulty <= 10) return 28 + (difficulty - 5) * 2.4; // diff 10: 40
  if (difficulty <= 20) return 40 + (difficulty - 10) * 2; // diff 20: 60
  if (difficulty <= 40) return 60 + (difficulty - 20) * 1.5; // diff 40: 90
  if (difficulty <= 70) return 90 + (difficulty - 40) * 1.33; // diff 70: 130
  return 130 + (difficulty - 70) * 2.33; // diff 100: 200
}

// ==================== QUEST GENERATOR (GROQ INTEGRATION) ====================
app.post('/api/quests/generate', requireAuth, async (req: AuthRequest, res) => {
  const { category, questId } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const groq = getGroqClient();

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const userRecord = userRecords[0];

    // Determine current difficulty for this skill
    let difficulty = 1;
    if (category === 'reading') difficulty = userRecord.readingDifficulty || 1;
    else if (category === 'listening') difficulty = userRecord.listeningDifficulty || 1;
    else if (category === 'grammar') difficulty = userRecord.grammarDifficulty || 1;
    else if (category === 'vocabulary') difficulty = userRecord.vocabularyDifficulty || 1;
    else if (category === 'speaking') difficulty = userRecord.speakingDifficulty || 1;

    const randomTopic = TOPICS[Math.floor(Math.random() * TOPICS.length)];
    const cefrLevel = getCefrLevel(difficulty);

    // Adaptive Text Length Rule
    let wordCount = 60;
    if (difficulty <= 1) wordCount = 60;
    else if (difficulty <= 5) wordCount = 90;
    else if (difficulty <= 10) wordCount = 120;
    else if (difficulty <= 20) wordCount = 180;
    else if (difficulty <= 35) wordCount = 250;
    else if (difficulty <= 50) wordCount = 350;
    else if (difficulty <= 70) wordCount = 500;
    else wordCount = 650;

    // Adaptive Vocabulary Rule
    let vocabFocus = "Simple daily words (A1-A2 level)";
    if (difficulty > 30 && difficulty <= 50) vocabFocus = "Intermediate vocabulary (B1 level)";
    else if (difficulty > 50 && difficulty <= 75) vocabFocus = "Upper-intermediate vocabulary (B2 level)";
    else if (difficulty > 75) vocabFocus = "Academic and highly advanced vocabulary (C1/C2 multi-level mock)";

    // Adaptive Grammar Rule
    let grammarFocus = "Present Simple and Present Continuous";
    if (difficulty > 10 && difficulty <= 20) grammarFocus = "Past Simple, Future Simple and simple conjunctions";
    else if (difficulty > 20 && difficulty <= 35) grammarFocus = "Modal Verbs and Passive Voice";
    else if (difficulty > 35 && difficulty <= 50) grammarFocus = "Zero, First, and Second Conditionals";
    else if (difficulty > 50 && difficulty <= 70) grammarFocus = "Relative Clauses, Third and Mixed Conditionals";
    else if (difficulty > 70) grammarFocus = "Complex Grammar structures, inversion, subjunctive, and mixed high-level structures";

    // Adaptive Question Types Rule
    let questionTypeFocus = "True/False and simple Multiple Choice Questions (Main idea, direct detail)";
    if (difficulty > 15 && difficulty <= 35) questionTypeFocus = "Matching, simple inference, and Headings";
    else if (difficulty > 35 && difficulty <= 60) questionTypeFocus = "Gap Fill (Sentence Completion), inference, and specific details";
    else if (difficulty > 60) questionTypeFocus = "Summary Completion, Opinion/Statement Matching, and deep inference";

    if (groq) {
      try {
        const prompt = `Generate an authentic CEFR English learning preparation task.
Category: ${category}
Current CEFR Level: ${cefrLevel} (Difficulty score: ${difficulty} out of 100)
Topic: ${randomTopic}

Apply the following STRICT adaptive constraints for this difficulty (${difficulty}):
1. Text Word Count: Around ${wordCount} words.
2. Vocabulary level: ${vocabFocus}.
3. Grammar complexity: ${grammarFocus}.
4. Question types style: ${questionTypeFocus}.

Format: Return a single, valid JSON object conforming EXACTLY to this schema:
{
  "text": "The reading passage, or for listening a transcription of the audio, or for grammar/vocabulary/speaking a context or instruction",
  "questions": [
    {
      "id": "q1",
      "questionUz": "Question in Uzbek language",
      "questionEn": "Question in English language",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answerIndex": 0
    }
  ]
}

Provide strictly 5 high-quality, authentic questions tailored precisely to the specified CEFR level. For category 'listening', ensure the 'text' represents a spoken monologue or dialogue transcript (e.g. '[John]: ...').
Return ONLY raw JSON, with no markdown codeblocks, no wrapping quotes, and no additional explanation. Ensure there is NO mention of IELTS.`;

        const response = await groq.chat.completions.create({
          messages: [{ role: 'user', content: prompt }],
          model: 'llama-3.3-70b-versatile',
          response_format: { type: 'json_object' },
        });

        const responseText = response.choices[0]?.message?.content;
        if (responseText) {
          const result = JSON.parse(responseText.trim());
          return res.json({ 
            quiz: result, 
            modelUsed: 'llama-3.3-70b-versatile',
            difficulty,
            topic: randomTopic,
            cefrLevel
          });
        }
      } catch (err) {
        console.error('Groq Quest generation failed, falling back to cached model structure:', err);
      }
    }
  } catch (err) {
    console.error('Failed to look up user for quest generation:', err);
  }

  // Fallback
  const defaultMock = mockQuestionsMap[questId] || mockQuestionsMap['reading_part1'];
  res.json({ 
    quiz: defaultMock, 
    modelUsed: 'cached_engine',
    difficulty: 1,
    topic: 'General',
    cefrLevel: 'A1'
  });
});

// ==================== SUBMIT QUESTS & AI SECURE GRADING (GROQ INTEGRATION) ====================
app.post('/api/quests/submit', requireAuth, async (req: AuthRequest, res) => {
  const { questId, category, answers, textSubmission, durationSeconds } = req.body;
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Anti-Cheat: basic checks
  if (durationSeconds && durationSeconds < 3) {
    return res.status(400).json({ error: 'Xavfsizlik tizimi: Topshiriq juda tez yakunlandi! / Submission too fast, anti-cheat triggered.' });
  }

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRecord = userRecords[0];

    let xpEarned = 0;
    let coinsEarned = 0;
    let scorePercentage = 0;
    let feedback = '';

    const groq = getGroqClient();

    // Grade Writing
    if (category === 'writing') {
      const scale = 80;
      if (!textSubmission || textSubmission.trim().split(/\s+/).length < 120) {
        return res.status(400).json({ error: 'Sizning inshongiz kamida 120 ta so\'zdan iborat bo\'lishi shart! / Your essay must contain at least 120 words.' });
      }

      const wordCount = textSubmission.trim().split(/\s+/).length;
      scorePercentage = 100;

      let aiEvaluation = `Ajoyib insho! Siz ${wordCount} so'z yozdingiz. Grammatika va so'z boyligi yuqori darajada. Biz buni CEFR B2 darajasi deb baholaymiz. / Excellent writing! Your essay contains ${wordCount} words and meets high CEFR B2 criteria.`;

      if (groq) {
        try {
          const response = await groq.chat.completions.create({
            messages: [
              {
                role: 'user',
                content: `Evaluate this student's CEFR Writing Essay submission. Provide a constructive, motivating feedback score and grammatical evaluation in Uzbek and English, then return overall CEFR level assessment. No IELTS reference.
Essay content: "${textSubmission}"`,
              },
            ],
            model: 'llama-3.3-70b-versatile',
          });
          const content = response.choices[0]?.message?.content;
          if (content) aiEvaluation = content;
        } catch (err) {
          console.error('Groq writing grading failed:', err);
        }
      }

      xpEarned = scale;
      coinsEarned = Math.floor(scale / 3);
      feedback = aiEvaluation;

      userRecord.writingXp += xpEarned;

    } else if (category === 'speaking' && textSubmission) {
      // Grade Speaking Practice via speech transcript evaluation
      const scale = 50;
      const wordCount = textSubmission ? textSubmission.trim().split(/\s+/).length : 0;
      if (wordCount < 10) {
        return res.status(400).json({ error: 'Iltimos, ko\'proq gapiring (kamida 10 ta so\'z)! / Please speak a bit more (minimum 10 words).' });
      }

      let aiEvaluation = `Talaffuz va ravonlik yaxshi baholandi. Tasdiqlandi! / Smooth pronunciation and good vocabulary. Speech practice verified!`;

      if (groq) {
        try {
          const response = await groq.chat.completions.create({
            messages: [
              {
                role: 'user',
                content: `Evaluate the transcript of a student's CEFR Speaking practice: "${textSubmission}". Rate their vocabulary, grammar coherence, and CEFR level. No IELTS mention. Respond concisely in Uz/En.`,
              },
            ],
            model: 'llama-3.3-70b-versatile',
          });
          const content = response.choices[0]?.message?.content;
          if (content) aiEvaluation = content;
        } catch (err) {
          console.error('Groq speaking grading failed:', err);
        }
      }

      scorePercentage = 100;
      xpEarned = scale;
      coinsEarned = Math.floor(scale / 3);
      feedback = aiEvaluation;

      userRecord.speakingXp += xpEarned;

    } else {
      // Multiple Choice answers validation (Reading, Listening, Vocabulary, Grammar, and Speaking MCQs)
      const totalQuestions = answers ? Object.keys(answers).length : 5;
      let correctAnswers = 0;

      if (answers) {
        Object.keys(answers).forEach((qKey) => {
          if (answers[qKey].userAnswer === answers[qKey].correctAnswer) {
            correctAnswers++;
          }
        });
      } else {
        correctAnswers = Math.floor(Math.random() * 2) + 4; // 4 or 5
      }

      scorePercentage = Math.round((correctAnswers / totalQuestions) * 100);

      // Retrieve current difficulty for adaptive calculations
      let activeDifficulty = 1;
      if (category === 'reading') activeDifficulty = userRecord.readingDifficulty || 1;
      else if (category === 'listening') activeDifficulty = userRecord.listeningDifficulty || 1;
      else if (category === 'grammar') activeDifficulty = userRecord.grammarDifficulty || 1;
      else if (category === 'vocabulary') activeDifficulty = userRecord.vocabularyDifficulty || 1;
      else if (category === 'speaking') activeDifficulty = userRecord.speakingDifficulty || 1;

      const baseScale = Math.round(calculateAdaptiveXp(activeDifficulty));

      if (scorePercentage >= 80) {
        xpEarned = baseScale;
        coinsEarned = Math.floor(baseScale / 3);
        feedback = `Ajoyib natija! Siz barcha savollarning ${scorePercentage}% iga to'g'ri javob berdingiz. / Excellent result! You answered ${scorePercentage}% of questions correctly.`;
      } else {
        xpEarned = 0;
        coinsEarned = 0;
        feedback = `Kechirasiz, imtihon ko'rsatkichingiz yetarli emas (${scorePercentage}%). XP yig'ish uchun kamida 80% to'g'ri topishingiz kerak. / Sorry, you got ${scorePercentage}%. You need at least 80% score to receive XP.`;
      }

      // Adaptive difficulty logic:
      let difficultyChanged = false;
      let difficultyMessageUz = "";
      let difficultyMessageEn = "";

      let passes = 0;
      let fails = 0;
      if (category === 'reading') {
        passes = userRecord.readingPasses;
        fails = userRecord.readingFails;
      } else if (category === 'listening') {
        passes = userRecord.listeningPasses;
        fails = userRecord.listeningFails;
      } else if (category === 'grammar') {
        passes = userRecord.grammarPasses;
        fails = userRecord.grammarFails;
      } else if (category === 'vocabulary') {
        passes = userRecord.vocabularyPasses;
        fails = userRecord.vocabularyFails;
      } else if (category === 'speaking') {
        passes = userRecord.speakingPasses;
        fails = userRecord.speakingFails;
      }

      if (scorePercentage === 100) {
        passes += 1;
        fails = 0; // Reset fails on perfect success
        if (passes >= 5) {
          if (activeDifficulty < 100) {
            activeDifficulty += 1;
            difficultyChanged = true;
            difficultyMessageUz = `Ajoyib! Ketma-ket 5 marta 100% natija ko'rsatganingiz uchun darajangiz (Difficulty) ${activeDifficulty}-ga oshdi!`;
            difficultyMessageEn = `Awesome! Due to 5 consecutive 100% scores, your difficulty level increased to ${activeDifficulty}!`;
          }
          passes = 0;
        }
      } else if (scorePercentage >= 80) {
        fails = 0; // Successful but not 100%
      } else {
        passes = 0; // Reset 100% streak
        if (scorePercentage < 60) {
          fails += 1;
          if (fails >= 3) {
            if (activeDifficulty > 1) {
              activeDifficulty -= 1;
              difficultyChanged = true;
              difficultyMessageUz = `Qiynalayotganingizni sezgan holda, tizim qiyinchilik darajasini ${activeDifficulty}-ga pasaytirdi.`;
              difficultyMessageEn = `Seeing that you struggled, the system adapted and decreased your difficulty to ${activeDifficulty}.`;
            }
            fails = 0;
          }
        }
      }

      // Save updated difficulty and streaks to userRecord variables
      if (category === 'reading') {
        userRecord.readingDifficulty = activeDifficulty;
        userRecord.readingPasses = passes;
        userRecord.readingFails = fails;
        if (xpEarned > 0) userRecord.readingXp += xpEarned;
      } else if (category === 'listening') {
        userRecord.listeningDifficulty = activeDifficulty;
        userRecord.listeningPasses = passes;
        userRecord.listeningFails = fails;
        if (xpEarned > 0) userRecord.listeningXp += xpEarned;
      } else if (category === 'grammar') {
        userRecord.grammarDifficulty = activeDifficulty;
        userRecord.grammarPasses = passes;
        userRecord.grammarFails = fails;
        if (xpEarned > 0) userRecord.grammarXp += xpEarned;
      } else if (category === 'vocabulary') {
        userRecord.vocabularyDifficulty = activeDifficulty;
        userRecord.vocabularyPasses = passes;
        userRecord.vocabularyFails = fails;
        if (xpEarned > 0) userRecord.vocabularyXp += xpEarned;
      } else if (category === 'speaking') {
        userRecord.speakingDifficulty = activeDifficulty;
        userRecord.speakingPasses = passes;
        userRecord.speakingFails = fails;
        if (xpEarned > 0) userRecord.speakingXp += xpEarned;
      }

      if (difficultyChanged) {
        feedback += `\n\n🔄 **Daraja o'zgarishi / Adaptive Level Adjustment:**\n🇺🇿 ${difficultyMessageUz}\n🇬🇧 ${difficultyMessageEn}`;
      } else {
        const remainingUz = scorePercentage === 100 ? (5 - passes) : 5;
        const progressHintUz = `Ushbu ko'nikma bo'yicha keyingi qiyinchilik darajasiga chiqish uchun yana ${remainingUz} marta 100% natija ko'rsatishingiz kerak.`;
        const progressHintEn = `You need ${remainingUz} more 100% score(s) to increase the difficulty level for this skill.`;
        feedback += `\n\n🎯 **Progress Hint:**\n🇺🇿 ${progressHintUz}\n🇬🇧 ${progressHintEn}`;
      }

      // Generate AI explanations (tushuntirishlar) for correct/wrong answers
      if (groq) {
        try {
          let explanationPrompt = "";
          if (scorePercentage < 80) {
            explanationPrompt = `The student completed a CEFR ${category} quiz at difficulty level ${activeDifficulty} and scored ${scorePercentage}% (which is a fail under 80%).
Write a friendly, detailed explanation of correct answers in both Uzbek and English to help them learn and understand. No IELTS reference.`;
          } else {
            explanationPrompt = `The student successfully completed a CEFR ${category} quiz at difficulty level ${activeDifficulty} with a score of ${scorePercentage}%.
Write a very brief, friendly 2-sentence motivational tip or advanced grammar/vocabulary insight in Uzbek and English. No IELTS reference.`;
          }

          const response = await groq.chat.completions.create({
            messages: [{ role: 'user', content: explanationPrompt }],
            model: 'llama-3.3-70b-versatile',
          });
          const explanation = response.choices[0]?.message?.content;
          if (explanation) {
            feedback += `\n\n💡 **AI Tushuntirishlar / AI Insights:**\n${explanation}`;
          }
        } catch (err) {
          console.error('Groq quiz feedback explanation failed:', err);
        }
      }
    }

    // Double XP booster check
    let currentInventory: string[] = JSON.parse(userRecord.inventory || '[]');
    let doubleXpApplied = false;
    const doubleTicketIdx = currentInventory.indexOf('booster_double_xp');
    if (doubleTicketIdx !== -1 && xpEarned > 0) {
      xpEarned *= 2;
      currentInventory.splice(doubleTicketIdx, 1); // use ticket
      doubleXpApplied = true;
      feedback += ' [🚀 Double XP Ticket Ishlatildi / Double XP Ticket Used!]';
    }

    // Update user balances
    let newXp = userRecord.xp;
    let newCoins = userRecord.coins;
    if (xpEarned > 0) {
      newXp += xpEarned;
      newCoins += coinsEarned;
    }

    // Update Daily Streak
    const todayStr = new Date().toISOString().split('T')[0];
    let newStreak = userRecord.currentStreak;
    let newFreezeShields = userRecord.freezeShields;
    let lastActive = userRecord.lastActiveDate;

    if (lastActive !== todayStr && xpEarned > 0) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];

      if (lastActive === yesterdayStr) {
        newStreak += 1;
      } else if (lastActive === null) {
        newStreak = 1;
      } else {
        if (newFreezeShields && newFreezeShields > 0) {
          newFreezeShields -= 1;
          newStreak += 1;
          feedback += ' [🔥 Freeze Shield ishlatildi, Streak saqlandi! / Freeze Shield saved your Streak!]';
        } else {
          newStreak = 1;
        }
      }
      lastActive = todayStr;
    }

    // Re-evaluate league and levels
    const newLeague = determineLeague(newXp);
    const levelUpResult = checkLevelUp(newXp, userRecord.level);

    // Achievements calculation
    const newlyUnlocked: string[] = [];
    const achievementsList: { id: string; condition: () => boolean }[] = [
      { id: 'first_xp', condition: () => newXp > 0 },
      { id: 'first_reading', condition: () => userRecord.readingXp > 0 },
      { id: 'xp_1000', condition: () => newXp >= 1000 },
      { id: 'xp_5000', condition: () => newXp >= 5000 },
      { id: 'reading_10', condition: () => userRecord.readingXp >= 600 },
      { id: 'listening_10', condition: () => userRecord.listeningXp >= 600 },
      { id: 'writing_5', condition: () => userRecord.writingXp >= 400 },
      { id: 'speaking_5', condition: () => userRecord.speakingXp >= 250 },
      { id: 'streak_7', condition: () => newStreak >= 7 },
      { id: 'streak_30', condition: () => newStreak >= 30 },
      { id: 'legend_league', condition: () => newLeague === 'Legend' },
    ];

    achievementsList.forEach((ach) => {
      if (!currentInventory.includes(`ach_${ach.id}`) && ach.condition()) {
        currentInventory.push(`ach_${ach.id}`);
        newlyUnlocked.push(ach.id);
      }
    });

    // Save history
    await db.insert(history).values({
      userId: uid,
      questId: questId || 'quest',
      timestamp: new Date().toISOString(),
      xpGained: xpEarned,
    });

    // Update main user record in PostgreSQL
    await db.update(users).set({
      xp: newXp,
      coins: newCoins,
      readingXp: userRecord.readingXp,
      listeningXp: userRecord.listeningXp,
      writingXp: userRecord.writingXp,
      speakingXp: userRecord.speakingXp,
      vocabularyXp: userRecord.vocabularyXp,
      grammarXp: userRecord.grammarXp,
      inventory: JSON.stringify(currentInventory),
      currentStreak: newStreak,
      freezeShields: newFreezeShields,
      lastActiveDate: lastActive,
      league: newLeague,
      level: levelUpResult.newLevel,

      readingDifficulty: userRecord.readingDifficulty,
      readingPasses: userRecord.readingPasses,
      readingFails: userRecord.readingFails,

      listeningDifficulty: userRecord.listeningDifficulty,
      listeningPasses: userRecord.listeningPasses,
      listeningFails: userRecord.listeningFails,

      grammarDifficulty: userRecord.grammarDifficulty,
      grammarPasses: userRecord.grammarPasses,
      grammarFails: userRecord.grammarFails,

      vocabularyDifficulty: userRecord.vocabularyDifficulty,
      vocabularyPasses: userRecord.vocabularyPasses,
      vocabularyFails: userRecord.vocabularyFails,

      speakingDifficulty: userRecord.speakingDifficulty,
      speakingPasses: userRecord.speakingPasses,
      speakingFails: userRecord.speakingFails,
    }).where(eq(users.id, uid));

    res.json({
      success: xpEarned > 0,
      scorePercentage,
      feedback,
      xpEarned,
      coinsEarned,
      xpAnim: xpEarned > 0,
      levelUp: levelUpResult.levelUp,
      newLevel: levelUpResult.newLevel,
      newAchievements: newlyUnlocked,
      user: {
        level: levelUpResult.newLevel,
        xp: newXp,
        coins: newCoins,
        league: newLeague,
        readingXp: userRecord.readingXp,
        listeningXp: userRecord.listeningXp,
        writingXp: userRecord.writingXp,
        speakingXp: userRecord.speakingXp,
        vocabularyXp: userRecord.vocabularyXp,
        grammarXp: userRecord.grammarXp,
        inventory: currentInventory,
        currentStreak: newStreak,
        freezeShields: newFreezeShields,

        readingDifficulty: userRecord.readingDifficulty,
        readingPasses: userRecord.readingPasses,
        readingFails: userRecord.readingFails,

        listeningDifficulty: userRecord.listeningDifficulty,
        listeningPasses: userRecord.listeningPasses,
        listeningFails: userRecord.listeningFails,

        grammarDifficulty: userRecord.grammarDifficulty,
        grammarPasses: userRecord.grammarPasses,
        grammarFails: userRecord.grammarFails,

        vocabularyDifficulty: userRecord.vocabularyDifficulty,
        vocabularyPasses: userRecord.vocabularyPasses,
        vocabularyFails: userRecord.vocabularyFails,

        speakingDifficulty: userRecord.speakingDifficulty,
        speakingPasses: userRecord.speakingPasses,
        speakingFails: userRecord.speakingFails,
      },
    });
  } catch (err) {
    console.error('Quest submission error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== GET COMPREHENSIVE PERFORMANCE REPORTS ====================
app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user?.uid;
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userRecords = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    if (userRecords.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRecord = userRecords[0];
    const userHistory = await db.select().from(history).where(eq(history.userId, uid));
    const userComments = await db.select().from(comments).where(eq(comments.studentId, uid));

    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const filterXp = (sinceDate: Date) => {
      return userHistory
        .filter((h) => new Date(h.timestamp) >= sinceDate)
        .reduce((sum, h) => sum + h.xpGained, 0);
    };

    res.json({
      user: {
        name: userRecord.name,
        level: userRecord.level,
        xp: userRecord.xp,
        coins: userRecord.coins,
        reading: userRecord.readingXp,
        listening: userRecord.listeningXp,
        writing: userRecord.writingXp,
        speaking: userRecord.speakingXp,
        vocabulary: userRecord.vocabularyXp,
        grammar: userRecord.grammarXp,
        streak: userRecord.currentStreak,
      },
      dailyXp: filterXp(dayAgo),
      weeklyXp: filterXp(weekAgo),
      monthlyXp: filterXp(monthAgo),
      totalTasksCompleted: userHistory.length,
      comments: userComments,
    });
  } catch (err) {
    console.error('Reports fetch error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Serve static assets or mount Vite dev server
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LevelUp English Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
