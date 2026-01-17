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

// Extract metadata from YouTube Partner API asset response
function extractAssetMetadata(asset: any): CMSAsset {
  const metadata = asset.metadata || [];
  const musicMetadata = metadata.find((m: any) => m.music) || {};
  const webMetadata = metadata.find((m: any) => m.web) || {};
  const movieMetadata = metadata.find((m: any) => m.movie) || {};
  const tvMetadata = metadata.find((m: any) => m.tvEpisode) || {};
  
  // Extract music-specific metadata
  const music = musicMetadata.music || {};
  const web = webMetadata.web || {};
  
  // Get the primary title from any available metadata
  const title = music.title || web.title || movieMetadata.movie?.title || 
                tvMetadata.tvEpisode?.title || asset.label || 'Untitled';
  
  // Extract writers/composers from music metadata
  const writers: string[] = [];
  if (music.composer) writers.push(music.composer);
  if (music.writer) writers.push(music.writer);
  if (music.originalPublishers) {
    music.originalPublishers.forEach((pub: string) => {
      if (!writers.includes(pub)) writers.push(pub);
    });
  }
  
  // Extract artists
  const artists: string[] = [];
  if (music.artist) artists.push(music.artist);
  if (music.performers && Array.isArray(music.performers)) {
    music.performers.forEach((p: string) => {
      if (!artists.includes(p)) artists.push(p);
    });
  }

  // Map asset type
  let assetType: CMSAsset['type'] = 'OTHER';
  switch (asset.type) {
    case 'COMPOSITION': assetType = 'COMPOSITION'; break;
    case 'SOUND_RECORDING': assetType = 'SOUND_RECORDING'; break;
    case 'MUSIC_VIDEO': assetType = 'MUSIC_VIDEO'; break;
    case 'WEB': assetType = 'WEB'; break;
    case 'MOVIE': assetType = 'MOVIE'; break;
    case 'TV_EPISODE': assetType = 'TV_EPISODE'; break;
    default: assetType = 'OTHER';
  }

  return {
    id: asset.id,
    type: assetType,
    title,
    description: music.notes || web.notes || '',
    customId: asset.customId || music.customId || undefined,
    iswc: music.iswc || undefined,
    isrc: music.isrc || undefined,
    hfaCode: music.hfaCode || undefined,
    label: music.label || asset.label || undefined,
    artists: artists.length > 0 ? artists : undefined,
    writers: writers.length > 0 ? writers : undefined,
    album: music.album || undefined,
    releaseDate: music.releaseDate || undefined,
    territory: asset.territory || undefined,
    metadata: {
      ownershipConflicts: asset.ownershipConflicts,
      status: asset.status,
      timeCreated: asset.timeCreated,
    },
  };
}

// Asset types to fetch from CMS - include all known types
const SUPPORTED_ASSET_TYPES = ['COMPOSITION', 'SOUND_RECORDING', 'MUSIC_VIDEO', 'WEB', 'MOVIE', 'TV_EPISODE', 'OTHER'];

export async function fetchAllCMSAssets(
  maxResults: number = 500, 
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
    console.log(`Fetching up to ${maxResults} assets of types: ${assetTypes.join(', ')}`);
    
    const accessToken = await getYouTubePartnerAccessToken();
    const allAssets: CMSAsset[] = [];
    let pageToken: string | undefined = undefined;
    let pageCount = 0;
    const assetTypeCounts: Record<string, number> = {};

    do {
      const url = new URL('https://www.googleapis.com/youtube/partner/v1/assets');
      url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      url.searchParams.append('fetchMetadata', 'METADATA_EFFECTIVE');
      url.searchParams.append('fetchOwnership', 'OWNERSHIP_EFFECTIVE');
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
        console.error('Assets API error:', response.status, errorText);
        break;
      }

      const data = await response.json();
      const assets = data.items || [];
      pageCount++;
      console.log(`  Page ${pageCount}: Retrieved ${assets.length} raw assets`);
      
      // Log raw asset types for debugging
      const rawTypes: Record<string, number> = {};
      assets.forEach((a: any) => {
        rawTypes[a.type || 'UNKNOWN'] = (rawTypes[a.type || 'UNKNOWN'] || 0) + 1;
      });
      console.log(`  Raw asset types on this page:`, JSON.stringify(rawTypes));

      for (const asset of assets) {
        if (allAssets.length >= maxResults) break;
        
        // Check if asset type is in our supported list
        if (asset.id && assetTypes.includes(asset.type)) {
          const extractedAsset = extractAssetMetadata(asset);
          allAssets.push(extractedAsset);
          
          // Track counts by type
          assetTypeCounts[asset.type] = (assetTypeCounts[asset.type] || 0) + 1;
          
          // Log first few assets for debugging
          if (allAssets.length <= 5) {
            console.log(`    Asset: ${extractedAsset.title} (${extractedAsset.type})`);
            if (extractedAsset.iswc) console.log(`      ISWC: ${extractedAsset.iswc}`);
            if (extractedAsset.isrc) console.log(`      ISRC: ${extractedAsset.isrc}`);
            if (extractedAsset.writers?.length) console.log(`      Writers: ${extractedAsset.writers.join(', ')}`);
          }
        }
      }

      pageToken = data.nextPageToken || undefined;
      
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

// Legacy function for backward compatibility - converts CMSAsset to YouTubeVideo format
export async function fetchCMSAssets(maxResults: number = 500): Promise<YouTubeVideo[]> {
  try {
    const contentOwner = await getContentOwner();
    
    if (!contentOwner) {
      console.log('No Content Manager access detected, falling back to personal channel videos');
      return fetchUserVideos(maxResults);
    }

    // Use the enhanced function but filter to compositions only for backward compatibility
    const cmsAssets = await fetchAllCMSAssets(maxResults, ['COMPOSITION', 'SOUND_RECORDING', 'MUSIC_VIDEO']);
    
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
