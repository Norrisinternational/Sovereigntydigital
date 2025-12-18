import type { Composition, Alert } from "@shared/schema";
import { getSongviewSearchUrl, getBMIRepertoireUrl, getASCAPSearchUrl } from "./songview";

const ALLOWED_WEBHOOK_DOMAINS = new Set([
  'hooks.zapier.com',
  'hook.us1.make.com',
  'hook.eu1.make.com',
  'hook.eu2.make.com',
  'hook.integromat.com',
  'webhook.site',
  'eo1234abcd.execute-api.us-east-1.amazonaws.com',
]);

const ALLOWED_WEBHOOK_DOMAIN_SUFFIXES = [
  '.pipedream.net',
  '.n8n.cloud',
  '.automate.io',
  '.hooks.zapier.com',
];

function isPrivateIP(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 127) return true;
    if (a === 0) return true;
  }
  
  return false;
}

export function validateWebhookUrl(url: string): { valid: boolean; error?: string } {
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'Webhook URL is required' };
  }

  try {
    const parsed = new URL(url);
    
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Webhook URL must use HTTPS' };
    }
    
    const hostname = parsed.hostname.toLowerCase();
    
    if (isPrivateIP(hostname)) {
      return { valid: false, error: 'Webhook URL cannot point to local or private networks' };
    }
    
    if (hostname.includes('..') || hostname.startsWith('.') || hostname.endsWith('.')) {
      return { valid: false, error: 'Invalid hostname format' };
    }
    
    const isExactMatch = ALLOWED_WEBHOOK_DOMAINS.has(hostname);
    
    const isSuffixMatch = ALLOWED_WEBHOOK_DOMAIN_SUFFIXES.some(suffix => {
      if (!hostname.endsWith(suffix)) return false;
      const prefix = hostname.slice(0, -suffix.length);
      return prefix.length > 0 && !prefix.includes('.') && /^[a-z0-9-]+$/.test(prefix);
    });
    
    if (!isExactMatch && !isSuffixMatch) {
      return { 
        valid: false, 
        error: `Webhook domain not allowed. Supported services: Zapier, Make (Integromat), Pipedream, n8n. Domain "${hostname}" is not in the allowed list.` 
      };
    }
    
    return { valid: true };
  } catch (e) {
    return { valid: false, error: 'Invalid URL format' };
  }
}

export type WebhookEventType = 
  | 'composition.created'
  | 'composition.conflict'
  | 'composition.insufficient'
  | 'alert.created'
  | 'sync.completed';

export interface WebhookPayload {
  event: WebhookEventType;
  timestamp: string;
  data: any;
}

export interface CompositionWebhookData {
  id: string;
  title: string;
  ytAssetId: string;
  iswc: string | null;
  hfaCode: string | null;
  writers: string[] | null;
  ownershipStatus: string;
  mechanicalRights: number;
  performanceRights: number;
  synchronizationRights: number;
  searchLinks: {
    songview: string;
    bmi: string;
    ascap: string;
    mlc: string;
  };
}

export interface SyncWebhookData {
  syncedCount: number;
  totalCount: number;
  newConflicts: number;
  newInsufficient: number;
  compositions: CompositionWebhookData[];
}

function buildCompositionData(composition: Composition): CompositionWebhookData {
  const searchTitle = composition.title;
  const writerName = composition.writers?.[0] || '';
  
  return {
    id: composition.id,
    title: composition.title,
    ytAssetId: composition.ytAssetId,
    iswc: composition.iswc,
    hfaCode: composition.hfaCode,
    writers: composition.writers,
    ownershipStatus: composition.ownershipStatus,
    mechanicalRights: composition.mechanicalRights,
    performanceRights: composition.performanceRights,
    synchronizationRights: composition.synchronizationRights,
    searchLinks: {
      songview: getSongviewSearchUrl(searchTitle),
      bmi: getBMIRepertoireUrl(searchTitle),
      ascap: getASCAPSearchUrl(searchTitle),
      mlc: `https://portal.themlc.com/search?title=${encodeURIComponent(searchTitle)}${writerName ? `&writer=${encodeURIComponent(writerName)}` : ''}`,
    },
  };
}

export async function sendWebhook(
  webhookUrl: string,
  event: WebhookEventType,
  data: any
): Promise<{ success: boolean; error?: string }> {
  if (!webhookUrl) {
    return { success: false, error: 'No webhook URL configured' };
  }

  const payload: WebhookPayload = {
    event,
    timestamp: new Date().toISOString(),
    data,
  };

  try {
    console.log(`Sending webhook: ${event} to ${webhookUrl.substring(0, 50)}...`);
    
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Webhook failed: ${response.status} - ${errorText}`);
      return { success: false, error: `HTTP ${response.status}: ${errorText}` };
    }

    console.log(`Webhook sent successfully: ${event}`);
    return { success: true };
  } catch (error: any) {
    console.error(`Webhook error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

export async function sendCompositionCreatedWebhook(
  webhookUrl: string,
  composition: Composition
): Promise<{ success: boolean; error?: string }> {
  return sendWebhook(webhookUrl, 'composition.created', buildCompositionData(composition));
}

export async function sendConflictWebhook(
  webhookUrl: string,
  composition: Composition
): Promise<{ success: boolean; error?: string }> {
  return sendWebhook(webhookUrl, 'composition.conflict', buildCompositionData(composition));
}

export async function sendInsufficientWebhook(
  webhookUrl: string,
  composition: Composition
): Promise<{ success: boolean; error?: string }> {
  return sendWebhook(webhookUrl, 'composition.insufficient', buildCompositionData(composition));
}

export async function sendAlertWebhook(
  webhookUrl: string,
  alert: Alert,
  composition?: Composition
): Promise<{ success: boolean; error?: string }> {
  return sendWebhook(webhookUrl, 'alert.created', {
    alert: {
      id: alert.id,
      type: alert.type,
      message: alert.message,
      createdAt: alert.createdAt,
    },
    composition: composition ? buildCompositionData(composition) : null,
  });
}

export async function sendSyncCompletedWebhook(
  webhookUrl: string,
  syncedCompositions: Composition[],
  totalCount: number
): Promise<{ success: boolean; error?: string }> {
  const newConflicts = syncedCompositions.filter(c => c.ownershipStatus === 'conflict').length;
  const newInsufficient = syncedCompositions.filter(c => c.ownershipStatus === 'insufficient').length;
  
  const data: SyncWebhookData = {
    syncedCount: syncedCompositions.length,
    totalCount,
    newConflicts,
    newInsufficient,
    compositions: syncedCompositions.map(buildCompositionData),
  };
  
  return sendWebhook(webhookUrl, 'sync.completed', data);
}
