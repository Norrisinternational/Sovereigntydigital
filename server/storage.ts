import { type User, type InsertUser, type Composition, type InsertComposition, type Claimer, type InsertClaimer } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getCompositions(): Promise<Composition[]>;
  getComposition(id: string): Promise<Composition | undefined>;
  getCompositionByYtAssetId(ytAssetId: string): Promise<Composition | undefined>;
  createComposition(composition: InsertComposition): Promise<Composition>;
  updateComposition(id: string, composition: Partial<InsertComposition>): Promise<Composition | undefined>;
  deleteComposition(id: string): Promise<boolean>;
  searchCompositions(query: string): Promise<Composition[]>;
  filterCompositionsByStatus(status: string): Promise<Composition[]>;
  
  getClaimersForComposition(compositionId: string): Promise<Claimer[]>;
  createClaimer(claimer: InsertClaimer): Promise<Claimer>;
  deleteClaimersForComposition(compositionId: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private compositions: Map<string, Composition>;
  private claimers: Map<string, Claimer>;

  constructor() {
    this.users = new Map();
    this.compositions = new Map();
    this.claimers = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getCompositions(): Promise<Composition[]> {
    return Array.from(this.compositions.values());
  }

  async getComposition(id: string): Promise<Composition | undefined> {
    return this.compositions.get(id);
  }

  async getCompositionByYtAssetId(ytAssetId: string): Promise<Composition | undefined> {
    return Array.from(this.compositions.values()).find(
      (comp) => comp.ytAssetId === ytAssetId
    );
  }

  async createComposition(insertComposition: InsertComposition): Promise<Composition> {
    const id = randomUUID();
    const composition: Composition = {
      id,
      ytAssetId: insertComposition.ytAssetId,
      title: insertComposition.title,
      iswc: insertComposition.iswc ?? null,
      hfaCode: insertComposition.hfaCode ?? null,
      writers: insertComposition.writers ?? null,
      mechanicalRights: insertComposition.mechanicalRights,
      performanceRights: insertComposition.performanceRights,
      synchronizationRights: insertComposition.synchronizationRights,
      ownershipStatus: insertComposition.ownershipStatus,
      createdAt: new Date(),
    };
    this.compositions.set(id, composition);
    return composition;
  }

  async updateComposition(id: string, updates: Partial<InsertComposition>): Promise<Composition | undefined> {
    const existing = this.compositions.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.compositions.set(id, updated);
    return updated;
  }

  async deleteComposition(id: string): Promise<boolean> {
    return this.compositions.delete(id);
  }

  async searchCompositions(query: string): Promise<Composition[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.compositions.values()).filter(comp =>
      comp.title.toLowerCase().includes(lowerQuery) ||
      comp.ytAssetId.toLowerCase().includes(lowerQuery) ||
      comp.iswc?.toLowerCase().includes(lowerQuery) ||
      comp.writers?.some(w => w.toLowerCase().includes(lowerQuery))
    );
  }

  async filterCompositionsByStatus(status: string): Promise<Composition[]> {
    if (status === 'all') {
      return this.getCompositions();
    }
    return Array.from(this.compositions.values()).filter(
      comp => comp.ownershipStatus === status
    );
  }

  async getClaimersForComposition(compositionId: string): Promise<Claimer[]> {
    return Array.from(this.claimers.values()).filter(
      claimer => claimer.compositionId === compositionId
    );
  }

  async createClaimer(insertClaimer: InsertClaimer): Promise<Claimer> {
    const id = randomUUID();
    const claimer: Claimer = {
      id,
      compositionId: insertClaimer.compositionId,
      name: insertClaimer.name,
      mechanicalRights: insertClaimer.mechanicalRights ?? null,
      performanceRights: insertClaimer.performanceRights ?? null,
      synchronizationRights: insertClaimer.synchronizationRights ?? null,
    };
    this.claimers.set(id, claimer);
    return claimer;
  }

  async deleteClaimersForComposition(compositionId: string): Promise<void> {
    const toDelete = Array.from(this.claimers.entries())
      .filter(([_, claimer]) => claimer.compositionId === compositionId)
      .map(([id]) => id);
    
    toDelete.forEach(id => this.claimers.delete(id));
  }
}

export const storage = new MemStorage();
