import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCompositionSchema, insertClaimerSchema } from "@shared/schema";
import { fetchUserVideos } from "./youtube";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/compositions", async (req, res) => {
    try {
      const { search, filter } = req.query;
      
      let compositions;
      if (search && typeof search === 'string') {
        compositions = await storage.searchCompositions(search);
      } else if (filter && typeof filter === 'string') {
        compositions = await storage.filterCompositionsByStatus(filter);
      } else {
        compositions = await storage.getCompositions();
      }
      
      res.json(compositions);
    } catch (error) {
      console.error('Error fetching compositions:', error);
      res.status(500).json({ error: 'Failed to fetch compositions' });
    }
  });

  app.get("/api/compositions/:id", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      res.json(composition);
    } catch (error) {
      console.error('Error fetching composition:', error);
      res.status(500).json({ error: 'Failed to fetch composition' });
    }
  });

  app.get("/api/compositions/:id/claimers", async (req, res) => {
    try {
      const claimers = await storage.getClaimersForComposition(req.params.id);
      res.json(claimers);
    } catch (error) {
      console.error('Error fetching claimers:', error);
      res.status(500).json({ error: 'Failed to fetch claimers' });
    }
  });

  app.post("/api/compositions", async (req, res) => {
    try {
      const validatedData = insertCompositionSchema.parse(req.body);
      
      const existing = await storage.getCompositionByYtAssetId(validatedData.ytAssetId);
      if (existing) {
        return res.status(409).json({ error: 'Composition with this YouTube Asset ID already exists' });
      }
      
      const composition = await storage.createComposition(validatedData);
      
      if (req.body.claimers && Array.isArray(req.body.claimers)) {
        for (const claimerData of req.body.claimers) {
          await storage.createClaimer({
            ...claimerData,
            compositionId: composition.id,
          });
        }
      }
      
      res.status(201).json(composition);
    } catch (error) {
      console.error('Error creating composition:', error);
      res.status(400).json({ error: 'Invalid composition data' });
    }
  });

  app.post("/api/youtube/sync", async (req, res) => {
    try {
      const videos = await fetchUserVideos(20);
      
      const synced = [];
      for (const video of videos) {
        const existing = await storage.getCompositionByYtAssetId(video.id);
        if (!existing) {
          const ownershipStatus = 'complete';
          const composition = await storage.createComposition({
            ytAssetId: video.id,
            title: video.title,
            iswc: null,
            hfaCode: null,
            writers: [],
            mechanicalRights: 100,
            performanceRights: 100,
            synchronizationRights: 100,
            ownershipStatus,
          });
          synced.push(composition);
        }
      }
      
      res.json({ 
        message: `Synced ${synced.length} new videos`,
        synced: synced.length,
        total: videos.length 
      });
    } catch (error) {
      console.error('Error syncing YouTube:', error);
      res.status(500).json({ error: 'Failed to sync YouTube data' });
    }
  });

  app.delete("/api/compositions/:id", async (req, res) => {
    try {
      await storage.deleteClaimersForComposition(req.params.id);
      const deleted = await storage.deleteComposition(req.params.id);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting composition:', error);
      res.status(500).json({ error: 'Failed to delete composition' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
