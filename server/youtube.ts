import { google } from 'googleapis';
import { storage } from './storage';

// Check if custom Google credentials are configured and have valid tokens
async function getCustomCredentialsToken(): Promise<string | null> {
  try {
    // Use environment secrets for credentials (secure storage)
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    // OAuth tokens stored in settings (refreshed automatically)
    let accessToken = await storage.getSetting('google_access_token');
    const refreshToken = await storage.getSetting('google_refresh_token');
    const expiresAtStr = await storage.getSetting('google_token_expires_at');
    
    console.log('Checking custom credentials:', {
      hasClientId: !!clientId,
      hasClientSecret: !!clientSecret,
      hasAccessToken: !!(accessToken && accessToken.length > 0),
      hasRefreshToken: !!(refreshToken && refreshToken.length > 0),
      expiresAt: expiresAtStr || 'not set'
    });
    
    if (!clientId || !clientSecret) {
      console.log('Custom credentials not configured (missing client ID or secret)');
      return null; // Custom credentials not configured
    }
    
    if (!accessToken && !refreshToken) {
      console.log('Not authorized yet (no access token or refresh token)');
      return null; // Not authorized yet
    }
    
    // Check if token is expired and needs refresh
    const expiresAt = expiresAtStr ? parseInt(expiresAtStr, 10) : 0;
    const isExpired = expiresAt > 0 && Date.now() > expiresAt - 60000; // 1 minute buffer
    
    if ((isExpired || !accessToken) && refreshToken) {
      console.log('Custom token expired or missing, refreshing...');
      // Refresh the token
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
        console.error('Token refresh failed with status:', tokenResponse.status);
        return null;
      }
      
      const tokenData = await tokenResponse.json();
      
      if (tokenData.access_token) {
        accessToken = tokenData.access_token as string;
        await storage.setSetting('google_access_token', accessToken!);
        if (tokenData.expires_in) {
          const newExpiresAt = Date.now() + (tokenData.expires_in * 1000);
          await storage.setSetting('google_token_expires_at', String(newExpiresAt));
        }
        console.log('Custom token refreshed successfully');
      } else {
        console.error('Failed to refresh custom token:', tokenData);
        return null;
      }
    }
    
    if (accessToken) {
      console.log('Using custom Google Cloud credentials');
      return accessToken;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting custom credentials token:', error);
    return null;
  }
}

async function fetchConnectionSettings() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  const response = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=youtube',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  );
  
  const data = await response.json();
  
  const settings = data.items?.[0];

  if (!settings) {
    throw new Error('YouTube not connected');
  }
  
  return settings;
}

async function getAccessToken() {
  // First, try custom credentials
  const customToken = await getCustomCredentialsToken();
  if (customToken) {
    return customToken;
  }
  
  // Fall back to Replit connector
  console.log('Using Replit YouTube connector');
  const connectionSettings = await fetchConnectionSettings();
  
  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!accessToken) {
    throw new Error('YouTube access token not found');
  }
  
  return accessToken;
}

function getOAuth2Client(accessToken: string) {
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: accessToken,
  });
  return oauth2Client;
}

export async function getUncachableYouTubeClient() {
  const accessToken = await getAccessToken();
  const auth = getOAuth2Client(accessToken);
  return google.youtube({ version: 'v3', auth });
}

export async function getYouTubePartnerAccessToken() {
  return await getAccessToken();
}

export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl?: string;
}

// Ownership by right type for CMS assets
export interface CMSOwnershipByType {
  mechanical?: { owner: string; ratio: number; territories?: string[] }[];
  performance?: { owner: string; ratio: number; territories?: string[] }[];
  synchronization?: { owner: string; ratio: number; territories?: string[] }[];
  general?: { owner: string; ratio: number; territories?: string[] }[];
}

export interface CMSAsset {
  id: string;
  type: 'COMPOSITION' | 'SOUND_RECORDING' | 'MUSIC_VIDEO' | 'WEB' | 'MOVIE' | 'TV_EPISODE' | 'OTHER';
  title: string;
  description: string;
  customId?: string;
  iswc?: string;
  isrc?: string;
  hfaCode?: string;
  label?: string;
  artists?: string[];
  writers?: string[];
  album?: string;
  releaseDate?: string;
  territory?: string[];
  metadata?: any;
  // Ownership data from CMS
  ownershipData?: CMSOwnershipByType;
}

export interface ContentOwnerInfo {
  id: string;
  displayName: string;
  disputeNotificationEmails?: string[];
  primaryNotificationEmails?: string[];
}

export async function getContentOwner(): Promise<ContentOwnerInfo | null> {
  try {
    console.log('=== Fetching Content Owner Information ===');
    const accessToken = await getAccessToken();
    
    // Use the YouTube Partner API v1 endpoint
    const response = await fetch('https://www.googleapis.com/youtube/partner/v1/contentOwners?fetchMine=true', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Content Owner API error:', response.status, errorText);
      return null;
    }

    const data = await response.json();
    console.log('Content Owner API response:', JSON.stringify(data, null, 2));

    const contentOwner = data.items?.[0];
    if (!contentOwner || !contentOwner.id) {
      console.log('No Content Owner found in response');
      return null;
    }

    console.log(`✓ Content Owner found: ${contentOwner.displayName} (${contentOwner.id})`);
    console.log(`  Dispute emails: ${contentOwner.disputeNotificationEmails?.join(', ') || 'N/A'}`);
    console.log(`  Primary emails: ${contentOwner.primaryNotificationEmails?.join(', ') || 'N/A'}`);
    
    return {
      id: contentOwner.id,
      displayName: contentOwner.displayName || 'Unknown',
      disputeNotificationEmails: contentOwner.disputeNotificationEmails,
      primaryNotificationEmails: contentOwner.primaryNotificationEmails,
    };
  } catch (error: any) {
    console.error('Error fetching content owner:');
    console.error('  Error message:', error.message);
    console.error('  Error code:', error.code);
    return null;
  }
}

// Cache for content owner ID to display name mapping
const contentOwnerNameCache: Map<string, string> = new Map();

// Resolve a content owner ID to its display name
export async function resolveContentOwnerName(ownerId: string): Promise<string> {
  // Check cache first
  if (contentOwnerNameCache.has(ownerId)) {
    return contentOwnerNameCache.get(ownerId)!;
  }
  
  try {
    const accessToken = await getAccessToken();
    
    // Try to fetch the content owner details
    const response = await fetch(`https://www.googleapis.com/youtube/partner/v1/contentOwners/${ownerId}`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
      },
    });

    if (response.ok) {
      const data = await response.json();
      const displayName = data.displayName || ownerId;
      contentOwnerNameCache.set(ownerId, displayName);
      return displayName;
    }
    
    // If we can't fetch it, cache the ID as-is to avoid repeated failures
    contentOwnerNameCache.set(ownerId, ownerId);
    return ownerId;
  } catch (error) {
    // Cache failures to avoid repeated API calls
    contentOwnerNameCache.set(ownerId, ownerId);
    return ownerId;
  }
}

// Resolve multiple content owner IDs in batch
export async function resolveContentOwnerNames(ownerIds: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uncachedIds: string[] = [];
  
  // Check cache first
  for (const id of ownerIds) {
    if (contentOwnerNameCache.has(id)) {
      result.set(id, contentOwnerNameCache.get(id)!);
    } else {
      uncachedIds.push(id);
    }
  }
  
  // Fetch uncached IDs in parallel (with limit to avoid rate limiting)
  const batchSize = 10;
  for (let i = 0; i < uncachedIds.length; i += batchSize) {
    const batch = uncachedIds.slice(i, i + batchSize);
    const names = await Promise.all(batch.map(id => resolveContentOwnerName(id)));
    batch.forEach((id, idx) => {
      result.set(id, names[idx]);
    });
  }
  
  return result;
}

// Extract metadata from YouTube Partner API asset response
// API returns metadata as a flat object: {title, artist, isrc, album, label, ...}
function extractAssetMetadata(asset: any): CMSAsset {
  // YouTube CMS has different metadata paths for different asset types
  // - Compositions/Music: metadata.music
  // - Sound recordings: metadata 
  // - Other: check both paths
  const rawMetadata = asset.metadata || {};
  const musicMetadata = rawMetadata.music || {};
  // Merge both sources, prioritizing music-specific metadata
  const metadata = { ...rawMetadata, ...musicMetadata };
  
  // Get the label (can be an array or string)
  const labelStr = Array.isArray(asset.label) ? asset.label[0] : asset.label;

  // Title priority: music-specific title > raw metadata title > top-level asset name
  // > snippet title (YouTube Data API shape) > label > asset ID
  // Explicitly ordered to avoid empty-string overrides from spread merging
  const title =
    musicMetadata.title ||
    rawMetadata.title ||
    (asset as any).name ||
    (asset as any).snippet?.title ||
    labelStr ||
    asset.id ||
    'Untitled';
  
  // Extract artists (can be an array) - check multiple paths
  const artists: string[] = [];
  const artistSources = [metadata.artist, rawMetadata.artist, musicMetadata.artist];
  for (const artistData of artistSources) {
    if (artistData) {
      const artistArr = Array.isArray(artistData) ? artistData : [artistData];
      artistArr.forEach((a: string) => { if (a && !artists.includes(a)) artists.push(a); });
    }
  }
  
  // Extract writers/composers - check multiple paths
  const writers: string[] = [];
  const composerSources = [metadata.composer, rawMetadata.composer, musicMetadata.composer];
  const writerSources = [metadata.writer, rawMetadata.writer, musicMetadata.writer];
  
  for (const composerData of composerSources) {
    if (composerData) {
      const composerArr = Array.isArray(composerData) ? composerData : [composerData];
      composerArr.forEach((c: string) => { if (c && !writers.includes(c)) writers.push(c); });
    }
  }
  for (const writerData of writerSources) {
    if (writerData) {
      const writerArr = Array.isArray(writerData) ? writerData : [writerData];
      writerArr.forEach((w: string) => { if (w && !writers.includes(w)) writers.push(w); });
    }
  }

  // Map asset type (API returns lowercase, normalize to uppercase for our types)
  let assetType: CMSAsset['type'] = 'OTHER';
  const typeUpperCase = (asset.type || '').toUpperCase();
  switch (typeUpperCase) {
    case 'COMPOSITION': assetType = 'COMPOSITION'; break;
    case 'SOUND_RECORDING': assetType = 'SOUND_RECORDING'; break;
    case 'MUSIC_VIDEO': assetType = 'MUSIC_VIDEO'; break;
    case 'WEB': assetType = 'WEB'; break;
    case 'MOVIE': assetType = 'MOVIE'; break;
    case 'TV_EPISODE': assetType = 'TV_EPISODE'; break;
    default: assetType = 'OTHER';
  }

  // Format release date if available
  let releaseDate: string | undefined;
  if (metadata.releaseDate) {
    const rd = metadata.releaseDate;
    if (rd.year) {
      releaseDate = `${rd.year}${rd.month ? '-' + String(rd.month).padStart(2, '0') : ''}${rd.day ? '-' + String(rd.day).padStart(2, '0') : ''}`;
    }
  }

  // Extract ownership data from CMS response
  let ownershipData: CMSOwnershipByType | undefined;
  if (asset.ownership) {
    ownershipData = {};
    
    // Helper to extract ownership entries
    const extractOwnership = (data: any): { owner: string; ratio: number; territories?: string[] }[] => {
      if (!data) return [];
      const arr = Array.isArray(data) ? data : [data];
      return arr
        .filter((e: any) => e?.owner && e?.ratio !== undefined)
        .map((e: any) => ({
          owner: e.owner,
          ratio: e.ratio,
          territories: e.territories,
        }));
    };
    
    if (asset.ownership.mechanical) {
      ownershipData.mechanical = extractOwnership(asset.ownership.mechanical);
    }
    if (asset.ownership.performance) {
      ownershipData.performance = extractOwnership(asset.ownership.performance);
    }
    if (asset.ownership.synchronization) {
      ownershipData.synchronization = extractOwnership(asset.ownership.synchronization);
    }
    if (asset.ownership.general) {
      ownershipData.general = extractOwnership(asset.ownership.general);
    }
  }

  return {
    id: asset.id,
    type: assetType,
    title,
    description: metadata.notes || '',
    customId: asset.customId || metadata.customId || undefined,
    iswc: metadata.iswc || undefined,
    isrc: metadata.isrc || undefined,
    hfaCode: metadata.hfaCode || undefined,
    label: metadata.label || labelStr || undefined,
    artists: artists.length > 0 ? artists : undefined,
    writers: writers.length > 0 ? writers : undefined,
    album: metadata.album || undefined,
    releaseDate,
    territory: asset.territory || undefined,
    ownershipData,
    metadata: {
      ownershipConflicts: asset.ownershipConflicts,
      status: asset.status,
      timeCreated: asset.timeCreated,
      genre: metadata.genre,
      grid: metadata.grid,
    },
  };
}

// Asset types to fetch from CMS - include all known types (lowercase as returned by API)
const SUPPORTED_ASSET_TYPES = ['composition', 'sound_recording', 'music_video', 'web', 'movie', 'tv_episode', 'art_track_video'];

export async function fetchAllCMSAssets(
  maxResults: number = 5000, 
  assetTypes: string[] = SUPPORTED_ASSET_TYPES
): Promise<CMSAsset[]> {
  try {
    const contentOwner = await getContentOwner();
    
    if (!contentOwner) {
      console.log('No Content Manager access detected');
      return [];
    }

    console.log(`=== CMS Asset Sync Started ===`);
    console.log(`Content Owner: ${contentOwner.displayName} (${contentOwner.id})`);
    console.log(`Fetching up to ${maxResults} assets`);
    
    // Normalize asset types to lowercase for comparison
    const normalizedTypes = assetTypes.map(t => t.toLowerCase());
    console.log(`Asset types filter: ${normalizedTypes.join(', ')}`);
    
    const accessToken = await getYouTubePartnerAccessToken();
    const allAssets: CMSAsset[] = [];
    let pageToken: string | undefined = undefined;
    let pageCount = 0;
    const assetTypeCounts: Record<string, number> = {};

    // Step 1: Use assetSearch to get asset IDs (the /assets endpoint requires specific IDs)
    do {
      const searchUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assetSearch');
      searchUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      searchUrl.searchParams.append('pageSize', '50');
      if (pageToken) {
        searchUrl.searchParams.append('pageToken', pageToken);
      }

      const searchResponse = await fetch(searchUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });

      if (!searchResponse.ok) {
        const errorText = await searchResponse.text();
        console.error('AssetSearch API error:', searchResponse.status, errorText);
        break;
      }

      const searchData = await searchResponse.json();
      const searchResults = searchData.items || [];
      pageCount++;
      console.log(`  Page ${pageCount}: Found ${searchResults.length} assets`);
      
      if (searchResults.length === 0) break;

      // Get asset IDs from search results (filter by normalized types)
      const assetIds = searchResults
        .filter((item: any) => {
          const type = (item.type || '').toLowerCase();
          return normalizedTypes.includes(type);
        })
        .map((item: any) => item.id)
        .slice(0, Math.min(50, maxResults - allAssets.length));

      console.log(`  Page ${pageCount} filtered ${assetIds.length} matching assets from ${searchResults.length} results`);
      
      if (assetIds.length === 0) {
        // Log the types we're seeing but not matching
        const typesInPage = Array.from(new Set(searchResults.map((item: any) => (item.type || 'unknown').toLowerCase())));
        console.log(`    Types in this page: ${typesInPage.join(', ')}`);
        pageToken = searchData.nextPageToken || undefined;
        continue;
      }

      console.log(`  Fetching details for ${assetIds.length} assets...`);

      // Step 2: Fetch full asset details using the assets endpoint with specific IDs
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
        console.error('Assets details API error:', detailsResponse.status, errorText);
        // Continue with search results only
        for (const item of searchResults) {
          if (allAssets.length >= maxResults) break;
          const type = (item.type || '').toLowerCase();
          if (assetTypes.includes(type)) {
            assetTypeCounts[type] = (assetTypeCounts[type] || 0) + 1;
            allAssets.push({
              id: item.id,
              type: type.toUpperCase() as CMSAsset['type'],
              title: item.id, // Use ID as fallback title
              description: '',
            });
          }
        }
      } else {
        const detailsData = await detailsResponse.json();
        const detailedAssets = detailsData.items || [];
        
        for (const asset of detailedAssets) {
          if (allAssets.length >= maxResults) break;
          
          const extractedAsset = extractAssetMetadata(asset);
          allAssets.push(extractedAsset);
          
          // Track counts by type
          const type = (asset.type || 'unknown').toLowerCase();
          assetTypeCounts[type] = (assetTypeCounts[type] || 0) + 1;
          
          // Log first few assets for debugging
          if (allAssets.length <= 5) {
            console.log(`    Asset: ${extractedAsset.title} (${extractedAsset.type})`);
            if (extractedAsset.iswc) console.log(`      ISWC: ${extractedAsset.iswc}`);
            if (extractedAsset.isrc) console.log(`      ISRC: ${extractedAsset.isrc}`);
            if (extractedAsset.writers?.length) console.log(`      Writers: ${extractedAsset.writers.join(', ')}`);
            // Debug: show raw metadata structure
            const rawMeta = asset.metadata || {};
            console.log(`      Raw metadata keys: ${Object.keys(rawMeta).join(', ') || 'none'}`);
            if (rawMeta.music) console.log(`      Music metadata keys: ${Object.keys(rawMeta.music).join(', ')}`);
          }
        }
      }

      pageToken = searchData.nextPageToken || undefined;
      
      if (allAssets.length >= maxResults) {
        console.log(`  Reached maximum limit of ${maxResults} assets`);
        break;
      }
    } while (pageToken);

    console.log(`=== CMS Asset Sync Complete ===`);
    console.log(`Total assets retrieved: ${allAssets.length}`);
    Object.entries(assetTypeCounts).forEach(([type, count]) => {
      console.log(`  ${type}: ${count}`);
    });
    
    return allAssets;
  } catch (error: any) {
    console.error('Error fetching CMS assets:', error.message);
    return [];
  }
}

// Fetch details for specific assets by ID - used for fixing missing metadata
export async function fetchAssetDetailsByIds(assetIds: string[]): Promise<CMSAsset[]> {
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      console.log('No access token available for fetching asset details');
      return [];
    }
    
    const contentOwner = await getContentOwner();
    if (!contentOwner) {
      console.log('No content owner available for fetching asset details');
      return [];
    }
    
    console.log(`Fetching details for ${assetIds.length} assets...`);
    const results: CMSAsset[] = [];
    
    // Process in batches of 50 (API limit)
    for (let i = 0; i < assetIds.length; i += 50) {
      const batch = assetIds.slice(i, i + 50);
      
      const detailsUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
      detailsUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      detailsUrl.searchParams.append('id', batch.join(','));
      detailsUrl.searchParams.append('fetchMetadata', 'effective');
      detailsUrl.searchParams.append('fetchOwnership', 'effective');
      
      const response = await fetch(detailsUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Error fetching batch ${i/50 + 1}:`, response.status, errorText);
        continue;
      }
      
      const data = await response.json();
      const assets = data.items || [];
      
      for (const asset of assets) {
        results.push(extractAssetMetadata(asset));
      }
      
      console.log(`  Batch ${i/50 + 1}: Got ${assets.length} assets with metadata`);
    }
    
    return results;
  } catch (error: any) {
    console.error('Error fetching asset details:', error.message);
    return [];
  }
}

// Legacy function for backward compatibility - converts CMSAsset to YouTubeVideo format
export async function fetchCMSAssets(maxResults: number = 500): Promise<YouTubeVideo[]> {
  try {
    const contentOwner = await getContentOwner();
    
    if (!contentOwner) {
      console.log('No Content Manager access detected, falling back to personal channel videos');
      return fetchUserVideos(maxResults);
    }

    // Use the enhanced function but filter to compositions only for backward compatibility
    // Pass lowercase types to match API response format
    const cmsAssets = await fetchAllCMSAssets(maxResults, ['composition', 'sound_recording', 'music_video']);
    
    // Convert CMSAsset to YouTubeVideo format for backward compatibility
    return cmsAssets.map(asset => ({
      id: asset.id,
      title: asset.title,
      description: asset.description,
      publishedAt: asset.releaseDate || new Date().toISOString(),
      thumbnailUrl: undefined,
    }));
  } catch (error) {
    console.error('Error fetching CMS assets, falling back to personal videos:', error);
    return fetchUserVideos(maxResults);
  }
}

export async function fetchUserVideos(maxResults: number = 50): Promise<YouTubeVideo[]> {
  const youtube = await getUncachableYouTubeClient();
  
  const channelsResponse = await youtube.channels.list({
    part: ['contentDetails'],
    mine: true,
  });

  const uploadsPlaylistId = channelsResponse.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  
  if (!uploadsPlaylistId) {
    return [];
  }

  const playlistResponse = await youtube.playlistItems.list({
    part: ['snippet'],
    playlistId: uploadsPlaylistId,
    maxResults,
  });

  const videos: YouTubeVideo[] = (playlistResponse.data.items || []).map(item => ({
    id: item.snippet?.resourceId?.videoId || '',
    title: item.snippet?.title || 'Untitled',
    description: item.snippet?.description || '',
    publishedAt: item.snippet?.publishedAt || '',
    thumbnailUrl: item.snippet?.thumbnails?.default?.url || undefined,
  }));

  return videos;
}

export async function fetchVideoDetails(videoId: string) {
  const youtube = await getUncachableYouTubeClient();
  
  const response = await youtube.videos.list({
    part: ['snippet', 'contentDetails', 'statistics'],
    id: [videoId],
  });

  return response.data.items?.[0] || null;
}

// Ownership details for a specific right type
export interface RightTypeOwnership {
  totalRatio: number; // Total percentage claimed (sum of all owners)
  owners: {
    name: string;
    ratio: number;
    territories?: string[];
  }[];
}

// Search interface for CMS assets
export interface CMSSearchResult extends CMSAsset {
  inCatalog: boolean; // Whether asset is already in local database
  compositionId?: string; // Local composition ID if in catalog
  ownership?: {
    territories?: string[];
    owner?: string;
    ratio?: number;
  };
  // Detailed ownership by right type
  mechanicalRights?: RightTypeOwnership;
  performanceRights?: RightTypeOwnership;
  syncRights?: RightTypeOwnership;
}

export interface CMSSearchParams {
  query?: string; // Search by title/artist/customId (uses native q parameter)
  type?: string; // Filter by asset type (SOUND_RECORDING, COMPOSITION, MUSIC_VIDEO, etc.)
  isrc?: string; // Search by ISRC
  iswc?: string; // Search by ISWC
  artist?: string; // Search by artist name using metadataSearchFields
  ownershipRestriction?: 'MINE' | 'NONE'; // MINE = my assets, NONE = all assets
  maxResults?: number; // Maximum total results to fetch across all pages (default: 500, max: 2000)
}

// Search CMS assets with filtering and mark which are in local catalog
// Uses YouTube Partner API's native search capabilities including:
// - q parameter for text search across title, artist, customId, etc.
// - ownershipRestriction for searching all assets or just your own
// - metadataSearchFields for ISRC, ISWC, and artist filters
export async function searchCMSAssets(
  params: CMSSearchParams,
  localAssetIds: Set<string> // Set of ytAssetId values already in catalog
): Promise<{ assets: CMSSearchResult[]; total: number }> {
  try {
    const contentOwner = await getContentOwner();
    if (!contentOwner) {
      console.log('No Content Manager access for search');
      return { assets: [], total: 0 };
    }

    const accessToken = await getYouTubePartnerAccessToken();
    const pageSize = 50; // API max per page
    const maxResults = params.maxResults || 500; // Max total results to fetch
    
    // Build the base search URL with YouTube Partner API's native parameters
    const buildSearchUrl = (pageToken?: string) => {
      const searchUrl = new URL('https://www.googleapis.com/youtube/partner/v1/assetSearch');
      searchUrl.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      searchUrl.searchParams.append('pageSize', String(pageSize));
      
      if (pageToken) {
        searchUrl.searchParams.append('pageToken', pageToken);
      }
      
      // Ownership restriction: MINE (default) or NONE (all assets)
      if (params.ownershipRestriction) {
        searchUrl.searchParams.append('ownershipRestriction', params.ownershipRestriction);
      }
      
      // Use native q parameter for text search
      if (params.query) {
        searchUrl.searchParams.append('q', params.query);
      }
      
      // Add type filter if specified
      if (params.type && params.type !== 'all') {
        searchUrl.searchParams.append('type', params.type.toUpperCase());
      }
      
      // Build metadataSearchFields for specific field searches
      const metadataFields: string[] = [];
      if (params.isrc) {
        metadataFields.push(`isrc:${params.isrc}`);
      }
      if (params.iswc) {
        metadataFields.push(`iswc:${params.iswc}`);
      }
      if (params.artist) {
        metadataFields.push(`artist:${params.artist}`);
      }
      if (metadataFields.length > 0) {
        searchUrl.searchParams.append('metadataSearchFields', metadataFields.join(','));
      }
      
      return searchUrl;
    };

    // Step 1: Fetch ALL pages of search results
    let allAssetIds: string[] = [];
    let nextPageToken: string | undefined = undefined;
    let pageCount = 0;
    let totalResults = 0;

    console.log('CMS Search URL:', buildSearchUrl().toString());

    do {
      const searchUrl = buildSearchUrl(nextPageToken);
      
      const searchResponse = await fetch(searchUrl.toString(), {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });

      if (!searchResponse.ok) {
        const errorText = await searchResponse.text();
        console.error('CMS search error:', searchResponse.status, errorText);
        break;
      }

      const searchData = await searchResponse.json();
      const searchResults = searchData.items || [];
      pageCount++;
      
      if (searchData.pageInfo?.totalResults) {
        totalResults = searchData.pageInfo.totalResults;
      }
      
      if (searchResults.length === 0) break;
      
      const assetIds = searchResults.map((item: any) => item.id);
      allAssetIds.push(...assetIds);
      
      console.log(`CMS Search page ${pageCount}: Found ${searchResults.length} assets (total so far: ${allAssetIds.length})`);
      
      nextPageToken = searchData.nextPageToken;
      
      // Stop if we've reached maxResults
      if (allAssetIds.length >= maxResults) {
        allAssetIds = allAssetIds.slice(0, maxResults);
        console.log(`CMS Search: Reached max results limit (${maxResults})`);
        break;
      }
      
    } while (nextPageToken);

    if (allAssetIds.length === 0) {
      console.log('CMS Search: No results found');
      return { assets: [], total: 0 };
    }

    console.log(`CMS Search: Found ${allAssetIds.length} total assets across ${pageCount} pages, fetching details...`);

    // Step 2: Fetch full details with metadata and ownership (batch in groups of 50)
    const BATCH_SIZE = 50;
    const detailedAssets: any[] = [];
    
    for (let i = 0; i < allAssetIds.length; i += BATCH_SIZE) {
      const batchIds = allAssetIds.slice(i, i + BATCH_SIZE);
      console.log(`Fetching asset batch ${Math.floor(i/BATCH_SIZE) + 1}/${Math.ceil(allAssetIds.length/BATCH_SIZE)} (${batchIds.length} assets)`);
      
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

      if (!detailsResponse.ok) {
        const errorText = await detailsResponse.text();
        console.error('Asset details error:', detailsResponse.status, errorText);
        continue; // Skip this batch but continue with others
      }

      const detailsData = await detailsResponse.json();
      if (detailsData.items) {
        detailedAssets.push(...detailsData.items);
      }
    }
    
    console.log(`CMS Search: Retrieved details for ${detailedAssets.length} assets`);
    
    // Step 3: Transform results and mark which are in local catalog
    const results: CMSSearchResult[] = [];
    
    for (const asset of detailedAssets) {
      const extractedAsset = extractAssetMetadata(asset);
      
      // Check if in local catalog
      const inCatalog = localAssetIds.has(asset.id);
      
      // Extract ownership info from API response
      let ownership: CMSSearchResult['ownership'];
      let mechanicalRights: CMSSearchResult['mechanicalRights'];
      let performanceRights: CMSSearchResult['performanceRights'];
      let syncRights: CMSSearchResult['syncRights'];
      
      // Helper to extract ownership for a specific right type
      const extractRightTypeOwnership = (ownershipData: any): RightTypeOwnership | undefined => {
        if (!ownershipData) return undefined;
        
        const ownershipArray = Array.isArray(ownershipData) ? ownershipData : [ownershipData];
        if (ownershipArray.length === 0) return undefined;
        
        const owners: RightTypeOwnership['owners'] = [];
        let totalRatio = 0;
        
        for (const entry of ownershipArray) {
          if (entry?.owner && entry?.ratio !== undefined) {
            owners.push({
              name: entry.owner,
              ratio: entry.ratio,
              territories: entry.territories,
            });
            totalRatio += entry.ratio;
          }
        }
        
        if (owners.length === 0) return undefined;
        return { totalRatio, owners };
      };
      
      if (asset.ownership) {
        // Extract general ownership for backward compatibility
        const ownershipData = asset.ownership.general || asset.ownership;
        if (Array.isArray(ownershipData)) {
          const firstOwnership = ownershipData[0];
          ownership = {
            territories: firstOwnership?.territories,
            owner: firstOwnership?.owner,
            ratio: firstOwnership?.ratio,
          };
        } else if (ownershipData.owner) {
          ownership = {
            territories: ownershipData.territories,
            owner: ownershipData.owner,
            ratio: ownershipData.ratio,
          };
        }
        
        // Extract detailed ownership by right type
        mechanicalRights = extractRightTypeOwnership(asset.ownership.mechanical);
        performanceRights = extractRightTypeOwnership(asset.ownership.performance);
        syncRights = extractRightTypeOwnership(asset.ownership.synchronization);
      }
      
      results.push({
        ...extractedAsset,
        inCatalog,
        ownership,
        mechanicalRights,
        performanceRights,
        syncRights,
      });
    }

    console.log(`CMS Search: Returning ${results.length} results`);

    return {
      assets: results,
      total: totalResults || results.length,
    };
  } catch (error: any) {
    console.error('Error searching CMS assets:', error.message);
    return { assets: [], total: 0 };
  }
}

// Interface for territory-based ownership data (mirrors YouTube CMS ownership view)
export interface TerritoryOwnership {
  territory: string; // Country code (US, GB, IN, etc.)
  owners: {
    name: string;
    ratio: number; // Percentage (0-100)
  }[];
}

export interface AssetOwnershipByType {
  general?: TerritoryOwnership[];
  synchronization?: TerritoryOwnership[];
  performance?: TerritoryOwnership[];
  mechanical?: TerritoryOwnership[];
}

export interface DetailedAssetOwnership {
  assetId: string;
  title?: string;
  type?: string;
  writers?: string[];
  iswc?: string;
  ownership: AssetOwnershipByType;
  allTerritories: string[]; // List of all territories with ownership claims
  allOwners: string[]; // List of all unique owner names
}

// Fetch detailed ownership data for an asset by territory (like YouTube CMS ownership view)
export async function getAssetOwnershipDetails(assetId: string): Promise<DetailedAssetOwnership | null> {
  try {
    const contentOwner = await getContentOwner();
    if (!contentOwner) {
      console.log('No Content Manager access');
      return null;
    }

    const accessToken = await getYouTubePartnerAccessToken();
    
    // Fetch asset with full ownership details
    const url = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
    url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
    url.searchParams.append('id', assetId);
    url.searchParams.append('fetchMetadata', 'effective');
    url.searchParams.append('fetchOwnership', 'effective');

    console.log(`Fetching ownership details for asset: ${assetId}`);

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Asset ownership fetch error:', response.status, errorText);
      return null;
    }

    const data = await response.json();
    const asset = data.items?.[0];
    
    if (!asset) {
      console.log('Asset not found:', assetId);
      return null;
    }

    // Log full asset structure for debugging (especially for AA-prefix composition share IDs)
    console.log(`Asset ${assetId} type: ${asset.type}`);
    console.log(`Asset metadata keys:`, Object.keys(asset.metadata || {}));
    console.log('Asset ownership structure:', JSON.stringify(asset.ownership, null, 2).substring(0, 2000));
    if (asset.metadata?.music) {
      console.log('Music metadata title:', asset.metadata.music.title);
    }

    // Extract metadata - music compositions have metadata in .metadata.music
    // Composition shares may have metadata directly without a 'music' sub-object
    const metadata = asset.metadata?.music || asset.metadata || {};
    const title = metadata.title || asset.metadata?.music?.title || null;
    
    // Extract writers from composer and writer fields
    const writers: string[] = [];
    if (metadata.composer) {
      const composerArr = Array.isArray(metadata.composer) ? metadata.composer : [metadata.composer];
      composerArr.forEach((c: string) => { if (c && !writers.includes(c)) writers.push(c); });
    }
    if (metadata.writer) {
      const writerArr = Array.isArray(metadata.writer) ? metadata.writer : [metadata.writer];
      writerArr.forEach((w: string) => { if (w && !writers.includes(w)) writers.push(w); });
    }
    
    // Extract ISWC
    const iswc = metadata.iswc || null;
    
    // Process ownership data by type
    const ownership: AssetOwnershipByType = {};
    const allTerritories = new Set<string>();
    const allOwners = new Set<string>();
    
    // Helper function to process ownership entries for a right type
    // Handles both array format and single object format
    const processOwnership = (ownershipData: any): TerritoryOwnership[] => {
      // Normalize to array
      const ownershipArray = Array.isArray(ownershipData) ? ownershipData : 
                             ownershipData ? [ownershipData] : [];
      
      if (ownershipArray.length === 0) return [];
      
      // Group by territory
      const territoryMap = new Map<string, { name: string; ratio: number }[]>();
      
      for (const entry of ownershipArray) {
        // Resolve content owner ID to display name (e.g. ZqkBNuL8OPebXej9Imk1Xg → Sovereignty Digital)
        const rawOwner = entry.owner || 'Unknown';
        const owner = rawOwner === contentOwner.id ? contentOwner.displayName : rawOwner;
        const ratio = entry.ratio || 0;
        const territories = entry.territories || [];
        
        allOwners.add(owner);
        
        for (const territory of territories) {
          allTerritories.add(territory);
          
          if (!territoryMap.has(territory)) {
            territoryMap.set(territory, []);
          }
          territoryMap.get(territory)!.push({ name: owner, ratio });
        }
      }
      
      // Convert to array sorted by territory
      return Array.from(territoryMap.entries())
        .map(([territory, owners]) => ({ territory, owners }))
        .sort((a, b) => a.territory.localeCompare(b.territory));
    };
    
    // Process each ownership type
    if (asset.ownership) {
      if (asset.ownership.general) {
        ownership.general = processOwnership(asset.ownership.general);
      }
      if (asset.ownership.synchronization) {
        ownership.synchronization = processOwnership(asset.ownership.synchronization);
      }
      if (asset.ownership.performance) {
        ownership.performance = processOwnership(asset.ownership.performance);
      }
      if (asset.ownership.mechanical) {
        ownership.mechanical = processOwnership(asset.ownership.mechanical);
      }
    }

    console.log(`Asset ${assetId} ownership: ${allTerritories.size} territories, ${allOwners.size} owners, ${writers.length} writers`);

    return {
      assetId,
      title,
      type: asset.type,
      writers: writers.length > 0 ? writers : undefined,
      iswc: iswc || undefined,
      ownership,
      allTerritories: Array.from(allTerritories).sort(),
      allOwners: Array.from(allOwners).sort(),
    };
  } catch (error: any) {
    console.error('Error fetching asset ownership:', error.message);
    return null;
  }
}

export async function getGlobalAssetOwnership(assetId: string): Promise<any> {
  try {
    const contentOwner = await getContentOwner();
    if (!contentOwner) return null;
    const accessToken = await getYouTubePartnerAccessToken();

    const url = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
    url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
    url.searchParams.append('id', assetId);
    url.searchParams.append('fetchMetadata', 'effective');
    url.searchParams.append('fetchOwnership', 'effective');
    url.searchParams.append('fetchOwnershipConflicts', 'true');

    const response = await fetch(url.toString(), {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Accept': 'application/json' },
    });

    if (!response.ok) {
      console.log('Global asset fetch failed:', response.status);
      return null;
    }

    const data = await response.json();
    const asset = data.items?.[0];
    if (!asset) return null;

    const claimantMap = new Map<string, {
      name: string;
      general?: number;
      mechanical?: number;
      performance?: number;
      synchronization?: number;
      territories: Set<string>;
      source: 'effective' | 'conflict' | 'both';
    }>();

    // Collect all raw owner IDs first so we can batch-resolve them
    const allOwnershipSections = [
      ...(asset.ownership?.mechanical || []),
      ...(asset.ownership?.performance || []),
      ...(asset.ownership?.synchronization || []),
      ...(asset.ownership?.general || []),
      ...(asset.ownershipConflicts?.mechanical || []),
      ...(asset.ownershipConflicts?.performance || []),
      ...(asset.ownershipConflicts?.synchronization || []),
      ...(asset.ownershipConflicts?.general || []),
    ];
    const rawOwnerIds = [...new Set(allOwnershipSections.map(e => e.owner).filter(Boolean))];

    // Batch-resolve all content owner IDs to display names
    const nameMap = await resolveContentOwnerNames(rawOwnerIds);
    // Always ensure SD's own ID maps to its display name
    nameMap.set(contentOwner.id, contentOwner.displayName);

    const resolveName = (rawId: string) => nameMap.get(rawId) || rawId;

    const processOwnershipEntries = (entries: any[], rightType: string, source: 'effective' | 'conflict') => {
      const arr = Array.isArray(entries) ? entries : entries ? [entries] : [];
      for (const entry of arr) {
        const name = resolveName(entry.owner || 'Unknown');
        const ratio = typeof entry.ratio === 'number' ? entry.ratio : 0;
        const territories: string[] = entry.territories || [];

        if (!claimantMap.has(name)) {
          claimantMap.set(name, { name, territories: new Set(), source });
        }
        const claimant = claimantMap.get(name)!;
        (claimant as any)[rightType] = ratio;
        territories.forEach(t => claimant.territories.add(t));
        if (claimant.source !== source) claimant.source = 'both';
      }
    };

    if (asset.ownership) {
      if (asset.ownership.mechanical)      processOwnershipEntries(asset.ownership.mechanical, 'mechanical', 'effective');
      if (asset.ownership.performance)     processOwnershipEntries(asset.ownership.performance, 'performance', 'effective');
      if (asset.ownership.synchronization) processOwnershipEntries(asset.ownership.synchronization, 'synchronization', 'effective');
      if (asset.ownership.general)         processOwnershipEntries(asset.ownership.general, 'general', 'effective');
    }

    if (asset.ownershipConflicts) {
      if (asset.ownershipConflicts.mechanical)      processOwnershipEntries(asset.ownershipConflicts.mechanical, 'mechanical', 'conflict');
      if (asset.ownershipConflicts.performance)     processOwnershipEntries(asset.ownershipConflicts.performance, 'performance', 'conflict');
      if (asset.ownershipConflicts.synchronization) processOwnershipEntries(asset.ownershipConflicts.synchronization, 'synchronization', 'conflict');
      if (asset.ownershipConflicts.general)         processOwnershipEntries(asset.ownershipConflicts.general, 'general', 'conflict');
    }

    // For sound recording assets, YouTube uses 'general' to cover all right types.
    // Copy general into the specific types so they display correctly in the table.
    for (const claimant of claimantMap.values()) {
      if (claimant.general !== undefined) {
        if (claimant.mechanical === undefined) claimant.mechanical = claimant.general;
        if (claimant.performance === undefined) claimant.performance = claimant.general;
        if (claimant.synchronization === undefined) claimant.synchronization = claimant.general;
      }
    }

    // Determine whether asset uses general vs specific right types
    const usesGeneralRights = !!(asset.ownership?.general) && !asset.ownership?.mechanical && !asset.ownership?.performance && !asset.ownership?.synchronization;

    const claimants = Array.from(claimantMap.values()).map(c => ({
      ...c,
      territories: Array.from(c.territories).sort(),
    }));

    const societies = asset.metadata?.music?.societies || asset.metadata?.societies || [];

    return {
      assetId,
      title: asset.metadata?.music?.title || asset.metadata?.title,
      type: asset.type,
      iswc: asset.metadata?.music?.iswc,
      hasConflicts: !!asset.ownershipConflicts,
      usesGeneralRights,
      claimants,
      societies,
      rawOwnership: asset.ownership,
      rawConflicts: asset.ownershipConflicts,
    };
  } catch (error: any) {
    console.error('Global asset ownership error:', error.message);
    return null;
  }
}
