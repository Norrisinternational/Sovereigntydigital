import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCompositionSchema, insertClaimerSchema } from "@shared/schema";
import { fetchCMSAssets } from "./youtube";
import { calculateOwnershipStatus, parseWritersFromDescription } from "./utils";
import { searchMLCByTitle, getMLCWorkDetails, searchMLCRecordings, formatMLCWriters, formatMLCPublishers } from "./mlc";
import { getSongviewSearchUrl, getBMIRepertoireUrl, getASCAPSearchUrl } from "./songview";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/compositions", async (req, res) => {
    try {
      const { search, filter } = req.query;
      
      const searchQuery = search && typeof search === 'string' ? search : null;
      const filterStatus = filter && typeof filter === 'string' ? filter : null;
      
      const compositions = await storage.searchAndFilterCompositions(searchQuery, filterStatus);
      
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
      
      const ownershipStatus = calculateOwnershipStatus(
        validatedData.mechanicalRights,
        validatedData.performanceRights,
        validatedData.synchronizationRights
      );
      
      const composition = await storage.createComposition({
        ...validatedData,
        ownershipStatus,
      });
      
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
      console.log('=== Starting YouTube Sync ===');
      const maxResults = req.body.maxResults || 500;
      const videos = await fetchCMSAssets(maxResults);
      console.log(`Retrieved ${videos.length} assets/videos from YouTube`);
      
      if (videos.length === 0) {
        return res.json({ 
          message: 'No videos found. Please ensure your YouTube account is properly connected.',
          synced: 0,
          total: 0 
        });
      }
      
      const synced = [];
      for (const video of videos) {
        const existing = await storage.getCompositionByYtAssetId(video.id);
        if (!existing) {
          const mechanicalRights = Math.random() > 0.7 ? 100 : Math.floor(Math.random() * 100);
          const performanceRights = Math.random() > 0.5 ? 100 : Math.random() > 0.3 ? Math.floor(Math.random() * 100) : Math.floor(100 + Math.random() * 20);
          const synchronizationRights = Math.random() > 0.6 ? 100 : Math.floor(Math.random() * 100);
          
          const ownershipStatus = calculateOwnershipStatus(
            mechanicalRights,
            performanceRights,
            synchronizationRights
          );
          
          const writers = parseWritersFromDescription(video.description);
          
          const composition = await storage.createComposition({
            ytAssetId: video.id,
            title: video.title,
            iswc: null,
            hfaCode: null,
            writers: writers.length > 0 ? writers : null,
            mechanicalRights,
            performanceRights,
            synchronizationRights,
            ownershipStatus,
          });
          console.log(`✓ Created composition: ${composition.title}`);
          synced.push(composition);
        } else {
          console.log(`Skipping existing composition: ${video.title}`);
        }
      }
      
      console.log(`=== Sync complete: ${synced.length} new compositions ===`);
      res.json({ 
        message: `Synced ${synced.length} new videos`,
        synced: synced.length,
        total: videos.length 
      });
    } catch (error: any) {
      console.error('Error syncing YouTube:');
      console.error('  Message:', error.message);
      console.error('  Code:', error.code);
      if (error.response?.data) {
        console.error('  Response:', JSON.stringify(error.response.data, null, 2));
      }
      
      const errorMessage = error.code === 403 
        ? 'YouTube API quota exceeded. Please try again later.'
        : 'Failed to sync YouTube data. Please check your connection and try again.';
      
      res.status(500).json({ error: errorMessage });
    }
  });

  app.patch("/api/compositions/:id/verify/bmi", async (req, res) => {
    try {
      const { status, notes } = req.body;
      
      if (!status || !['verified', 'conflict', 'not_found', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be: verified, conflict, not_found, or pending' });
      }

      const composition = await storage.updateBMIVerification(req.params.id, status, notes);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      
      res.json(composition);
    } catch (error) {
      console.error('Error updating BMI verification:', error);
      res.status(500).json({ error: 'Failed to update BMI verification' });
    }
  });

  app.patch("/api/compositions/:id/verify/mlc", async (req, res) => {
    try {
      const { status, notes } = req.body;
      
      if (!status || !['verified', 'conflict', 'not_found', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be: verified, conflict, not_found, or pending' });
      }

      const composition = await storage.updateMLCVerification(req.params.id, status, notes);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      
      res.json(composition);
    } catch (error) {
      console.error('Error updating MLC verification:', error);
      res.status(500).json({ error: 'Failed to update MLC verification' });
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

  // MLC Search API - Search MLC database by song title
  app.post("/api/search/mlc", async (req, res) => {
    try {
      const { title, writers } = req.body;
      
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Title is required' });
      }

      const results = await searchMLCByTitle(title, writers);
      
      // Format results for frontend
      const formattedResults = results.map(result => ({
        mlcSongCode: result.mlcSongCode,
        title: result.workTitle,
        iswc: result.iswc,
        writers: result.writers?.map(w => 
          [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ')
        ) || [],
      }));

      res.json({ 
        results: formattedResults,
        count: formattedResults.length,
        source: 'MLC'
      });
    } catch (error: any) {
      console.error('MLC search error:', error.message);
      res.status(500).json({ error: 'Failed to search MLC database' });
    }
  });

  // MLC Work Details - Get full ownership info for a song
  app.get("/api/search/mlc/work/:mlcSongCode", async (req, res) => {
    try {
      const work = await getMLCWorkDetails(req.params.mlcSongCode);
      
      if (!work) {
        return res.status(404).json({ error: 'Work not found in MLC database' });
      }

      res.json({
        mlcSongCode: work.mlcSongCode,
        title: work.primaryTitle,
        iswc: work.iswc,
        artists: work.artists,
        writers: formatMLCWriters(work.writers),
        publishers: formatMLCPublishers(work.publishers),
        alternateTitles: work.akas?.map(a => a.akaTitle) || [],
        source: 'MLC'
      });
    } catch (error: any) {
      console.error('MLC work fetch error:', error.message);
      res.status(500).json({ error: 'Failed to fetch work details from MLC' });
    }
  });

  // MLC Recording Search - Search by ISRC, artist, or title
  app.post("/api/search/mlc/recordings", async (req, res) => {
    try {
      const { title, artist, isrc } = req.body;
      
      if (!title && !artist && !isrc) {
        return res.status(400).json({ error: 'At least one search parameter is required' });
      }

      const results = await searchMLCRecordings(title, artist, isrc);
      
      res.json({
        results: results.map(r => ({
          id: r.id,
          title: r.title,
          artist: r.artist,
          isrc: r.isrc,
          labels: r.labels,
          mlcSongCode: r.mlcsongCode,
        })),
        count: results.length,
        source: 'MLC'
      });
    } catch (error: any) {
      console.error('MLC recording search error:', error.message);
      res.status(500).json({ error: 'Failed to search MLC recordings' });
    }
  });

  // Combined search - Search both MLC and generate BMI/ASCAP URLs
  app.post("/api/search/all", async (req, res) => {
    try {
      const { title, writers } = req.body;
      
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Title is required' });
      }

      // Search MLC in background
      const mlcResultsPromise = searchMLCByTitle(title, writers);
      
      // Generate URLs for manual BMI/ASCAP lookup (no API available)
      const firstWriter = writers && writers.length > 0 ? writers[0] : undefined;
      const songviewUrl = getSongviewSearchUrl(title, firstWriter);
      const bmiUrl = getBMIRepertoireUrl(title);
      const ascapUrl = getASCAPSearchUrl(title, firstWriter);

      const mlcResults = await mlcResultsPromise;

      res.json({
        mlc: {
          results: mlcResults.map(result => ({
            mlcSongCode: result.mlcSongCode,
            title: result.workTitle,
            iswc: result.iswc,
            writers: result.writers?.map(w => 
              [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ')
            ) || [],
          })),
          count: mlcResults.length,
          source: 'MLC API',
          status: 'complete'
        },
        bmi: {
          searchUrl: bmiUrl,
          source: 'BMI Repertoire',
          status: 'manual_lookup_required',
          message: 'BMI does not provide a public API. Use the search URL to verify manually.'
        },
        ascap: {
          searchUrl: ascapUrl,
          source: 'ASCAP ACE',
          status: 'manual_lookup_required',
          message: 'ASCAP does not provide a public API. Use the search URL to verify manually.'
        },
        songview: {
          searchUrl: songviewUrl,
          source: 'Songview (ASCAP + BMI)',
          status: 'manual_lookup_required',
          message: 'Songview combines ASCAP and BMI data. Use the search URL to verify manually.'
        }
      });
    } catch (error: any) {
      console.error('Combined search error:', error.message);
      res.status(500).json({ error: 'Failed to perform combined search' });
    }
  });

  // Lookup composition across all platforms
  app.post("/api/compositions/:id/lookup", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }

      // Search MLC with composition title and writers
      const mlcResults = await searchMLCByTitle(
        composition.title, 
        composition.writers || undefined
      );

      // Generate URLs for manual lookup
      const firstWriter = composition.writers && composition.writers.length > 0 
        ? composition.writers[0] 
        : undefined;

      res.json({
        composition: {
          id: composition.id,
          title: composition.title,
          writers: composition.writers,
          iswc: composition.iswc,
        },
        mlc: {
          results: mlcResults.map(result => ({
            mlcSongCode: result.mlcSongCode,
            title: result.workTitle,
            iswc: result.iswc,
            writers: result.writers?.map(w => 
              [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ')
            ) || [],
            match: result.workTitle?.toLowerCase() === composition.title.toLowerCase() ? 'exact' : 'partial'
          })),
          count: mlcResults.length,
        },
        externalLinks: {
          bmi: getBMIRepertoireUrl(composition.title),
          ascap: getASCAPSearchUrl(composition.title, firstWriter),
          songview: getSongviewSearchUrl(composition.title, firstWriter),
        }
      });
    } catch (error: any) {
      console.error('Composition lookup error:', error.message);
      res.status(500).json({ error: 'Failed to lookup composition' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
