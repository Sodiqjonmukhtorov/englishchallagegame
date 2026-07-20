import { relations } from 'drizzle-orm';
import { integer, pgTable, text, timestamp, boolean, serial } from 'drizzle-orm/pg-core';

// Define the 'users' table.
export const users = pgTable('users', {
  id: text('id').primaryKey(), // Firebase Auth UID / Custom local UID
  email: text('email').notNull().unique(),
  username: text('username').notNull().unique(),
  name: text('name').notNull(),
  photoUrl: text('photo_url'),
  googleId: text('google_id'),
  isVerified: boolean('is_verified').notNull().default(false),
  level: integer('level').notNull().default(0),
  xp: integer('xp').notNull().default(0),
  coins: integer('coins').notNull().default(0),
  league: text('league').notNull().default('Rookie'),
  readingXp: integer('reading_xp').notNull().default(0),
  listeningXp: integer('listening_xp').notNull().default(0),
  writingXp: integer('writing_xp').notNull().default(0),
  speakingXp: integer('speaking_xp').notNull().default(0),
  vocabularyXp: integer('vocabulary_xp').notNull().default(0),
  grammarXp: integer('grammar_xp').notNull().default(0),
  currentStreak: integer('current_streak').notNull().default(0),
  freezeShields: integer('freeze_shields').notNull().default(0),
  lastActiveDate: text('last_active_date'),
  inviteCode: text('invite_code').notNull().unique(),
  referredBy: text('referred_by'),
  isTeacher: boolean('is_teacher').notNull().default(false),
  selectedTheme: text('selected_theme').notNull().default('Default'),
  selectedFrame: text('selected_frame').notNull().default('None'),
  selectedEffect: text('selected_effect').notNull().default('None'),
  selectedTitle: text('selected_title').notNull().default('None'),
  inventory: text('inventory').notNull().default('[]'), // Stored as serialized JSON string
  
  // Adaptive Learning System (V3.3 CEFR)
  readingDifficulty: integer('reading_difficulty').notNull().default(1),
  readingPasses: integer('reading_passes').notNull().default(0),
  readingFails: integer('reading_fails').notNull().default(0),

  listeningDifficulty: integer('listening_difficulty').notNull().default(1),
  listeningPasses: integer('listening_passes').notNull().default(0),
  listeningFails: integer('listening_fails').notNull().default(0),

  grammarDifficulty: integer('grammar_difficulty').notNull().default(1),
  grammarPasses: integer('grammar_passes').notNull().default(0),
  grammarFails: integer('grammar_fails').notNull().default(0),

  vocabularyDifficulty: integer('vocabulary_difficulty').notNull().default(1),
  vocabularyPasses: integer('vocabulary_passes').notNull().default(0),
  vocabularyFails: integer('vocabulary_fails').notNull().default(0),

  speakingDifficulty: integer('speaking_difficulty').notNull().default(1),
  speakingPasses: integer('speaking_passes').notNull().default(0),
  speakingFails: integer('speaking_fails').notNull().default(0),

  passwordHash: text('password_hash'),
  verificationCode: text('verification_code'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Define the 'rewards' table
export const rewards = pgTable('rewards', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  name: text('name').notNull(),
  imageUrl: text('image_url').notNull(),
  xpRequired: integer('xp_required').notNull(),
  claimed: boolean('claimed').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Define the 'comments' table
export const comments = pgTable('comments', {
  id: text('id').primaryKey(),
  teacherName: text('teacher_name').notNull(),
  studentId: text('student_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  comment: text('comment').notNull(),
  createdAt: text('created_at').notNull(),
});

// Define the 'history' table
export const history = pgTable('history', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  questId: text('quest_id').notNull(),
  timestamp: text('timestamp').notNull(),
  xpGained: integer('xp_gained').notNull(),
});

// Define relations
export const usersRelations = relations(users, ({ many }) => ({
  rewards: many(rewards),
  comments: many(comments),
  history: many(history),
}));

export const rewardsRelations = relations(rewards, ({ one }) => ({
  user: one(users, {
    fields: [rewards.userId],
    references: [users.id],
  }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  student: one(users, {
    fields: [comments.studentId],
    references: [users.id],
  }),
}));

export const historyRelations = relations(history, ({ one }) => ({
  user: one(users, {
    fields: [history.userId],
    references: [users.id],
  }),
}));
