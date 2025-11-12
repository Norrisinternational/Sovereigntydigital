import { type User, type InsertUser, type Composition, type InsertComposition, type Claimer, type InsertClaimer, users, compositions, claimers } from "@shared/schema";
import { randomUUID } from "crypto";
import { db } from "./db";
import { eq, or, ilike, and } from "drizzle-orm";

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
  deleteComposition(id: string): Promise<boolean>;
  searchCompositions(query: string): Promise<Composition[]>;
  filterCompositionsByStatus(status: string): Promise<Composition[]>;
  searchAndFilterCompositions(query: string | null, status: string | null): Promise<Composition[]>;
  
  getClaimersForComposition(compositionId: string): Promise<Claimer[]>;
  createClaimer(claimer: InsertClaimer): Promise<Claimer>;
  deleteClaimersForComposition(compositionId: string): Promise<void>;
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

  async createClaimer(insertClaimer: InsertClaimer): Promise<Claimer> {
    const result = await db.insert(claimers).values(insertClaimer).returning();
    return result[0];
  }

  async deleteClaimersForComposition(compositionId: string): Promise<void> {
    await db.delete(claimers).where(eq(claimers.compositionId, compositionId));
  }
}

export const storage = new PostgresStorage();
