import { pgTable, text, integer, jsonb, timestamp, primaryKey, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod/v4";
import { usersTable } from "./users";

// Only text snapshots and coaching results: never audio, video or credentials.
export const interviewsTable = pgTable("vilma_interviews", {
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  id: text("id").notNull(),
  version: integer("version").notNull().default(1),
  status: text("status", { enum: ["active", "completed", "deleted"] }).notNull(),
  role: text("role").notNull().default(""),
  session: jsonb("session"),
  report: jsonb("report"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("vilma_interviews_owner_updated_idx").on(table.userId, table.updatedAt),
]);
export const insertInterviewSchema = createInsertSchema(interviewsTable).omit({ createdAt: true, updatedAt: true });
export type InsertInterview = z.infer<typeof insertInterviewSchema>;
export type Interview = typeof interviewsTable.$inferSelect;
