import { pgTable, text, integer, timestamp, uuid, jsonb } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleId: text('google_id').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  plan: text('plan').notNull().default('free'), // free, pro
  tailorsUsedThisMonth: integer('tailors_used_this_month').notNull().default(0),
  tailorResetDate: timestamp('tailor_reset_date'),
  lemonSqueezyCustomerId: text('lemonsqueezy_customer_id'),
  lemonSqueezySubscriptionId: text('lemonsqueezy_subscription_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  lemonSqueezySubscriptionId: text('lemonsqueezy_subscription_id').notNull(),
  status: text('status').notNull(), // active, cancelled, past_due, paused
  plan: text('plan').notNull(), // pro
  currentPeriodEnd: timestamp('current_period_end'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const tailoredResumes = pgTable('tailored_resumes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  originalFilename: text('original_filename'),
  jobDescription: text('job_description').notNull(),
  scoreBefore: integer('score_before'),
  scoreAfter: integer('score_after'),
  resultMarkdown: text('result_markdown'),
  sourceLatex: text('source_latex'),
  tailoredLatex: text('tailored_latex'),
  suggestions: jsonb('suggestions').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Subscription = typeof subscriptions.$inferSelect;
export type TailoredResume = typeof tailoredResumes.$inferSelect;
