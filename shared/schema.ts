import { sql } from "drizzle-orm";
import { pgTable, text, varchar, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const compositions = pgTable("compositions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ytAssetId: text("yt_asset_id").notNull().unique(),
  title: text("title").notNull(),
  iswc: text("iswc"),
  hfaCode: text("hfa_code"),
  writers: text("writers").array(),
  mechanicalRights: real("mechanical_rights").notNull(),
  performanceRights: real("performance_rights").notNull(),
  synchronizationRights: real("synchronization_rights").notNull(),
  ownershipStatus: text("ownership_status").notNull(),
  bmiStatus: text("bmi_status"),
  bmiVerifiedAt: timestamp("bmi_verified_at"),
  bmiNotes: text("bmi_notes"),
  ascapStatus: text("ascap_status"),
  ascapVerifiedAt: timestamp("ascap_verified_at"),
  ascapNotes: text("ascap_notes"),
  songviewStatus: text("songview_status"),
  songviewVerifiedAt: timestamp("songview_verified_at"),
  songviewNotes: text("songview_notes"),
  mlcStatus: text("mlc_status"),
  mlcVerifiedAt: timestamp("mlc_verified_at"),
  mlcNotes: text("mlc_notes"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const claimers = pgTable("claimers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").notNull().references(() => compositions.id),
  name: text("name").notNull(),
  mechanicalRights: real("mechanical_rights"),
  performanceRights: real("performance_rights"),
  synchronizationRights: real("synchronization_rights"),
  walletAddress: text("wallet_address"),
  walletId: text("wallet_id"),
});

export const territories = pgTable("territories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").notNull().references(() => compositions.id),
  countryCode: text("country_code").notNull(),
  countryName: text("country_name").notNull(),
  mechanicalRights: real("mechanical_rights").default(0),
  performanceRights: real("performance_rights").default(0),
  synchronizationRights: real("synchronization_rights").default(0),
  status: text("status").default("active"),
});

export const contracts = pgTable("contracts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").references(() => compositions.id),
  fileName: text("file_name").notNull(),
  fileUrl: text("file_url").notNull(),
  fileType: text("file_type"),
  uploadedAt: timestamp("uploaded_at").notNull().default(sql`now()`),
  notes: text("notes"),
});

export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").references(() => compositions.id),
  type: text("type").notNull(),
  message: text("message").notNull(),
  isRead: text("is_read").default("false"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertCompositionSchema = createInsertSchema(compositions).omit({
  id: true,
  createdAt: true,
});

export const insertClaimerSchema = createInsertSchema(claimers).omit({
  id: true,
});

export const insertTerritorySchema = createInsertSchema(territories).omit({
  id: true,
});

export const insertContractSchema = createInsertSchema(contracts).omit({
  id: true,
  uploadedAt: true,
});

export const insertAlertSchema = createInsertSchema(alerts).omit({
  id: true,
  createdAt: true,
});

export const auditResults = pgTable("audit_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  iswc: text("iswc"),
  writers: text("writers").array(),
  hfaCode: text("hfa_code"),
  youtubeFound: text("youtube_found").default("false"),
  youtubeAssetId: text("youtube_asset_id"),
  youtubeOwnership: real("youtube_ownership"),
  youtubeInCatalog: text("youtube_in_catalog").default("false"),
  bmiFound: text("bmi_found").default("false"),
  bmiWorkId: text("bmi_work_id"),
  bmiStatus: text("bmi_status"),
  ascapFound: text("ascap_found").default("false"),
  ascapWorkId: text("ascap_work_id"),
  ascapStatus: text("ascap_status"),
  songviewFound: text("songview_found").default("false"),
  songviewWorkId: text("songview_work_id"),
  songviewStatus: text("songview_status"),
  mlcFound: text("mlc_found").default("false"),
  mlcWorkId: text("mlc_work_id"),
  mlcStatus: text("mlc_status"),
  missingPlatforms: text("missing_platforms").array(),
  collectionGaps: text("collection_gaps").array(),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const insertAuditResultSchema = createInsertSchema(auditResults).omit({
  id: true,
  createdAt: true,
});

export const settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  value: text("value"),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
});

export const insertSettingSchema = createInsertSchema(settings).omit({
  id: true,
  updatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Composition = typeof compositions.$inferSelect;
export type InsertComposition = z.infer<typeof insertCompositionSchema>;
export type Claimer = typeof claimers.$inferSelect;
export type InsertClaimer = z.infer<typeof insertClaimerSchema>;
export type Territory = typeof territories.$inferSelect;
export type InsertTerritory = z.infer<typeof insertTerritorySchema>;
export type Contract = typeof contracts.$inferSelect;
export type InsertContract = z.infer<typeof insertContractSchema>;
export type Alert = typeof alerts.$inferSelect;
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Setting = typeof settings.$inferSelect;
export type InsertSetting = z.infer<typeof insertSettingSchema>;
export type AuditResult = typeof auditResults.$inferSelect;
export type InsertAuditResult = z.infer<typeof insertAuditResultSchema>;
