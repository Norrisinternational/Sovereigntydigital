import type { Composition, Alert } from "@shared/schema";
import { getSongviewSearchUrl, getBMIRepertoireUrl, getASCAPSearchUrl } from "./songview";

const ALLOWED_WEBHOOK_DOMAINS = [
  'hooks.zapier.com',
  'hook.us1.make.com',
  'hook.eu1.make.com',
  'hook.integromat.com',
  'webhook.site',
  'pipedream.net',
  'n8n.cloud',
  'automate.io',
];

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
    
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.startsWith('192.168.') || hostname.startsWith('10.') || hostname.startsWith('172.')) {
      return { valid: false, error: 'Webhook URL cannot point to local or private networks' };
    }
    
    const isAllowed = ALLOWED_WEBHOOK_DOMAINS.some(domain => 
      hostname === domain || hostname.endsWith('.' + domain)
    );
    
    if (!isAllowed) {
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
