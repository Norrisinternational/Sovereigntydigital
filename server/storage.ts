import { type User, type InsertUser, type Composition, type InsertComposition, type Claimer, type InsertClaimer, type Alert, type InsertAlert, type Contract, type InsertContract, type Setting, type AuditResult, type InsertAuditResult, users, compositions, claimers, alerts, contracts, settings, auditResults } from "@shared/schema";
import { randomUUID } from "crypto";
import { db } from "./db";
import { eq, or, ilike, and, desc } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getCompositions(): Promise<Composition[]>;
  getComposition(id: string): Promise<Composition | undefined>;
  getCompositionByYtAssetId(ytAssetId: string): Promise<Composition | undefined>;
  createComposition(composition: InsertComposition): Promise<Composition>;
  updateComposition(id: string, composition: Partial<InsertComposition>): Promise<Composition | undefined>;
  updateBMIVerification(id: string, status: string, notes?: string): Promise<Composition | undefined>;
  updateMLCVerification(id: string, status: string, notes?: string): Promise<Composition | undefined>;
  updateASCAPVerification(id: string, status: string, notes?: string): Promise<Composition | undefined>;
  updateSongviewVerification(id: string, status: string, notes?: string): Promise<Composition | undefined>;
  deleteComposition(id: string): Promise<boolean>;
  searchCompositions(query: string): Promise<Composition[]>;
  filterCompositionsByStatus(status: string): Promise<Composition[]>;
  searchAndFilterCompositions(query: string | null, status: string | null): Promise<Composition[]>;
  
  getClaimersForComposition(compositionId: string): Promise<Claimer[]>;
  getAllClaimers(): Promise<Claimer[]>;
  createClaimer(claimer: InsertClaimer): Promise<Claimer>;
  updateClaimer(id: string, updates: Partial<InsertClaimer>): Promise<Claimer | undefined>;
  updateClaimerWallet(id: string, walletAddress?: string, walletId?: string): Promise<Claimer | undefined>;
  deleteClaimersForComposition(compositionId: string): Promise<void>;
  
  getAlerts(): Promise<Alert[]>;
  getUnreadAlerts(): Promise<Alert[]>;
  createAlert(alert: InsertAlert): Promise<Alert>;
  markAlertAsRead(id: string): Promise<Alert | undefined>;
  markAllAlertsAsRead(): Promise<void>;
  
  getContractsForComposition(compositionId: string): Promise<Contract[]>;
  getAllContracts(): Promise<Contract[]>;
  createContract(contract: InsertContract): Promise<Contract>;
  deleteContract(id: string): Promise<boolean>;
  
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<Setting>;
  getWebhookUrl(): Promise<string | null>;
  setWebhookUrl(url: string): Promise<Setting>;
  
  getAuditResults(): Promise<AuditResult[]>;
  createAuditResult(auditResult: InsertAuditResult): Promise<AuditResult>;
  clearAuditResults(): Promise<void>;
}

export class PostgresStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0];
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.username, username));
    return result[0];
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const result = await db.insert(users).values(insertUser).returning();
    return result[0];
  }

  async getCompositions(): Promise<Composition[]> {
    return await db.select().from(compositions);
  }

  async getComposition(id: string): Promise<Composition | undefined> {
    const result = await db.select().from(compositions).where(eq(compositions.id, id));
    return result[0];
  }

  async getCompositionByYtAssetId(ytAssetId: string): Promise<Composition | undefined> {
    const result = await db.select().from(compositions).where(eq(compositions.ytAssetId, ytAssetId));
    return result[0];
  }

  async createComposition(insertComposition: InsertComposition): Promise<Composition> {
    const result = await db.insert(compositions).values(insertComposition).returning();
    return result[0];
  }

  async updateComposition(id: string, updates: Partial<InsertComposition>): Promise<Composition | undefined> {
    const result = await db.update(compositions)
      .set(updates)
      .where(eq(compositions.id, id))
      .returning();
    return result[0];
  }

  async updateBMIVerification(id: string, status: string, notes?: string): Promise<Composition | undefined> {
    const result = await db.update(compositions)
      .set({
        bmiStatus: status,
        bmiVerifiedAt: new Date(),
        bmiNotes: notes || null,
      })
      .where(eq(compositions.id, id))
      .returning();
    return result[0];
  }

  async updateMLCVerification(id: string, status: string, notes?: string): Promise<Composition | undefined> {
    const result = await db.update(compositions)
      .set({
        mlcStatus: status,
        mlcVerifiedAt: new Date(),
        mlcNotes: notes || null,
      })
      .where(eq(compositions.id, id))
      .returning();
    return result[0];
  }

  async updateASCAPVerification(id: string, status: string, notes?: string): Promise<Composition | undefined> {
    const result = await db.update(compositions)
      .set({
        ascapStatus: status,
        ascapVerifiedAt: new Date(),
        ascapNotes: notes || null,
      })
      .where(eq(compositions.id, id))
      .returning();
    return result[0];
  }

  async updateSongviewVerification(id: string, status: string, notes?: string): Promise<Composition | undefined> {
    const result = await db.update(compositions)
      .set({
        songviewStatus: status,
        songviewVerifiedAt: new Date(),
        songviewNotes: notes || null,
      })
      .where(eq(compositions.id, id))
      .returning();
    return result[0];
  }

  async deleteComposition(id: string): Promise<boolean> {
    const result = await db.delete(compositions).where(eq(compositions.id, id)).returning();
    return result.length > 0;
  }

  async searchCompositions(query: string): Promise<Composition[]> {
    const lowerQuery = `%${query.toLowerCase()}%`;
    return await db.select().from(compositions).where(
      or(
        ilike(compositions.title, lowerQuery),
        ilike(compositions.ytAssetId, lowerQuery),
        ilike(compositions.iswc, lowerQuery)
      )
    );
  }

  async filterCompositionsByStatus(status: string): Promise<Composition[]> {
    if (status === 'all') {
      return this.getCompositions();
    }
    return await db.select().from(compositions).where(eq(compositions.ownershipStatus, status));
  }

  async searchAndFilterCompositions(query: string | null, status: string | null): Promise<Composition[]> {
    const conditions = [];
    
    if (query) {
      const lowerQuery = `%${query.toLowerCase()}%`;
      conditions.push(
        or(
          ilike(compositions.title, lowerQuery),
          ilike(compositions.ytAssetId, lowerQuery),
          ilike(compositions.iswc, lowerQuery)
        )
      );
    }
    
    if (status && status !== 'all') {
      conditions.push(eq(compositions.ownershipStatus, status));
    }
    
    if (conditions.length === 0) {
      return this.getCompositions();
    }
    
    return await db.select().from(compositions).where(and(...conditions));
  }

  async getClaimersForComposition(compositionId: string): Promise<Claimer[]> {
    return await db.select().from(claimers).where(eq(claimers.compositionId, compositionId));
  }

  async getAllClaimers(): Promise<Claimer[]> {
    return await db.select().from(claimers);
  }

  async createClaimer(insertClaimer: InsertClaimer): Promise<Claimer> {
    const result = await db.insert(claimers).values(insertClaimer).returning();
    return result[0];
  }

  async updateClaimer(id: string, updates: Partial<InsertClaimer>): Promise<Claimer | undefined> {
    const result = await db.update(claimers)
      .set(updates)
      .where(eq(claimers.id, id))
      .returning();
    return result[0];
  }

  async updateClaimerWallet(id: string, walletAddress?: string, walletId?: string): Promise<Claimer | undefined> {
    const updates: Partial<{ walletAddress: string; walletId: string }> = {};
    if (walletAddress !== undefined) updates.walletAddress = walletAddress;
    if (walletId !== undefined) updates.walletId = walletId;
    
    const result = await db.update(claimers)
      .set(updates)
      .where(eq(claimers.id, id))
      .returning();
    return result[0];
  }

  async deleteClaimersForComposition(compositionId: string): Promise<void> {
    await db.delete(claimers).where(eq(claimers.compositionId, compositionId));
  }

  async getAlerts(): Promise<Alert[]> {
    return await db.select().from(alerts).orderBy(desc(alerts.createdAt));
  }

  async getUnreadAlerts(): Promise<Alert[]> {
    return await db.select().from(alerts).where(eq(alerts.isRead, "false")).orderBy(desc(alerts.createdAt));
  }

  async createAlert(insertAlert: InsertAlert): Promise<Alert> {
    const result = await db.insert(alerts).values(insertAlert).returning();
    return result[0];
  }

  async markAlertAsRead(id: string): Promise<Alert | undefined> {
    const result = await db.update(alerts)
      .set({ isRead: "true" })
      .where(eq(alerts.id, id))
      .returning();
    return result[0];
  }

  async markAllAlertsAsRead(): Promise<void> {
    await db.update(alerts).set({ isRead: "true" }).where(eq(alerts.isRead, "false"));
  }

  async getContractsForComposition(compositionId: string): Promise<Contract[]> {
    return await db.select().from(contracts).where(eq(contracts.compositionId, compositionId)).orderBy(desc(contracts.uploadedAt));
  }

  async getAllContracts(): Promise<Contract[]> {
    return await db.select().from(contracts).orderBy(desc(contracts.uploadedAt));
  }

  async createContract(insertContract: InsertContract): Promise<Contract> {
    const result = await db.insert(contracts).values(insertContract).returning();
    return result[0];
  }

  async deleteContract(id: string): Promise<boolean> {
    const result = await db.delete(contracts).where(eq(contracts.id, id)).returning();
    return result.length > 0;
  }

  async getSetting(key: string): Promise<string | null> {
    const result = await db.select().from(settings).where(eq(settings.key, key));
    return result[0]?.value ?? null;
  }

  async setSetting(key: string, value: string): Promise<Setting> {
    const existing = await db.select().from(settings).where(eq(settings.key, key));
    
    if (existing.length > 0) {
      const result = await db.update(settings)
        .set({ value, updatedAt: new Date() })
        .where(eq(settings.key, key))
        .returning();
      return result[0];
    } else {
      const result = await db.insert(settings)
        .values({ key, value })
        .returning();
      return result[0];
    }
  }

  async getWebhookUrl(): Promise<string | null> {
    return this.getSetting('webhook_url');
  }

  async setWebhookUrl(url: string): Promise<Setting> {
    return this.setSetting('webhook_url', url);
  }

  async getAuditResults(): Promise<AuditResult[]> {
    return await db.select().from(auditResults).orderBy(desc(auditResults.createdAt));
  }

  async createAuditResult(insertAuditResult: InsertAuditResult): Promise<AuditResult> {
    const result = await db.insert(auditResults).values(insertAuditResult).returning();
    return result[0];
  }

  async clearAuditResults(): Promise<void> {
    await db.delete(auditResults);
  }
}

export const storage = new PostgresStorage();
