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

export async function getMLCIdToken(): Promise<string> {
  await getMLCAccessToken(); // ensures cachedToken is populated
  if (!cachedToken?.idToken) throw new Error('MLC idToken not available');
  return cachedToken.idToken;
}

export async function getMLCAccessToken(): Promise<string> {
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
    const idToken = await getMLCIdToken();

    // CONFIRMED: POST /search/works + workTitle + idToken returns 200 with mlcSongCodes
    const searchBody: any = { workTitle: title };

    console.log(`Searching MLC for: "${title}" with writers: ${writers?.join(', ') || 'none'}`);

    const response = await fetch('https://public-api.themlc.com/search/works', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(searchBody),
    });

    const responseText = await response.text();
    console.log('MLC search response status:', response.status);
    console.log('MLC search response body:', responseText.substring(0, 500));

    if (!response.ok || !responseText || responseText.trim() === '') {
      console.log('MLC search returned no results or failed:', response.status);
      return [];
    }

    // Response format: { totalResults, nextToken, mlcSongCodes: ['SJ1H77', ...] }
    const data = JSON.parse(responseText);
    const mlcCodes: string[] = data.mlcSongCodes || [];
    console.log(`✓ MLC search returned ${data.totalResults} total results, ${mlcCodes.length} codes in this page`);

    if (mlcCodes.length === 0) return [];

    // Fetch details for the top codes (limit to first 5 to avoid slow responses)
    // /works only returns data for compositions where SD has publisher registration
    const topCodes = mlcCodes.slice(0, 5);
    const works = await getMultipleMLCWorks(topCodes);

    if (works.length > 0) {
      // SD is listed as publisher — return full detail
      return works.map(w => ({
        mlcSongCode: w.mlcSongCode,
        workTitle: w.primaryTitle,
        iswc: w.iswc,
        writers: w.writers,
      }));
    }

    // Song found in MLC global search but SD is not the registered publisher.
    // Return stub entries so the route can communicate the correct status.
    return topCodes.map(code => ({
      mlcSongCode: code,
      workTitle: undefined,
      iswc: undefined,
      writers: undefined,
      foundGlobally: true,  // marker: song exists in MLC but SD not publisher
    } as MLCWorkSearchResult & { foundGlobally?: boolean }));
  } catch (error: any) {
    console.error('MLC search error:', error.message);
    return [];
  }
}

export async function searchMLCByISWC(iswc: string): Promise<string | null> {
  try {
    const idToken = await getMLCIdToken();
    const response = await fetch('https://public-api.themlc.com/search/works', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ iswc }),
    });
    const text = await response.text();
    if (!response.ok || !text.trim()) return null;
    const data = JSON.parse(text);
    const codes: string[] = data.mlcSongCodes || [];
    if (codes.length === 0) return null;
    const works = await getMultipleMLCWorks(codes.slice(0, 3));
    return works[0]?.primaryTitle || null;
  } catch {
    return null;
  }
}

export async function getMLCWorkDetails(mlcSongCode: string): Promise<MLCWork | null> {
  try {
    const works = await getMultipleMLCWorks([mlcSongCode]);
    return works[0] ?? null;
  } catch (error: any) {
    console.error('MLC work fetch error:', error.message);
    return null;
  }
}

export async function searchMLCRecordings(title: string, artist?: string, isrc?: string): Promise<MLCRecording[]> {
  // Recordings endpoint not confirmed working — return empty gracefully
  console.log(`MLC recording search not available for: ${title}`);
  return [];
}

export async function getMultipleMLCWorks(mlcSongCodes: string[]): Promise<MLCWork[]> {
  try {
    if (mlcSongCodes.length === 0) return [];

    const idToken = await getMLCIdToken();

    console.log(`Fetching ${mlcSongCodes.length} MLC works...`);

    // CONFIRMED: POST /works with array of {mlcSongCode} objects returns 200
    // Returns works that Sovereignty Digital has publisher registration for in MLC
    const response = await fetch('https://public-api.themlc.com/works', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(mlcSongCodes.map(code => ({ mlcSongCode: code }))),
    });

    const responseText = await response.text();
    if (!response.ok) {
      console.error('MLC works fetch failed:', response.status, responseText.substring(0, 200));
      return [];
    }

    if (!responseText || responseText.trim() === '') return [];

    const works: MLCWork[] = JSON.parse(responseText);
    console.log(`✓ Retrieved ${works.length} MLC works (out of ${mlcSongCodes.length} codes)`);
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
