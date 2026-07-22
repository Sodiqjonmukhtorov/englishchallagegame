import React, { useState, useEffect, useRef } from "react";
import { 
  Award, 
  BookOpen, 
  Coins, 
  Flame, 
  FolderHeart, 
  GraduationCap, 
  History, 
  Home, 
  Hourglass, 
  Info, 
  Layers, 
  Lock, 
  LogOut, 
  Map, 
  MessageSquare, 
  Mic, 
  Music, 
  PenTool, 
  Plus, 
  RefreshCw, 
  Search, 
  Share2, 
  ShoppingBag, 
  Sparkles, 
  Trophy, 
  User, 
  Users, 
  CheckCircle, 
  AlertCircle, 
  X, 
  ChevronRight, 
  Copy, 
  FileText, 
  Volume2, 
  Printer, 
  Calendar,
  Check,
  Star
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { translations } from "./translations";
import { 
  User as UserType, 
  Reward, 
  TeacherComment, 
  Achievement, 
  LeaderboardEntry, 
  MarketItem, 
  Quest 
} from "./types";
import { auth } from "./db/firebase.ts";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "firebase/auth";

const getCefrLevel = (difficulty: number) => {
  if (difficulty <= 15) return "A1";
  if (difficulty <= 30) return "A2";
  if (difficulty <= 50) return "B1";
  if (difficulty <= 75) return "B2";
  return "CEFR Mock (C1/C2)";
};

export default function App() {
  // LANGUAGE & TRANSLATIONS
  const [lang, setLang] = useState<'uz' | 'en'>('uz');
  const t = translations[lang];

  // AUTH STATE
  const [authToken, setAuthToken] = useState<string | null>(localStorage.getItem("levelup_token"));
  const [user, setUser] = useState<UserType | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

  // INSTANT CLIENT MATH CAPTCHA GENERATOR (0-10 numbers, +, - only)
  const generateInstantMathProblem = () => {
    const isPlus = Math.random() < 0.5;
    let a = 0, b = 0, expr = "", expected = 0;
    if (isPlus) {
      a = Math.floor(Math.random() * 11); // 0 to 10
      b = Math.floor(Math.random() * (11 - a)); // sum <= 10
      expr = `${a} + ${b}`;
      expected = a + b;
    } else {
      a = Math.floor(Math.random() * 11); // 0 to 10
      b = Math.floor(Math.random() * (a + 1)); // diff >= 0
      expr = `${a} - ${b}`;
      expected = a - b;
    }
    return {
      id: "local_" + Math.random().toString(36).substring(2),
      expr,
      expected,
      uz: `${expr} = ?`,
      en: `${expr} = ?`
    };
  };

  // REGISTER FORM
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [captchaQuestion, setCaptchaQuestion] = useState(generateInstantMathProblem);
  const [captchaAnswer, setCaptchaAnswer] = useState("");

  // TOUCHED STATES FOR REAL-TIME VALIDATION
  const [nameTouched, setNameTouched] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);
  const [captchaTouched, setCaptchaTouched] = useState(false);
  const [showDomainFixModal, setShowDomainFixModal] = useState(false);

  // EMAIL VERIFICATION
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationError, setVerificationError] = useState("");

  // APP TABS & SCREENS
  const [activeTab, setActiveTab] = useState<'dashboard' | 'quests' | 'market' | 'friends' | 'rewards' | 'reports'>('dashboard');

  // BACKEND LISTS
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [friendsList, setFriendsList] = useState<any[]>([]);
  const [marketItems, setMarketItems] = useState<MarketItem[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [comments, setComments] = useState<TeacherComment[]>([]);

  // REWARD ADD FORM
  const [newRewardName, setNewRewardName] = useState("");
  const [newRewardXp, setNewRewardXp] = useState("");
  const [newRewardImg, setNewRewardImg] = useState("");

  // ACTIVE QUEST PRACTICE STATE
  const [selectedQuest, setSelectedQuest] = useState<{ id: string; category: string; titleUz: string; titleEn: string; xp: number; coins: number } | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<any>(null);
  const [activeQuizLoading, setActiveQuizLoading] = useState<boolean>(false);
  const [userQuizAnswers, setUserQuizAnswers] = useState<Record<string, number>>({});
  const [writingSubmission, setWritingSubmission] = useState("");
  const [speakingTextTranscript, setSpeakingTextTranscript] = useState("");
  const [speakingRecording, setSpeakingRecording] = useState(false);
  const [submissionFeedback, setSubmissionFeedback] = useState<string | null>(null);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  
  // ANIMATION & FLOATING STATES
  const [floatingXp, setFloatingXp] = useState<{ amount: number; active: boolean }>({ amount: 0, active: false });
  const [floatingCoins, setFloatingCoins] = useState<{ amount: number; active: boolean }>({ amount: 0, active: false });
  const [unlockedAchievementAlert, setUnlockedAchievementAlert] = useState<string | null>(null);
  const [levelUpOverlay, setLevelUpOverlay] = useState<{ active: boolean; level: number }>({ active: false, level: 0 });

  // NOTIFICATION & ERROR
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalMessage, setGlobalMessage] = useState<string | null>(null);

  // DURATION TRACKING FOR ANTI-CHEAT
  const questStartTimeRef = useRef<number>(0);

  // SPEECH RECOGNITION (WEB API)
  const recognitionRef = useRef<any>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (e: any) => {
          let transcript = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            transcript += e.results[i][0].transcript;
          }
          setSpeakingTextTranscript(transcript);
        };
        rec.onend = () => {
          setSpeakingRecording(false);
        };
        recognitionRef.current = rec;
      }
    }
  }, []);

  const toggleSpeakingRecording = () => {
    if (!recognitionRef.current) {
      alert("Browser Speech Recognition is not supported, please enter speaking text manually below.");
      return;
    }
    if (speakingRecording) {
      recognitionRef.current.stop();
    } else {
      setSpeakingTextTranscript("");
      setSpeakingRecording(true);
      recognitionRef.current.start();
    }
  };

  // FETCH UTILITY WITH TOKEN & SAFE JSON PARSING
  const apiFetch = async (path: string, options: RequestInit = {}) => {
    const headers = {
      "Content-Type": "application/json",
      ...(authToken ? { "Authorization": `Bearer ${authToken}` } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(path, { ...options, headers });
    const contentType = response.headers.get("content-type") || "";

    if (!response.ok) {
      let errText = "";
      if (contentType.includes("application/json")) {
        const errJson = await response.json().catch(() => ({}));
        errText = errJson.error || errJson.message || `HTTP ${response.status}`;
      } else {
        const htmlOrText = await response.text();
        console.warn(`[HTTP ${response.status} Non-JSON] Path: ${path}, Content:`, htmlOrText.substring(0, 150));
        errText = response.status === 404 ? "API topilmadi (404) / Route not found" : `Server xatosi (${response.status})`;
      }
      throw new Error(errText);
    }

    if (contentType.includes("application/json")) {
      try {
        return await response.json();
      } catch (jsonParseErr) {
        console.error(`[JSON Parse Error] Path: ${path}, Status: ${response.status}`, jsonParseErr);
        throw new Error("Serverdan noto'g'ri (JSON bo'lmagan) javob keldi");
      }
    } else {
      const text = await response.text();
      console.log(`[Non-JSON Response] Path: ${path}, Status: ${response.status}, Text:`, text);
      return { text };
    }
  };

  // LOAD CAPTCHA - 100% FRONTEND INSTANT GENERATION (NO AI, NO API REQUIRED)
  const loadCaptcha = () => {
    setCaptchaQuestion(generateInstantMathProblem());
  };

  // LOAD ALL DATA IF AUTHENTICATED
  const loadAppData = async () => {
    if (!authToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const profileData = await apiFetch("/api/user/profile");
      setUser(profileData.user);
      setRewards(profileData.rewards || []);
      setComments(profileData.comments || []);

      const itemsData = await apiFetch("/api/market/items");
      setMarketItems(itemsData.items || []);

      const lData = await apiFetch("/api/leaderboard");
      setLeaderboard(lData.leaderboard || []);

      const fData = await apiFetch("/api/user/friends");
      setFriendsList(fData.friends || []);
    } catch (err: any) {
      console.error(err);
      if (err.message?.includes("Access Denied") || err.message?.includes("topilmadi") || err.message?.includes("Unauthorized")) {
        handleLogout();
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authToken) {
      loadAppData();
    } else {
      loadCaptcha();
      setLoading(false);
    }
  }, [authToken]);

  // LOGOUT
  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Signout error:", err);
    }
    localStorage.removeItem("levelup_token");
    setAuthToken(null);
    setUser(null);
    setFriendsList([]);
    setRewards([]);
    setComments([]);
  };

  // REGISTER
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setGlobalMessage(null);
    
    // Mark all as touched
    setNameTouched(true);
    setUsernameTouched(true);
    setEmailTouched(true);
    setPasswordTouched(true);
    setConfirmPasswordTouched(true);
    setCaptchaTouched(true);

    if (!name.trim()) {
      setGlobalError(t.valNameRequired);
      return;
    }

    const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
    if (!username.trim() || !usernameRegex.test(username.trim().toLowerCase())) {
      setGlobalError(t.valUsernameRequired);
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setGlobalError(t.valEmailInvalid);
      return;
    }

    if (password.length < 8) {
      setGlobalError(t.valPasswordShort);
      return;
    }

    if (password !== confirmPassword) {
      setGlobalError(t.valPasswordsDoNotMatch);
      return;
    }

    // CLIENT-SIDE INSTANT MATH VERIFICATION (0ms latency, NO API / NO AI)
    const userAns = parseInt(captchaAnswer.trim(), 10);
    if (isNaN(userAns) || userAns !== captchaQuestion.expected) {
      setGlobalError(t.valCaptchaWrong);
      loadCaptcha();
      setCaptchaAnswer("");
      setCaptchaTouched(false);
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          username: username.trim(),
          password,
          captchaId: captchaQuestion.id,
          captchaAnswer: captchaAnswer.trim()
        })
      });
      if (data.token) {
        localStorage.setItem("levelup_token", data.token);
        setAuthToken(data.token);
      }
      setGlobalMessage("Muvaffaqiyatli ro'yxatdan o'tildi! / Successfully registered!");
    } catch (err: any) {
      const errMsg = err.message || "";
      if (errMsg.toLowerCase().includes("captcha") || errMsg.toLowerCase().includes("javob") || errMsg.toLowerCase().includes("incorrect answer")) {
        setGlobalError(t.valCaptchaWrong);
      } else {
        setGlobalError(errMsg);
      }
      loadCaptcha();
      setCaptchaAnswer("");
      setCaptchaTouched(false);
    } finally {
      setLoading(false);
    }
  };

  // LOGIN
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setGlobalMessage(null);

    setEmailTouched(true);
    setPasswordTouched(true);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim())) {
      setGlobalError(t.valEmailInvalid);
      return;
    }

    if (password.length < 8) {
      setGlobalError(t.valPasswordShort);
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password
        })
      });
      if (data.token) {
        localStorage.setItem("levelup_token", data.token);
        setAuthToken(data.token);
      }
      if (data.user) {
        setUser(data.user);
      }
      setGlobalMessage("Xush kelibsiz! / Welcome back!");
    } catch (err: any) {
      const errMsg = err.message || "";
      if (errMsg.includes("auth/invalid-credential") || errMsg.includes("invalid-email") || errMsg.includes("wrong-password") || errMsg.includes("xato") || errMsg.includes("Invalid")) {
        setGlobalError(lang === 'uz' ? "Email yoki parol xato! / Invalid credentials." : "Invalid email or password.");
      } else {
        setGlobalError(errMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  // VERIFY EMAIL
  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationError("");
    try {
      const data = await apiFetch("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ code: verificationCode })
      });
      setUser(data.user);
      setGlobalMessage("Emailingiz muvaffaqiyatli tasdiqlandi! / Email verified successfully!");
    } catch (err: any) {
      setVerificationError(err.message);
    }
  };

  // GENERATE ACTIVE QUEST TEST
  const startQuestPractice = async (quest: Quest, category: string) => {
    setSelectedQuest({ ...quest, category });
    setActiveQuiz(null);
    setWritingSubmission("");
    setSpeakingTextTranscript("");
    setSubmissionFeedback(null);
    setUserQuizAnswers({});
    questStartTimeRef.current = Date.now();

    if (category !== "writing" && category !== "speaking") {
      setActiveQuizLoading(true);
      try {
        const data = await apiFetch("/api/quests/generate", {
          method: "POST",
          body: JSON.stringify({ category, questId: quest.id })
        });
        setActiveQuiz(data.quiz);
      } catch (err: any) {
        setGlobalError(err.message);
      } finally {
        setActiveQuizLoading(false);
      }
    }
  };

  // SUBMIT QUEST PRACTICE
  const handleQuestSubmit = async () => {
    if (!selectedQuest) return;
    setSubmissionLoading(true);
    setGlobalError(null);

    const durationSeconds = Math.round((Date.now() - questStartTimeRef.current) / 1000);

    // Format answers map for verification
    const formattedAnswers: Record<string, any> = {};
    if (activeQuiz && activeQuiz.questions) {
      activeQuiz.questions.forEach((q: any, index: number) => {
        formattedAnswers[q.id || `q_${index}`] = {
          userAnswer: userQuizAnswers[q.id || `q_${index}`],
          correctAnswer: q.answerIndex
        };
      });
    }

    try {
      const response: any = await apiFetch("/api/quests/submit", {
        method: "POST",
        body: JSON.stringify({
          questId: selectedQuest.id,
          category: selectedQuest.category,
          answers: (selectedQuest.category !== "writing" && selectedQuest.category !== "speaking") ? formattedAnswers : null,
          textSubmission: selectedQuest.category === "writing" ? writingSubmission : speakingTextTranscript,
          durationSeconds
        })
      });

      setUser(response.user);
      setSubmissionFeedback(response.feedback);

      // Trigger sequential fly animations
      if (response.xpEarned > 0) {
        setFloatingXp({ amount: response.xpEarned, active: true });
        setFloatingCoins({ amount: response.coinsEarned, active: true });
        setTimeout(() => setFloatingXp(prev => ({ ...prev, active: false })), 3000);
        setTimeout(() => setFloatingCoins(prev => ({ ...prev, active: false })), 3000);
      }

      // Handle custom rewards & unlock achievement triggers
      if (response.newAchievements && response.newAchievements.length > 0) {
        setUnlockedAchievementAlert(response.newAchievements.join(", "));
        setTimeout(() => setUnlockedAchievementAlert(null), 5000);
      }

      // Check level-up full-screen celebration
      if (response.levelUp) {
        setLevelUpOverlay({ active: true, level: response.newLevel || (user ? user.level + 1 : 1) });
      }

      // Auto-reload app telemetry & teacher updates
      loadAppData();

    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setSubmissionLoading(false);
    }
  };

  // BUY COSMETICS/BOOSTERS
  const buyShopItem = async (itemId: string) => {
    try {
      const data = await apiFetch("/api/user/buy", {
        method: "POST",
        body: JSON.stringify({ itemId })
      });
      setUser(prev => prev ? { ...prev, coins: data.coinsLeft, inventory: data.inventory, freezeShields: data.freezeShields } : null);
      setGlobalMessage("Mahsulot muvaffaqiyatli sotib olindi! / Item purchased successfully!");
      loadAppData();
    } catch (err: any) {
      setGlobalError(err.message);
    }
  };

  // EQUIP COSMETIC
  const equipCosmetic = async (type: 'theme' | 'frame' | 'effect' | 'title', value: string) => {
    try {
      const body: Record<string, string> = {};
      if (type === 'theme') body.selectedTheme = value;
      if (type === 'frame') body.selectedFrame = value;
      if (type === 'effect') body.selectedEffect = value;
      if (type === 'title') body.selectedTitle = value;

      const data = await apiFetch("/api/user/update-cosmetics", {
        method: "POST",
        body: JSON.stringify(body)
      });
      setUser(data.user);
      setGlobalMessage("Profil sozlamalari yangilandi! / Cosmetics equipped!");
    } catch (err: any) {
      setGlobalError(err.message);
    }
  };

  // ADD CUSTOM REWARD
  const handleAddReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRewardName || !newRewardXp) {
      setGlobalError(t.requiredFields);
      return;
    }
    try {
      const data = await apiFetch("/api/user/add-reward", {
        method: "POST",
        body: JSON.stringify({
          name: newRewardName,
          xpRequired: newRewardXp,
          imageUrl: newRewardImg
        })
      });
      setRewards(data.rewards);
      setNewRewardName("");
      setNewRewardXp("");
      setNewRewardImg("");
      setGlobalMessage("Shaxsiy maqsadli sovg'a qo'shildi! / Custom Milestone created!");
    } catch (err: any) {
      setGlobalError(err.message);
    }
  };

  // CLAIM REWARD
  const handleClaimReward = async (rewardId: string) => {
    try {
      const data = await apiFetch("/api/user/claim-reward", {
        method: "POST",
        body: JSON.stringify({ rewardId })
      });
      setRewards(data.rewards);
      setGlobalMessage("Tabriklaymiz! Sovg'ani muvaffaqiyatli yutib oldingiz! / Milestone Claimed!");
      loadAppData();
    } catch (err: any) {
      setGlobalError(err.message);
    }
  };

  // PRINT / PDF REPORT GENERATOR
  const handlePrintReport = () => {
    window.print();
  };

  // ACTIVE THEME SELECTOR
  const activeThemeClass = `theme-${user?.selectedTheme || "Default"}`;

  // QUIZ SECTIONS CONFIGS (ONLY AUTHENTIC MISSIONS)
  const categoryQuests: Record<string, Quest[]> = {
    reading: [
      { id: "reading_part1", titleUz: "Part 1 (Short Texts)", titleEn: "Part 1 (Short Texts)", xp: 60, coins: 20 },
      { id: "reading_part2", titleUz: "Part 2 (Matching)", titleEn: "Part 2 (Matching)", xp: 60, coins: 20 },
      { id: "reading_part3", titleUz: "Part 3 (Multiple Choice)", titleEn: "Part 3 (Multiple Choice)", xp: 60, coins: 20 },
      { id: "reading_part4", titleUz: "Part 4 (Cloze MCQ)", titleEn: "Part 4 (Cloze MCQ)", xp: 60, coins: 20 },
      { id: "reading_part5", titleUz: "Part 5 (Open Cloze)", titleEn: "Part 5 (Open Cloze)", xp: 60, coins: 20 },
      { id: "reading_academic", titleUz: "Academic Reading Passages", titleEn: "Academic Reading Passages", xp: 60, coins: 20 },
      { id: "reading_vocab_context", titleUz: "Vocabulary in Context", titleEn: "Vocabulary in Context", xp: 60, coins: 20 },
      { id: "reading_daily", titleUz: "Daily CEFR Reading", titleEn: "Daily CEFR Reading", xp: 60, coins: 20 },
      { id: "reading_weekly", titleUz: "Weekly Intensive Reading", titleEn: "Weekly Intensive Reading", xp: 60, coins: 20 },
      { id: "reading_mock", titleUz: "Mock Full Reading Exam", titleEn: "Mock Full Reading Exam", xp: 100, coins: 33 }
    ],
    listening: [
      { id: "listening_part1", titleUz: "Part 1 (Short MCQs)", titleEn: "Part 1 (Short MCQs)", xp: 60, coins: 20 },
      { id: "listening_part2", titleUz: "Part 2 (Matching)", titleEn: "Part 2 (Matching)", xp: 60, coins: 20 },
      { id: "listening_part3", titleUz: "Part 3 (Sentence Completion)", titleEn: "Part 3 (Sentence Completion)", xp: 60, coins: 20 },
      { id: "listening_part4", titleUz: "Part 4 (Lecture MCQs)", titleEn: "Part 4 (Lecture MCQs)", xp: 60, coins: 20 },
      { id: "listening_conversation", titleUz: "Everyday Conversation", titleEn: "Everyday Conversation", xp: 60, coins: 20 },
      { id: "listening_lecture", titleUz: "Academic Lecture Listening", titleEn: "Academic Lecture Listening", xp: 60, coins: 20 },
      { id: "listening_daily", titleUz: "Daily CEFR Listening Pods", titleEn: "Daily CEFR Listening Pods", xp: 60, coins: 20 },
      { id: "listening_mock", titleUz: "Mock Full Listening Exam", titleEn: "Mock Full Listening Exam", xp: 100, coins: 33 }
    ],
    writing: [
      { id: "writing_essay", titleUz: "Analytical Essay Practice", titleEn: "Analytical Essay Practice", xp: 80, coins: 26 },
      { id: "writing_letter", titleUz: "Formal Letter Writing", titleEn: "Formal Letter Writing", xp: 80, coins: 26 },
      { id: "writing_email", titleUz: "Informal Email Practice", titleEn: "Informal Email Practice", xp: 80, coins: 26 },
      { id: "writing_opinion", titleUz: "Opinion Essay Submission", titleEn: "Opinion Essay Submission", xp: 80, coins: 26 },
      { id: "writing_discussion", titleUz: "Discussion Essay", titleEn: "Discussion Essay", xp: 80, coins: 26 },
      { id: "writing_report", titleUz: "Data Report / Description", titleEn: "Data Report / Description", xp: 80, coins: 26 },
      { id: "writing_daily", titleUz: "Daily Quick Writing", titleEn: "Daily Quick Writing", xp: 80, coins: 26 }
    ],
    speaking: [
      { id: "speaking_part1", titleUz: "Part 1 (Personal Questions)", titleEn: "Part 1 (Personal Questions)", xp: 50, coins: 16 },
      { id: "speaking_part2", titleUz: "Part 2 (Topic Cue Card)", titleEn: "Part 2 (Topic Cue Card)", xp: 50, coins: 16 },
      { id: "speaking_part3", titleUz: "Part 3 (Complex Discussion)", titleEn: "Part 3 (Complex Discussion)", xp: 50, coins: 16 },
      { id: "speaking_daily", titleUz: "Daily Speaking Prompt", titleEn: "Daily Speaking Prompt", xp: 50, coins: 16 },
      { id: "speaking_picture", titleUz: "Picture Description Scenario", titleEn: "Picture Description Scenario", xp: 50, coins: 16 },
      { id: "speaking_roleplay", titleUz: "Interactive Role Play Dialogue", titleEn: "Interactive Role Play Dialogue", xp: 50, coins: 16 },
      { id: "speaking_pronunciation", titleUz: "Pronunciation Assessment", titleEn: "Pronunciation Assessment", xp: 50, coins: 16 }
    ],
    grammar: [
      { id: "grammar_tenses", titleUz: "CEFR Tenses Mastery", titleEn: "CEFR Tenses Mastery", xp: 30, coins: 10 },
      { id: "grammar_passive", titleUz: "Active & Passive Voice", titleEn: "Active & Passive Voice", xp: 30, coins: 10 },
      { id: "grammar_modal", titleUz: "Modal Verbs Nuances", titleEn: "Modal Verbs Nuances", xp: 30, coins: 10 },
      { id: "grammar_articles", titleUz: "Articles (A, An, The)", titleEn: "Articles (A, An, The)", xp: 30, coins: 10 },
      { id: "grammar_prepositions", titleUz: "Complex Prepositions", titleEn: "Complex Prepositions", xp: 30, coins: 10 },
      { id: "grammar_conditionals", titleUz: "Conditionals (Type 0-3)", titleEn: "Conditionals (Type 0-3)", xp: 30, coins: 10 },
      { id: "grammar_relative", titleUz: "Relative Clauses", titleEn: "Relative Clauses", xp: 30, coins: 10 }
    ],
    vocabulary: [
      { id: "vocab_1000", titleUz: "Top 1000 Core Words", titleEn: "Top 1000 Core Words", xp: 30, coins: 10 },
      { id: "vocab_academic", titleUz: "Academic Word List (AWL)", titleEn: "Academic Word List (AWL)", xp: 30, coins: 10 },
      { id: "vocab_synonyms", titleUz: "Synonyms & Nuances", titleEn: "Synonyms & Nuances", xp: 30, coins: 10 },
      { id: "vocab_collocations", titleUz: "Essential Collocations", titleEn: "Essential Collocations", xp: 30, coins: 10 },
      { id: "vocab_phrasal", titleUz: "Phrasal Verbs", titleEn: "Phrasal Verbs", xp: 30, coins: 10 },
      { id: "vocab_idioms", titleUz: "CEFR Idiomatic Expressions", titleEn: "CEFR Idiomatic Expressions", xp: 30, coins: 10 }
    ]
  };

  // CHECK ALL ACHIEVEMENTS LIST
  const allAchievements: Achievement[] = [
    { id: "first_xp", titleUz: "Ilk Qadam", titleEn: "First Steps", descriptionUz: "Ilk marta bilim orqali XP qo'lga kiritildi", descriptionEn: "Obtained your very first XP through real knowledge evaluation", icon: "⭐", unlocked: user?.inventory?.includes("ach_first_xp") || false },
    { id: "first_reading", titleUz: "Mutolaachi", titleEn: "Active Reader", descriptionUz: "Birinchi o'qish topshirig'i muvaffaqiyatli yakunlandi", descriptionEn: "Completed your first Reading mission", icon: "📖", unlocked: user?.inventory?.includes("ach_first_reading") || false },
    { id: "xp_1000", titleUz: "Minglik dovon", titleEn: "1,000 XP Milestone", descriptionUz: "Jami to'plangan XP miqdori 1000 taga yetdi", descriptionEn: "Reached a grand total of 1,000 cumulative XP", icon: "⚡", unlocked: user?.inventory?.includes("ach_xp_1000") || false },
    { id: "xp_5000", titleUz: "Usta darajasi", titleEn: "5,000 XP Expert", descriptionUz: "Jami to'plangan XP miqdori 5000 taga yetdi", descriptionEn: "Reached 5,000 cumulative XP showing serious commitment", icon: "🏆", unlocked: user?.inventory?.includes("ach_xp_5000") || false },
    { id: "reading_10", titleUz: "Kitobxon Chempion", titleEn: "Reading Champion", descriptionUz: "Kamida 10 ta o'qish mashqlaridan muvaffaqiyatli o'tildi", descriptionEn: "Cleared 10 Reading Mock assignments with 80%+ score", icon: "📚", unlocked: user?.inventory?.includes("ach_reading_10") || false },
    { id: "listening_10", titleUz: "O'tkir Quloq", titleEn: "Sharp Listener", descriptionUz: "Kamida 10 ta eshitish topshiriqlari muvaffaqiyatli yakunlandi", descriptionEn: "Completed 10 Listening Mock assignments", icon: "🎧", unlocked: user?.inventory?.includes("ach_listening_10") || false },
    { id: "writing_5", titleUz: "Yozuvchi Inson", titleEn: "Prolific Writer", descriptionUz: "Yozish bo'yicha kamida 5 ta insho baholandi", descriptionEn: "Submitted 5 essays graded by AI", icon: "✍️", unlocked: user?.inventory?.includes("ach_writing_5") || false },
    { id: "speaking_5", titleUz: "Notiq", titleEn: "Confident Speaker", descriptionUz: "Suhbat bo'limida kamida 5 ta mashq tasdiqlandi", descriptionEn: "Completed 5 speaking practice sessions", icon: "🗣️", unlocked: user?.inventory?.includes("ach_speaking_5") || false },
    { id: "streak_7", titleUz: "Haftalik olov", titleEn: "7-Day Hot Streak", descriptionUz: "Doimiy kunlik faollik 7 kunga yetdi", descriptionEn: "Maintained a perfect 7-day daily streak", icon: "🔥", unlocked: user?.inventory?.includes("ach_streak_7") || false },
    { id: "streak_30", titleUz: "Cheksiz Olov", titleEn: "30-Day Immortal", descriptionUz: "Doimiy kunlik faollik 30 kunga yetdi", descriptionEn: "Maintained a perfect 30-day streak", icon: "🔮", unlocked: user?.inventory?.includes("ach_streak_30") || false },
    { id: "legend_league", titleUz: "Afsonaviy Liga", titleEn: "Legend League Hero", descriptionUz: "Legend ligasiga muvaffaqiyatli kirildi", descriptionEn: "Entered the prestigious Legend League tier", icon: "👑", unlocked: user?.inventory?.includes("ach_legend_league") || false }
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
        <RefreshCw className="animate-spin text-indigo-500 mb-4" size={48} />
        <h2 className="text-xl font-display font-medium">LevelUp English yuklanmoqda...</h2>
        <p className="text-slate-400 mt-1">Please wait while your profile compiles...</p>
      </div>
    );
  }

  // NO AUTH: LOGIN / REGISTER PORTAL
  if (!user || !authToken) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4">
        {/* Language Switch */}
        <div className="absolute top-4 right-4 z-50">
          <button 
            onClick={() => setLang(lang === 'uz' ? 'en' : 'uz')} 
            className="px-3 py-1.5 glass-card text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-2 hover:bg-white/10 text-slate-300"
          >
            {lang === 'uz' ? "🇺🇸 English" : "🇺🇿 O'zbek"}
          </button>
        </div>

        <div className="w-full max-w-md glass-card rounded-2xl p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-600/20 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-emerald-600/15 rounded-full blur-3xl"></div>

          <div className="text-center mb-8">
            <GraduationCap className="mx-auto text-indigo-400 mb-2 animate-bounce" size={48} />
            <h1 className="text-3xl font-display font-bold tracking-tight text-white bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
              {t.appTitle}
            </h1>
            <p className="text-slate-400 text-sm tracking-widest uppercase font-mono mt-1">
              {t.appSubtitle}
            </p>
          </div>

          {/* Tab Selector */}
          <div className="flex bg-white/5 p-1 rounded-xl mb-6">
            <button 
              onClick={() => { 
                setAuthTab('login'); 
                setGlobalError(null); 
                setNameTouched(false);
                setEmailTouched(false);
                setPasswordTouched(false);
                setCaptchaTouched(false);
              }}
              className={`flex-1 py-2 text-center text-sm font-medium rounded-lg transition-all ${authTab === 'login' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
            >
              {t.login}
            </button>
            <button 
              onClick={() => { 
                setAuthTab('register'); 
                setGlobalError(null); 
                setNameTouched(false);
                setUsernameTouched(false);
                setEmailTouched(false);
                setPasswordTouched(false);
                setConfirmPasswordTouched(false);
                setCaptchaTouched(false);
                setCaptchaAnswer("");
                loadCaptcha();
              }}
              className={`flex-1 py-2 text-center text-sm font-medium rounded-lg transition-all ${authTab === 'register' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
            >
              {t.register}
            </button>
          </div>

          {globalError && (
            <div className="mb-4 p-3 bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{globalError}</span>
            </div>
          )}

          {authTab === 'login' ? (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.email}</label>
                  <input 
                    type="email" 
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailTouched(true);
                    }}
                    onBlur={() => setEmailTouched(true)}
                    placeholder={t.emailPlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      emailTouched && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) 
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {emailTouched && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valEmailInvalid}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.password}</label>
                  <input 
                    type="password" 
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setPasswordTouched(true);
                    }}
                    onBlur={() => setPasswordTouched(true)}
                    placeholder={t.passwordPlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      passwordTouched && password.length < 8
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {passwordTouched && password.length < 8 && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valPasswordShort}</p>
                  )}
                </div>
                <button 
                  type="submit"
                  className="w-full bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-medium py-3 rounded-xl shadow-lg transition-all text-sm mt-2 cursor-pointer"
                >
                  {t.login}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.fullName}</label>
                  <input 
                    type="text" 
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameTouched(true);
                    }}
                    onBlur={() => setNameTouched(true)}
                    placeholder={t.fullNamePlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      nameTouched && !name.trim() 
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {nameTouched && !name.trim() && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valNameRequired}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.username}</label>
                  <input 
                    type="text" 
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setUsernameTouched(true);
                    }}
                    onBlur={() => setUsernameTouched(true)}
                    placeholder={t.usernamePlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      usernameTouched && (!username.trim() || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) 
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {usernameTouched && (!username.trim() || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valUsernameRequired}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.email}</label>
                  <input 
                    type="email" 
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailTouched(true);
                    }}
                    onBlur={() => setEmailTouched(true)}
                    placeholder={t.emailPlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      emailTouched && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) 
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {emailTouched && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valEmailInvalid}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.password}</label>
                  <input 
                    type="password" 
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setPasswordTouched(true);
                    }}
                    onBlur={() => setPasswordTouched(true)}
                    placeholder={t.passwordPlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      passwordTouched && password.length < 8
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {passwordTouched && password.length < 8 && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valPasswordShort}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">{t.confirmPassword}</label>
                  <input 
                    type="password" 
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setConfirmPasswordTouched(true);
                    }}
                    onBlur={() => setConfirmPasswordTouched(true)}
                    placeholder={t.confirmPasswordPlaceholder}
                    className={`w-full bg-white/5 border rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none transition-colors ${
                      confirmPasswordTouched && password !== confirmPassword 
                        ? 'border-rose-500 focus:border-rose-500' 
                        : 'border-white/10 focus:border-indigo-500'
                    }`}
                  />
                  {confirmPasswordTouched && password !== confirmPassword && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valPasswordsDoNotMatch}</p>
                  )}
                </div>
                
                {/* Bot prevention CAPTCHA */}
                <div className={`p-4 bg-slate-900/90 border rounded-xl space-y-3 ${
                  captchaTouched && !captchaAnswer.trim() ? 'border-rose-500/80' : 'border-white/10'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">{t.captchaLabel}</span>
                  </div>
                  <div className="bg-indigo-950/60 border border-indigo-500/30 rounded-lg p-3 text-center">
                    <span className="text-2xl font-bold font-mono text-indigo-200 tracking-widest">
                      {captchaQuestion.uz || "..."}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">{t.answerLabel}</label>
                    <input 
                      type="text" 
                      value={captchaAnswer}
                      onChange={(e) => {
                        setCaptchaAnswer(e.target.value);
                        setCaptchaTouched(true);
                      }}
                      onBlur={() => setCaptchaTouched(true)}
                      placeholder="[______]"
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-3.5 py-2 text-white font-mono text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                    />
                  </div>
                  {captchaTouched && !captchaAnswer.trim() && (
                    <p className="text-rose-400 text-xs mt-1 font-semibold">{t.valCaptchaWrong}</p>
                  )}
                </div>

                <button 
                  type="submit"
                  className="w-full bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white font-medium py-3 rounded-xl shadow-lg transition-all text-sm mt-2 cursor-pointer"
                >
                  {t.register}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Domain Fix Troubleshooting Modal */}
        {showDomainFixModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-slate-900 border border-indigo-500/30 rounded-2xl p-6 shadow-2xl relative">
              <button 
                onClick={() => setShowDomainFixModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"
                id="close-domain-modal-btn"
              >
                <X size={20} />
              </button>
              <div className="flex items-center gap-3 text-amber-400 mb-4">
                <AlertCircle size={28} />
                <h3 className="text-xl font-display font-bold">Firebase Authorized Domain Fix</h3>
              </div>
              
              <div className="space-y-4 text-slate-300 text-sm">
                <p>
                  {lang === 'uz' 
                    ? "Google Login ishlamayotganligiga sabab: ushbu sayt (domen) sizning Firebase Console-da ruxsat etilgan domenlar ro'yxatiga qo'shilmagan."
                    : "Google Login failed because this domain is not registered in your Firebase Console's Authorized Domains list."}
                </p>
                
                <div className="bg-indigo-950/40 border border-indigo-500/20 p-4 rounded-xl space-y-2">
                  <span className="font-semibold text-xs text-indigo-300 uppercase tracking-wider block">
                    {lang === 'uz' ? "Nima qilish kerak? (Bosqichma-bosqich):" : "What to do (Step-by-step):"}
                  </span>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300">
                    <li>
                      {lang === 'uz' ? "Firebase Console-ga kiring" : "Go to Firebase Console"}
                    </li>
                    <li>
                      {lang === 'uz' ? "Authentication -> Settings -> Authorized Domains bo'limiga o'ting" : "Go to Authentication -> Settings -> Authorized Domains"}
                    </li>
                    <li>
                      {lang === 'uz' ? "Quyidagi domenlarni 'Add domain' tugmasini bosib qo'shing:" : "Click 'Add domain' and add these exact domains:"}
                    </li>
                  </ol>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    {lang === 'uz' ? "Nusxa oling va Firebase-ga qo'shing:" : "Copy and add to Firebase:"}
                  </span>
                  <div className="grid grid-cols-1 gap-2 font-mono text-xs">
                    {[
                      "localhost",
                      "localhost:3000",
                      "levelupenglish.vercel.app",
                      window.location.hostname
                    ].filter((val, idx, self) => self.indexOf(val) === idx && val).map((domain, idx) => (
                      <div key={`dom_${domain}_${idx}`} className="flex items-center justify-between bg-slate-950 border border-white/5 p-2 rounded-lg" id={`domain-box-${domain}`}>
                        <span className="text-emerald-400 select-all">{domain}</span>
                        <button 
                          onClick={() => {
                            navigator.clipboard.writeText(domain);
                            alert("Copied to clipboard: " + domain);
                          }}
                          className="text-[10px] bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 px-2.5 py-1 rounded transition-colors"
                          id={`copy-btn-${domain}`}
                        >
                          Copy
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-400 italic">
                  {lang === 'uz' 
                    ? "⚠️ Eslatma: Firebase Console-ga qo'shgandan so'ng, sozlama kuchga kirishi uchun ushbu sahifani yangilang."
                    : "⚠️ Note: After adding them to your Firebase Console, refresh this page and try again."}
                </p>
              </div>

              <div className="mt-6 flex justify-end">
                <button 
                  onClick={() => setShowDomainFixModal(false)}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                  id="confirm-domain-modal-btn"
                >
                  Tushunarli / Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // SECURE AUTH FILTER: UNVERIFIED USER MUST COMPLETE CONFIRMATION TO PROCEED
  if (!user.isVerified) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md glass-card rounded-2xl p-8 text-center space-y-6">
          <Lock className="mx-auto text-amber-500 animate-pulse" size={48} />
          <h2 className="text-2xl font-display font-bold text-white">{t.verifyEmail}</h2>
          <p className="text-slate-400 text-sm leading-relaxed">{t.verificationDesc}</p>
          
          <div className="p-3 bg-indigo-950/40 border border-indigo-500/20 text-slate-300 text-xs rounded-xl flex flex-col gap-1 text-left">
            <span className="font-semibold text-indigo-300">Simulyatsiya / Simulation Delivery:</span>
            <span>Bizning tizimimiz sizga sinov uchun tasdiqlash kodini tayyorladi: <strong className="text-emerald-400 text-sm tracking-wider">123456</strong> yoki ro'yxatdan o'tganingizdagi simulyatsiya kodi.</span>
          </div>

          {verificationError && (
            <div className="p-2 bg-rose-950/40 border border-rose-500/20 text-rose-300 text-xs rounded-lg flex items-center justify-center gap-1">
              <AlertCircle size={14} />
              <span>{verificationError}</span>
            </div>
          )}

          <form onSubmit={handleVerifyEmail} className="space-y-4">
            <input 
              type="text" 
              maxLength={6}
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              placeholder="e.g. 123456"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-center text-lg font-mono text-white tracking-widest focus:outline-none focus:border-indigo-500"
            />
            <div className="flex gap-2">
              <button 
                type="button" 
                onClick={handleLogout}
                className="flex-1 border border-white/10 hover:bg-white/5 text-slate-300 py-3 rounded-xl transition-all text-sm font-medium"
              >
                {t.logout}
              </button>
              <button 
                type="submit"
                className="flex-1 bg-gradient-to-r from-emerald-600 to-indigo-600 text-white py-3 rounded-xl transition-all text-sm font-medium shadow-lg"
              >
                {t.verifyBtn}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // XP Progress Calculation
  const nextLevelXpNeeded = (user.level + 1) * 150;
  const currentLevelProgressPercent = Math.min(Math.round((user.xp / nextLevelXpNeeded) * 100), 100);

  // MAIN LAYOUT
  return (
    <div className={`min-h-screen pb-16 ${activeThemeClass}`}>
      
      {/* 1. FLOATING XP / COIN ADD ANIMATIONS */}
      <AnimatePresence>
        {floatingXp.active && (
          <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center gap-2">
            <div className="animate-fly-xp bg-emerald-500 text-white font-display font-bold px-6 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-lg">
              <Sparkles size={20} className="animate-spin" />
              <span>+{floatingXp.amount} {t.xp}</span>
            </div>
          </div>
        )}
        {floatingCoins.active && (
          <div className="fixed top-36 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center gap-2">
            <div className="animate-fly-xp bg-amber-500 text-white font-display font-bold px-6 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-lg">
              <Coins size={20} className="animate-bounce" />
              <span>+{floatingCoins.amount} Coins</span>
            </div>
          </div>
        )}
        {unlockedAchievementAlert && (
          <div className="fixed bottom-6 right-6 z-50 p-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-medium rounded-xl shadow-2xl flex items-center gap-3 border border-amber-300/30">
            <Trophy size={28} className="text-amber-100 animate-pulse" />
            <div>
              <p className="text-xs uppercase font-mono tracking-widest text-amber-100">{t.achievements}</p>
              <h4 className="text-sm font-bold font-display">{lang === 'uz' ? "YANGI YUTUQ OCHILDI!" : "ACHIEVEMENT UNLOCKED!"}</h4>
              <p className="text-xs text-slate-100 mt-0.5">{unlockedAchievementAlert}</p>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* 2. FULL SCREEN LEVEL UP CELEBRATION */}
      <AnimatePresence>
        {levelUpOverlay.active && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/95 z-50 flex flex-col items-center justify-center p-4 text-center"
          >
            <motion.div 
              initial={{ scale: 0.8, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.8, y: 50 }}
              className="max-w-md w-full glass-card p-8 rounded-3xl border border-indigo-500/30 relative overflow-hidden space-y-6"
            >
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"></div>
              
              <div className="relative">
                <div className="w-24 h-24 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-full flex items-center justify-center mx-auto shadow-2xl">
                  <Star size={48} className="text-white animate-spin" />
                </div>
                <div className="absolute -bottom-2 right-1/3 bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full text-xs font-bold font-mono">
                  LVL {levelUpOverlay.level}
                </div>
              </div>

              <div>
                <h1 className="text-4xl font-display font-extrabold text-white tracking-tight animate-pulse bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400 bg-clip-text text-transparent">
                  {t.levelUpTitle}
                </h1>
                <p className="text-slate-400 text-sm mt-1">{t.levelUpSubtitle}</p>
              </div>

              <div className="p-4 bg-white/5 rounded-2xl flex justify-around">
                <div>
                  <span className="block text-slate-400 text-xs font-mono uppercase">{t.level}</span>
                  <strong className="text-2xl text-indigo-400">{levelUpOverlay.level}</strong>
                </div>
                <div className="border-r border-white/10"></div>
                <div>
                  <span className="block text-slate-400 text-xs font-mono uppercase">BOOSTER AWARD</span>
                  <strong className="text-2xl text-amber-400">+50 Coins</strong>
                </div>
              </div>

              <button 
                onClick={() => setLevelUpOverlay({ active: false, level: 0 })}
                className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-medium py-3 rounded-xl transition-all shadow-xl"
              >
                {t.backToDashboard}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. HEADER */}
      <header className="h-16 border-b border-slate-700/50 bg-[#1E293B]/80 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between z-40 sticky top-0">
        <div className="flex items-center space-x-3 lg:space-x-4">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20 flex-shrink-0">
            <span className="text-white font-bold text-xl">L</span>
          </div>
          <div>
            <h1 className="text-sm lg:text-lg font-bold tracking-tight text-white leading-tight">LEVELUP ENGLISH <span className="text-indigo-400 text-[10px] font-medium ml-1">V3.0</span></h1>
            <p className="text-[9px] lg:text-[10px] uppercase tracking-widest text-slate-400 font-semibold">{t.cefrPractice}</p>
          </div>
        </div>

        <div className="flex items-center space-x-3 lg:space-x-6">
          {/* Global Alert System */}
          {globalMessage && (
            <div className="hidden lg:flex bg-emerald-950/40 border border-emerald-500/30 px-3 py-1 px-3 rounded-xl text-xs text-emerald-300 items-center gap-1 animate-bounce">
              <CheckCircle size={12} />
              <span>{globalMessage}</span>
            </div>
          )}

          {/* Language Switch */}
          <div className="flex items-center space-x-1.5 bg-slate-800/50 rounded-full px-2.5 py-0.5 border border-slate-700">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">{lang === 'uz' ? 'Til' : 'Lang'}</span>
            <div className="flex space-x-1">
              <button 
                onClick={() => setLang('en')} 
                className={`px-1.5 py-0.5 rounded text-[9px] transition-colors ${lang === 'en' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:bg-slate-700'}`}
              >
                EN
              </button>
              <button 
                onClick={() => setLang('uz')} 
                className={`px-1.5 py-0.5 rounded text-[9px] transition-colors ${lang === 'uz' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:bg-slate-700'}`}
              >
                UZ
              </button>
            </div>
          </div>

          {/* Stats & Controls */}
          <div className="flex items-center space-x-2 lg:space-x-4">
            <div className="flex items-center space-x-1 bg-slate-800/40 px-2.5 py-1 rounded-lg border border-slate-700/30">
              <span className="text-amber-400">🪙</span>
              <span className="text-xs lg:text-sm font-bold font-mono text-white">{user.coins}</span>
            </div>
            <div className="flex items-center space-x-1 bg-slate-800/40 px-2.5 py-1 rounded-lg border border-slate-700/30">
              <span className="text-orange-500">🔥</span>
              <span className="text-xs lg:text-sm font-bold font-mono text-white">{user.currentStreak}</span>
            </div>
            
            {/* User Account Controls */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <div className={`w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-white font-display font-bold border-2 ${
                  user.selectedFrame === 'Diamond' ? 'border-sky-400 shadow-[0_0_10px_#38bdf8]' :
                  user.selectedFrame === 'Fire' ? 'border-amber-500 shadow-[0_0_10px_#f97316]' :
                  user.selectedFrame === 'Gold' ? 'border-yellow-400 shadow-[0_0_10px_#facc15]' :
                  user.selectedFrame === 'Lightning' ? 'border-indigo-400 shadow-[0_0_10px_#818cf8]' : 'border-indigo-400/40'
                }`}>
                  {user.name.charAt(0).toUpperCase()}
                </div>
                {user.selectedEffect !== 'None' && (
                  <span className="absolute -top-1 -right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                  </span>
                )}
              </div>
              <div className="hidden sm:block text-left">
                <h4 className="text-xs font-semibold text-white truncate max-w-[80px]">{user.name}</h4>
                <span className="block text-[9px] font-mono text-slate-400 uppercase tracking-widest leading-none">LVL {user.level}</span>
              </div>
            </div>

            <button 
              onClick={handleLogout}
              title={t.logout}
              className="p-1.5 bg-slate-800/50 hover:bg-rose-950/40 border border-slate-700/50 hover:border-rose-500/30 rounded-xl text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Responsive layout with sidebar on desktop, horizontal nav on mobile */}
      <div className="flex flex-1 overflow-hidden min-h-[calc(100vh-4rem)]">
        {/* Sidebar Navigation - Left panel on desktop, hidden on mobile */}
        <aside className="hidden md:flex w-64 border-r border-slate-700/50 bg-[#1E293B]/40 p-4 space-y-4 flex-col justify-between flex-shrink-0">
          <nav className="space-y-1">
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'dashboard' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Home size={18} />
              <span className="text-sm font-semibold">Dashboard</span>
            </button>
            <button 
              onClick={() => setActiveTab('quests')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'quests' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Map size={18} />
              <span className="text-sm font-medium">{t.quests}</span>
            </button>
            <button 
              onClick={() => setActiveTab('market')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'market' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <ShoppingBag size={18} />
              <span className="text-sm font-medium">{t.market}</span>
            </button>
            <button 
              onClick={() => setActiveTab('friends')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'friends' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Users size={18} />
              <span className="text-sm font-medium">{t.friendsTitle}</span>
            </button>
            <button 
              onClick={() => setActiveTab('rewards')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'rewards' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <FolderHeart size={18} />
              <span className="text-sm font-medium">{t.rewardSystem}</span>
            </button>
            <button 
              onClick={() => setActiveTab('reports')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-sm transition-all text-left cursor-pointer ${activeTab === 'reports' ? 'bg-indigo-600/10 border-r-2 border-indigo-500 text-indigo-400 font-semibold' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <FileText size={18} />
              <span className="text-sm font-medium">{t.reports}</span>
            </button>
          </nav>

          {/* Weekly Goal Progress in Sidebar */}
          <div className="mt-auto">
            <div className="p-4 bg-gradient-to-br from-indigo-900/40 to-slate-800/80 rounded-xl border border-indigo-500/30">
              <p className="text-[10px] font-bold text-indigo-300 uppercase mb-2">Weekly Goal Reward</p>
              <div className="flex justify-between items-end">
                <div>
                  <p className="text-sm font-bold text-white">🍕 Milestone Prize</p>
                  <p className="text-[10px] text-slate-400">Target: Level Progress</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-slate-300">{currentLevelProgressPercent}%</p>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500" style={{ width: `${currentLevelProgressPercent}%` }}></div>
              </div>
            </div>
          </div>
        </aside>

        {/* Right side container */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          {/* Mobile Tab bar - visible only on mobile */}
          <div className="md:hidden flex overflow-x-auto pb-2 gap-1.5 p-4 border-b border-slate-800 bg-slate-900/40 scrollbar-thin">
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'dashboard' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <Home size={14} />
              <span>Dashboard</span>
            </button>
            <button 
              onClick={() => setActiveTab('quests')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'quests' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <Map size={14} />
              <span>{t.quests}</span>
            </button>
            <button 
              onClick={() => setActiveTab('market')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'market' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <ShoppingBag size={14} />
              <span>{t.market}</span>
            </button>
            <button 
              onClick={() => setActiveTab('friends')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'friends' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <Users size={14} />
              <span>{t.friendsTitle}</span>
            </button>
            <button 
              onClick={() => setActiveTab('rewards')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'rewards' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <FolderHeart size={14} />
              <span>{t.rewardSystem}</span>
            </button>
            <button 
              onClick={() => setActiveTab('reports')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${activeTab === 'reports' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
            >
              <FileText size={14} />
              <span>{t.reports}</span>
            </button>
          </div>

          {/* 4. MAIN CONTAINER FOR TABS */}
          <main className="flex-grow p-4 lg:p-6">

        {/* ==================== TAB: DASHBOARD ==================== */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* LEFT 2 COLS: STATS & PROGRESS */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* PRIMARY STAT CARD - GLASSMORPHISM */}
              <div className="glass-card rounded-2xl p-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl"></div>

                {user.selectedTitle !== 'None' && (
                  <span className="inline-block bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[10px] font-mono tracking-widest uppercase px-2.5 py-0.5 rounded-full mb-3">
                    🏆 {user.selectedTitle}
                  </span>
                )}

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-slate-400 text-xs font-mono uppercase tracking-widest">{t.level} {user.level}</h3>
                    <h1 className="text-3xl font-display font-extrabold text-white mt-1">
                      {user.xp} <span className="text-sm font-normal text-slate-400 font-sans">/ {nextLevelXpNeeded} {t.xp}</span>
                    </h1>
                  </div>

                  {/* Streak & Coins Grid */}
                  <div className="flex items-center gap-4">
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
                      <Flame size={24} className="text-amber-500 animate-pulse" />
                      <div>
                        <span className="block text-[9px] font-mono text-slate-400 uppercase tracking-widest">{t.streak}</span>
                        <span className="font-display font-bold text-white text-sm">{user.currentStreak} Kun / Days</span>
                      </div>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
                      <Coins size={24} className="text-yellow-400 animate-bounce" />
                      <div>
                        <span className="block text-[9px] font-mono text-slate-400 uppercase tracking-widest">{t.coins}</span>
                        <span className="font-display font-bold text-white text-sm">{user.coins} Coins</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Level Progress Bar */}
                <div className="mt-6">
                  <div className="flex justify-between text-xs text-slate-400 font-mono mb-1.5">
                    <span>{t.progress}</span>
                    <span>{currentLevelProgressPercent}%</span>
                  </div>
                  <div className="w-full bg-white/5 h-3 rounded-full overflow-hidden border border-white/10">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${currentLevelProgressPercent}%` }}
                      transition={{ duration: 1, ease: "easeOut" }}
                      className="bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 h-full rounded-full"
                    />
                  </div>
                </div>
              </div>

                  {/* CEFR SUB-SKILL PROGRESS BARS */}
              <div className="glass-card rounded-2xl p-6">
                <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase mb-4 flex items-center gap-2">
                  <Layers size={16} className="text-indigo-400" />
                  <span>{t.skillPower}</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Reading Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <BookOpen size={14} className="text-sky-400" />
                          {t.reading}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-sky-300 bg-sky-500/10 rounded">
                          Daraja: {user.readingDifficulty || 1} • {getCefrLevel(user.readingDifficulty || 1)}
                        </span>
                      </div>
                      <span className="text-sky-400 font-mono font-bold">{user.readingXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-sky-500 h-full rounded-full" style={{ width: `${Math.min((user.readingXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Streak: {user.readingPasses || 0}/5 perfect (100%) runs</span>
                    </div>
                  </div>

                  {/* Listening Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <Volume2 size={14} className="text-indigo-400" />
                          {t.listening}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-indigo-300 bg-indigo-500/10 rounded">
                          Daraja: {user.listeningDifficulty || 1} • {getCefrLevel(user.listeningDifficulty || 1)}
                        </span>
                      </div>
                      <span className="text-indigo-400 font-mono font-bold">{user.listeningXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${Math.min((user.listeningXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Streak: {user.listeningPasses || 0}/5 perfect (100%) runs</span>
                    </div>
                  </div>

                  {/* Writing Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <PenTool size={14} className="text-emerald-400" />
                          {t.writing}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-emerald-300 bg-emerald-500/10 rounded">
                          CEFR Evaluation Mode
                        </span>
                      </div>
                      <span className="text-emerald-400 font-mono font-bold">{user.writingXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min((user.writingXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Evaluated on real essay submissions</span>
                    </div>
                  </div>

                  {/* Speaking Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <Mic size={14} className="text-purple-400" />
                          {t.speaking}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-purple-300 bg-purple-500/10 rounded">
                          Daraja: {user.speakingDifficulty || 1} • {getCefrLevel(user.speakingDifficulty || 1)}
                        </span>
                      </div>
                      <span className="text-purple-400 font-mono font-bold">{user.speakingXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-purple-500 h-full rounded-full" style={{ width: `${Math.min((user.speakingXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Streak: {user.speakingPasses || 0}/5 perfect (100%) runs</span>
                    </div>
                  </div>

                  {/* Vocabulary Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <Sparkles size={14} className="text-amber-400" />
                          {t.vocabulary}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-amber-300 bg-amber-500/10 rounded">
                          Daraja: {user.vocabularyDifficulty || 1} • {getCefrLevel(user.vocabularyDifficulty || 1)}
                        </span>
                      </div>
                      <span className="text-amber-400 font-mono font-bold">{user.vocabularyXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full" style={{ width: `${Math.min((user.vocabularyXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Streak: {user.vocabularyPasses || 0}/5 perfect (100%) runs</span>
                    </div>
                  </div>

                  {/* Grammar Progress */}
                  <div className="bg-white/5 rounded-xl p-4 border border-white/5 flex flex-col justify-between space-y-3">
                    <div className="flex justify-between items-start text-xs font-medium">
                      <div className="space-y-1">
                        <span className="text-slate-300 font-display flex items-center gap-1">
                          <Award size={14} className="text-rose-400" />
                          {t.grammar}
                        </span>
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono text-rose-300 bg-rose-500/10 rounded">
                          Daraja: {user.grammarDifficulty || 1} • {getCefrLevel(user.grammarDifficulty || 1)}
                        </span>
                      </div>
                      <span className="text-rose-400 font-mono font-bold">{user.grammarXp} XP</span>
                    </div>
                    <div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                        <div className="bg-rose-500 h-full rounded-full" style={{ width: `${Math.min((user.grammarXp / 1000) * 100, 100)}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1.5 font-mono">Streak: {user.grammarPasses || 0}/5 perfect (100%) runs</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ACHIEVEMENTS GRID */}
              <div className="glass-card rounded-2xl p-6">
                <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase mb-4 flex items-center gap-2">
                  <Trophy size={16} className="text-amber-400 animate-pulse" />
                  <span>{t.achievements}</span>
                </h3>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {allAchievements.map((ach) => (
                    <div 
                      key={ach.id} 
                      className={`p-3 rounded-xl border flex flex-col items-center text-center space-y-1 transition-all ${
                        ach.unlocked 
                          ? 'bg-gradient-to-br from-indigo-950/40 to-slate-900 border-indigo-500/20' 
                          : 'bg-white/5 border-white/5 opacity-45'
                      }`}
                    >
                      <span className="text-2xl">{ach.unlocked ? ach.icon : "🔒"}</span>
                      <h4 className="text-xs font-bold font-display text-white">{lang === 'uz' ? ach.titleUz : ach.titleEn}</h4>
                      <p className="text-[10px] text-slate-400 leading-snug">{lang === 'uz' ? ach.descriptionUz : ach.descriptionEn}</p>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* RIGHT COLUMN: LEAGUE LEADERBOARD & TEACHER COMMENTS */}
            <div className="space-y-6">
              
              {/* LEAGUE TIER BOX */}
              <div className="bg-gradient-to-r from-indigo-900/60 to-purple-900/40 border border-indigo-500/20 rounded-2xl p-5 text-center relative overflow-hidden">
                <div className="absolute top-0 right-0 w-16 h-16 bg-white/5 rounded-full blur-xl"></div>
                <h4 className="text-slate-400 text-xs font-mono uppercase tracking-widest">{t.currentLeague}</h4>
                <h1 className="text-3xl font-display font-extrabold text-white mt-1 tracking-tight bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 bg-clip-text text-transparent">
                  {user.league}
                </h1>
                <p className="text-[11px] text-indigo-300 mt-2 font-medium">
                  {user.league === "Rookie" && "Muvaffaqiyat kaliti - davomiylik! Rivojlaning!"}
                  {user.league === "Bronze" && "Ajoyib boshlanish! Ligada yuksalishda davom eting!"}
                  {user.league === "Silver" && "Siz jiddiy o'quvchisiz! Kumush daraja tasdiqlandi!"}
                  {user.league === "Gold" && "Oltin daraja! CEFR bilimingiz juda mustahkam!"}
                  {user.league === "Champion" && "Chempion! Teacher Mode'da ham yaqqol namoyondasiz!"}
                  {user.league === "Legend" && "Afsona! Barcha yutuqlar kaliti sizning qo'lingizda!"}
                </p>
              </div>

              {/* LEADERBOARD CARD */}
              <div className="glass-card rounded-2xl p-5">
                <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase mb-3 flex items-center gap-2">
                  <Award size={16} className="text-indigo-400" />
                  <span>Leaderboard (Haqiqiy foydalanuvchilar)</span>
                </h3>
                <p className="text-[10px] text-slate-400 mb-4 leading-normal">
                  Hech qanday bot yo'q. Faqat ro'yxatdan o'tgan real foydalanuvchilar ko'rinadi.
                </p>

                <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  {leaderboard.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs font-mono">
                      Foydalanuvchilar topilmadi.
                    </div>
                  ) : (
                    leaderboard.map((entry, index) => {
                      const isSelf = entry.id === user.id;
                      return (
                        <div 
                          key={`lead_${entry.id || 'usr'}_${index}`} 
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                            isSelf 
                              ? 'bg-indigo-600/30 border-indigo-500/50 shadow-lg' 
                              : 'bg-white/5 border-white/5 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-bold text-slate-400 w-4">{index + 1}</span>
                            <div className="relative">
                              <div className={`w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-white font-bold text-[10px] border ${
                                entry.selectedFrame === 'Diamond' ? 'border-sky-400' :
                                entry.selectedFrame === 'Fire' ? 'border-amber-500' :
                                entry.selectedFrame === 'Gold' ? 'border-yellow-400' :
                                entry.selectedFrame === 'Lightning' ? 'border-indigo-400' : 'border-white/10'
                              }`}>
                                {entry.name.charAt(0).toUpperCase()}
                              </div>
                            </div>
                            <div>
                              <h4 className="font-semibold text-white truncate max-w-[100px] flex items-center gap-1">
                                {entry.name}
                                {entry.id === user.id && <span className="text-[9px] bg-indigo-500 text-white px-1 rounded font-mono font-normal">Siz</span>}
                              </h4>
                              {entry.selectedTitle !== 'None' && (
                                <span className="block text-[8px] font-mono tracking-widest text-indigo-300 leading-none">{entry.selectedTitle}</span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="block font-bold text-white leading-none">{entry.xp} XP</span>
                            <span className="text-[9px] text-slate-400 font-mono uppercase">LVL {entry.level}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* TEACHER FEEDBACK CARD */}
              <div className="glass-card rounded-2xl p-5">
                <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase mb-3 flex items-center gap-2">
                  <GraduationCap size={16} className="text-indigo-400" />
                  <span>{t.teacherComments}</span>
                </h3>

                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                  {comments.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs font-mono bg-white/5 rounded-xl border border-white/5">
                      Siz uchun hozircha o'qituvchidan izoh yo'q.
                    </div>
                  ) : (
                    comments.map((c, cIdx) => (
                      <div key={`com_${c.id || 'c'}_${cIdx}`} className="p-3 bg-indigo-950/40 border border-indigo-500/20 rounded-xl space-y-2 text-xs">
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                          <span className="font-bold text-indigo-300">👨‍🏫 Ustoz: {c.teacherName}</span>
                          <span>{c.createdAt}</span>
                        </div>
                        <p className="text-slate-200 leading-relaxed italic">"{c.comment}"</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ==================== TAB: QUESTS (Missions & CEFR Practice) ==================== */}
        {activeTab === 'quests' && (
          <div className="space-y-6">
            
            {/* If no selected quest, show category grid */}
            {!selectedQuest ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fadeIn">
                
                {/* Loop categories */}
                {Object.keys(categoryQuests).map((catKey) => {
                  const title = t[catKey] || catKey;
                  const quests = categoryQuests[catKey];
                  
                  return (
                    <div key={`cat_${catKey}`} className="glass-card rounded-2xl p-5 space-y-4">
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/5">
                        <div className="p-2 bg-indigo-600/20 rounded-xl text-indigo-400">
                          {catKey === 'reading' && <BookOpen size={20} />}
                          {catKey === 'listening' && <Volume2 size={20} />}
                          {catKey === 'writing' && <PenTool size={20} />}
                          {catKey === 'speaking' && <Mic size={20} />}
                          {catKey === 'grammar' && <Award size={20} />}
                          {catKey === 'vocabulary' && <Sparkles size={20} />}
                        </div>
                        <h3 className="text-base font-display font-bold tracking-tight text-white">{title}</h3>
                      </div>

                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 scrollbar-thin">
                        {quests.map((q, qIdx) => (
                          <div 
                            key={`q_${catKey}_${q.id}_${qIdx}`}
                            onClick={() => startQuestPractice(q, catKey)}
                            className="p-3 bg-white/5 border border-white/5 hover:border-indigo-500/30 rounded-xl flex items-center justify-between text-xs cursor-pointer hover:bg-white/10 transition-all group"
                          >
                            <div className="space-y-0.5">
                              <h4 className="font-semibold text-slate-200 group-hover:text-white transition-colors">
                                {lang === 'uz' ? q.titleUz : q.titleEn}
                              </h4>
                              <span className="block text-[10px] text-slate-400 font-mono tracking-wider uppercase">CEFR LEVEL UP</span>
                            </div>
                            <div className="flex items-center gap-1.5 font-mono text-indigo-400 font-bold bg-indigo-500/10 px-2 py-1 rounded-lg">
                              <span>+{q.xp} XP</span>
                              <ChevronRight size={12} className="text-slate-400 group-hover:translate-x-1 transition-transform" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

              </div>
            ) : (
              /* ACTIVE PRACTICE AREA */
              <div className="glass-card rounded-2xl p-6 relative max-w-3xl mx-auto space-y-6">
                
                {/* Header info */}
                <div className="flex items-center justify-between pb-4 border-b border-white/5">
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setSelectedQuest(null)}
                      className="p-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                    <div>
                      <h3 className="text-base font-display font-bold text-white">
                        {lang === 'uz' ? selectedQuest.titleUz : selectedQuest.titleEn}
                      </h3>
                      <span className="text-xs text-slate-400 font-mono uppercase tracking-widest">{selectedQuest.category} PREPARATION</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1.5 rounded-xl font-mono text-xs font-bold text-indigo-400">
                    <span>+{selectedQuest.xp} XP</span>
                    <span>/</span>
                    <span>+{selectedQuest.coins} Coins</span>
                  </div>
                </div>

                {/* Main practice screen */}
                {selectedQuest.category !== "writing" && selectedQuest.category !== "speaking" ? (
                  /* MULTIPLE CHOICE PRACTICES (Reading, Listening, Vocabulary, Grammar) */
                  activeQuizLoading ? (
                    <div className="py-12 text-center space-y-4">
                      <RefreshCw className="animate-spin text-indigo-500 mx-auto" size={32} />
                      <p className="text-sm font-mono text-slate-400">Tizim orqali dynamic CEFR testi generatsiya qilinmoqda... / Fetching custom test...</p>
                    </div>
                  ) : activeQuiz ? (
                    <div className="space-y-6">
                      
                      {/* Context Material */}
                      {activeQuiz.text && (
                        <div className="p-4 bg-slate-900 border border-white/5 rounded-xl text-sm text-slate-300 leading-relaxed max-h-[220px] overflow-y-auto">
                          <strong className="block text-xs font-mono text-indigo-400 uppercase tracking-widest mb-2">Practice Reading/Listening Transcript:</strong>
                          <p>{activeQuiz.text}</p>
                        </div>
                      )}

                      {/* Questions Loop */}
                      <div className="space-y-4">
                        {activeQuiz.questions.map((q: any, qIdx: number) => {
                          const questionText = lang === 'uz' ? q.questionUz : q.questionEn;
                          const qKey = `quiz_q_${qIdx}_${q.id || ''}`;
                          return (
                            <div key={qKey} className="p-4 bg-white/5 border border-white/5 rounded-xl space-y-3">
                              <h4 className="text-sm font-semibold text-white">
                                {qIdx + 1}. {questionText}
                              </h4>
                              
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {q.options.map((opt: string, oIdx: number) => {
                                  const isSelected = userQuizAnswers[q.id || `q_${qIdx}`] === oIdx;
                                  return (
                                    <button 
                                      key={`opt_${qKey}_${oIdx}`}
                                      onClick={() => setUserQuizAnswers(prev => ({ ...prev, [q.id || `q_${qIdx}`]: oIdx }))}
                                      className={`p-2.5 text-left text-xs rounded-lg transition-all border ${
                                        isSelected 
                                          ? 'bg-indigo-600 border-indigo-500 text-white font-medium' 
                                          : 'bg-white/5 border-white/5 text-slate-300 hover:bg-white/10'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Grade Submission */}
                      <div className="pt-4 flex justify-end">
                        <button 
                          onClick={handleQuestSubmit}
                          disabled={submissionLoading}
                          className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-medium rounded-xl transition-all shadow-lg flex items-center gap-2 text-sm disabled:opacity-50"
                        >
                          {submissionLoading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                          <span>Natijani tekshirish / Grade Exam</span>
                        </button>
                      </div>

                    </div>
                  ) : null
                ) : selectedQuest.category === "writing" ? (
                  /* WRITING ESSAY INPUTS */
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-900 border border-white/5 rounded-xl space-y-2">
                      <strong className="block text-xs font-mono text-indigo-400 uppercase tracking-widest">CEFR Writing Essay Task Prompt:</strong>
                      <p className="text-slate-300 text-sm">
                        Write an essay (minimum 120 words) describing your professional development plans. Detail why continuing education and English learning are crucial elements for success. Ensure appropriate vocabulary and academic style. No IELTS references.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-400 font-mono">
                        <span>Min: 120 words</span>
                        <span>Siznikida: <strong className={writingSubmission.trim().split(/\s+/).filter(Boolean).length >= 120 ? "text-emerald-400" : "text-amber-400"}>{writingSubmission.trim().split(/\s+/).filter(Boolean).length} so'z</strong></span>
                      </div>
                      <textarea 
                        value={writingSubmission}
                        onChange={(e) => setWritingSubmission(e.target.value)}
                        placeholder="Inshoni shu yerga yozing..."
                        rows={10}
                        className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button 
                        onClick={handleQuestSubmit}
                        disabled={submissionLoading}
                        className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-indigo-600 text-white font-medium rounded-xl transition-all shadow-lg flex items-center gap-2 text-sm disabled:opacity-50"
                      >
                        {submissionLoading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                        <span>AI Tekshiruviga yuborish / Submit Essay</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* SPEAKING AUDIO INPUTS */
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-900 border border-white/5 rounded-xl space-y-2">
                      <strong className="block text-xs font-mono text-indigo-400 uppercase tracking-widest">CEFR Speaking Cue Card Prompts:</strong>
                      <p className="text-slate-300 text-sm">
                        Please talk about a trip you recently took that had a memorable impact on you. Mention where you went, whom you went with, and explain why it remains special to you. Speak for at least 15 seconds.
                      </p>
                    </div>

                    <div className="p-6 bg-white/5 border border-white/5 rounded-2xl flex flex-col items-center justify-center space-y-4">
                      <button 
                        onClick={toggleSpeakingRecording}
                        className={`w-16 h-16 rounded-full flex items-center justify-center text-white transition-all shadow-xl ${
                          speakingRecording 
                            ? 'bg-rose-600 animate-pulse border-2 border-rose-300' 
                            : 'bg-indigo-600 hover:bg-indigo-500'
                        }`}
                      >
                        <Mic size={28} />
                      </button>
                      <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
                        {speakingRecording ? "Mikrofon yozmoqda (Eshityapman)... Click to stop" : "Suhbatni boshlash uchun mikrofonga bosing"}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-widest">{lang === 'uz' ? "Nutq transkripti" : "Speech Transcript"}</label>
                      <textarea 
                        value={speakingTextTranscript}
                        onChange={(e) => setSpeakingTextTranscript(e.target.value)}
                        placeholder="Nutqingiz matni bu yerda ko'rinadi yoki o'zingiz kiritishingiz mumkin..."
                        rows={4}
                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button 
                        onClick={handleQuestSubmit}
                        disabled={submissionLoading}
                        className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-indigo-600 text-white font-medium rounded-xl transition-all shadow-lg flex items-center gap-2 text-sm disabled:opacity-50"
                      >
                        {submissionLoading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                        <span>Nutqni baholatish / Submit Speaking</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Submission Feedback Overlay Modal */}
                {submissionFeedback && (
                  <div className="p-5 bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 rounded-2xl space-y-4">
                    <div className="flex items-center gap-2.5 text-emerald-400">
                      <CheckCircle size={24} />
                      <h4 className="text-base font-display font-bold">Tekshiruv Natijasi / Evaluation Completed</h4>
                    </div>

                    <div className="text-sm text-slate-200 leading-relaxed prose prose-invert">
                      <p>{submissionFeedback}</p>
                    </div>

                    <button 
                      onClick={() => { setSelectedQuest(null); setSubmissionFeedback(null); }}
                      className="w-full py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-indigo-500/30 text-white font-medium text-xs rounded-xl tracking-wider uppercase transition-all"
                    >
                      {t.backToDashboard}
                    </button>
                  </div>
                )}

              </div>
            )}

          </div>
        )}

        {/* ==================== TAB: MARKET (Shop) ==================== */}
        {activeTab === 'market' && (
          <div className="space-y-8">
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-indigo-900/40 to-slate-900 border border-white/5 p-6 rounded-2xl">
              <div>
                <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                  <ShoppingBag className="text-indigo-400" />
                  <span>{t.market}</span>
                </h2>
                <p className="text-slate-400 text-xs mt-1">
                  Xaqiqiy bilim orqali olingan tangalarni (Coins) profil jilosi va maxsus busterlar sotib olishga sarflang!
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 px-4 py-2 rounded-xl flex items-center gap-2">
                <Coins size={20} className="text-yellow-400 animate-bounce" />
                <span className="font-display font-bold text-white">{user.coins} Coins</span>
              </div>
            </div>

            {/* Shop Categories */}
            {['Themes', 'Frames', 'Avatar Effects', 'Profile Titles', 'Boosters'].map((category, catIdx) => {
              const categoryItems = marketItems.filter(i => i.category === category);
              if (categoryItems.length === 0) return null;

              return (
                <div key={`market_cat_${category}_${catIdx}`} className="space-y-4">
                  <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase pb-2 border-b border-white/5">
                    {category === 'Themes' && t.themes}
                    {category === 'Frames' && t.frames}
                    {category === 'Avatar Effects' && t.effects}
                    {category === 'Profile Titles' && t.titles}
                    {category === 'Boosters' && t.boosters}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {categoryItems.map((item, itemIdx) => {
                      const isOwned = user.inventory.includes(item.id);
                      
                      let isEquipped = false;
                      if (category === 'Themes') isEquipped = user.selectedTheme === item.value;
                      if (category === 'Frames') isEquipped = user.selectedFrame === item.value;
                      if (category === 'Avatar Effects') isEquipped = user.selectedEffect === item.value;
                      if (category === 'Profile Titles') isEquipped = user.selectedTitle === item.value;

                      return (
                        <div 
                          key={`item_${item.id}_${itemIdx}`} 
                          className="bg-white/5 border border-white/5 hover:border-indigo-500/20 rounded-2xl p-4 flex flex-col justify-between space-y-4 transition-all"
                        >
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-start">
                              <span className="text-2xl">
                                {category === 'Themes' && "🎨"}
                                {category === 'Frames' && "🖼️"}
                                {category === 'Avatar Effects' && "✨"}
                                {category === 'Profile Titles' && "👑"}
                                {category === 'Boosters' && "🚀"}
                              </span>
                              <div className="flex items-center gap-1 text-xs font-mono font-bold text-yellow-400">
                                <span>{item.cost}</span>
                                <Coins size={12} />
                              </div>
                            </div>
                            
                            <h4 className="text-xs font-bold text-white font-display">{lang === 'uz' ? item.nameUz : item.nameEn}</h4>
                            <p className="text-[10px] text-slate-400 leading-normal">{lang === 'uz' ? item.descriptionUz : item.descriptionEn}</p>
                          </div>

                          <div className="pt-2">
                            {isOwned ? (
                              <button 
                                onClick={() => equipCosmetic(
                                  category === 'Themes' ? 'theme' : 
                                  category === 'Frames' ? 'frame' : 
                                  category === 'Avatar Effects' ? 'effect' : 'title', 
                                  item.value
                                )}
                                className={`w-full py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                                  isEquipped 
                                    ? 'bg-emerald-600 text-white border border-emerald-500' 
                                    : 'border border-white/15 hover:bg-white/5 text-slate-300'
                                }`}
                              >
                                {isEquipped ? t.equipped : "O'rnatish (Equip)"}
                              </button>
                            ) : (
                              <button 
                                onClick={() => buyShopItem(item.id)}
                                className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-xl transition-all cursor-pointer"
                              >
                                {t.buy}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

          </div>
        )}

        {/* ==================== TAB: FRIENDS ==================== */}
        {activeTab === 'friends' && (
          <div className="max-w-2xl mx-auto space-y-6">
            
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <Users className="text-indigo-400" />
                <span>{t.friendsTitle}</span>
              </h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                {t.friendsDesc}
              </p>

              {/* Coming Soon Placeholder instead of Referral Link */}
              <div className="p-6 bg-slate-900/50 border border-dashed border-indigo-500/30 rounded-xl space-y-3 text-center">
                <div className="mx-auto w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center border border-indigo-500/20 text-indigo-400">
                  <Share2 size={20} className="animate-pulse" />
                </div>
                <div className="space-y-1">
                  <span className="inline-block bg-indigo-500/10 text-indigo-400 text-[10px] font-mono tracking-widest uppercase px-2 py-0.5 rounded-full border border-indigo-500/20 font-bold">
                    {lang === 'uz' ? "Tez Kunda" : "Coming Soon"}
                  </span>
                  <h4 className="text-sm font-bold text-white font-display">
                    {lang === 'uz' ? "Do'stlar va Takliflar Tizimi" : "Referral & Friends System"}
                  </h4>
                  <p className="text-slate-400 text-[11px] leading-relaxed max-w-md mx-auto">
                    {lang === 'uz' 
                      ? "Do'stlar va Takliflar Tizimi yaqin kunlarda ishga tushiriladi! Ushbu bo'lim orqali do'stlaringizni taklif qilib, birgalikda tayyorlanishingiz, qo'shimcha mukofotlar va unvonlar yutib olishingiz mumkin bo'ladi."
                      : "Friends & Referral system is coming soon! You will be able to invite your friends to study together, track their progress, and earn bonus coins, unique items, and prestiges soon."}
                  </p>
                </div>
              </div>
            </div>

            {/* Real Friends list panel */}
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-display font-bold tracking-wider text-slate-300 uppercase">
                {t.totalFriends}: {friendsList.length}
              </h3>

              <div className="space-y-3">
                {friendsList.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs font-mono bg-white/5 border border-white/5 rounded-2xl">
                    {t.noFriends}
                  </div>
                ) : (
                  friendsList.map((friend, fIdx) => (
                    <div key={`friend_${friend.id || 'id'}_${fIdx}`} className="p-3.5 bg-white/5 border border-white/5 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center font-bold text-white">
                          {friend.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 className="font-semibold text-white text-sm">{friend.name}</h4>
                          <span className="block text-[10px] text-slate-400 font-mono uppercase tracking-widest">LVL {friend.level}</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="block font-bold font-display text-indigo-400">{friend.xp} XP</span>
                        <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full uppercase leading-none">{friend.league}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}

        {/* ==================== TAB: CUSTOM REAL REWARDS ==================== */}
        {activeTab === 'rewards' && (
          <div className="max-w-2xl mx-auto space-y-6">
            
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <FolderHeart className="text-indigo-400 animate-pulse" />
                <span>{t.rewardSystem}</span>
              </h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                {t.rewardDesc}
              </p>
            </div>

            {/* Add Custom Reward Form */}
            <form onSubmit={handleAddReward} className="glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-display font-bold text-white uppercase">{t.addReward}</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 font-medium mb-1">{t.rewardName}</label>
                  <input 
                    type="text" 
                    value={newRewardName}
                    onChange={(e) => setNewRewardName(e.target.value)}
                    placeholder="Pizza, Kino, mechanical keyboard"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-medium mb-1">{t.xpNeeded}</label>
                  <input 
                    type="number" 
                    value={newRewardXp}
                    onChange={(e) => setNewRewardXp(e.target.value)}
                    placeholder="1000, 3000, 15000"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 font-medium mb-1">{t.imageUrl}</label>
                <input 
                  type="text" 
                  value={newRewardImg}
                  onChange={(e) => setNewRewardImg(e.target.value)}
                  placeholder="https://images.unsplash.com/photo-..."
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button 
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>{t.addBtn}</span>
                </button>
              </div>
            </form>

            {/* Rewards list progress */}
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-display font-bold text-white uppercase">Sizning Maqsadlaringiz / Milestones</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rewards.length === 0 ? (
                  <div className="col-span-full text-center py-12 text-slate-400 text-xs font-mono bg-white/5 border border-white/5 rounded-2xl">
                    Hozircha maqsadlar kiritilmagan.
                  </div>
                ) : (
                  rewards.map((rew, rIdx) => {
                    const progressPercent = Math.min(Math.round((user.xp / rew.xpRequired) * 100), 100);
                    const canClaim = user.xp >= rew.xpRequired && !rew.claimed;

                    return (
                      <div key={`rew_${rew.id || 'id'}_${rIdx}`} className="p-4 bg-white/5 border border-white/5 rounded-2xl flex flex-col justify-between space-y-4">
                        <div className="flex items-start gap-3">
                          <img 
                            src={rew.imageUrl} 
                            alt={rew.name} 
                            className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-slate-800"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-1">
                            <h4 className="text-xs font-bold text-white font-display">{rew.name}</h4>
                            <span className="block text-[10px] text-indigo-400 font-mono font-bold">{rew.xpRequired} XP Required</span>
                          </div>
                        </div>

                        {/* Claim Progress */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                            <span>Rivojlanish</span>
                            <span>{progressPercent}%</span>
                          </div>
                          <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                            <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${progressPercent}%` }}></div>
                          </div>
                        </div>

                        <div className="pt-2">
                          {rew.claimed ? (
                            <span className="block w-full py-1.5 bg-emerald-600/30 text-emerald-400 text-center text-[10px] font-bold uppercase rounded-xl tracking-wider">
                              {t.claimed} ✅
                            </span>
                          ) : (
                            <button 
                              onClick={() => handleClaimReward(rew.id)}
                              disabled={!canClaim}
                              className={`w-full py-1.5 text-center text-xs font-semibold rounded-xl tracking-wider uppercase transition-all ${
                                canClaim 
                                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-bold hover:shadow-lg hover:brightness-105 cursor-pointer' 
                                  : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
                              }`}
                            >
                              {t.claim}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}

        {/* ==================== TAB: PERFORMANCE REPORTS ==================== */}
        {activeTab === 'reports' && (
          <div className="max-w-2xl mx-auto space-y-6">
            
            <div className="flex justify-between items-center bg-white/5 border border-white/5 p-4 rounded-xl">
              <span className="text-slate-300 text-xs">O'quv ko'rsatkichlari bo'yicha tahliliy hisobot.</span>
              <button 
                onClick={handlePrintReport}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg shadow-lg flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Printer size={14} />
                <span>{t.downloadPdf}</span>
              </button>
            </div>

            {/* PRINT READY AREA */}
            <div id="printArea" className="bg-white text-slate-900 rounded-3xl p-8 space-y-8 shadow-2xl border border-slate-200">
              
              {/* Report Header */}
              <div className="flex justify-between items-start border-b-2 border-indigo-100 pb-6">
                <div>
                  <h1 className="text-3xl font-display font-black text-indigo-900 tracking-tight">{t.appTitle}</h1>
                  <span className="text-xs uppercase tracking-widest font-mono text-indigo-500">{t.appSubtitle}</span>
                </div>
                <div className="text-right">
                  <h3 className="text-base font-bold text-slate-800">{user.name}</h3>
                  <span className="text-xs text-slate-500 font-mono">Date: {new Date().toLocaleDateString()}</span>
                </div>
              </div>

              {/* CEFR Level Overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 text-center">
                  <span className="block text-[10px] font-mono text-indigo-600 uppercase tracking-widest">ACTIVE LEVEL</span>
                  <strong className="text-3xl font-display font-extrabold text-indigo-950">Level {user.level}</strong>
                </div>

                <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 text-center">
                  <span className="block text-[10px] font-mono text-indigo-600 uppercase tracking-widest">TOTAL ACQUIRED XP</span>
                  <strong className="text-3xl font-display font-extrabold text-indigo-950">{user.xp} XP</strong>
                </div>

                <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100 text-center">
                  <span className="block text-[10px] font-mono text-indigo-600 uppercase tracking-widest">ACTIVE STREAK</span>
                  <strong className="text-3xl font-display font-extrabold text-indigo-950">{user.currentStreak} Days</strong>
                </div>
              </div>

              {/* CEFR SUB-SKILL SCORE BREAKDOWN */}
              <div className="space-y-4">
                <h3 className="text-sm font-display font-bold text-slate-800 uppercase tracking-wider pb-1.5 border-b border-slate-200">
                  {t.skillPower} Breakdown
                </h3>

                <div className="space-y-3.5">
                  {[
                    { label: t.reading, val: user.readingXp, col: "bg-sky-500" },
                    { label: t.listening, val: user.listeningXp, col: "bg-indigo-500" },
                    { label: t.writing, val: user.writingXp, col: "bg-emerald-500" },
                    { label: t.speaking, val: user.speakingXp, col: "bg-purple-500" },
                    { label: t.vocabulary, val: user.vocabularyXp, col: "bg-amber-500" },
                    { label: t.grammar, val: user.grammarXp, col: "bg-rose-500" },
                  ].map((skill, index) => {
                    const skillPercentage = Math.min(Math.round((skill.val / 1000) * 100), 100);
                    return (
                      <div key={`skill_${index}`} className="space-y-1 text-xs">
                        <div className="flex justify-between font-semibold text-slate-700">
                          <span>{skill.label}</span>
                          <span>{skill.val} / 1,000 XP ({skillPercentage}%)</span>
                        </div>
                        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                          <div className={`${skill.col} h-full rounded-full`} style={{ width: `${skillPercentage}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Achievements listing */}
              <div className="space-y-3">
                <h3 className="text-sm font-display font-bold text-slate-800 uppercase tracking-wider pb-1.5 border-b border-slate-200">
                  Unlocked Achievements & Badges
                </h3>
                <div className="flex flex-wrap gap-2">
                  {allAchievements.filter(a => a.unlocked).map((a, aIdx) => (
                    <span key={`rep_ach_${a.id}_${aIdx}`} className="bg-slate-100 border border-slate-200 text-slate-700 font-medium px-2.5 py-1 rounded-xl text-xs">
                      {a.icon} {lang === 'uz' ? a.titleUz : a.titleEn}
                    </span>
                  ))}
                  {allAchievements.filter(a => a.unlocked).length === 0 && (
                    <span className="text-xs italic text-slate-500 font-mono">Hech qanday yutuq hali ochilmagan.</span>
                  )}
                </div>
              </div>

              {/* Teacher Notes Print */}
              <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3">
                <h4 className="text-xs font-display font-bold text-indigo-900 uppercase tracking-wider">Teacher's Recommendations / Ustoz tavsiyalari</h4>
                
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No recommendations recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {comments.map((c, i) => (
                      <p key={`rep_com_${c.id || i}_${i}`} className="text-xs text-slate-700 leading-relaxed italic border-l-2 border-indigo-300 pl-2">
                        "{c.comment}" — <strong>Ustoz {c.teacherName}</strong>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Security certification stamp */}
              <div className="text-center pt-4 border-t border-slate-100 text-[10px] text-slate-400 font-mono">
                LevelUp English Official CEFR Performance Summary. Server-authenticated record ID: {user.id}
              </div>

            </div>

          </div>
        )}



      </main>

      {/* Footer Status Bar */}
      <footer className="h-10 bg-slate-900 border-t border-slate-800/80 px-6 flex items-center justify-between z-20 flex-shrink-0">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"></div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Server: Online</span>
          </div>
          <span className="text-slate-700">|</span>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Real-time Verification Active</span>
        </div>
        <div className="text-[10px] font-medium text-slate-600">
          &copy; 2026 LEVELUP ACADEMY &bull; DESIGNED FOR CEFR EXCELLENCE
        </div>
      </footer>

    </div>
  </div>

</div>
  );
}
