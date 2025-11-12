import { google } from 'googleapis';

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

  const settings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=youtube',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!settings) {
    throw new Error('YouTube not connected');
  }
  
  return settings;
}

async function getAccessToken() {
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

export interface ContentOwnerInfo {
  id: string;
  displayName: string;
}

export async function getContentOwner(): Promise<ContentOwnerInfo | null> {
  try {
    console.log('Attempting to fetch Content Owner information...');
    const accessToken = await getYouTubePartnerAccessToken();
    
    const response = await fetch('https://youtubepartner.googleapis.com/youtube/partner/v1/contentOwners?fetchMine=true', {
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
    return {
      id: contentOwner.id,
      displayName: contentOwner.displayName || 'Unknown',
    };
  } catch (error: any) {
    console.error('Error fetching content owner:');
    console.error('  Error message:', error.message);
    console.error('  Error code:', error.code);
    return null;
  }
}

export async function fetchCMSAssets(maxResults: number = 500): Promise<YouTubeVideo[]> {
  try {
    const contentOwner = await getContentOwner();
    
    if (!contentOwner) {
      console.log('No Content Manager access detected, falling back to personal channel videos');
      return fetchUserVideos(maxResults);
    }

    console.log(`Found Content Owner: ${contentOwner.displayName} (${contentOwner.id})`);
    console.log(`Fetching up to ${maxResults} assets from CMS...`);
    
    const accessToken = await getYouTubePartnerAccessToken();
    const allAssets: YouTubeVideo[] = [];
    let pageToken: string | undefined = undefined;
    let pageCount = 0;

    do {
      const url = new URL('https://youtubepartner.googleapis.com/youtube/partner/v1/assets');
      url.searchParams.append('onBehalfOfContentOwner', contentOwner.id);
      url.searchParams.append('fetchMatchPolicy', 'MATCH_POLICY_MOST_RECENT');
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
      console.log(`  Page ${pageCount}: Retrieved ${assets.length} assets`);

      for (const asset of assets) {
        if (allAssets.length >= maxResults) break;
        
        if (asset.id && asset.type === 'COMPOSITION') {
          const metadata = asset.metadata?.find((m: any) => m.title);
          const notes = metadata?.notes || '';
          
          allAssets.push({
            id: asset.id,
            title: metadata?.title || asset.label || 'Untitled',
            description: notes,
            publishedAt: asset.metadata?.[0]?.released || new Date().toISOString(),
            thumbnailUrl: undefined,
          });
        }
      }

      pageToken = data.nextPageToken || undefined;
      
      if (allAssets.length >= maxResults) {
        console.log(`  Reached maximum limit of ${maxResults} assets`);
        break;
      }
    } while (pageToken);

    console.log(`✓ Total compositions retrieved: ${allAssets.length}`);
    return allAssets;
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
