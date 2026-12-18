import { relations } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const scholarNotes = pgTable('scholar_notes', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  topic: text('topic').notNull(),
  content: text('content').notNull(),
  summary: text('summary'),
  isCheatSheet: boolean('is_cheat_sheet').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const flashcards = pgTable('flashcards', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  subject: text('subject').notNull(),
  topic: text('topic').notNull(),
  front: text('front').notNull(),
  back: text('back').notNull(),
  intervalDays: integer('interval_days').default(1).notNull(),
  easeFactor: integer('ease_factor').default(250).notNull(),
  reps: integer('reps').default(0).notNull(),
  dueAt: text('due_at').notNull(),
});

export const mistakes = pgTable('mistakes', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  subject: text('subject').notNull(),
  topic: text('topic').notNull(),
  question: text('question').notNull(),
  reason: text('reason').notNull(),
  fixRule: text('fix_rule').notNull(),
  marksLost: integer('marks_lost').default(1).notNull(),
  resolved: boolean('resolved').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const testScores = pgTable('test_scores', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  subject: text('subject').notNull(),
  paper: text('paper').notNull(),
  topic: text('topic').notNull(),
  score: integer('score').notNull(),
  maxScore: integer('max_score').notNull(),
  targetGrade: text('target_grade').notNull(),
  takenOn: text('taken_on').notNull(),
});

export const studyTasks = pgTable('study_tasks', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  dueDate: text('due_date').notNull(),
  priority: text('priority').notNull(),
  completed: boolean('completed').default(false).notNull(),
});

export const scholarStateSnapshots = pgTable('scholar_state_snapshots', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull().unique(),
  payload: jsonb('payload').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  notes: many(scholarNotes),
  flashcards: many(flashcards),
  mistakes: many(mistakes),
  testScores: many(testScores),
  tasks: many(studyTasks),
  snapshot: one(scholarStateSnapshots, {
    fields: [users.id],
    references: [scholarStateSnapshots.userId],
  }),
}));

export const licenseKeys = pgTable('license_keys', {
  keyHash: text('key_hash').primaryKey(),
  keyHint: text('key_hint').notNull(),
  channel: text('channel').default('direct').notNull(),
  label: text('label').default('').notNull(),
  revoked: boolean('revoked').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const licenseBindings = pgTable('license_bindings', {
  bindingKey: text('binding_key').primaryKey(),
  deviceId: text('device_id').notNull(),
  method: text('method').notNull(),
  keyHint: text('key_hint').default('').notNull(),
  boundAt: timestamp('bound_at').defaultNow().notNull(),
});
