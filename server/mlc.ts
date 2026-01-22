// MLC (Mechanical Licensing Collective) API Integration

interface MLCAuthResponse {
  accessToken: string;
  refreshToken: string;
  idToken?: string;
  expiresIn: string;
  tokenType: string;
  scope?: string;
  error?: string;
  errorDescription?: string;
}

interface MLCWriter {
  writerFirstName?: string;
  writerLastName?: string;
  writerIPI?: string;
  writerId?: string;
  writerRoleCode?: string;
}

interface MLCPublisher {
  publisherName?: string;
  publisherId?: string;
  publisherIpiNumber?: string;
  publisherRoleCode?: string;
  collectionShare?: number;
  mlcPublisherNumber?: string;
}

export interface MLCWorkSearchResult {
  mlcSongCode?: string;
  workTitle?: string;
  iswc?: string;
  writers?: MLCWriter[];
}

export interface MLCWork {
  mlcSongCode?: string;
  primaryTitle?: string;
  iswc?: string;
  artists?: string;
  writers?: MLCWriter[];
  publishers?: MLCPublisher[];
  akas?: { akaTitle?: string; akaTitleTypeCode?: string }[];
}

export interface MLCRecording {
  id?: string;
  title?: string;
  artist?: string;
  isrc?: string;
  labels?: string;
  mlcsongCode?: string;
}

let cachedToken: { token: string; idToken: string; refreshToken: string; expiresAt: number } | null = null;

async function getMLCAccessToken(): Promise<string> {
  // Check if we have a valid cached token
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    console.log('Using cached MLC access token');
    return cachedToken.token;
  }

  const username = process.env.MLC_API_USERNAME;
  const password = process.env.MLC_API_PASSWORD;

  if (!username || !password) {
    throw new Error('MLC API credentials not configured. Please set MLC_API_USERNAME and MLC_API_PASSWORD environment variables.');
  }

  console.log('Authenticating with MLC API...');
  console.log(`Username: ${username}`);

  // Try to refresh if we have a refresh token
  if (cachedToken && cachedToken.refreshToken) {
    try {
      const refreshResponse = await fetch('https://public-api.themlc.com/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          refreshToken: cachedToken.refreshToken,
        }),
      });

      if (refreshResponse.ok) {
        const refreshData: MLCAuthResponse = await refreshResponse.json();
        if (refreshData.accessToken) {
          const expiresInMs = parseInt(refreshData.expiresIn || '3600') * 1000;
          cachedToken = {
            token: refreshData.accessToken,
            idToken: refreshData.idToken || cachedToken.idToken,
            refreshToken: refreshData.refreshToken || cachedToken.refreshToken,
            expiresAt: Date.now() + expiresInMs - 60000,
          };
          console.log('✓ MLC token refreshed successfully');
          return cachedToken.token;
        }
      }
    } catch (e) {
      console.log('Token refresh failed, will re-authenticate');
    }
  }

  const response = await fetch('https://public-api.themlc.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      password,
    }),
  });

  const responseText = await response.text();
  console.log('MLC auth response status:', response.status);
  console.log('MLC auth response:', responseText);

  if (!response.ok) {
    console.error('MLC auth failed:', response.status, responseText);
    throw new Error(`MLC authentication failed: ${response.status}`);
  }

  let data: MLCAuthResponse;
  try {
    data = JSON.parse(responseText);
  } catch (e) {
    throw new Error('Failed to parse MLC authentication response');
  }

  if (data.error) {
    throw new Error(`MLC authentication error: ${data.errorDescription || data.error}`);
  }

  if (!data.accessToken) {
    console.error('MLC response missing access token:', data);
    throw new Error('MLC authentication did not return an access token');
  }

  // Cache the token (expires_in is typically in seconds)
  const expiresInMs = parseInt(data.expiresIn || '3600') * 1000;
  cachedToken = {
    token: data.accessToken,
    idToken: data.idToken || '',
    refreshToken: data.refreshToken || '',
    expiresAt: Date.now() + expiresInMs - 60000, // Refresh 1 minute before expiry
  };

  console.log('✓ MLC authentication successful');
  console.log('Token type:', data.tokenType);
  console.log('Token expires in:', data.expiresIn);
  return data.accessToken;
}

export async function searchMLCByTitle(title: string, writers?: string[]): Promise<MLCWorkSearchResult[]> {
  try {
    await getMLCAccessToken();

    if (!cachedToken || !cachedToken.idToken) {
      console.error('No cached idToken available');
      return [];
    }

    // Build search body - MLC requires title, writers are optional but help narrow results
    const searchQuery: { title: string; writers?: { writerFirstName?: string; writerLastName?: string }[] } = {
      title: title,
    };
    
    // Add writers if provided
    if (writers && writers.length > 0) {
      searchQuery.writers = writers.map(name => {
        const parts = name.trim().split(/\s+/);
        if (parts.length === 1) {
          return { writerLastName: parts[0] };
        }
        return {
          writerFirstName: parts[0],
          writerLastName: parts.slice(1).join(' '),
        };
      });
    }

    console.log(`Searching MLC for: "${title}" with writers: ${writers?.join(', ') || 'none'}`);

    // Use idToken as the Bearer token (per MLC API documentation)
    const requestBody = JSON.stringify(searchQuery);
    console.log('MLC search request body:', requestBody);
    
    const response = await fetch('https://public-api.themlc.com/search/songcode', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cachedToken.idToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: requestBody,
    });

    const responseText = await response.text();
    console.log('MLC search response status:', response.status);
    console.log('MLC search response body:', responseText.substring(0, 500));

    // Handle 204 No Content (no results found)
    if (response.status === 204 || !responseText || responseText.trim() === '') {
      console.log('MLC search returned no results (204 No Content or empty body)');
      return [];
    }
    
    if (response.ok) {
      try {
        const results: MLCWorkSearchResult[] = JSON.parse(responseText);
        console.log(`✓ MLC search returned ${results.length} results`);
        return results;
      } catch (e) {
        console.error('Failed to parse MLC search response:', e);
        return [];
      }
    }

    console.error('MLC search failed:', response.status, responseText);
    return [];
  } catch (error: any) {
    console.error('MLC search error:', error.message);
    return [];
  }
}

export async function getMLCWorkDetails(mlcSongCode: string): Promise<MLCWork | null> {
  try {
    await getMLCAccessToken();

    if (!cachedToken || !cachedToken.idToken) {
      console.error('No cached idToken available');
      return null;
    }

    console.log(`Fetching MLC work details for: ${mlcSongCode}`);

    // Use idToken as the Bearer token (per MLC API documentation)
    const response = await fetch(`https://public-api.themlc.com/work/id/${mlcSongCode}`, {
      headers: {
        'Authorization': `Bearer ${cachedToken.idToken}`,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.log(`MLC work not found: ${mlcSongCode}`);
        return null;
      }
      const errorText = await response.text();
      console.error('MLC work fetch failed:', response.status, errorText);
      return null;
    }

    const work: MLCWork = await response.json();
    console.log(`✓ MLC work details retrieved: ${work.primaryTitle}`);
    return work;
  } catch (error: any) {
    console.error('MLC work fetch error:', error.message);
    return null;
  }
}

export async function searchMLCRecordings(title: string, artist?: string, isrc?: string): Promise<MLCRecording[]> {
  try {
    await getMLCAccessToken();

    if (!cachedToken || !cachedToken.idToken) {
      console.error('No cached idToken available');
      return [];
    }

    const searchBody: { title?: string; artist?: string; isrc?: string } = {};
    if (title) searchBody.title = title;
    if (artist) searchBody.artist = artist;
    if (isrc) searchBody.isrc = isrc;

    console.log(`Searching MLC recordings:`, searchBody);

    // Use idToken as the Bearer token (per MLC API documentation)
    const response = await fetch('https://public-api.themlc.com/search/recordings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cachedToken.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(searchBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('MLC recording search failed:', response.status, errorText);
      return [];
    }

    const results: MLCRecording[] = await response.json();
    console.log(`✓ MLC recording search returned ${results.length} results`);
    return results;
  } catch (error: any) {
    console.error('MLC recording search error:', error.message);
    return [];
  }
}

export async function getMultipleMLCWorks(mlcSongCodes: string[]): Promise<MLCWork[]> {
  try {
    if (mlcSongCodes.length === 0) return [];

    await getMLCAccessToken();

    if (!cachedToken || !cachedToken.idToken) {
      console.error('No cached idToken available');
      return [];
    }

    console.log(`Fetching ${mlcSongCodes.length} MLC works...`);

    // Use idToken as the Bearer token (per MLC API documentation)
    const response = await fetch('https://public-api.themlc.com/works', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cachedToken.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mlcSongCodes.map(code => ({ mlcsongCode: code }))),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('MLC works fetch failed:', response.status, errorText);
      return [];
    }

    const works: MLCWork[] = await response.json();
    console.log(`✓ Retrieved ${works.length} MLC works`);
    return works;
  } catch (error: any) {
    console.error('MLC works fetch error:', error.message);
    return [];
  }
}

// Format MLC results for display
export function formatMLCWriters(writers?: MLCWriter[]): string[] {
  if (!writers) return [];
  return writers
    .filter(w => w.writerFirstName || w.writerLastName)
    .map(w => {
      const name = [w.writerFirstName, w.writerLastName].filter(Boolean).join(' ');
      const role = w.writerRoleCode ? ` (${w.writerRoleCode})` : '';
      return name + role;
    });
}

export function formatMLCPublishers(publishers?: MLCPublisher[]): { name: string; share?: number }[] {
  if (!publishers) return [];
  return publishers
    .filter(p => p.publisherName)
    .map(p => ({
      name: p.publisherName!,
      share: p.collectionShare,
    }));
}
