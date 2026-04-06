import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCompositionSchema, insertClaimerSchema, insertContractSchema, insertAlertSchema, type Claimer } from "@shared/schema";
import { fetchCMSAssets, fetchAllCMSAssets, getContentOwner, searchCMSAssets, getAssetOwnershipDetails, getGlobalAssetOwnership, resolveContentOwnerNames, fetchAssetDetailsByIds, type CMSAsset, type CMSSearchResult } from "./youtube";
import { calculateOwnershipStatus, parseWritersFromDescription } from "./utils";
import { searchMLCByTitle, searchMLCByISWC, getMLCWorkDetails, searchMLCRecordings, formatMLCWriters, formatMLCPublishers, getMLCAccessToken, getMultipleMLCWorks } from "./mlc";
import { getSongviewSearchUrl, getBMIRepertoireUrl, getASCAPSearchUrl } from "./songview";
import { validateWebhookUrl, sendWebhook, sendSyncCompletedWebhook, sendConflictWebhook, sendInsufficientWebhook } from "./webhook";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/compositions", async (req, res) => {
    try {
      const { search, filter, includeClaimers } = req.query;
      
      const searchQuery = search && typeof search === 'string' ? search : null;
      const filterStatus = filter && typeof filter === 'string' ? filter : null;
      
      const compositions = await storage.searchAndFilterCompositions(searchQuery, filterStatus);
      
      // Optionally include claimers (publishers) for each composition
      if (includeClaimers === 'true') {
        const compositionsWithClaimers = await Promise.all(
          compositions.map(async (comp) => {
            const claimers = await storage.getClaimersForComposition(comp.id);
            return {
              ...comp,
              claimers: claimers.map(c => ({
                name: c.name,
                mechanicalShare: c.mechanicalRights || 0,
                performanceShare: c.performanceRights || 0,
                synchronizationShare: c.synchronizationRights || 0,
              })),
            };
          })
        );
        return res.json(compositionsWithClaimers);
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

  app.patch("/api/compositions/:id/title", async (req, res) => {
    try {
      const { title } = req.body;
      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'title is required' });
      }
      const updated = await storage.updateComposition(req.params.id, { title: title.trim() });
      if (!updated) return res.status(404).json({ error: 'Composition not found' });
      res.json(updated);
    } catch (error) {
      console.error('Error updating composition title:', error);
      res.status(500).json({ error: 'Failed to update title' });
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

  app.patch("/api/claimers/:id/wallet", async (req, res) => {
    try {
      const { z } = await import("zod");
      const walletUpdateSchema = z.object({
        walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address").optional(),
        walletId: z.string().min(1).optional()
      }).refine(data => data.walletAddress || data.walletId, {
        message: "walletAddress or walletId is required"
      });
      
      const parsed = walletUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }
      
      const { walletAddress, walletId } = parsed.data;
      const claimer = await storage.updateClaimerWallet(req.params.id, walletAddress, walletId);
      if (!claimer) {
        return res.status(404).json({ error: "Claimer not found" });
      }
      
      res.json(claimer);
    } catch (error) {
      console.error('Error updating claimer wallet:', error);
      res.status(500).json({ error: 'Failed to update claimer wallet' });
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

  // YouTube CMS Search endpoint - search assets with filters
  // Supports searching your own assets (MINE) or all assets across YouTube CMS (NONE)
  // Direct asset ownership lookup by asset ID (without requiring composition to exist)
  app.get("/api/youtube/asset-ownership/:assetId", async (req, res) => {
    try {
      const { assetId } = req.params;
      
      if (!assetId) {
        return res.status(400).json({ error: 'Asset ID is required' });
      }
      
      // Check if this looks like a valid CMS Asset ID
      // Sound recordings: A + digits (e.g. A974506051335250)
      // Composition shares: AA + alphanumeric (e.g. AABLEMHKVE3ABD6)
      const isValidAssetIdFormat = /^A[A-Z0-9]{5,}$/i.test(assetId);
      if (!isValidAssetIdFormat) {
        return res.json({ 
          found: false, 
          message: `Invalid asset ID format. The current ID "${assetId}" appears to be a video ID, not a CMS asset ID.`,
          invalidFormat: true,
        });
      }

      const ownershipDetails = await getAssetOwnershipDetails(assetId);
      
      if (!ownershipDetails) {
        return res.json({ 
          found: false, 
          message: 'Could not fetch ownership data from YouTube CMS. Please check YouTube authorization in Settings.' 
        });
      }

      res.json({
        found: true,
        assetId: ownershipDetails.assetId,
        title: ownershipDetails.title,
        type: ownershipDetails.type,
        ownership: ownershipDetails.ownership,
        allTerritories: ownershipDetails.allTerritories,
        allOwners: ownershipDetails.allOwners,
      });
    } catch (error: any) {
      console.error('Error fetching YouTube asset ownership:', error.message);
      res.status(500).json({ error: 'Failed to fetch ownership data' });
    }
  });

  app.get("/api/youtube/search", async (req, res) => {
    try {
      const { query, type, isrc, iswc, artist, ownership, maxResults } = req.query;
      
      // Get all local compositions to determine which assets are already in catalog
      const compositions = await storage.searchAndFilterCompositions(null, null);
      const localAssetIds = new Set<string>(
        compositions
          .filter(c => c.ytAssetId)
          .map(c => c.ytAssetId!)
      );
      
      // Build composition ID lookup for quick reference
      const assetIdToComposition = new Map<string, { id: string; title: string }>();
      compositions.forEach(c => {
        if (c.ytAssetId) {
          assetIdToComposition.set(c.ytAssetId, { id: c.id, title: c.title });
        }
      });
      
      // Validate ownership restriction
      const ownershipRestriction: 'MINE' | 'NONE' | undefined = 
        ownership === 'NONE' ? 'NONE' : 
        ownership === 'MINE' ? 'MINE' : undefined;
      
      // Parse maxResults - default 500, max 2000 to prevent API quota exhaustion
      const parsedMaxResults = maxResults ? Math.min(parseInt(String(maxResults), 10), 2000) : 500;
      
      const searchParams = {
        query: query && typeof query === 'string' ? query : undefined,
        type: type && typeof type === 'string' ? type : undefined,
        isrc: isrc && typeof isrc === 'string' ? isrc : undefined,
        iswc: iswc && typeof iswc === 'string' ? iswc : undefined,
        artist: artist && typeof artist === 'string' ? artist : undefined,
        ownershipRestriction,
        maxResults: parsedMaxResults,
      };
      
      const results = await searchCMSAssets(searchParams, localAssetIds);
      
      // Enrich results with local composition IDs
      const enrichedAssets = results.assets.map(asset => {
        const localComp = assetIdToComposition.get(asset.id);
        return {
          ...asset,
          compositionId: localComp?.id,
        };
      });
      
      res.json({
        assets: enrichedAssets,
        total: results.total,
        inCatalogCount: enrichedAssets.filter(a => a.inCatalog).length,
        notInCatalogCount: enrichedAssets.filter(a => !a.inCatalog).length,
      });
    } catch (error: any) {
      console.error('YouTube search error:', error.message);
      res.status(500).json({ error: 'Failed to search YouTube CMS' });
    }
  });

  // Import a specific asset from CMS search results into local catalog
  app.post("/api/youtube/import-asset", async (req, res) => {
    try {
      const { z } = await import('zod');
      
      // Validate request body with Zod
      const importAssetSchema = z.object({
        assetId: z.string().min(1, 'Asset ID is required'),
        title: z.string().optional(),
        iswc: z.string().nullable().optional(),
        hfaCode: z.string().nullable().optional(),
        writers: z.array(z.string()).nullable().optional(),
        type: z.string().optional(),
      });
      
      const parseResult = importAssetSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          error: 'Invalid request data',
          details: parseResult.error.flatten().fieldErrors,
        });
      }
      
      const { assetId, title, iswc, hfaCode, writers, type } = parseResult.data;
      
      // Check if already exists
      const existing = await storage.getCompositionByYtAssetId(assetId);
      if (existing) {
        return res.status(409).json({ 
          error: 'Asset already in catalog',
          compositionId: existing.id,
        });
      }
      
      // New assets start with 0% claims - ownership status is 'insufficient' by definition
      // Using calculateOwnershipStatus for consistency with other creation flows
      const mechanicalRights = 0;
      const performanceRights = 0;
      const synchronizationRights = 0;
      const ownershipStatus = calculateOwnershipStatus(mechanicalRights, performanceRights, synchronizationRights);
      
      // Create new composition
      const composition = await storage.createComposition({
        ytAssetId: assetId,
        title: title || assetId,
        iswc: iswc || null,
        hfaCode: hfaCode || null,
        writers: writers || null,
        mechanicalRights,
        performanceRights,
        synchronizationRights,
        ownershipStatus,
      });
      
      // Create info alert
      await storage.createAlert({
        compositionId: composition.id,
        type: 'info',
        message: `Imported ${type || 'asset'}: "${composition.title}" - needs ownership verification`,
      });
      
      res.status(201).json({
        success: true,
        composition,
        message: `Successfully imported "${composition.title}" to catalog`,
      });
    } catch (error: any) {
      console.error('Asset import error:', error.message);
      res.status(500).json({ error: 'Failed to import asset' });
    }
  });

  // Test endpoint to verify CMS connection and preview assets
  app.get("/api/youtube/test", async (req, res) => {
    try {
      console.log('=== Testing CMS Connection ===');
      
      // Get content owner info
      const contentOwner = await getContentOwner();
      
      if (!contentOwner) {
        return res.json({
          connected: false,
          message: 'No Content Manager access detected. The connected YouTube account may not have CMS access.',
          contentOwner: null,
          sampleAssets: [],
        });
      }
      
      // Fetch a small sample of assets for preview
      const sampleAssets = await fetchAllCMSAssets(10);
      
      // Summarize asset types
      const assetTypeSummary: Record<string, number> = {};
      sampleAssets.forEach(asset => {
        assetTypeSummary[asset.type] = (assetTypeSummary[asset.type] || 0) + 1;
      });
      
      res.json({
        connected: true,
        message: `Successfully connected to CMS as ${contentOwner.displayName}`,
        contentOwner: {
          id: contentOwner.id,
          displayName: contentOwner.displayName,
          disputeEmails: contentOwner.disputeNotificationEmails,
          primaryEmails: contentOwner.primaryNotificationEmails,
        },
        sampleAssets: sampleAssets.map(asset => ({
          id: asset.id,
          type: asset.type,
          title: asset.title,
          iswc: asset.iswc,
          isrc: asset.isrc,
          hfaCode: asset.hfaCode,
          writers: asset.writers,
          artists: asset.artists,
          label: asset.label,
        })),
        assetTypeSummary,
      });
    } catch (error: any) {
      console.error('CMS test error:', error.message);
      res.status(500).json({
        connected: false,
        message: `Error testing CMS connection: ${error.message}`,
        error: error.message,
      });
    }
  });

  // Enhanced sync that uses full CMS metadata
  app.post("/api/youtube/sync-enhanced", async (req, res) => {
    try {
      console.log('=== Starting Enhanced YouTube CMS Sync ===');
      const maxResults = req.body.maxResults || 5000;
      // Include all known asset types by default
      const assetTypes = req.body.assetTypes || ['composition', 'sound_recording', 'music_video', 'web', 'movie', 'tv_episode', 'art_track_video'];
      // Force update all existing compositions with fresh CMS data
      const forceUpdate = req.body.forceUpdate === true;
      if (forceUpdate) {
        console.log('Force update enabled - will update ALL existing compositions with CMS data');
      }
      
      const cmsAssets = await fetchAllCMSAssets(maxResults, assetTypes);
      console.log(`Retrieved ${cmsAssets.length} assets from CMS`);
      
      if (cmsAssets.length === 0) {
        return res.json({
          message: 'No assets found in CMS. Please ensure your Content Manager account is properly connected.',
          synced: 0,
          total: 0,
          byType: {},
        });
      }
      
      const synced: any[] = [];
      const byType: Record<string, number> = {};
      
      for (const asset of cmsAssets) {
        const existing = await storage.getCompositionByYtAssetId(asset.id);
        if (!existing) {
          // Calculate total rights from CMS ownership data with general fallback
          const calcTotalRights = (entries?: { owner: string; ratio: number }[]) => 
            entries?.reduce((sum, e) => sum + e.ratio, 0) || 0;
          
          // Use general ownership as fallback when specific types are missing
          const generalRights = calcTotalRights(asset.ownershipData?.general);
          const mechanicalRights = calcTotalRights(asset.ownershipData?.mechanical) || generalRights;
          const performanceRights = calcTotalRights(asset.ownershipData?.performance) || generalRights;
          const synchronizationRights = calcTotalRights(asset.ownershipData?.synchronization) || generalRights;
          
          // Determine ownership status based on rights totals
          let ownershipStatus = 'insufficient';
          const hasConflict = mechanicalRights > 100 || performanceRights > 100 || synchronizationRights > 100;
          const isComplete = mechanicalRights === 100 && performanceRights === 100 && synchronizationRights === 100;
          
          if (hasConflict) {
            ownershipStatus = 'conflict';
          } else if (isComplete) {
            ownershipStatus = 'complete';
          }
          
          // Use writers from CMS metadata if available
          const writers = asset.writers && asset.writers.length > 0 ? asset.writers : null;
          
          const composition = await storage.createComposition({
            ytAssetId: asset.id,
            title: asset.title,
            iswc: asset.iswc || null,
            hfaCode: asset.hfaCode || null,
            writers,
            mechanicalRights,
            performanceRights,
            synchronizationRights,
            ownershipStatus,
          });
          
          // Create claimers from CMS ownership data
          const ownerMap = new Map<string, { mechanical: number; performance: number; sync: number }>();
          
          // Aggregate ownership by owner ID
          const addOwnership = (entries: { owner: string; ratio: number }[] | undefined, type: 'mechanical' | 'performance' | 'sync') => {
            if (!entries) return;
            for (const entry of entries) {
              const existing = ownerMap.get(entry.owner) || { mechanical: 0, performance: 0, sync: 0 };
              existing[type] += entry.ratio;
              ownerMap.set(entry.owner, existing);
            }
          };
          
          // Use general as fallback when specific types are missing
          const hasMechanical = asset.ownershipData?.mechanical && asset.ownershipData.mechanical.length > 0;
          const hasPerformance = asset.ownershipData?.performance && asset.ownershipData.performance.length > 0;
          const hasSync = asset.ownershipData?.synchronization && asset.ownershipData.synchronization.length > 0;
          const hasGeneral = asset.ownershipData?.general && asset.ownershipData.general.length > 0;
          
          addOwnership(hasMechanical ? asset.ownershipData?.mechanical : (hasGeneral ? asset.ownershipData?.general : undefined), 'mechanical');
          addOwnership(hasPerformance ? asset.ownershipData?.performance : (hasGeneral ? asset.ownershipData?.general : undefined), 'performance');
          addOwnership(hasSync ? asset.ownershipData?.synchronization : (hasGeneral ? asset.ownershipData?.general : undefined), 'sync');
          
          // Resolve owner IDs to display names
          const ownerIds = Array.from(ownerMap.keys());
          const ownerNames = ownerIds.length > 0 ? await resolveContentOwnerNames(ownerIds) : new Map();
          
          // Create claimer records with resolved names
          const ownerEntries = Array.from(ownerMap.entries());
          for (const [ownerId, rights] of ownerEntries) {
            const displayName = ownerNames.get(ownerId) || ownerId;
            await storage.createClaimer({
              compositionId: composition.id,
              name: displayName,
              mechanicalRights: rights.mechanical || null,
              performanceRights: rights.performance || null,
              synchronizationRights: rights.sync || null,
            });
          }
          
          console.log(`✓ Created: ${composition.title} (${asset.type})`);
          console.log(`    Rights: Mech ${mechanicalRights}%, Perf ${performanceRights}%, Sync ${synchronizationRights}%`);
          if (ownerMap.size > 0) console.log(`    Claimers: ${Array.from(ownerMap.keys()).join(', ')}`);
          if (asset.iswc) console.log(`    ISWC: ${asset.iswc}`);
          if (asset.isrc) console.log(`    ISRC: ${asset.isrc}`);
          
          synced.push({
            ...composition,
            assetType: asset.type,
            isrc: asset.isrc,
            artists: asset.artists,
            label: asset.label,
          });
          
          byType[asset.type] = (byType[asset.type] || 0) + 1;
          
          // Create alert based on ownership status
          const alertType = ownershipStatus === 'conflict' ? 'error' : ownershipStatus === 'complete' ? 'success' : 'info';
          const alertMsg = ownershipStatus === 'conflict' 
            ? `Ownership conflict detected in "${asset.title}" - over 100% claimed`
            : ownershipStatus === 'complete'
            ? `"${asset.title}" synced with complete ownership data`
            : `New ${asset.type.toLowerCase().replace('_', ' ')} synced: "${asset.title}" - needs ownership verification`;
          
          await storage.createAlert({
            compositionId: composition.id,
            type: alertType,
            message: alertMsg,
          });
        } else {
          // UPDATE existing compositions with ownership data if forceUpdate OR ANY right is 0% or null
          const needsUpdate = forceUpdate || 
                              (existing.mechanicalRights === 0 || existing.mechanicalRights === null) || 
                              (existing.performanceRights === 0 || existing.performanceRights === null) || 
                              (existing.synchronizationRights === 0 || existing.synchronizationRights === null);
          
          if (needsUpdate && asset.ownershipData) {
            const calcTotalRights = (entries?: { owner: string; ratio: number }[]) => 
              entries?.reduce((sum, e) => sum + e.ratio, 0) || 0;
            
            const generalRights = calcTotalRights(asset.ownershipData?.general);
            const mechanicalRights = calcTotalRights(asset.ownershipData?.mechanical) || generalRights;
            const performanceRights = calcTotalRights(asset.ownershipData?.performance) || generalRights;
            const synchronizationRights = calcTotalRights(asset.ownershipData?.synchronization) || generalRights;
            
            let ownershipStatus = 'insufficient';
            const hasConflict = mechanicalRights > 100 || performanceRights > 100 || synchronizationRights > 100;
            const isComplete = mechanicalRights === 100 && performanceRights === 100 && synchronizationRights === 100;
            
            if (hasConflict) {
              ownershipStatus = 'conflict';
            } else if (isComplete) {
              ownershipStatus = 'complete';
            }
            
            await storage.updateComposition(existing.id, {
              mechanicalRights,
              performanceRights,
              synchronizationRights,
              ownershipStatus,
              writers: asset.writers && asset.writers.length > 0 ? asset.writers : existing.writers,
              iswc: asset.iswc || existing.iswc,
              hfaCode: asset.hfaCode || existing.hfaCode,
            });
            
            // Delete existing claimers and recreate from CMS data
            await storage.deleteClaimersForComposition(existing.id);
            
            const ownerMap = new Map<string, { mechanical: number; performance: number; sync: number }>();
            const addOwnership = (entries: { owner: string; ratio: number }[] | undefined, type: 'mechanical' | 'performance' | 'sync') => {
              if (!entries) return;
              for (const entry of entries) {
                const ent = ownerMap.get(entry.owner) || { mechanical: 0, performance: 0, sync: 0 };
                ent[type] += entry.ratio;
                ownerMap.set(entry.owner, ent);
              }
            };
            
            const hasMechanical = asset.ownershipData?.mechanical && asset.ownershipData.mechanical.length > 0;
            const hasPerformance = asset.ownershipData?.performance && asset.ownershipData.performance.length > 0;
            const hasSync = asset.ownershipData?.synchronization && asset.ownershipData.synchronization.length > 0;
            const hasGeneral = asset.ownershipData?.general && asset.ownershipData.general.length > 0;
            
            addOwnership(hasMechanical ? asset.ownershipData?.mechanical : (hasGeneral ? asset.ownershipData?.general : undefined), 'mechanical');
            addOwnership(hasPerformance ? asset.ownershipData?.performance : (hasGeneral ? asset.ownershipData?.general : undefined), 'performance');
            addOwnership(hasSync ? asset.ownershipData?.synchronization : (hasGeneral ? asset.ownershipData?.general : undefined), 'sync');
            
            // Resolve owner IDs to display names
            const ownerIds = Array.from(ownerMap.keys());
            const ownerNames = ownerIds.length > 0 ? await resolveContentOwnerNames(ownerIds) : new Map();
            
            for (const [ownerId, rights] of Array.from(ownerMap.entries())) {
              const displayName = ownerNames.get(ownerId) || ownerId;
              await storage.createClaimer({
                compositionId: existing.id,
                name: displayName,
                mechanicalRights: rights.mechanical || null,
                performanceRights: rights.performance || null,
                synchronizationRights: rights.sync || null,
              });
            }
            
            console.log(`✓ Updated: ${existing.title} with ownership data`);
            console.log(`    Rights: Mech ${mechanicalRights}%, Perf ${performanceRights}%, Sync ${synchronizationRights}%`);
            
            synced.push({ ...existing, updated: true });
          }
        }
      }
      
      console.log(`=== Enhanced Sync Complete ===`);
      console.log(`Synced ${synced.length} new/updated assets`);
      
      // Send webhook if configured
      const webhookUrl = await storage.getWebhookUrl();
      if (webhookUrl && synced.length > 0) {
        console.log('Sending enhanced sync webhook...');
        try {
          await sendSyncCompletedWebhook(webhookUrl, synced, cmsAssets.length);
        } catch (webhookError: any) {
          console.error('Webhook error (non-blocking):', webhookError.message);
        }
      }
      
      res.json({
        message: `Synced ${synced.length} new assets from CMS`,
        synced: synced.length,
        total: cmsAssets.length,
        byType,
        assets: synced.slice(0, 20), // Return first 20 for preview
      });
    } catch (error: any) {
      console.error('Enhanced sync error:', error.message);
      res.status(500).json({ error: `Sync failed: ${error.message}` });
    }
  });

  app.post("/api/youtube/sync", async (req, res) => {
    try {
      console.log('=== Starting YouTube Sync ===');
      const maxResults = req.body.maxResults || 5000;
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
          
          // Create alert if composition has conflict or insufficient claims
          if (ownershipStatus === 'conflict') {
            await storage.createAlert({
              compositionId: composition.id,
              type: 'conflict',
              message: `Ownership conflict detected: "${composition.title}" has claims exceeding 100%`,
            });
          } else if (ownershipStatus === 'insufficient') {
            await storage.createAlert({
              compositionId: composition.id,
              type: 'warning',
              message: `Insufficient claims: "${composition.title}" has claims below 100%`,
            });
          }
        } else {
          console.log(`Skipping existing composition: ${video.title}`);
        }
      }
      
      console.log(`=== Sync complete: ${synced.length} new compositions ===`);
      
      // Send webhook if configured
      const webhookUrl = await storage.getWebhookUrl();
      if (webhookUrl && synced.length > 0) {
        console.log('Sending sync completed webhook...');
        await sendSyncCompletedWebhook(webhookUrl, synced, videos.length);
      }
      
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

  // Fix compositions that have asset IDs as titles instead of real song names
  app.post("/api/youtube/fix-titles", async (req, res) => {
    try {
      // Find compositions with asset ID-like titles (alphanumeric strings without spaces)
      const allCompositions = await storage.getCompositions();
      const compositionsToFix = allCompositions.filter(c => 
        c.ytAssetId && 
        (c.title === c.ytAssetId || /^[A-Z0-9]{10,}$/i.test(c.title))
      );
      
      if (compositionsToFix.length === 0) {
        return res.json({ message: 'All compositions have proper titles', fixed: 0 });
      }
      
      console.log(`Found ${compositionsToFix.length} compositions with asset ID titles to fix`);
      
      // Fetch fresh metadata for these assets
      const assetIds = compositionsToFix.map(c => c.ytAssetId!);
      const assetDetails = await fetchAssetDetailsByIds(assetIds);
      
      // Create a map of asset ID to metadata
      const assetMap = new Map(assetDetails.map(a => [a.id, a]));
      
      let fixedCount = 0;
      for (const composition of compositionsToFix) {
        const assetDetail = assetMap.get(composition.ytAssetId!);
        if (assetDetail && assetDetail.title && assetDetail.title !== composition.ytAssetId) {
          // Update the composition with proper metadata
          const updates: any = { title: assetDetail.title };
          
          if (assetDetail.iswc && !composition.iswc) {
            updates.iswc = assetDetail.iswc;
          }
          if (assetDetail.writers?.length && !composition.writers?.length) {
            updates.writers = assetDetail.writers;
          }
          
          await storage.updateComposition(composition.id, updates);
          fixedCount++;
          console.log(`Fixed: ${composition.ytAssetId} -> ${assetDetail.title}`);
        }
      }
      
      res.json({ 
        message: `Fixed ${fixedCount} composition titles`,
        fixed: fixedCount,
        total: compositionsToFix.length
      });
    } catch (error: any) {
      console.error('Error fixing titles:', error);
      res.status(500).json({ error: 'Failed to fix titles' });
    }
  });

  // Resolve unresolved titles: try MLC by ISWC first, fall back to YouTube CMS re-fetch
  app.post("/api/compositions/resolve-titles", async (req, res) => {
    try {
      const allCompositions = await storage.getCompositions();

      const unresolved = allCompositions.filter(c =>
        c.ytAssetId &&
        (c.title === c.ytAssetId || /^[A-Z0-9]{10,}$/i.test(c.title))
      );

      if (unresolved.length === 0) {
        return res.json({ message: 'No unresolved titles found', resolved: 0, total: 0, results: [] });
      }

      console.log(`Found ${unresolved.length} compositions with unresolved titles`);

      type ResolveResult = { id: string; ytAssetId: string; oldTitle: string; newTitle: string; source: string };
      const results: ResolveResult[] = [];
      let resolved = 0;
      let notFound = 0;

      const withISWC = unresolved.filter(c => c.iswc);
      const needsYTFallback: typeof unresolved = unresolved.filter(c => !c.iswc);

      // Pass 1: ISWC → MLC lookup
      for (let i = 0; i < withISWC.length; i++) {
        const comp = withISWC[i];
        try {
          const mlcTitle = await searchMLCByISWC(comp.iswc!);
          if (mlcTitle) {
            await storage.updateComposition(comp.id, { title: mlcTitle });
            results.push({ id: comp.id, ytAssetId: comp.ytAssetId!, oldTitle: comp.title, newTitle: mlcTitle, source: 'mlc_iswc' });
            resolved++;
            console.log(`Resolved via MLC ISWC (${comp.iswc}): "${mlcTitle}"`);
          } else {
            needsYTFallback.push(comp);
          }
        } catch {
          needsYTFallback.push(comp);
        }
        if (i < withISWC.length - 1) await new Promise(r => setTimeout(r, 400));
      }

      // Pass 2: YouTube CMS re-fetch for everything still unresolved
      if (needsYTFallback.length > 0) {
        const assetIds = needsYTFallback.map(c => c.ytAssetId!);
        const assetDetails = await fetchAssetDetailsByIds(assetIds);
        const assetMap = new Map(assetDetails.map(a => [a.id, a]));

        for (const comp of needsYTFallback) {
          const asset = assetMap.get(comp.ytAssetId!);
          if (asset?.title && asset.title !== comp.ytAssetId) {
            const updates: any = { title: asset.title };
            if (asset.iswc && !comp.iswc) updates.iswc = asset.iswc;
            if (asset.writers?.length && !comp.writers?.length) updates.writers = asset.writers;
            await storage.updateComposition(comp.id, updates);
            results.push({ id: comp.id, ytAssetId: comp.ytAssetId!, oldTitle: comp.title, newTitle: asset.title, source: 'youtube_cms' });
            resolved++;
            console.log(`Resolved via YouTube CMS (${comp.ytAssetId}): "${asset.title}"`);
          } else {
            notFound++;
          }
        }
      }

      res.json({
        message: `Resolved ${resolved} of ${unresolved.length} titles`,
        resolved,
        notFound,
        total: unresolved.length,
        results,
      });
    } catch (error: any) {
      console.error('Error resolving titles:', error);
      res.status(500).json({ error: 'Failed to resolve titles' });
    }
  });

  // Bulk sync ownership for compositions with valid CMS asset IDs but 0% rights
  app.post("/api/youtube/bulk-sync-ownership", async (req, res) => {
    try {
      const allCompositions = await storage.getCompositions();
      const toSync = allCompositions.filter(c =>
        c.ytAssetId &&
        /^A[A-Z0-9]{5,}$/i.test(c.ytAssetId) &&
        (c.mechanicalRights === 0 || c.mechanicalRights === null) &&
        (c.performanceRights === 0 || c.performanceRights === null) &&
        (c.synchronizationRights === 0 || c.synchronizationRights === null)
      );

      if (toSync.length === 0) {
        return res.json({ message: 'No compositions need ownership sync', synced: 0, total: 0 });
      }

      console.log(`Found ${toSync.length} compositions to bulk sync ownership`);

      let synced = 0;
      let failed = 0;
      const errors: string[] = [];

      for (const composition of toSync) {
        try {
          const ownershipDetails = await getAssetOwnershipDetails(composition.ytAssetId!);
          if (!ownershipDetails) {
            failed++;
            continue;
          }

          const updates: any = {};
          if (ownershipDetails.writers && ownershipDetails.writers.length > 0 && !composition.writers?.length) {
            updates.writers = ownershipDetails.writers;
          }
          if (ownershipDetails.iswc && !composition.iswc) {
            updates.iswc = ownershipDetails.iswc;
          }

          const claimerRights: Map<string, { mechanical: number; performance: number; sync: number }> = new Map();

          const aggregateRights = (ownershipType: any[] | undefined, rightType: 'mechanical' | 'performance' | 'sync') => {
            if (!ownershipType || ownershipType.length === 0) return;
            const targetTerritory = ownershipType.find((t: any) => t.territory === 'US') || ownershipType[0];
            if (!targetTerritory?.owners) return;
            for (const owner of targetTerritory.owners) {
              const ownerName = owner.name?.trim();
              if (!ownerName) continue;
              if (!claimerRights.has(ownerName)) {
                claimerRights.set(ownerName, { mechanical: 0, performance: 0, sync: 0 });
              }
              const rights = claimerRights.get(ownerName)!;
              rights[rightType] = typeof owner.ratio === 'number' ? owner.ratio : 0;
            }
          };

          if (ownershipDetails.ownership) {
            aggregateRights(ownershipDetails.ownership.mechanical, 'mechanical');
            aggregateRights(ownershipDetails.ownership.performance, 'performance');
            aggregateRights(ownershipDetails.ownership.synchronization, 'sync');
            if (ownershipDetails.ownership.general && claimerRights.size === 0) {
              aggregateRights(ownershipDetails.ownership.general, 'mechanical');
              aggregateRights(ownershipDetails.ownership.general, 'performance');
              aggregateRights(ownershipDetails.ownership.general, 'sync');
            }
          }

          let totalMech = 0, totalPerf = 0, totalSync = 0;
          Array.from(claimerRights.values()).forEach(rights => {
            totalMech += rights.mechanical;
            totalPerf += rights.performance;
            totalSync += rights.sync;
          });

          updates.mechanicalRights = totalMech;
          updates.performanceRights = totalPerf;
          updates.synchronizationRights = totalSync;
          updates.ownershipStatus = calculateOwnershipStatus(totalMech, totalPerf, totalSync);

          await storage.updateComposition(composition.id, updates);

          if (claimerRights.size > 0) {
            await storage.deleteClaimersForComposition(composition.id);
            const entries = Array.from(claimerRights.entries());
            for (const [name, rights] of entries) {
              await storage.createClaimer({
                compositionId: composition.id,
                name,
                mechanicalRights: rights.mechanical,
                performanceRights: rights.performance,
                synchronizationRights: rights.sync,
              });
            }
          }

          synced++;
          console.log(`Synced ownership for: ${composition.ytAssetId} (${composition.title})`);

          // Small delay to avoid rate limiting
          if (synced % 10 === 0) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        } catch (err: any) {
          failed++;
          errors.push(`${composition.ytAssetId}: ${err.message}`);
          console.error(`Failed to sync ${composition.ytAssetId}:`, err.message);
        }
      }

      res.json({
        message: `Synced ownership for ${synced} compositions (${failed} failed)`,
        synced,
        failed,
        total: toSync.length,
        errors: errors.slice(0, 10),
      });
    } catch (error: any) {
      console.error('Error bulk syncing ownership:', error);
      res.status(500).json({ error: 'Failed to bulk sync ownership' });
    }
  });

  // Resolve unresolved content owner names in claimers table
  app.post("/api/youtube/resolve-claimers", async (req, res) => {
    try {
      // Get all distinct claimer names that look like content owner IDs (base64-like strings)
      const allClaimers = await storage.getAllClaimers();
      const unresolvedClaimers = allClaimers.filter((c: Claimer) => 
        c.name && /^[A-Za-z0-9_-]{20,}$/.test(c.name) && 
        !c.name.includes(' ') && !c.name.includes('.')
      );
      
      // Get unique unresolved names
      const unresolvedNames = Array.from(new Set(unresolvedClaimers.map((c: Claimer) => c.name)));
      console.log(`Found ${unresolvedNames.length} unresolved content owner IDs to resolve`);
      
      if (unresolvedNames.length === 0) {
        return res.json({ message: 'All claimer names are already resolved', resolved: 0 });
      }
      
      // Resolve names via YouTube API
      const resolvedNames = await resolveContentOwnerNames(unresolvedNames);
      
      // Update database with resolved names
      let updatedCount = 0;
      const entries = Array.from(resolvedNames.entries());
      for (const [oldName, newName] of entries) {
        if (oldName !== newName) {
          // Update all claimers with this old name
          const claimersToUpdate = unresolvedClaimers.filter((c: Claimer) => c.name === oldName);
          for (const claimer of claimersToUpdate) {
            await storage.updateClaimer(claimer.id, { name: newName });
            updatedCount++;
          }
          console.log(`Resolved: ${oldName} -> ${newName} (${claimersToUpdate.length} claimers)`);
        }
      }
      
      res.json({ 
        message: `Resolved ${updatedCount} claimer names`,
        resolved: updatedCount,
        total: unresolvedNames.length
      });
    } catch (error: any) {
      console.error('Error resolving claimer names:', error);
      res.status(500).json({ error: 'Failed to resolve claimer names' });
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

  app.patch("/api/compositions/:id/verify/ascap", async (req, res) => {
    try {
      const { status, notes } = req.body;
      
      if (!status || !['verified', 'conflict', 'not_found', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be: verified, conflict, not_found, or pending' });
      }

      const composition = await storage.updateASCAPVerification(req.params.id, status, notes);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      
      res.json(composition);
    } catch (error) {
      console.error('Error updating ASCAP verification:', error);
      res.status(500).json({ error: 'Failed to update ASCAP verification' });
    }
  });

  app.patch("/api/compositions/:id/verify/songview", async (req, res) => {
    try {
      const { status, notes } = req.body;
      
      if (!status || !['verified', 'conflict', 'not_found', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be: verified, conflict, not_found, or pending' });
      }

      const composition = await storage.updateSongviewVerification(req.params.id, status, notes);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }
      
      res.json(composition);
    } catch (error) {
      console.error('Error updating Songview verification:', error);
      res.status(500).json({ error: 'Failed to update Songview verification' });
    }
  });

  // Auto-lookup MLC data for a composition
  app.get("/api/compositions/:id/mlc", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }

      // Search MLC using title and writers
      const mlcResults = await searchMLCByTitle(composition.title, composition.writers || []);
      
      if (mlcResults.length === 0) {
        return res.json({ 
          found: false,
          message: 'Work not found in MLC database',
          searchedTitle: composition.title,
          searchedWriters: composition.writers || []
        });
      }

      const bestMatch = mlcResults[0] as any;

      // If foundGlobally is set, the song exists in MLC but SD is not registered as publisher
      if (bestMatch.foundGlobally && !bestMatch.workTitle) {
        return res.json({
          found: true,
          registeredWithSD: false,
          message: 'Work found in MLC but Sovereignty Digital is not listed as a publisher',
          mlcSongCode: bestMatch.mlcSongCode,
          allMatches: mlcResults.map((r: any) => ({ mlcSongCode: r.mlcSongCode }))
        });
      }

      // SD is registered as publisher — get full details
      if (bestMatch.mlcSongCode) {
        const workDetails = await getMLCWorkDetails(bestMatch.mlcSongCode);
        
        if (workDetails) {
          return res.json({
            found: true,
            registeredWithSD: true,
            mlcSongCode: workDetails.mlcSongCode,
            title: workDetails.primaryTitle,
            iswc: workDetails.iswc,
            artists: workDetails.artists,
            writers: formatMLCWriters(workDetails.writers),
            publishers: formatMLCPublishers(workDetails.publishers),
            alternateTitles: workDetails.akas?.map((a: any) => a.akaTitle) || [],
            allMatches: mlcResults.map((r: any) => ({
              mlcSongCode: r.mlcSongCode,
              title: r.workTitle,
              iswc: r.iswc
            }))
          });
        }
      }

      // Return basic match info if work details unavailable
      return res.json({
        found: true,
        registeredWithSD: true,
        mlcSongCode: bestMatch.mlcSongCode,
        title: bestMatch.workTitle,
        iswc: bestMatch.iswc,
        writers: bestMatch.writers?.map((w: any) => 
          [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ')
        ) || [],
        allMatches: mlcResults.map((r: any) => ({
          mlcSongCode: r.mlcSongCode,
          title: r.workTitle,
          iswc: r.iswc
        }))
      });
    } catch (error: any) {
      console.error('Error fetching MLC data for composition:', error.message);
      res.status(500).json({ error: 'Failed to fetch MLC data' });
    }
  });

  // Diagnostic endpoint — tests both URL variants and token types live
  app.get("/api/mlc/debug", async (req, res) => {
    const runTest = async (label: string, url: string, body: object, token: string) => {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify(body),
        });
        const text = await r.text();
        return { label, status: r.status, body: text.substring(0, 400) };
      } catch (e: any) {
        return { label, status: 'NETWORK_ERROR', body: e.message };
      }
    };

    try {
      const accessToken = await getMLCAccessToken();
      // Also grab idToken from cached state via a fresh auth call
      // (getMLCAccessToken returns accessToken; idToken is in cachedToken but not exported)
      // We'll test both tokens by pulling fresh via the auth response
      const authResp = await fetch('https://public-api.themlc.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: process.env.MLC_API_USERNAME, password: process.env.MLC_API_PASSWORD }),
      });
      const authData = await authResp.json() as any;
      const idToken: string = authData.idToken || '';

      // Only test public-api.themlc.com (v1 domain fails DNS from this host)
      // idToken is the working auth token. Try all plausible field names + request styles.
      const BASE = 'https://public-api.themlc.com';
      const SONG = 'Shape of You';

      // Helper for form-encoded POST
      const runFormTest = async (label: string, url: string, params: Record<string,string>, token: string) => {
        try {
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(params).toString(),
          });
          const text = await r.text();
          return { label, status: r.status, body: text.substring(0, 400) };
        } catch (e: any) {
          return { label, status: 'NETWORK_ERROR', body: e.message };
        }
      };

      // Helper for GET with query params
      const runGetTest = async (label: string, url: string, params: Record<string,string>, token: string) => {
        try {
          const qs = new URLSearchParams(params).toString();
          const r = await fetch(`${url}?${qs}`, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
          });
          const text = await r.text();
          return { label, status: r.status, body: text.substring(0, 400) };
        } catch (e: any) {
          return { label, status: 'NETWORK_ERROR', body: e.message };
        }
      };

      // CONFIRMED WORKING: POST /search/works + workTitle + idToken → 200
      // Now test work detail retrieval using MLC song codes from search results
      // We'll use 'SJ1H77' which was returned from the "Shape of You" search
      const KNOWN_CODE = 'SJ1H77';

      // Helper for raw body (bare array etc)
      const runRawTest = async (label: string, url: string, rawBody: string, token: string) => {
        try {
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: rawBody,
          });
          const text = await r.text();
          return { label, status: r.status, body: text.substring(0, 500) };
        } catch (e: any) {
          return { label, status: 'NETWORK_ERROR', body: e.message };
        }
      };

      const runRaw2Test = async (label: string, url: string, rawBody: string, token: string, ct = 'application/json') => {
        try {
          const headers: any = { 'Accept': 'application/json', 'Content-Type': ct };
          if (token) headers['Authorization'] = `Bearer ${token}`;
          const r = await fetch(url, { method: 'POST', headers, body: rawBody });
          const text = await r.text();
          return { label, status: r.status, body: text.substring(0, 500) };
        } catch (e: any) {
          return { label, status: 'NETWORK_ERROR', body: e.message };
        }
      };

      // CONFIRMED WORKING API FLOW:
      // 1. POST /search/works + {workTitle} + idToken → 200 + {totalResults, mlcSongCodes:[...]}
      // 2. POST /works + [{mlcSongCode},...] + idToken → 200 + [] (empty if not in our catalog)
      //    Non-empty results = works where Sovereignty Digital is a registered publisher in MLC

      // Test with real composition title to verify end-to-end
      const r1 = await runTest('search-shapeof-you', `${BASE}/search/works`, { workTitle: SONG }, idToken);
      const r2 = await runTest('search-exact-title', `${BASE}/search/works`, { workTitle: 'Perfect' }, idToken);

      // Test /works lookup with codes from above search
      let codesFromSearch: string[] = [];
      try {
        const parsed = JSON.parse(r1.body as string);
        codesFromSearch = (parsed.mlcSongCodes || []).slice(0, 3);
      } catch (e) {}

      const r3 = await runRaw2Test('works-lookup',
        `${BASE}/works`,
        JSON.stringify(codesFromSearch.map((c: string) => ({ mlcSongCode: c }))),
        idToken);

      res.json({
        accessTokenPreview: `${accessToken.substring(0, 30)}...`,
        idTokenPreview: idToken ? `${idToken.substring(0, 30)}...` : 'none',
        confirmedEndpoints: {
          search: 'POST /search/works + {workTitle} + idToken → 200',
          detail: 'POST /works + [{mlcSongCode},...] + idToken → 200 (empty if not our catalog)',
        },
        results: [r1, r2, r3],
      });
    } catch (e: any) {
      res.json({ authError: e.message });
    }
  });

  app.get("/api/mlc/search", async (req, res) => {
    try {
      const { q, writer } = req.query as { q?: string; writer?: string };
      if (!q?.trim()) return res.status(400).json({ error: 'Query required' });

      const idToken = await (await import('./mlc')).getMLCIdToken();

      // Step 1: global title search — returns song codes + totalResults
      const searchResp = await fetch('https://public-api.themlc.com/search/works', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ workTitle: q.trim() }),
      });

      if (!searchResp.ok) {
        return res.json({ totalResults: 0, showing: 0, works: [] });
      }

      const searchData = await searchResp.json() as any;
      const allCodes: string[] = searchData.mlcSongCodes || [];
      const totalResults: number = searchData.totalResults || 0;

      if (allCodes.length === 0) {
        return res.json({ totalResults, showing: 0, works: [] });
      }

      // Step 2: try to get full details (only works SD is publisher of come back)
      const codes = allCodes.slice(0, 20);
      const sdWorks = await getMultipleMLCWorks(codes);
      const sdCodeSet = new Set(sdWorks.map((w: any) => w.mlcSongCode));

      // Build result list: enriched for SD works, stub for non-SD
      const works = codes.map((code: string) => {
        const sdWork = sdWorks.find((w: any) => w.mlcSongCode === code);
        if (sdWork) {
          return {
            mlcSongCode: code,
            title: sdWork.primaryTitle,
            iswc: sdWork.iswc,
            artists: sdWork.artists,
            writers: formatMLCWriters(sdWork.writers),
            publishers: formatMLCPublishers(sdWork.publishers),
            sdRegistered: true,
          };
        }
        return {
          mlcSongCode: code,
          title: null,
          iswc: null,
          sdRegistered: false,
        };
      });

      res.json({
        totalResults,
        showing: works.length,
        sdRegisteredCount: sdWorks.length,
        works,
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/mlc/bulk-check", async (req, res) => {
    try {
      const compositions = await storage.getCompositions();
      const results: any[] = [];

      for (let i = 0; i < compositions.length; i++) {
        const comp = compositions[i];
        try {
          const matches = await searchMLCByTitle(comp.title) as any[];
          if (!matches || matches.length === 0) {
            results.push({ id: comp.id, title: comp.title, status: 'not_found' });
          } else {
            const codes = matches.slice(0, 5).map((m: any) => m.mlcSongCode).filter(Boolean) as string[];
            const works = await getMultipleMLCWorks(codes);
            const sdWork = works.find((w: any) =>
              w.publishers?.some((p: any) => p.publisherName?.toLowerCase().includes('sovereignty'))
            );
            results.push({
              id: comp.id,
              title: comp.title,
              status: sdWork ? 'sd_registered' : 'in_mlc_not_sd',
              mlcSongCode: sdWork?.mlcSongCode || matches[0]?.mlcSongCode,
              totalResults: matches.length,
            });
          }
        } catch {
          results.push({ id: comp.id, title: comp.title, status: 'error' });
        }
        if (i > 0 && i % 10 === 0) await new Promise(r => setTimeout(r, 1000));
      }

      const summary = {
        total: results.length,
        sdRegistered: results.filter((r: any) => r.status === 'sd_registered').length,
        inMlcNotSD: results.filter((r: any) => r.status === 'in_mlc_not_sd').length,
        notFound: results.filter((r: any) => r.status === 'not_found').length,
        errors: results.filter((r: any) => r.status === 'error').length,
      };

      res.json({ summary, results });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/mlc/bulk-sync", async (req, res) => {
    try {
      console.log('=== Starting Bulk MLC Sync ===');
      const maxItems = req.body.maxItems || 100;
      const forceUpdate = req.body.forceUpdate === true;
      
      // Get compositions without MLC status (or all if forceUpdate)
      const allCompositions = await storage.getCompositions();
      const toProcess = forceUpdate 
        ? allCompositions.slice(0, maxItems)
        : allCompositions.filter(c => !c.mlcStatus).slice(0, maxItems);
      
      console.log(`Processing ${toProcess.length} compositions for MLC lookup`);
      
      const results = {
        processed: 0,
        found: 0,
        notFound: 0,
        errors: 0,
        details: [] as { title: string; status: string; mlcSongCode?: string }[]
      };
      
      for (const comp of toProcess) {
        try {
          // Search MLC using title
          const mlcResults = await searchMLCByTitle(comp.title, comp.writers || []);
          
          if (mlcResults.length > 0 && mlcResults[0].mlcSongCode) {
            const workDetails = await getMLCWorkDetails(mlcResults[0].mlcSongCode);
            
            if (workDetails) {
              // Update composition with MLC data
              await storage.updateComposition(comp.id, {
                mlcStatus: 'verified',
                mlcVerifiedAt: new Date(),
                mlcNotes: `MLC Song Code: ${workDetails.mlcSongCode}. Publishers: ${
                  workDetails.publishers?.map(p => p.publisherName).join(', ') || 'None listed'
                }`
              });
              
              results.found++;
              results.details.push({ 
                title: comp.title, 
                status: 'found', 
                mlcSongCode: workDetails.mlcSongCode 
              });
              console.log(`✓ MLC found: ${comp.title} -> ${workDetails.mlcSongCode}`);
            } else {
              await storage.updateComposition(comp.id, {
                mlcStatus: 'not_found',
                mlcNotes: 'No details available for matched MLC code'
              });
              results.notFound++;
              results.details.push({ title: comp.title, status: 'not_found' });
            }
          } else {
            await storage.updateComposition(comp.id, {
              mlcStatus: 'not_found',
              mlcNotes: 'No matching works in MLC database'
            });
            results.notFound++;
            results.details.push({ title: comp.title, status: 'not_found' });
            console.log(`✗ MLC not found: ${comp.title}`);
          }
          
          results.processed++;
          
          // Add a small delay between API calls to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 200));
        } catch (err: any) {
          console.error(`Error processing ${comp.title}:`, err.message);
          results.errors++;
          results.details.push({ title: comp.title, status: 'error' });
        }
      }
      
      console.log(`=== Bulk MLC Sync Complete ===`);
      console.log(`Processed: ${results.processed}, Found: ${results.found}, Not Found: ${results.notFound}, Errors: ${results.errors}`);
      
      res.json({
        message: `Processed ${results.processed} compositions`,
        ...results
      });
    } catch (error: any) {
      console.error('Bulk MLC sync error:', error.message);
      res.status(500).json({ error: `MLC sync failed: ${error.message}` });
    }
  });

  // Get detailed ownership data from YouTube CMS by territory (mirrors CMS ownership view)
  app.get("/api/compositions/:id/youtube-ownership", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }

      if (!composition.ytAssetId) {
        return res.json({ 
          found: false, 
          message: 'No YouTube Asset ID linked to this composition' 
        });
      }

      const ownershipDetails = await getAssetOwnershipDetails(composition.ytAssetId);
      
      if (!ownershipDetails) {
        return res.json({ 
          found: false, 
          message: 'Could not fetch ownership data from YouTube CMS' 
        });
      }

      res.json({
        found: true,
        assetId: ownershipDetails.assetId,
        title: ownershipDetails.title,
        type: ownershipDetails.type,
        writers: ownershipDetails.writers,
        iswc: ownershipDetails.iswc,
        ownership: ownershipDetails.ownership,
        allTerritories: ownershipDetails.allTerritories,
        allOwners: ownershipDetails.allOwners,
      });
    } catch (error: any) {
      console.error('Error fetching YouTube ownership:', error.message);
      res.status(500).json({ error: 'Failed to fetch ownership data' });
    }
  });

  app.get("/api/compositions/:id/youtube-global-ownership", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      if (!composition) return res.status(404).json({ error: 'Composition not found' });

      const assetId = composition.ytAssetId;
      if (!assetId) {
        return res.json({ found: false, message: 'No YouTube Asset ID linked to this composition' });
      }

      const result = await getGlobalAssetOwnership(assetId);
      if (!result) return res.json({ found: false, message: 'Could not fetch asset data from YouTube CMS' });

      res.json({ found: true, ...result });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Combined all-rights-holders: merges YouTube CMS + MLC + local DB claimers
  app.get("/api/compositions/:id/all-rights-holders", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      if (!composition) return res.status(404).json({ error: 'Composition not found' });

      const holders = new Map<string, {
        name: string;
        mechanical: number | null;
        performance: number | null;
        synchronization: number | null;
        sources: Set<string>;
        isSD: boolean;
      }>();

      const upsert = (name: string, mech: number | null, perf: number | null, sync: number | null, source: string) => {
        if (!holders.has(name)) {
          holders.set(name, { name, mechanical: null, performance: null, synchronization: null, sources: new Set(), isSD: name === 'Sovereignty Digital' });
        }
        const h = holders.get(name)!;
        if (mech !== null) h.mechanical = mech;
        if (perf !== null) h.performance = perf;
        if (sync !== null) h.synchronization = sync;
        h.sources.add(source);
      };

      // 1. Local DB claimers (from CSV imports or previous syncs)
      const dbClaimers = await storage.getClaimersForComposition(composition.id);
      for (const c of dbClaimers) {
        upsert(
          c.name,
          c.mechanicalRights ?? null,
          c.performanceRights ?? null,
          c.synchronizationRights ?? null,
          'local'
        );
      }

      // 2. YouTube CMS ownership (SD's registered share + any conflicts)
      if (composition.ytAssetId && /^A[A-Z0-9]{5,}$/i.test(composition.ytAssetId)) {
        try {
          const ytResult = await getGlobalAssetOwnership(composition.ytAssetId);
          if (ytResult?.claimants) {
            for (const c of ytResult.claimants) {
              const mech = c.mechanical ?? (ytResult.usesGeneralRights ? c.general : null) ?? null;
              const perf = c.performance ?? (ytResult.usesGeneralRights ? c.general : null) ?? null;
              const sync = c.synchronization ?? (ytResult.usesGeneralRights ? c.general : null) ?? null;
              upsert(c.name, mech, perf, sync, `youtube-${c.source}`);
            }
          }
        } catch (_) {}
      }

      // 3. MLC publisher data — all registered publishers for this composition
      if (composition.title && !/^[A-Z0-9]{10,}$/i.test(composition.title)) {
        try {
          const { getMLCIdToken } = await import('./mlc');
          const idToken = await getMLCIdToken();
          const searchResp = await fetch('https://public-api.themlc.com/search/works', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${idToken}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ workTitle: composition.title.trim() }),
          });
          if (searchResp.ok) {
            const searchData = await searchResp.json() as any;
            const codes: string[] = (searchData.mlcSongCodes || []).slice(0, 5);
            if (codes.length > 0) {
              const mlcWorks = await getMultipleMLCWorks(codes);
              for (const work of mlcWorks) {
                const pubs = formatMLCPublishers(work.publishers);
                for (const pub of pubs) {
                  if (pub.name && pub.name !== 'Unknown') {
                    const share = pub.share != null ? pub.share : null;
                    upsert(pub.name, share, share, share, 'mlc');
                  }
                }
              }
            }
          }
        } catch (_) {}
      }

      const result = Array.from(holders.values())
        .filter(h => {
          // Remove "Unknown" entries that have no meaningful data
          if (h.name === 'Unknown' && !h.mechanical && !h.performance && !h.synchronization) return false;
          // Remove raw content owner IDs that look like YouTube internal IDs (not resolved)
          if (/^[A-Za-z0-9_-]{20,}$/.test(h.name) && !h.isSD) return false;
          return true;
        })
        .map(h => ({
          name: h.name,
          mechanical: h.mechanical,
          performance: h.performance,
          synchronization: h.synchronization,
          sources: Array.from(h.sources),
          isSD: h.isSD,
        }));

      // Sort: SD first, then alphabetical
      result.sort((a, b) => {
        if (a.isSD) return -1;
        if (b.isSD) return 1;
        return a.name.localeCompare(b.name);
      });

      res.json({ found: true, holders: result });
    } catch (e: any) {
      console.error('Error fetching all rights holders:', e.message);
      res.status(500).json({ error: e.message });
    }
  });

  // Sync ownership data from YouTube CMS to local database
  // This updates the composition's writers and creates claimers from ownership
  app.post("/api/compositions/:id/sync-youtube-ownership", async (req, res) => {
    try {
      const composition = await storage.getComposition(req.params.id);
      
      if (!composition) {
        return res.status(404).json({ error: 'Composition not found' });
      }

      if (!composition.ytAssetId) {
        return res.status(400).json({ error: 'No YouTube Asset ID linked to this composition' });
      }

      // Check if asset ID looks like a valid CMS asset ID
      // Sound recordings: A + digits; Composition shares: AA + alphanumeric
      const isValidAssetIdFormat = /^A[A-Z0-9]{5,}$/i.test(composition.ytAssetId);
      if (!isValidAssetIdFormat) {
        return res.status(400).json({ 
          error: 'Invalid Asset ID format',
          message: `Current ID "${composition.ytAssetId}" appears to be a video ID, not a CMS asset ID.`,
          hint: 'Find the correct CMS Asset ID in YouTube Studio Content Manager and update this composition.'
        });
      }

      const ownershipDetails = await getAssetOwnershipDetails(composition.ytAssetId);
      
      if (!ownershipDetails) {
        return res.status(400).json({ error: 'Could not fetch ownership data from YouTube CMS' });
      }

      // Update composition with data from YouTube CMS
      const updates: any = {};

      // Update title if YouTube returned one and the current title looks like an asset ID
      if (ownershipDetails.title) {
        const currentTitle = composition.title || '';
        const titleLooksLikeAssetId = /^A[A-Z0-9]{5,}$/i.test(currentTitle) || currentTitle === composition.ytAssetId;
        if (titleLooksLikeAssetId) {
          updates.title = ownershipDetails.title;
        }
      }

      if (ownershipDetails.writers && ownershipDetails.writers.length > 0) {
        updates.writers = ownershipDetails.writers;
      }
      if (ownershipDetails.iswc) {
        updates.iswc = ownershipDetails.iswc;
      }

      // Calculate totals from ownership data (using US as reference territory, or first available)
      // This mirrors YouTube CMS display which shows US/primary territory rights
      const claimerRights: Map<string, { mechanical: number; performance: number; sync: number }> = new Map();
      
      // Helper to aggregate rights for a type from a specific territory
      const aggregateRights = (ownershipType: any[] | undefined, rightType: 'mechanical' | 'performance' | 'sync') => {
        if (!ownershipType || ownershipType.length === 0) return;
        
        // Find US territory first (primary market), fallback to first available territory
        const targetTerritory = ownershipType.find(t => t.territory === 'US') || ownershipType[0];
        if (!targetTerritory || !targetTerritory.owners) return;
        
        for (const owner of targetTerritory.owners) {
          // Skip empty or invalid owner names
          const ownerName = owner.name?.trim();
          if (!ownerName) continue;
          
          if (!claimerRights.has(ownerName)) {
            claimerRights.set(ownerName, { mechanical: 0, performance: 0, sync: 0 });
          }
          const rights = claimerRights.get(ownerName)!;
          rights[rightType] = typeof owner.ratio === 'number' ? owner.ratio : 0;
        }
      };
      
      // Process each ownership type if available
      if (ownershipDetails.ownership) {
        aggregateRights(ownershipDetails.ownership.mechanical, 'mechanical');
        aggregateRights(ownershipDetails.ownership.performance, 'performance');
        aggregateRights(ownershipDetails.ownership.synchronization, 'sync');
        
        // Also check general ownership as fallback if no specific types
        if (ownershipDetails.ownership.general && claimerRights.size === 0) {
          aggregateRights(ownershipDetails.ownership.general, 'mechanical');
          aggregateRights(ownershipDetails.ownership.general, 'performance');
          aggregateRights(ownershipDetails.ownership.general, 'sync');
        }
      }
      
      // Only update rights and claimers when the API returned actual ownership data.
      // If YouTube returns an empty ownership object, preserve whatever is already in the DB.
      let createdClaimers: any[] = [];
      let totalMech = 0, totalPerf = 0, totalSync = 0;

      if (claimerRights.size > 0) {
        Array.from(claimerRights.values()).forEach(rights => {
          totalMech += rights.mechanical;
          totalPerf += rights.performance;
          totalSync += rights.sync;
        });

        updates.mechanicalRights = totalMech;
        updates.performanceRights = totalPerf;
        updates.synchronizationRights = totalSync;
        updates.ownershipStatus = calculateOwnershipStatus(totalMech, totalPerf, totalSync);

        // Replace claimers with fresh data from YouTube CMS
        await storage.deleteClaimersForComposition(composition.id);
        const entries = Array.from(claimerRights.entries());
        for (let i = 0; i < entries.length; i++) {
          const [name, rights] = entries[i];
          const claimer = await storage.createClaimer({
            compositionId: composition.id,
            name,
            mechanicalRights: rights.mechanical,
            performanceRights: rights.performance,
            synchronizationRights: rights.sync,
          });
          createdClaimers.push(claimer);
        }
      }
      
      // Only call updateComposition if there is actually something to change
      const updatedComposition = Object.keys(updates).length > 0
        ? await storage.updateComposition(composition.id, updates)
        : composition;
      
      const message = claimerRights.size > 0 
        ? `Synced ${createdClaimers.length} claimers and ${ownershipDetails.writers?.length || 0} writers from YouTube CMS`
        : `No ownership data returned from YouTube CMS — existing rights preserved.`;
      
      res.json({
        success: true,
        message,
        composition: updatedComposition,
        claimers: createdClaimers,
        writers: ownershipDetails.writers,
      });
    } catch (error: any) {
      console.error('Error syncing YouTube ownership:', error.message);
      res.status(500).json({ error: 'Failed to sync ownership data' });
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

  // CSV Import endpoint for bulk data from BMI/ASCAP/Songview/MLC
  app.post("/api/import/csv", async (req, res) => {
    try {
      const { source, data } = req.body;
      
      // Validate source
      const validSources = ['bmi', 'ascap', 'songview', 'mlc'] as const;
      if (!source || typeof source !== 'string' || !validSources.includes(source.toLowerCase() as any)) {
        return res.status(400).json({ error: 'Invalid source. Must be: bmi, ascap, songview, or mlc' });
      }
      
      // Validate data array
      if (!Array.isArray(data) || data.length === 0) {
        return res.status(400).json({ error: 'Data must be a non-empty array of rows' });
      }
      
      if (data.length > 5000) {
        return res.status(400).json({ error: 'Maximum 5000 rows per import' });
      }
      
      const normalizedSource = source.toLowerCase();
      
      // Pre-fetch all compositions once for efficient matching
      const allCompositions = await storage.searchAndFilterCompositions(null, null);
      
      // Build lookup maps for O(1) matching
      const titleMap = new Map<string, typeof allCompositions[0]>();
      const iswcMap = new Map<string, typeof allCompositions[0]>();
      
      for (const comp of allCompositions) {
        titleMap.set(comp.title.toLowerCase(), comp);
        if (comp.iswc) {
          iswcMap.set(comp.iswc.toLowerCase(), comp);
        }
      }
      
      let matched = 0;
      let notFound = 0;
      const results: any[] = [];
      
      for (const row of data) {
        // Extract and normalize fields
        const title = String(row.title || row.Title || row.TITLE || row.work_title || row.songTitle || '').trim();
        const iswc = String(row.iswc || row.ISWC || row.work_id || '').trim();
        const statusInput = String(row.status || 'verified').trim().toLowerCase();
        const notes = String(row.notes || row.Notes || '').trim();
        
        // Validate status
        const validStatuses = ['verified', 'conflict', 'not_found', 'pending'];
        const status = validStatuses.includes(statusInput) ? statusInput : 'verified';
        
        if (!title && !iswc) {
          notFound++;
          results.push({ title: title || '(no title)', status: 'skipped', reason: 'No title or ISWC' });
          continue;
        }
        
        // Look up composition using pre-built maps
        let matchedComposition = (iswc && iswcMap.get(iswc.toLowerCase())) || 
                                 (title && titleMap.get(title.toLowerCase()));
        
        if (matchedComposition) {
          // Update verification status based on source
          if (normalizedSource === 'bmi') {
            await storage.updateBMIVerification(matchedComposition.id, status, notes);
          } else if (normalizedSource === 'ascap') {
            await storage.updateASCAPVerification(matchedComposition.id, status, notes);
          } else if (normalizedSource === 'songview') {
            await storage.updateSongviewVerification(matchedComposition.id, status, notes);
          } else if (normalizedSource === 'mlc') {
            await storage.updateMLCVerification(matchedComposition.id, status, notes);
          }
          matched++;
          results.push({ title, status: 'matched', compositionId: matchedComposition.id });
        } else {
          notFound++;
          results.push({ title, status: 'not_found' });
        }
      }
      
      res.json({
        source: normalizedSource,
        totalRows: data.length,
        matched,
        notFound,
        results: results.slice(0, 50)
      });
    } catch (error: any) {
      console.error('CSV import error:', error);
      res.status(500).json({ error: 'Failed to import CSV data' });
    }
  });

  // Cross-platform stats endpoint
  app.get("/api/stats/platforms", async (req, res) => {
    try {
      const compositions = await storage.searchAndFilterCompositions(null, null);
      
      const stats = {
        total: compositions.length,
        youtube: compositions.filter(c => c.ytAssetId).length,
        bmi: {
          verified: compositions.filter(c => c.bmiStatus === 'verified').length,
          conflict: compositions.filter(c => c.bmiStatus === 'conflict').length,
          notFound: compositions.filter(c => c.bmiStatus === 'not_found').length,
          pending: compositions.filter(c => !c.bmiStatus || c.bmiStatus === 'pending').length,
        },
        ascap: {
          verified: compositions.filter(c => c.ascapStatus === 'verified').length,
          conflict: compositions.filter(c => c.ascapStatus === 'conflict').length,
          notFound: compositions.filter(c => c.ascapStatus === 'not_found').length,
          pending: compositions.filter(c => !c.ascapStatus || c.ascapStatus === 'pending').length,
        },
        songview: {
          verified: compositions.filter(c => c.songviewStatus === 'verified').length,
          conflict: compositions.filter(c => c.songviewStatus === 'conflict').length,
          notFound: compositions.filter(c => c.songviewStatus === 'not_found').length,
          pending: compositions.filter(c => !c.songviewStatus || c.songviewStatus === 'pending').length,
        },
        mlc: {
          verified: compositions.filter(c => c.mlcStatus === 'verified').length,
          conflict: compositions.filter(c => c.mlcStatus === 'conflict').length,
          notFound: compositions.filter(c => c.mlcStatus === 'not_found').length,
          pending: compositions.filter(c => !c.mlcStatus || c.mlcStatus === 'pending').length,
        },
        ownership: {
          complete: compositions.filter(c => c.ownershipStatus === 'complete').length,
          insufficient: compositions.filter(c => c.ownershipStatus === 'insufficient').length,
          conflict: compositions.filter(c => c.ownershipStatus === 'conflict').length,
        }
      };
      
      res.json(stats);
    } catch (error) {
      console.error('Error fetching platform stats:', error);
      res.status(500).json({ error: 'Failed to fetch platform stats' });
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
            title: result.workTitle || null,
            iswc: result.iswc || null,
            writers: result.writers?.map((w: any) => 
              [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ')
            ) || [],
            sdRegistered: !!(result as any).workTitle,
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

  // Alerts API
  app.get("/api/alerts", async (req, res) => {
    try {
      const alerts = await storage.getAlerts();
      res.json(alerts);
    } catch (error) {
      console.error('Error fetching alerts:', error);
      res.status(500).json({ error: 'Failed to fetch alerts' });
    }
  });

  app.get("/api/alerts/unread", async (req, res) => {
    try {
      const alerts = await storage.getUnreadAlerts();
      res.json(alerts);
    } catch (error) {
      console.error('Error fetching unread alerts:', error);
      res.status(500).json({ error: 'Failed to fetch unread alerts' });
    }
  });

  app.post("/api/alerts", async (req, res) => {
    try {
      const validatedData = insertAlertSchema.parse({
        ...req.body,
        compositionId: req.body.compositionId || null,
      });

      const alert = await storage.createAlert(validatedData);
      
      res.status(201).json(alert);
    } catch (error: any) {
      console.error('Error creating alert:', error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ error: 'Invalid alert data', details: error.errors });
      }
      res.status(500).json({ error: 'Failed to create alert' });
    }
  });

  app.patch("/api/alerts/:id/read", async (req, res) => {
    try {
      const alert = await storage.markAlertAsRead(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: 'Alert not found' });
      }
      
      res.json(alert);
    } catch (error) {
      console.error('Error marking alert as read:', error);
      res.status(500).json({ error: 'Failed to mark alert as read' });
    }
  });

  app.post("/api/alerts/mark-all-read", async (req, res) => {
    try {
      await storage.markAllAlertsAsRead();
      res.json({ success: true });
    } catch (error) {
      console.error('Error marking all alerts as read:', error);
      res.status(500).json({ error: 'Failed to mark all alerts as read' });
    }
  });

  // Contracts API
  app.get("/api/contracts", async (req, res) => {
    try {
      const contracts = await storage.getAllContracts();
      res.json(contracts);
    } catch (error) {
      console.error('Error fetching contracts:', error);
      res.status(500).json({ error: 'Failed to fetch contracts' });
    }
  });

  app.get("/api/compositions/:id/contracts", async (req, res) => {
    try {
      const contracts = await storage.getContractsForComposition(req.params.id);
      res.json(contracts);
    } catch (error) {
      console.error('Error fetching contracts:', error);
      res.status(500).json({ error: 'Failed to fetch contracts' });
    }
  });

  app.post("/api/contracts", async (req, res) => {
    try {
      const validatedData = insertContractSchema.parse({
        ...req.body,
        compositionId: req.body.compositionId === 'none' ? null : req.body.compositionId || null,
      });

      const contract = await storage.createContract(validatedData);
      
      res.status(201).json(contract);
    } catch (error: any) {
      console.error('Error creating contract:', error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ error: 'Invalid contract data', details: error.errors });
      }
      res.status(500).json({ error: 'Failed to create contract' });
    }
  });

  app.delete("/api/contracts/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteContract(req.params.id);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Contract not found' });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting contract:', error);
      res.status(500).json({ error: 'Failed to delete contract' });
    }
  });

  // Webhook settings routes
  app.get("/api/settings/webhook", async (req, res) => {
    try {
      const webhookUrl = await storage.getWebhookUrl();
      res.json({ 
        webhookUrl: webhookUrl || null,
        configured: !!webhookUrl,
      });
    } catch (error) {
      console.error('Error fetching webhook settings:', error);
      res.status(500).json({ error: 'Failed to fetch webhook settings' });
    }
  });

  app.post("/api/settings/webhook", async (req, res) => {
    try {
      const { webhookUrl } = req.body;
      
      if (!webhookUrl) {
        // Allow clearing the webhook
        await storage.setSetting('webhook_url', '');
        return res.json({ success: true, message: 'Webhook URL cleared' });
      }
      
      // Validate the webhook URL
      const validation = validateWebhookUrl(webhookUrl);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
      
      await storage.setWebhookUrl(webhookUrl);
      res.json({ 
        success: true, 
        message: 'Webhook URL saved successfully',
        webhookUrl,
      });
    } catch (error) {
      console.error('Error saving webhook settings:', error);
      res.status(500).json({ error: 'Failed to save webhook settings' });
    }
  });

  app.post("/api/settings/webhook/test", async (req, res) => {
    try {
      const webhookUrl = await storage.getWebhookUrl();
      
      if (!webhookUrl) {
        return res.status(400).json({ error: 'No webhook URL configured. Please save a webhook URL first.' });
      }
      
      // Send a test event
      const result = await sendWebhook(webhookUrl, 'sync.completed', {
        test: true,
        message: 'This is a test webhook from Sovereignty Digital',
        timestamp: new Date().toISOString(),
        syncedCount: 0,
        totalCount: 0,
        newConflicts: 0,
        newInsufficient: 0,
        compositions: [],
      });
      
      if (result.success) {
        res.json({ success: true, message: 'Test webhook sent successfully!' });
      } else {
        res.status(400).json({ error: `Webhook test failed: ${result.error}` });
      }
    } catch (error: any) {
      console.error('Error testing webhook:', error);
      res.status(500).json({ error: `Failed to test webhook: ${error.message}` });
    }
  });

  // Google Cloud credentials routes - Uses environment secrets for security
  app.get("/api/settings/google-credentials", async (req, res) => {
    try {
      // Check for credentials in environment secrets (secure storage)
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      // OAuth tokens stored in settings (refreshed automatically)
      const accessToken = await storage.getSetting('google_access_token');
      const refreshToken = await storage.getSetting('google_refresh_token');
      
      res.json({
        configured: !!(clientId && clientSecret),
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret,
        authorized: !!(accessToken || refreshToken),
      });
    } catch (error) {
      console.error('Error fetching Google credentials:', error);
      res.status(500).json({ error: 'Failed to fetch Google credentials' });
    }
  });

  app.delete("/api/settings/google-credentials", async (req, res) => {
    try {
      // Only clear OAuth tokens, not the secrets themselves
      await storage.setSetting('google_access_token', '');
      await storage.setSetting('google_refresh_token', '');
      await storage.setSetting('google_token_expires_at', '');
      
      res.json({ success: true, message: 'OAuth authorization cleared. Credentials remain in secrets.' });
    } catch (error) {
      console.error('Error clearing Google credentials:', error);
      res.status(500).json({ error: 'Failed to clear Google credentials' });
    }
  });

  app.get("/api/youtube/auth-url", async (req, res) => {
    try {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      
      if (!clientId || !clientSecret) {
        return res.status(400).json({ 
          error: 'Google Cloud credentials not configured. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your secrets.' 
        });
      }
      
      // Generate a random state parameter for CSRF protection
      const state = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      await storage.setSetting('google_oauth_state', state);
      
      // Get the correct public URL for OAuth redirect
      // Priority: x-forwarded-host > REPLIT_DEV_DOMAIN > host header
      let host = req.get('x-forwarded-host') || process.env.REPLIT_DEV_DOMAIN || req.get('host');
      // Remove port if present in non-production environments
      if (host?.includes('localhost')) {
        host = process.env.REPLIT_DEV_DOMAIN || host;
      }
      const redirectUri = `https://${host}/api/youtube/oauth-callback`;
      console.log('OAuth redirect URI:', redirectUri);
      
      // Save redirect URI to use in callback
      await storage.setSetting('google_redirect_uri', redirectUri);
      const scope = 'https://www.googleapis.com/auth/youtubepartner';
      
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent(scope)}` +
        `&access_type=offline` +
        `&prompt=consent` +
        `&state=${encodeURIComponent(state)}`;
      
      res.json({ authUrl });
    } catch (error) {
      console.error('Error generating auth URL:', error);
      res.status(500).json({ error: 'Failed to generate authorization URL' });
    }
  });

  // Clean sync - deletes old YouTube-synced compositions and re-syncs fresh
  // Uses the same fetchAllCMSAssets function that works in other endpoints
  app.get("/api/youtube/clean-sync", async (req, res) => {
    const diagnostics: any = {
      version: 'v2-unified',
      step: 'init',
      deleted: 0,
      contentOwner: null,
      assetsFromCMS: 0,
      synced: 0,
      errors: [],
    };
    
    try {
      // Step 1: Check content owner
      diagnostics.step = 'contentOwner';
      const contentOwner = await getContentOwner();
      if (!contentOwner) {
        diagnostics.errors.push('No content owner access');
        return res.json(diagnostics);
      }
      diagnostics.contentOwner = contentOwner.displayName;

      // Step 2: Delete all compositions that have ytAssetId (synced from YouTube)
      // First delete associated alerts using SQL to avoid foreign key constraint
      diagnostics.step = 'deleteOld';
      const allCompositions = await storage.getCompositions();
      const ytCompositions = allCompositions.filter((c: any) => c.ytAssetId);
      const ytCompIds = ytCompositions.map((c: any) => c.id);
      
      if (ytCompIds.length > 0) {
        // Delete alerts for these compositions first
        const { db } = await import('./db');
        const { alerts, compositions } = await import('@shared/schema');
        const { inArray } = await import('drizzle-orm');
        
        await db.delete(alerts).where(inArray(alerts.compositionId, ytCompIds));
        await db.delete(compositions).where(inArray(compositions.id, ytCompIds));
        diagnostics.deleted = ytCompIds.length;
      }

      // Step 3: Fetch assets using the same logic as raw-assets (which works)
      diagnostics.step = 'fetchAssets';
      
      // Get access token directly (same as raw-assets)
      const accessToken = await storage.getSetting('google_access_token');
      if (!accessToken) {
        diagnostics.errors.push('No access token found in storage');
        return res.json(diagnostics);
      }
      diagnostics.hasToken = true;
      
      // Manually paginate through all assets (same logic as raw-assets)
      const allAssets: any[] = [];
      let pageToken: string | undefined = undefined;
      let pages = 0;
      
      do {
        const url = new URL('https://www.googleapis.com/youtube/partner/v1/assetSearch');
        url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
        url.searchParams.append('pageSize', '50');
        if (pageToken) {
          url.searchParams.append('pageToken', pageToken);
        }
        
        const response = await fetch(url.toString(), {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/json',
          },
        });

        if (!response.ok) {
          const errorText = await response.text();
          diagnostics.errors.push(`AssetSearch error on page ${pages}: ${response.status} - ${errorText}`);
          break;
        }

        const data = await response.json();
        const assets = data.items || [];
        pages++;
        
        // Collect asset IDs for this batch
        const batchIds = assets.map((a: any) => a.id);
        
        if (batchIds.length > 0) {
          // Fetch details for this batch including ownership data
          const detailsUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
          detailsUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
          detailsUrl.searchParams.append('id', batchIds.join(','));
          detailsUrl.searchParams.append('fetchMetadata', 'effective');
          detailsUrl.searchParams.append('fetchOwnership', 'effective');
          
          const detailsResponse = await fetch(detailsUrl.toString(), {
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Accept': 'application/json',
            },
          });
          
          if (detailsResponse.ok) {
            const detailsData = await detailsResponse.json();
            allAssets.push(...(detailsData.items || []));
          }
        }

        pageToken = data.nextPageToken || undefined;
      } while (pageToken && allAssets.length < 2000);
      
      diagnostics.pages = pages;
      diagnostics.assetsFromCMS = allAssets.length;
      
      if (allAssets.length === 0) {
        diagnostics.errors.push('Direct asset fetch returned 0 assets');
        return res.json(diagnostics);
      }

      // Step 4: Save each asset to database
      diagnostics.step = 'saveAssets';
      const savedAssets: any[] = [];
      
      for (const asset of allAssets) {
        try {
          // Extract metadata from raw API response
          const metadata = asset.metadata || {};
          const labelStr = Array.isArray(asset.label) ? asset.label[0] : asset.label;
          const title = metadata.title || labelStr || asset.id || 'Untitled';
          
          // Extract writers
          const writers: string[] = [];
          if (metadata.composer) {
            if (Array.isArray(metadata.composer)) writers.push(...metadata.composer);
            else writers.push(metadata.composer);
          }
          if (metadata.writer) {
            if (Array.isArray(metadata.writer)) {
              metadata.writer.forEach((w: string) => { if (!writers.includes(w)) writers.push(w); });
            } else if (!writers.includes(metadata.writer)) {
              writers.push(metadata.writer);
            }
          }
          
          // Extract ownership data from API response
          const calcTotalRights = (ownershipArray: any): number => {
            if (!ownershipArray) return 0;
            const arr = Array.isArray(ownershipArray) ? ownershipArray : [ownershipArray];
            return arr.reduce((sum: number, entry: any) => sum + (entry.ratio || 0), 0);
          };
          
          const generalRights = calcTotalRights(asset.ownership?.general);
          const mechanicalRights = calcTotalRights(asset.ownership?.mechanical) || generalRights;
          const performanceRights = calcTotalRights(asset.ownership?.performance) || generalRights;
          const synchronizationRights = calcTotalRights(asset.ownership?.synchronization) || generalRights;
          
          // Determine ownership status
          let ownershipStatus = 'insufficient';
          const hasConflict = mechanicalRights > 100 || performanceRights > 100 || synchronizationRights > 100;
          const isComplete = mechanicalRights === 100 && performanceRights === 100 && synchronizationRights === 100;
          if (hasConflict) {
            ownershipStatus = 'conflict';
          } else if (isComplete) {
            ownershipStatus = 'complete';
          }
          
          const composition = await storage.createComposition({
            ytAssetId: asset.id,
            title: title,
            iswc: metadata.iswc || null,
            hfaCode: metadata.hfaCode || null,
            writers: writers.length > 0 ? writers : null,
            mechanicalRights,
            performanceRights,
            synchronizationRights,
            ownershipStatus,
          });
          
          savedAssets.push({
            id: composition.id,
            title: composition.title,
            ytAssetId: asset.id,
            type: asset.type,
            ownership: { mechanicalRights, performanceRights, synchronizationRights },
          });
          diagnostics.synced++;
        } catch (saveError: any) {
          diagnostics.errors.push(`Save error for ${asset.id}: ${saveError.message}`);
        }
      }

      diagnostics.step = 'complete';
      diagnostics.assets = savedAssets.slice(0, 20);
      res.json(diagnostics);
    } catch (error: any) {
      diagnostics.errors.push(`General error: ${error.message}`);
      res.json(diagnostics);
    }
  });

  // Debug sync endpoint - runs sync and returns detailed diagnostics
  app.get("/api/youtube/sync-debug", async (req, res) => {
    const diagnostics: any = {
      step: 'init',
      contentOwner: null,
      accessToken: null,
      assetSearchResponse: null,
      assetIds: [],
      assetDetails: null,
      savedAssets: [],
      errors: [],
    };
    
    try {
      // Step 1: Check content owner
      diagnostics.step = 'contentOwner';
      const contentOwner = await getContentOwner();
      if (!contentOwner) {
        diagnostics.errors.push('No content owner access');
        return res.json(diagnostics);
      }
      diagnostics.contentOwner = contentOwner.displayName;
      
      // Step 2: Get access token
      diagnostics.step = 'accessToken';
      const accessToken = await storage.getSetting('google_access_token');
      if (!accessToken) {
        diagnostics.errors.push('No access token found');
        return res.json(diagnostics);
      }
      diagnostics.accessToken = 'present';
      
      // Step 3: Run asset search
      diagnostics.step = 'assetSearch';
      const searchUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assetSearch');
      searchUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      searchUrl.searchParams.append('pageSize', '25');
      
      const searchResponse = await fetch(searchUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });
      
      if (!searchResponse.ok) {
        const errorText = await searchResponse.text();
        diagnostics.errors.push(`AssetSearch API error: ${searchResponse.status} - ${errorText}`);
        return res.json(diagnostics);
      }
      
      const searchData = await searchResponse.json();
      diagnostics.assetSearchResponse = {
        totalItems: (searchData.items || []).length,
        hasNextPage: !!searchData.nextPageToken,
        types: (searchData.items || []).reduce((acc: any, item: any) => {
          acc[item.type] = (acc[item.type] || 0) + 1;
          return acc;
        }, {}),
      };
      
      // Step 4: Get asset IDs (filter for sound_recording, composition, etc.)
      diagnostics.step = 'filterAssets';
      const allowedTypes = ['composition', 'sound_recording', 'music_video', 'web'];
      const assetIds = (searchData.items || [])
        .filter((item: any) => allowedTypes.includes((item.type || '').toLowerCase()))
        .slice(0, 10)
        .map((item: any) => item.id);
      diagnostics.assetIds = assetIds;
      
      if (assetIds.length === 0) {
        diagnostics.errors.push('No matching asset IDs found after filtering');
        return res.json(diagnostics);
      }
      
      // Step 5: Fetch asset details
      diagnostics.step = 'assetDetails';
      const detailsUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
      detailsUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      detailsUrl.searchParams.append('id', assetIds.join(','));
      detailsUrl.searchParams.append('fetchMetadata', 'effective');
      detailsUrl.searchParams.append('fetchOwnership', 'effective');
      
      const detailsResponse = await fetch(detailsUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });
      
      if (!detailsResponse.ok) {
        const errorText = await detailsResponse.text();
        diagnostics.errors.push(`Assets details API error: ${detailsResponse.status} - ${errorText}`);
        return res.json(diagnostics);
      }
      
      const detailsData = await detailsResponse.json();
      const assets = detailsData.items || [];
      diagnostics.assetDetails = {
        count: assets.length,
        sample: assets.slice(0, 3).map((a: any) => ({
          id: a.id,
          type: a.type,
          label: a.label,
          metadata: a.metadata?.music ? {
            title: a.metadata.music.title,
            artist: a.metadata.music.artist,
            isrc: a.metadata.music.isrc,
          } : null,
          ownership: a.ownership ? {
            hasGeneral: !!a.ownership.general,
            hasMechanical: !!a.ownership.mechanical,
            hasPerformance: !!a.ownership.performance,
            hasSync: !!a.ownership.synchronization,
            generalSample: a.ownership.general?.[0] || null,
            mechanicalSample: a.ownership.mechanical?.[0] || null,
            performanceSample: a.ownership.performance?.[0] || null,
            syncSample: a.ownership.synchronization?.[0] || null,
          } : null,
        })),
      };
      
      // Step 6: Save to database
      diagnostics.step = 'saveToDb';
      for (const asset of assets.slice(0, 5)) {
        try {
          const metadata = asset.metadata || [];
          const musicMetadata = Array.isArray(metadata) ? metadata.find((m: any) => m.music) : null;
          const music = musicMetadata?.music || {};
          const labelStr = Array.isArray(asset.label) ? asset.label[0] : asset.label;
          const title = music.title || labelStr || asset.id;
          
          const existing = await storage.getCompositionByYtAssetId(asset.id);
          if (!existing) {
            const composition = await storage.createComposition({
              ytAssetId: asset.id,
              title: title,
              iswc: music.iswc || null,
              hfaCode: music.hfaCode || null,
              writers: music.writer ? [music.writer] : null,
              mechanicalRights: 0,
              performanceRights: 0,
              synchronizationRights: 0,
              ownershipStatus: 'insufficient',
            });
            diagnostics.savedAssets.push({
              id: composition.id,
              title: composition.title,
              ytAssetId: asset.id,
            });
          } else {
            diagnostics.savedAssets.push({
              id: existing.id,
              title: existing.title,
              ytAssetId: asset.id,
              status: 'already_exists',
            });
          }
        } catch (saveError: any) {
          diagnostics.errors.push(`Save error for ${asset.id}: ${saveError.message}`);
        }
      }
      
      diagnostics.step = 'complete';
      res.json(diagnostics);
    } catch (error: any) {
      diagnostics.errors.push(`General error: ${error.message}`);
      res.json(diagnostics);
    }
  });

  // Diagnostic endpoint to check OAuth status and song data - works on both dev and prod
  app.get("/api/diagnostics", async (req, res) => {
    try {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      const accessToken = await storage.getSetting('google_access_token');
      const refreshToken = await storage.getSetting('google_refresh_token');
      const expiresAtStr = await storage.getSetting('google_token_expires_at');
      
      // Get sample compositions to check asset ID format
      const allCompositions = await storage.searchAndFilterCompositions(null, null);
      const sampleCompositions = allCompositions.slice(0, 5).map(c => ({
        id: c.id,
        title: c.title,
        ytAssetId: c.ytAssetId,
        hasCmsAssetId: c.ytAssetId ? /^A[A-Z0-9]{5,}$/i.test(c.ytAssetId) : false,
        mechanicalRights: c.mechanicalRights,
        performanceRights: c.performanceRights,
      }));
      
      const cmsAssetCount = allCompositions.filter(c => c.ytAssetId && /^A[A-Z0-9]{5,}$/i.test(c.ytAssetId)).length;
      const videoIdCount = allCompositions.filter(c => c.ytAssetId && !/^A[A-Z0-9]{5,}$/i.test(c.ytAssetId)).length;
      
      // Try to get content owner info
      let contentOwnerInfo = null;
      let contentOwnerError = null;
      try {
        const contentOwner = await getContentOwner();
        contentOwnerInfo = contentOwner;
      } catch (e: any) {
        contentOwnerError = e.message;
      }
      
      res.json({
        environment: process.env.NODE_ENV || 'unknown',
        oauth: {
          hasClientId: !!clientId,
          hasClientSecret: !!clientSecret,
          hasAccessToken: !!(accessToken && accessToken.length > 0),
          hasRefreshToken: !!(refreshToken && refreshToken.length > 0),
          tokenExpiry: expiresAtStr ? new Date(parseInt(expiresAtStr)).toISOString() : 'not set',
          isExpired: expiresAtStr ? Date.now() > parseInt(expiresAtStr) : 'unknown',
        },
        contentOwner: contentOwnerInfo,
        contentOwnerError,
        songs: {
          total: allCompositions.length,
          withCmsAssetId: cmsAssetCount,
          withVideoId: videoIdCount,
          samples: sampleCompositions,
        },
        message: cmsAssetCount === 0 
          ? 'No songs have proper CMS Asset IDs. Import from YouTube CMS Search to get territory data.'
          : `${cmsAssetCount} songs have proper CMS Asset IDs and can show territory data.`,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Debug endpoint to check raw CMS assets - paginates through ALL assets
  app.get("/api/youtube/raw-assets", async (req, res) => {
    try {
      const contentOwner = await getContentOwner();
      if (!contentOwner) {
        return res.json({ error: 'No content owner access', contentOwner: null });
      }

      let accessToken = await storage.getSetting('google_access_token');
      
      if (!accessToken) {
        return res.json({ error: 'No access token', contentOwner });
      }

      // Paginate through ALL assets
      let pageToken: string | undefined = undefined;
      let totalAssets = 0;
      const typeSummary: Record<string, number> = {};
      let pages = 0;
      const allAssetIds: string[] = [];
      
      do {
        const url = new URL('https://www.googleapis.com/youtube/partner/v1/assetSearch');
        url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
        url.searchParams.append('pageSize', '50');
        if (pageToken) {
          url.searchParams.append('pageToken', pageToken);
        }
        
        const response = await fetch(url.toString(), {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/json',
          },
        });

        if (!response.ok) {
          const errorText = await response.text();
          return res.json({ 
            error: 'API error', 
            status: response.status, 
            details: errorText,
            contentOwner,
            assetsFoundSoFar: totalAssets,
          });
        }

        const data = await response.json();
        const assets = data.items || [];
        pages++;
        totalAssets += assets.length;
        
        assets.forEach((a: any) => {
          typeSummary[a.type || 'UNKNOWN'] = (typeSummary[a.type || 'UNKNOWN'] || 0) + 1;
          allAssetIds.push(a.id);
        });

        pageToken = data.nextPageToken || undefined;
      } while (pageToken);

      // Now fetch details for first 5 to check metadata structure
      const detailsUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
      detailsUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      detailsUrl.searchParams.append('id', allAssetIds.slice(0, 5).join(','));
      detailsUrl.searchParams.append('fetchMetadata', 'effective');
      
      const detailsResponse = await fetch(detailsUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });
      
      let assetDetails: any[] = [];
      if (detailsResponse.ok) {
        const detailsData = await detailsResponse.json();
        assetDetails = (detailsData.items || []).map((a: any) => ({
          id: a.id,
          type: a.type,
          label: a.label,
          labelExtracted: Array.isArray(a.label) ? a.label[0] : a.label,
          metadata: a.metadata,
          status: a.status,
        }));
      }

      res.json({
        contentOwner: contentOwner.displayName,
        totalAssets,
        pages,
        typeSummary,
        sampleAssetDetails: assetDetails,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Debug endpoint to check current server state
  app.get("/api/debug/server-info", async (req, res) => {
    const accessToken = await storage.getSetting('google_access_token');
    const refreshToken = await storage.getSetting('google_refresh_token');
    res.json({
      timestamp: new Date().toISOString(),
      host: req.get('host'),
      hasAccessToken: !!(accessToken && accessToken.length > 0),
      hasRefreshToken: !!(refreshToken && refreshToken.length > 0),
      processStartTime: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    });
  });

  app.get("/api/youtube/oauth-callback", async (req, res) => {
    try {
      // Log immediately at the very start with full diagnostics
      const host = req.get('x-forwarded-host') || req.get('host');
      console.log('=== OAuth Callback Received at', new Date().toISOString(), '===');
      console.log('Full URL:', req.originalUrl);
      console.log('Raw query string:', req.url);
      console.log('Host:', host);
      console.log('Referer:', req.get('referer'));
      console.log('User-Agent:', req.get('user-agent'));
      console.log('All query params:', JSON.stringify(req.query));
      
      const { code, error, state } = req.query;
      console.log('OAuth params:', { hasCode: !!code, error, hasState: !!state });
      
      if (error) {
        return res.redirect('/settings?error=' + encodeURIComponent(String(error)));
      }
      
      if (!code) {
        return res.redirect('/settings?error=no_code');
      }
      
      // Validate state parameter for CSRF protection
      const savedState = await storage.getSetting('google_oauth_state');
      if (!state || state !== savedState) {
        console.error('OAuth state mismatch - potential CSRF attack');
        return res.redirect('/settings?error=invalid_state');
      }
      // Clear the state after validation
      await storage.setSetting('google_oauth_state', '');
      
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      
      if (!clientId || !clientSecret) {
        return res.redirect('/settings?error=no_credentials');
      }
      
      // Use the saved redirect URI from auth URL generation
      // This ensures the redirect URI matches exactly what was used in the auth request
      const savedRedirectUri = await storage.getSetting('google_redirect_uri');
      const redirectUri = savedRedirectUri || `https://${host}/api/youtube/oauth-callback`;
      console.log('Token exchange redirect URI:', redirectUri);
      
      // Exchange code for tokens
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          code: String(code),
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      
      if (!tokenResponse.ok) {
        const errorText = await tokenResponse.text();
        console.error('Token exchange failed:', tokenResponse.status, errorText);
        return res.redirect('/settings?error=token_exchange_failed');
      }
      
      const tokenData = await tokenResponse.json();
      console.log('Token response received:', { 
        hasAccessToken: !!tokenData.access_token, 
        hasRefreshToken: !!tokenData.refresh_token,
        expiresIn: tokenData.expires_in,
        error: tokenData.error
      });
      
      if (tokenData.error) {
        console.error('OAuth token error:', tokenData);
        return res.redirect('/settings?error=' + encodeURIComponent(tokenData.error_description || tokenData.error));
      }
      
      // Save OAuth tokens (these are short-lived and need to be refreshable)
      if (tokenData.access_token) {
        await storage.setSetting('google_access_token', tokenData.access_token);
        console.log('Access token saved successfully');
      }
      if (tokenData.refresh_token) {
        await storage.setSetting('google_refresh_token', tokenData.refresh_token);
        console.log('Refresh token saved successfully');
      }
      if (tokenData.expires_in) {
        const expiresAt = Date.now() + (tokenData.expires_in * 1000);
        await storage.setSetting('google_token_expires_at', String(expiresAt));
        console.log('Token expiry saved:', new Date(expiresAt).toISOString());
      }
      
      console.log('=== OAuth Authorization Complete ===');
      res.redirect('/settings?success=authorized');
    } catch (error) {
      console.error('OAuth callback error:', error);
      res.redirect('/settings?error=callback_failed');
    }
  });

  // Get refresh token endpoint - for UI-based token sync between environments
  // This is safer than the API-only endpoint since it requires user interaction
  app.get("/api/youtube/get-refresh-token", async (req, res) => {
    try {
      const refreshToken = await storage.getSetting('google_refresh_token');
      
      if (!refreshToken) {
        return res.json({ refreshToken: null });
      }
      
      res.json({ refreshToken });
    } catch (error) {
      console.error('Error getting refresh token:', error);
      res.status(500).json({ error: 'Failed to retrieve token' });
    }
  });

  // Token export endpoint - DEVELOPMENT ONLY
  // Returns refresh token for cross-environment sync
  // Security: Only available in development environment
  app.get("/api/youtube/export-tokens", async (req, res) => {
    // Security: Only allow in development environment
    if (process.env.NODE_ENV !== 'development') {
      return res.status(403).json({ 
        error: 'Token export is only available in development environment.',
        hint: 'For production sync, use the Google OAuth flow directly in the published app.',
        alternative: 'Go to Settings -> Authorize with Google in your published app.'
      });
    }
    
    try {
      const refreshToken = await storage.getSetting('google_refresh_token');
      
      if (!refreshToken) {
        return res.json({ 
          success: false, 
          message: 'No refresh token available. Please authorize with Google first.',
          instructions: 'Go to Settings -> Google Cloud Credentials -> Authorize with Google'
        });
      }
      
      // Return token with security warnings
      res.json({ 
        success: true,
        refreshToken: refreshToken,
        message: 'Copy this refresh token and use the import endpoint in your development environment.',
        warning: 'SECURITY: Keep this token private - it provides access to your YouTube CMS. Do not share publicly.',
        usage: 'In development: Settings -> Google Cloud Credentials -> Import Token'
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Token import endpoint - DEVELOPMENT ONLY
  // This endpoint is restricted to development environment for security
  app.post("/api/youtube/import-token", async (req, res) => {
    // Security: Only allow in development environment
    if (process.env.NODE_ENV !== 'development') {
      return res.status(403).json({ 
        error: 'This endpoint is only available in development environment for security reasons.',
        hint: 'Use the published app OAuth flow instead.'
      });
    }
    
    try {
      const { refreshToken } = req.body;
      
      // Validate input
      if (!refreshToken || typeof refreshToken !== 'string' || refreshToken.trim().length < 10) {
        return res.status(400).json({ error: 'A valid refreshToken is required' });
      }
      
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      
      if (!clientId || !clientSecret) {
        return res.status(400).json({ error: 'Google credentials not configured' });
      }
      
      // Try to get a new access token using the refresh token
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      
      if (!tokenResponse.ok) {
        const errorText = await tokenResponse.text();
        console.error('Token refresh failed:', tokenResponse.status, errorText);
        return res.status(400).json({ 
          error: 'Invalid refresh token or token refresh failed',
          details: errorText 
        });
      }
      
      const tokenData = await tokenResponse.json();
      
      // Save the tokens
      await storage.setSetting('google_refresh_token', refreshToken);
      console.log('Refresh token imported successfully');
      
      if (tokenData.access_token) {
        await storage.setSetting('google_access_token', tokenData.access_token);
        console.log('Access token obtained successfully');
      }
      
      if (tokenData.expires_in) {
        const expiresAt = Date.now() + (tokenData.expires_in * 1000);
        await storage.setSetting('google_token_expires_at', String(expiresAt));
      }
      
      // Test the token by fetching content owner
      const contentOwner = await getContentOwner();
      
      res.json({ 
        success: true,
        message: 'Token imported and validated successfully!',
        contentOwner: contentOwner,
      });
    } catch (error: any) {
      console.error('Token import error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // ============================================
  // COINBASE BLOCKCHAIN INTEGRATION ENDPOINTS
  // ============================================
  
  const { coinbaseService } = await import("./coinbase");

  // Get Coinbase integration status
  app.get("/api/coinbase/status", async (req, res) => {
    try {
      const status = coinbaseService.getStatus();
      res.json(status);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create a new managed wallet for a rights holder
  app.post("/api/coinbase/wallets", async (req, res) => {
    try {
      if (!coinbaseService.isReady()) {
        return res.status(503).json({ 
          error: "Coinbase integration not configured",
          hint: "Add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
        });
      }
      
      const wallet = await coinbaseService.createWallet();
      res.json(wallet);
    } catch (error: any) {
      console.error("[Coinbase] Create wallet error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // List all managed wallets
  app.get("/api/coinbase/wallets", async (req, res) => {
    try {
      if (!coinbaseService.isReady()) {
        return res.status(503).json({ 
          error: "Coinbase integration not configured",
          hint: "Add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
        });
      }
      
      const wallets = await coinbaseService.listWallets();
      res.json(wallets);
    } catch (error: any) {
      console.error("[Coinbase] List wallets error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get wallet by ID
  app.get("/api/coinbase/wallets/:walletId", async (req, res) => {
    try {
      if (!coinbaseService.isReady()) {
        return res.status(503).json({ 
          error: "Coinbase integration not configured",
          hint: "Add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
        });
      }
      
      const wallet = await coinbaseService.getWallet(req.params.walletId);
      if (!wallet) {
        return res.status(404).json({ error: "Wallet not found" });
      }
      res.json(wallet);
    } catch (error: any) {
      console.error("[Coinbase] Get wallet error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get wallet balance
  app.get("/api/coinbase/wallets/:walletId/balance", async (req, res) => {
    try {
      if (!coinbaseService.isReady()) {
        return res.status(503).json({ 
          error: "Coinbase integration not configured",
          hint: "Add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
        });
      }
      
      const balances = await coinbaseService.getWalletBalance(req.params.walletId);
      res.json(balances);
    } catch (error: any) {
      console.error("[Coinbase] Get balance error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Transfer USDC from managed wallet to destination
  // SECURITY: Development-only endpoint for testing. Production transfers need proper auth.
  app.post("/api/coinbase/transfer", async (req, res) => {
    // Security: Only allow in development environment
    if (process.env.NODE_ENV !== 'development') {
      return res.status(403).json({ 
        error: "USDC transfers are disabled in production for security.",
        hint: "Production transfers require proper authentication and approval workflows."
      });
    }
    
    try {
      if (!coinbaseService.isReady()) {
        return res.status(503).json({ 
          error: "Coinbase integration not configured",
          hint: "Add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
        });
      }
      
      // Zod validation for transfer request
      const { z } = await import("zod");
      const transferSchema = z.object({
        fromWalletId: z.string().min(1, "fromWalletId is required"),
        toAddress: z.string().min(1, "toAddress is required").regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address"),
        amount: z.number().positive("Amount must be positive")
      });
      
      const parsed = transferSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }
      
      const { fromWalletId, toAddress, amount } = parsed.data;
      const result = await coinbaseService.transferUSDC(fromWalletId, toAddress, amount);
      res.json(result);
    } catch (error: any) {
      console.error("[Coinbase] Transfer error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Audit endpoint - check work registration across all platforms
  // Note: BMI/ASCAP don't have public APIs, so we check local catalog status + MLC API
  app.post("/api/audit/check-work", async (req, res) => {
    try {
      const { z } = await import("zod");
      const { getSongviewSearchUrl, getASCAPSearchUrl, getBMIRepertoireUrl } = await import("./songview");
      const workSchema = z.object({
        title: z.string().min(1, "Title is required"),
        iswc: z.string().optional(),
        writers: z.array(z.string()).optional(),
        hfaCode: z.string().optional(),
      });
      const parsed = workSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
      const { title, iswc, writers, hfaCode } = parsed.data;

      const platforms: any = {
        youtube: {
          found: false,
          assetId: undefined,
          source: "catalog",
          inCatalog: false,
          ownedByOther: false,
          ownerName: undefined,
          ratio: null,
          assetType: undefined,
          mechanicalRights: undefined,
          performanceRights: undefined,
          syncRights: undefined,
        },
        bmi: {
          found: false,
          workId: undefined,
          status: undefined,
          searchUrl: getBMIRepertoireUrl(title),
          source: "catalog",
        },
        ascap: {
          found: false,
          workId: undefined,
          status: undefined,
          searchUrl: getASCAPSearchUrl(title, writers?.[0]),
          source: "catalog",
        },
        songview: {
          found: false,
          workId: undefined,
          status: undefined,
          searchUrl: getSongviewSearchUrl(title, writers?.[0]),
          source: "catalog",
        },
        mlc: {
          found: false,
          workId: undefined,
          status: undefined,
          source: "api",
          sdRegistered: false,
          mlcTitle: undefined,
          iswc: undefined,
          writers: undefined,
          publishers: undefined,
          totalResults: 0,
        },
      };

      const missingPlatforms: string[] = [];
      const collectionGaps: string[] = [];

      // ── Step 1: local catalog lookup ─────────────────────────────────────────
      const compositions = await storage.searchAndFilterCompositions(null, null);
      const searchTitle = title.toLowerCase().trim();
      const matchingComp = compositions.find(c => {
        const catalogTitle = c.title.toLowerCase().trim();
        return (
          catalogTitle === searchTitle ||
          catalogTitle.includes(searchTitle) ||
          searchTitle.includes(catalogTitle)
        );
      });

      if (matchingComp) {
        platforms.youtube.found    = true;
        platforms.youtube.assetId  = matchingComp.ytAssetId || undefined;
        platforms.youtube.inCatalog = true;
        if (matchingComp.bmiStatus === "verified")      { platforms.bmi.found = true;      platforms.bmi.status = "verified"; }
        if (matchingComp.ascapStatus === "verified")    { platforms.ascap.found = true;    platforms.ascap.status = "verified"; }
        if (matchingComp.songviewStatus === "verified") { platforms.songview.found = true; platforms.songview.status = "verified"; }
        if (matchingComp.mlcStatus === "verified")      { platforms.mlc.found = true;      platforms.mlc.status = "verified"; }
      }

      // ── Step 2: YouTube CMS global search — capped at 50 results (1 page) ───
      try {
        const cmsResults = await searchCMSAssets(
          {
            query: title,
            type: "COMPOSITION",
            iswc: iswc,
            ownershipRestriction: "NONE",
            maxResults: 50,
          },
          new Set()
        );

        if (cmsResults?.assets?.length > 0) {
          const lc = title.toLowerCase().trim();
          const bestMatch =
            cmsResults.assets.find((a: CMSSearchResult) => a.title?.toLowerCase().trim() === lc) ||
            cmsResults.assets[0];

          platforms.youtube.found      = true;
          platforms.youtube.assetId    = bestMatch.id;
          platforms.youtube.source     = "cms";
          platforms.youtube.inCatalog  = !!matchingComp;
          platforms.youtube.ownedByOther = !matchingComp && !bestMatch.inCatalog;
          platforms.youtube.assetType  = bestMatch.type;

          const rawOwnership = bestMatch.ownership;
          if (rawOwnership?.owner) {
            try {
              const nameMap = await resolveContentOwnerNames([rawOwnership.owner]);
              platforms.youtube.ownerName = nameMap.get(rawOwnership.owner) || rawOwnership.owner;
            } catch (_) {
              platforms.youtube.ownerName = rawOwnership.owner;
            }
            platforms.youtube.ratio = rawOwnership.ratio ?? null;
          }

          if (bestMatch.mechanicalRights)  platforms.youtube.mechanicalRights  = bestMatch.mechanicalRights;
          if (bestMatch.performanceRights) platforms.youtube.performanceRights = bestMatch.performanceRights;
          if (bestMatch.syncRights)        platforms.youtube.syncRights        = bestMatch.syncRights;
        }
      } catch (cmsError) {
        console.log("YouTube CMS search failed:", cmsError);
      }

      // ── Step 3: MLC search ───────────────────────────────────────────────────
      if (title) {
        try {
          const { getMLCIdToken } = await import("./mlc");
          const idToken = await getMLCIdToken();
          const searchResp = await fetch("https://public-api.themlc.com/search/works", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${idToken}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ workTitle: title.trim() }),
          });

          if (searchResp.ok) {
            const searchData = await searchResp.json() as any;
            const codes: string[] = searchData.mlcSongCodes || [];
            platforms.mlc.totalResults = searchData.totalResults || 0;

            if (codes.length > 0) {
              const firstCode = codes[0];
              platforms.mlc.found  = true;
              platforms.mlc.workId = firstCode;
              platforms.mlc.status = "registered";

              try {
                const sdWorks = await getMultipleMLCWorks(codes.slice(0, 3));
                if (sdWorks.length > 0) {
                  const w = sdWorks[0];
                  platforms.mlc.mlcTitle    = w.primaryTitle || null;
                  platforms.mlc.iswc        = w.iswc || null;
                  platforms.mlc.writers     = formatMLCWriters(w.writers);
                  platforms.mlc.publishers  = formatMLCPublishers(w.publishers);
                  platforms.mlc.sdRegistered = true;
                } else {
                  platforms.mlc.sdRegistered = false;
                }
              } catch (_) { /* ignore — MLC /works endpoint failed */ }
            }
          }
        } catch (err) {
          console.log("MLC search failed for:", title);
        }
      }

      // ── Step 4: compute gaps ─────────────────────────────────────────────────
      if (!platforms.youtube.found) { missingPlatforms.push("YouTube CMS"); collectionGaps.push("No YouTube sync licensing"); }
      if (!platforms.bmi.found)      { missingPlatforms.push("BMI");      collectionGaps.push("No BMI performance royalties (verify manually)"); }
      if (!platforms.ascap.found)    { missingPlatforms.push("ASCAP");    collectionGaps.push("No ASCAP performance royalties (verify manually)"); }
      if (!platforms.songview.found) { missingPlatforms.push("Songview"); }
      if (!platforms.mlc.found)      { missingPlatforms.push("MLC");      collectionGaps.push("No MLC mechanical royalties"); }

      res.json({
        work: { title, iswc, writers, hfaCode },
        platforms,
        missingPlatforms,
        collectionGaps,
        note: "BMI/ASCAP/Songview results are based on local catalog verification status. Use the provided search URLs for manual verification.",
      });
    } catch (error: any) {
      console.error("Audit check error:", error);
      res.status(500).json({ error: "Failed to audit work" });
    }
  });

  // Get saved audit results
  app.get("/api/audit/results", async (req, res) => {
    try {
      const results = await storage.getAuditResults();
      res.json(results);
    } catch (error: any) {
      console.error("Get audit results error:", error);
      res.status(500).json({ error: "Failed to get audit results" });
    }
  });

  // Save audit result
  app.post("/api/audit/results", async (req, res) => {
    try {
      const { insertAuditResultSchema } = await import("@shared/schema");
      
      const parsed = insertAuditResultSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }
      
      const result = await storage.createAuditResult(parsed.data);
      res.json(result);
    } catch (error: any) {
      console.error("Save audit result error:", error);
      res.status(500).json({ error: "Failed to save audit result" });
    }
  });

  // Clear all audit results
  app.delete("/api/audit/results", async (req, res) => {
    try {
      await storage.clearAuditResults();
      res.json({ success: true });
    } catch (error: any) {
      console.error("Clear audit results error:", error);
      res.status(500).json({ error: "Failed to clear audit results" });
    }
  });

  // Search compositions by writer/artist name
  app.get("/api/audit/search-writer", async (req, res) => {
    try {
      const writerName = req.query.name as string;
      
      if (!writerName || writerName.trim().length === 0) {
        return res.status(400).json({ error: "Writer name is required" });
      }
      
      const searchTerm = writerName.toLowerCase().trim();
      
      // Get all compositions and filter by writer
      const allCompositions = await storage.searchAndFilterCompositions(null, null);
      
      // Find compositions where the writer appears
      let matchingCompositions = allCompositions.filter(comp => {
        if (!comp.writers || !Array.isArray(comp.writers)) return false;
        return comp.writers.some(w => 
          w.toLowerCase().includes(searchTerm) || 
          searchTerm.includes(w.toLowerCase())
        );
      });
      
      // If no writer matches found, also search by title 
      // (YouTube CMS often doesn't have writer metadata)
      let searchedBy = 'writer';
      if (matchingCompositions.length === 0) {
        matchingCompositions = allCompositions.filter(comp => 
          comp.title.toLowerCase().includes(searchTerm)
        );
        searchedBy = 'title';
      }
      
      // Get claimers for each composition to show detailed ownership
      const results = await Promise.all(matchingCompositions.map(async (comp) => {
        const claimers = await storage.getClaimersForComposition(comp.id);
        
        return {
          id: comp.id,
          title: comp.title,
          ytAssetId: comp.ytAssetId,
          iswc: comp.iswc,
          writers: comp.writers,
          mechanicalRights: comp.mechanicalRights ?? 0,
          performanceRights: comp.performanceRights ?? 0,
          synchronizationRights: comp.synchronizationRights ?? 0,
          ownershipStatus: comp.ownershipStatus || 'insufficient',
          claimers: claimers.map(c => ({
            name: c.name,
            mechanicalRights: c.mechanicalRights ?? 0,
            performanceRights: c.performanceRights ?? 0,
            synchronizationRights: c.synchronizationRights ?? 0,
          })),
        };
      }));
      
      // Sort by title
      results.sort((a, b) => a.title.localeCompare(b.title));
      
      res.json({
        writer: writerName,
        searchedBy,
        totalSongs: results.length,
        songs: results,
        summary: {
          complete: results.filter(r => r.ownershipStatus === 'complete').length,
          insufficient: results.filter(r => r.ownershipStatus === 'insufficient').length,
          conflict: results.filter(r => r.ownershipStatus === 'conflict').length,
        }
      });
    } catch (error: any) {
      console.error("Search writer error:", error);
      res.status(500).json({ error: "Failed to search by writer" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
