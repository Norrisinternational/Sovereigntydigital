import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FileText, Plus, Trash2, ExternalLink, Settings as SettingsIcon, Bell, Upload, Webhook, CheckCircle2, XCircle, Loader2, Key, Wallet, Link2, Copy, Wrench, RefreshCw, Tag, Users, LibraryBig, AlertTriangle } from "lucide-react";
import { SiCoinbase } from "react-icons/si";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Contract, Composition } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { SiZapier, SiGoogle, SiYoutube } from "react-icons/si";

export default function Settings() {
  const { toast } = useToast();
  const [addContractOpen, setAddContractOpen] = useState(false);
  const [contractForm, setContractForm] = useState({
    compositionId: "",
    fileName: "",
    fileUrl: "",
    fileType: "",
    notes: "",
  });
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookTestLoading, setWebhookTestLoading] = useState(false);
  const [googleTestLoading, setGoogleTestLoading] = useState(false);
  const [importTokenValue, setImportTokenValue] = useState("");
  const [importTokenLoading, setImportTokenLoading] = useState(false);
  const [showImportToken, setShowImportToken] = useState(false);
  const [showExportToken, setShowExportToken] = useState(false);
  const [exportedToken, setExportedToken] = useState("");
  const [mlcBulkLoading, setMlcBulkLoading] = useState(false);
  const [mlcBulkResults, setMlcBulkResults] = useState<any>(null);

  const { data: contracts = [], isLoading: contractsLoading } = useQuery<Contract[]>({
    queryKey: ['/api/contracts'],
  });

  const { data: webhookSettings, isLoading: webhookLoading } = useQuery<{ webhookUrl: string | null; configured: boolean }>({
    queryKey: ['/api/settings/webhook'],
  });

  const { data: googleCredentials, isLoading: googleCredentialsLoading } = useQuery<{ 
    configured: boolean; 
    hasClientId: boolean; 
    hasClientSecret: boolean;
    authorized: boolean;
  }>({
    queryKey: ['/api/settings/google-credentials'],
  });

  const { data: compositions = [] } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
  });

  const { data: coinbaseStatus, isLoading: coinbaseLoading } = useQuery<{ 
    configured: boolean; 
    network: string;
    message: string;
  }>({
    queryKey: ['/api/coinbase/status'],
  });

  const createContractMutation = useMutation({
    mutationFn: async (contract: typeof contractForm) => {
      const res = await apiRequest('POST', '/api/contracts', contract);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
      setAddContractOpen(false);
      setContractForm({ compositionId: "", fileName: "", fileUrl: "", fileType: "", notes: "" });
      toast({
        title: "Contract Added",
        description: "Contract has been saved successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save contract. Please try again.",
        variant: "destructive",
      });
    },
  });

  const deleteContractMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest('DELETE', `/api/contracts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
      toast({
        title: "Contract Deleted",
        description: "Contract has been removed.",
      });
    },
  });

  const saveWebhookMutation = useMutation({
    mutationFn: async (url: string) => {
      const res = await apiRequest('POST', '/api/settings/webhook', { webhookUrl: url });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/settings/webhook'] });
      toast({
        title: "Webhook Saved",
        description: data.message || "Webhook URL has been saved successfully.",
      });
    },
    onError: async (error: any) => {
      let message = "Failed to save webhook URL.";
      try {
        const data = await error.json?.();
        message = data?.error || message;
      } catch {}
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    },
  });

  const authorizeGoogle = async () => {
    try {
      const res = await apiRequest('GET', '/api/youtube/auth-url');
      const data = await res.json();
      if (data.authUrl) {
        window.location.href = data.authUrl;
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to start authorization. Please check your credentials.",
        variant: "destructive",
      });
    }
  };

  const importToken = async () => {
    if (!importTokenValue.trim()) {
      toast({
        title: "Error",
        description: "Please enter a refresh token to import.",
        variant: "destructive",
      });
      return;
    }
    
    setImportTokenLoading(true);
    try {
      const res = await apiRequest('POST', '/api/youtube/import-token', { 
        refreshToken: importTokenValue.trim() 
      });
      const data = await res.json();
      
      if (data.success) {
        toast({
          title: "Token Imported",
          description: `Successfully connected to ${data.contentOwner?.displayName || 'YouTube CMS'}!`,
        });
        setImportTokenValue("");
        setShowImportToken(false);
        queryClient.invalidateQueries({ queryKey: ['/api/settings/google-credentials'] });
      } else {
        toast({
          title: "Import Failed",
          description: data.error || "Failed to import token. Please check the token and try again.",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to import token. Please check the token and try again.",
        variant: "destructive",
      });
    } finally {
      setImportTokenLoading(false);
    }
  };

  const exportToken = async () => {
    try {
      const res = await apiRequest('GET', '/api/youtube/get-refresh-token');
      const data = await res.json();
      if (data.refreshToken) {
        setExportedToken(data.refreshToken);
        setShowExportToken(true);
        toast({
          title: "Token Retrieved",
          description: "Copy the token below to sync to another environment.",
        });
      } else {
        toast({
          title: "No Token Found",
          description: "YouTube is not connected or no refresh token is saved.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to retrieve token.",
        variant: "destructive",
      });
    }
  };

  const copyTokenToClipboard = () => {
    navigator.clipboard.writeText(exportedToken);
    toast({
      title: "Copied!",
      description: "Token copied to clipboard. Paste it in the development environment.",
    });
  };

  const testGoogleConnection = async () => {
    setGoogleTestLoading(true);
    try {
      const res = await apiRequest('GET', '/api/youtube/test');
      const data = await res.json();
      if (data.connected) {
        toast({
          title: "Connection Successful",
          description: `Connected to Content Manager: ${data.contentOwner?.displayName || 'Unknown'}`,
        });
      } else {
        toast({
          title: "Connection Issue",
          description: data.message || "Could not connect to Content Manager.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to test connection.",
        variant: "destructive",
      });
    } finally {
      setGoogleTestLoading(false);
    }
  };

  const clearGoogleCredentials = async () => {
    try {
      await apiRequest('DELETE', '/api/settings/google-credentials');
      queryClient.invalidateQueries({ queryKey: ['/api/settings/google-credentials'] });
      toast({
        title: "Credentials Cleared",
        description: "Google Cloud credentials have been removed.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to clear credentials.",
        variant: "destructive",
      });
    }
  };

  const testWebhook = async () => {
    setWebhookTestLoading(true);
    try {
      const res = await apiRequest('POST', '/api/settings/webhook/test', {});
      const data = await res.json();
      toast({
        title: "Test Successful",
        description: data.message || "Webhook test sent successfully!",
      });
    } catch (error: any) {
      let message = "Webhook test failed.";
      try {
        const data = await error.json?.();
        message = data?.error || message;
      } catch {}
      toast({
        title: "Test Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setWebhookTestLoading(false);
    }
  };

  const fixTitlesMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/youtube/fix-titles');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      toast({
        title: "Titles Fixed",
        description: data.message || `Fixed ${data.fixed} composition titles`,
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to fix titles.", variant: "destructive" });
    },
  });

  const bulkSyncOwnershipMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/youtube/bulk-sync-ownership');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      toast({
        title: "Ownership Synced",
        description: data.message || `Synced ${data.synced} compositions`,
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to bulk sync ownership.", variant: "destructive" });
    },
  });

  const resolveClaimersMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/youtube/resolve-claimers');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      toast({
        title: "Claimers Resolved",
        description: data.message || `Resolved ${data.resolved} claimer names`,
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to resolve claimer names.", variant: "destructive" });
    },
  });

  const unknownTitleCount = compositions.filter(c =>
    c.ytAssetId && (c.title === c.ytAssetId || /^[A-Z0-9]{10,}$/i.test(c.title))
  ).length;

  const zeroRightsCount = compositions.filter(c =>
    c.ytAssetId &&
    /^A\d+$/.test(c.ytAssetId) &&
    c.mechanicalRights === 0 &&
    c.performanceRights === 0 &&
    c.synchronizationRights === 0
  ).length;

  // Sync webhook URL state with fetched data
  useEffect(() => {
    if (webhookSettings?.webhookUrl) {
      setWebhookUrl(webhookSettings.webhookUrl);
    }
  }, [webhookSettings?.webhookUrl]);

  const runMlcBulkCheck = async () => {
    setMlcBulkLoading(true);
    try {
      const res = await fetch('/api/mlc/bulk-check', { method: 'POST' });
      const data = await res.json();
      setMlcBulkResults(data);
    } finally {
      setMlcBulkLoading(false);
    }
  };

  const exportMlcCsv = () => {
    if (!mlcBulkResults) return;
    const rows = [
      ['Title', 'Status', 'MLC Song Code', 'Total MLC Results'],
      ...mlcBulkResults.results.map((r: any) => [
        r.title, r.status, r.mlcSongCode || '', r.totalResults || 0
      ])
    ];
    const csv = rows.map((r: any[]) => r.map(String).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mlc-bulk-check-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleAddContract = () => {
    if (!contractForm.fileName || !contractForm.fileUrl) {
      toast({
        title: "Validation Error",
        description: "File name and URL are required.",
        variant: "destructive",
      });
      return;
    }
    createContractMutation.mutate(contractForm);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Manage your account, contracts, and notification preferences
        </p>
      </div>

      <Tabs defaultValue="contracts" className="w-full">
        <TabsList>
          <TabsTrigger value="contracts" data-testid="tab-contracts">
            <FileText className="w-4 h-4 mr-2" />
            Contracts
          </TabsTrigger>
          <TabsTrigger value="integrations" data-testid="tab-integrations">
            <Webhook className="w-4 h-4 mr-2" />
            Integrations
          </TabsTrigger>
          <TabsTrigger value="notifications" data-testid="tab-notifications">
            <Bell className="w-4 h-4 mr-2" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="general" data-testid="tab-general">
            <SettingsIcon className="w-4 h-4 mr-2" />
            General
          </TabsTrigger>
          <TabsTrigger value="blockchain" data-testid="tab-blockchain">
            <Wallet className="w-4 h-4 mr-2" />
            Blockchain
          </TabsTrigger>
        </TabsList>

        <TabsContent value="contracts" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Contract Management</CardTitle>
                  <CardDescription>
                    Upload and manage contracts for your compositions
                  </CardDescription>
                </div>
                <Dialog open={addContractOpen} onOpenChange={setAddContractOpen}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-add-contract">
                      <Plus className="w-4 h-4 mr-2" />
                      Add Contract
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add Contract</DialogTitle>
                      <DialogDescription>
                        Add contract details for a composition. You can link to an external document URL.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Composition (Optional)</Label>
                        <Select
                          value={contractForm.compositionId}
                          onValueChange={(v) => setContractForm({ ...contractForm, compositionId: v })}
                        >
                          <SelectTrigger data-testid="select-composition">
                            <SelectValue placeholder="Select a composition" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">No composition</SelectItem>
                            {compositions.map((comp) => (
                              <SelectItem key={comp.id} value={comp.id}>
                                {comp.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Contract Name *</Label>
                        <Input
                          placeholder="e.g., Publishing Agreement - Song Title"
                          value={contractForm.fileName}
                          onChange={(e) => setContractForm({ ...contractForm, fileName: e.target.value })}
                          data-testid="input-contract-name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Document URL *</Label>
                        <Input
                          placeholder="https://drive.google.com/..."
                          value={contractForm.fileUrl}
                          onChange={(e) => setContractForm({ ...contractForm, fileUrl: e.target.value })}
                          data-testid="input-contract-url"
                        />
                        <p className="text-xs text-muted-foreground">
                          Link to your contract stored in Google Drive, Dropbox, or other cloud storage
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>Document Type</Label>
                        <Select
                          value={contractForm.fileType}
                          onValueChange={(v) => setContractForm({ ...contractForm, fileType: v })}
                        >
                          <SelectTrigger data-testid="select-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="publishing">Publishing Agreement</SelectItem>
                            <SelectItem value="sync">Sync License</SelectItem>
                            <SelectItem value="mechanical">Mechanical License</SelectItem>
                            <SelectItem value="master">Master Use License</SelectItem>
                            <SelectItem value="administration">Administration Agreement</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Notes</Label>
                        <Textarea
                          placeholder="Additional notes about this contract..."
                          value={contractForm.notes}
                          onChange={(e) => setContractForm({ ...contractForm, notes: e.target.value })}
                          data-testid="input-contract-notes"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setAddContractOpen(false)}>
                        Cancel
                      </Button>
                      <Button 
                        onClick={handleAddContract}
                        disabled={createContractMutation.isPending}
                        data-testid="button-save-contract"
                      >
                        {createContractMutation.isPending ? "Saving..." : "Save Contract"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              {contractsLoading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Loading contracts...
                </div>
              ) : contracts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No contracts added yet</p>
                  <p className="text-sm mt-1">Click "Add Contract" to get started</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {contracts.map((contract) => {
                    const composition = compositions.find(c => c.id === contract.compositionId);
                    return (
                      <div
                        key={contract.id}
                        className="flex items-center justify-between p-4 rounded-lg border hover-elevate"
                        data-testid={`contract-item-${contract.id}`}
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-muted rounded flex items-center justify-center">
                            <FileText className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <div>
                            <div className="font-medium">{contract.fileName}</div>
                            <div className="text-sm text-muted-foreground flex items-center gap-2">
                              {contract.fileType && (
                                <Badge variant="secondary" className="text-xs">
                                  {contract.fileType}
                                </Badge>
                              )}
                              {composition && (
                                <span>Linked to: {composition.title}</span>
                              )}
                              <span>
                                Added {formatDistanceToNow(new Date(contract.uploadedAt), { addSuffix: true })}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => window.open(contract.fileUrl, '_blank')}
                            data-testid={`button-view-contract-${contract.id}`}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteContractMutation.mutate(contract.id)}
                            data-testid={`button-delete-contract-${contract.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SiYoutube className="w-5 h-5 text-red-600" />
                YouTube Content ID API
              </CardTitle>
              <CardDescription>
                Connect your own Google Cloud project with Content ID API enabled
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 bg-muted rounded-lg space-y-3">
                <h4 className="font-medium">Setup Instructions</h4>
                <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
                  <li>Go to <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" className="text-primary underline">Google Cloud Console</a></li>
                  <li>Create a new project or select an existing one</li>
                  <li>Enable the "YouTube Content ID API"</li>
                  <li>Configure OAuth consent screen with <code className="bg-background px-1 py-0.5 rounded text-xs">youtubepartner</code> scope</li>
                  <li>Create OAuth 2.0 credentials (Web application type)</li>
                  <li>Add redirect URI: <code className="bg-background px-1 py-0.5 rounded text-xs">{window.location.origin}/api/youtube/oauth-callback</code></li>
                  <li>Add your credentials to Replit Secrets (see below)</li>
                </ol>
              </div>

              <div className="flex items-center gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Status:</span>
                  {googleCredentialsLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : googleCredentials?.authorized ? (
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400" data-testid="badge-google-authorized">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Authorized
                    </Badge>
                  ) : googleCredentials?.configured ? (
                    <Badge className="bg-yellow-500/20 text-yellow-700 dark:text-yellow-400" data-testid="badge-google-configured">
                      <Key className="w-3 h-3 mr-1" />
                      Secrets Configured - Authorization Required
                    </Badge>
                  ) : (
                    <Badge variant="secondary" data-testid="badge-google-not-configured">
                      <XCircle className="w-3 h-3 mr-1" />
                      Not configured
                    </Badge>
                  )}
                </div>
              </div>

              {!googleCredentials?.configured ? (
                <div className="space-y-4">
                  <div className="p-4 border rounded-lg bg-background">
                    <h4 className="font-medium mb-3">Add these secrets to your Replit project:</h4>
                    <div className="space-y-3 text-sm">
                      <div className="flex items-center gap-2 p-2 bg-muted rounded">
                        <code className="font-mono text-xs">GOOGLE_CLIENT_ID</code>
                        <span className="text-muted-foreground">= Your OAuth Client ID</span>
                      </div>
                      <div className="flex items-center gap-2 p-2 bg-muted rounded">
                        <code className="font-mono text-xs">GOOGLE_CLIENT_SECRET</code>
                        <span className="text-muted-foreground">= Your OAuth Client Secret</span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Go to the "Secrets" tab in your Replit workspace to add these securely.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    {!googleCredentials?.authorized && (
                      <Button
                        onClick={authorizeGoogle}
                        data-testid="button-authorize-google"
                      >
                        <SiGoogle className="w-4 h-4 mr-2" />
                        Authorize with Google
                      </Button>
                    )}
                    {googleCredentials?.authorized && (
                      <Button
                        variant="outline"
                        onClick={testGoogleConnection}
                        disabled={googleTestLoading}
                        data-testid="button-test-google"
                      >
                        {googleTestLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 mr-2" />
                        )}
                        Test Connection
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onClick={clearGoogleCredentials}
                      data-testid="button-clear-google-authorization"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Clear Authorization
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowImportToken(!showImportToken)}
                      data-testid="button-toggle-import-token"
                    >
                      <Key className="w-4 h-4 mr-2" />
                      {showImportToken ? 'Hide' : 'Import Token'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={exportToken}
                      data-testid="button-export-token"
                    >
                      <Copy className="w-4 h-4 mr-2" />
                      Export Token
                    </Button>
                  </div>
                  
                  {showExportToken && exportedToken && (
                    <div className="mt-4 p-4 border rounded-lg space-y-3 bg-muted/50">
                      <div className="space-y-2">
                        <Label>Refresh Token (for syncing to other environments)</Label>
                        <div className="flex gap-2">
                          <Input
                            type="text"
                            readOnly
                            value={exportedToken}
                            className="font-mono text-xs"
                            data-testid="input-export-token"
                          />
                          <Button onClick={copyTokenToClipboard} data-testid="button-copy-token">
                            <Copy className="w-4 h-4 mr-2" />
                            Copy
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Copy this token and paste it in the development environment's Import Token field.
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {showImportToken && (
                    <div className="mt-4 p-4 border rounded-lg space-y-3 bg-muted/50">
                      <div className="space-y-2">
                        <Label htmlFor="import-token">Import Refresh Token (Development Only)</Label>
                        <p className="text-xs text-muted-foreground">
                          This feature allows syncing tokens between environments during development.
                          The token export/import endpoints are only available in development mode for security.
                        </p>
                        <div className="flex gap-2">
                          <Input
                            id="import-token"
                            type="password"
                            placeholder="Paste refresh token from production..."
                            value={importTokenValue}
                            onChange={(e) => setImportTokenValue(e.target.value)}
                            data-testid="input-import-token"
                          />
                          <Button
                            onClick={importToken}
                            disabled={importTokenLoading || !importTokenValue.trim()}
                            data-testid="button-import-token"
                          >
                            {importTokenLoading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              'Import'
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  <p className="text-xs text-muted-foreground">
                    To change credentials, update the secrets in your Replit Secrets tab.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SiZapier className="w-5 h-5" />
                Zapier Integration
              </CardTitle>
              <CardDescription>
                Connect to Zapier to automate workflows when compositions are synced or conflicts are detected
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 bg-muted rounded-lg space-y-3">
                <h4 className="font-medium">How it works</h4>
                <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
                  <li>Create a new Zap in Zapier and choose "Webhooks by Zapier" as your trigger</li>
                  <li>Select "Catch Hook" as the trigger event</li>
                  <li>Copy the webhook URL that Zapier generates</li>
                  <li>Paste it below and save</li>
                  <li>Click "Test Webhook" to verify the connection</li>
                </ol>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="webhook-url">Webhook URL</Label>
                  <div className="flex gap-2">
                    <Input
                      id="webhook-url"
                      placeholder="https://hooks.zapier.com/hooks/catch/..."
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      data-testid="input-webhook-url"
                      className="flex-1"
                    />
                    <Button
                      onClick={() => saveWebhookMutation.mutate(webhookUrl)}
                      disabled={saveWebhookMutation.isPending}
                      data-testid="button-save-webhook"
                    >
                      {saveWebhookMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Save"
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Supported services: Zapier, Make (Integromat), Pipedream, n8n
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Status:</span>
                    {webhookLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : webhookSettings?.configured ? (
                      <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="secondary">
                        <XCircle className="w-3 h-3 mr-1" />
                        Not configured
                      </Badge>
                    )}
                  </div>
                  
                  {webhookSettings?.configured && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={testWebhook}
                      disabled={webhookTestLoading}
                      data-testid="button-test-webhook"
                    >
                      {webhookTestLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Testing...
                        </>
                      ) : (
                        "Test Webhook"
                      )}
                    </Button>
                  )}
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="font-medium mb-3">Events that trigger webhooks</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">Sync Completed</span>
                      <p className="text-muted-foreground text-xs">Triggered when YouTube sync finishes with new compositions</p>
                    </div>
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Active</Badge>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">Conflict Detected</span>
                      <p className="text-muted-foreground text-xs">Triggered when ownership claims exceed 100%</p>
                    </div>
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Active</Badge>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">Insufficient Claims</span>
                      <p className="text-muted-foreground text-xs">Triggered when ownership claims are below 100%</p>
                    </div>
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Active</Badge>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-muted/50 rounded-lg border">
                <h4 className="font-medium mb-2">Webhook Payload Example</h4>
                <p className="text-xs text-muted-foreground mb-2">
                  Each webhook includes song data with direct links to search databases:
                </p>
                <pre className="text-xs bg-background p-3 rounded overflow-x-auto">
{`{
  "event": "sync.completed",
  "timestamp": "2024-12-18T12:00:00Z",
  "data": {
    "syncedCount": 5,
    "compositions": [{
      "title": "Song Title",
      "iswc": "T-123.456.789-0",
      "writers": ["Writer Name"],
      "searchLinks": {
        "songview": "https://songview.com/...",
        "bmi": "https://repertoire.bmi.com/...",
        "ascap": "https://www.ascap.com/...",
        "mlc": "https://portal.themlc.com/..."
      }
    }]
  }
}`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Configure how you receive alerts about your catalog
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between py-3 border-b">
                <div>
                  <div className="font-medium">Conflict Alerts</div>
                  <div className="text-sm text-muted-foreground">
                    Get notified when ownership claims exceed 100%
                  </div>
                </div>
                <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Enabled</Badge>
              </div>
              <div className="flex items-center justify-between py-3 border-b">
                <div>
                  <div className="font-medium">Insufficient Claim Alerts</div>
                  <div className="text-sm text-muted-foreground">
                    Get notified when ownership claims are below 100%
                  </div>
                </div>
                <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Enabled</Badge>
              </div>
              <div className="flex items-center justify-between py-3">
                <div>
                  <div className="font-medium">Sync Notifications</div>
                  <div className="text-sm text-muted-foreground">
                    Get notified when new songs are synced from YouTube
                  </div>
                </div>
                <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Enabled</Badge>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="general" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Manage your account and integration settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-muted rounded-lg">
                <h4 className="font-medium mb-2">Connected Accounts</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span>YouTube Content Manager</span>
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Connected</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>MLC Public API</span>
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">Connected</Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="w-5 h-5" />
                Data Quality Tools
              </CardTitle>
              <CardDescription>
                Repair and improve your catalog data by syncing from YouTube CMS
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-2">
                <div className="p-3 bg-muted rounded-lg text-center">
                  <div className="text-2xl font-bold">{compositions.length}</div>
                  <div className="text-xs text-muted-foreground mt-1">Total Compositions</div>
                </div>
                <div className="p-3 bg-yellow-500/10 rounded-lg text-center">
                  <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{unknownTitleCount}</div>
                  <div className="text-xs text-muted-foreground mt-1">Unknown Titles</div>
                </div>
                <div className="p-3 bg-orange-500/10 rounded-lg text-center">
                  <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{zeroRightsCount}</div>
                  <div className="text-xs text-muted-foreground mt-1">Missing Ownership Data</div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4 p-3 border rounded-lg">
                  <div className="flex items-start gap-3">
                    <Tag className="w-5 h-5 mt-0.5 text-muted-foreground shrink-0" />
                    <div>
                      <div className="font-medium text-sm">Fix Unknown Titles</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Fetches real song names from YouTube CMS for {unknownTitleCount} compositions still showing asset IDs as titles
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fixTitlesMutation.mutate()}
                    disabled={fixTitlesMutation.isPending || unknownTitleCount === 0}
                    data-testid="button-fix-titles"
                  >
                    {fixTitlesMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Tag className="w-4 h-4 mr-2" />
                    )}
                    Fix Titles
                  </Button>
                </div>

                <div className="flex items-start justify-between gap-4 p-3 border rounded-lg">
                  <div className="flex items-start gap-3">
                    <RefreshCw className="w-5 h-5 mt-0.5 text-muted-foreground shrink-0" />
                    <div>
                      <div className="font-medium text-sm">Sync Missing Ownership</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Pulls ownership percentages from YouTube CMS for {zeroRightsCount} compositions with 0% rights. May take a few minutes.
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => bulkSyncOwnershipMutation.mutate()}
                    disabled={bulkSyncOwnershipMutation.isPending || zeroRightsCount === 0}
                    data-testid="button-bulk-sync-ownership"
                  >
                    {bulkSyncOwnershipMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    Sync Ownership
                  </Button>
                </div>

                <div className="flex items-start justify-between gap-4 p-3 border rounded-lg">
                  <div className="flex items-start gap-3">
                    <Users className="w-5 h-5 mt-0.5 text-muted-foreground shrink-0" />
                    <div>
                      <div className="font-medium text-sm">Resolve Claimer Names</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Converts raw YouTube content owner IDs into readable publisher names (e.g., UMG, SME, WMG)
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => resolveClaimersMutation.mutate()}
                    disabled={resolveClaimersMutation.isPending}
                    data-testid="button-resolve-claimers"
                  >
                    {resolveClaimersMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Users className="w-4 h-4 mr-2" />
                    )}
                    Resolve Names
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LibraryBig className="w-5 h-5" />
                MLC Bulk Registration Check
              </CardTitle>
              <CardDescription>
                Check all compositions against the full MLC database to see which are registered under Sovereignty Digital and which are not.
                Takes several minutes depending on catalog size.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                onClick={runMlcBulkCheck}
                disabled={mlcBulkLoading}
                data-testid="button-mlc-bulk-check"
              >
                {mlcBulkLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <LibraryBig className="w-4 h-4 mr-2" />
                    Run Bulk Check
                  </>
                )}
              </Button>

              {mlcBulkResults && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'SD Registered', value: mlcBulkResults.summary.sdRegistered, color: 'text-ownership-complete' },
                      { label: 'In MLC, Not SD', value: mlcBulkResults.summary.inMlcNotSD, color: 'text-amber-500' },
                      { label: 'Not in MLC', value: mlcBulkResults.summary.notFound, color: 'text-muted-foreground' },
                      { label: 'Errors', value: mlcBulkResults.summary.errors, color: 'text-destructive' },
                    ].map(s => (
                      <div key={s.label} className="border rounded-md p-3 text-center">
                        <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                        <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
                      </div>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" onClick={exportMlcCsv} data-testid="button-mlc-export-csv">
                    Export CSV
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="blockchain" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <SiCoinbase className="w-8 h-8 text-blue-500" />
                <div>
                  <CardTitle>Coinbase Blockchain Integration</CardTitle>
                  <CardDescription>
                    Manage blockchain wallets and royalty payments on Base network
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 bg-muted rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Integration Status</span>
                  {coinbaseLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : coinbaseStatus?.configured ? (
                    <Badge className="bg-green-500/20 text-green-700 dark:text-green-400">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Configured
                    </Badge>
                  ) : (
                    <Badge className="bg-yellow-500/20 text-yellow-700 dark:text-yellow-400">
                      <XCircle className="w-3 h-3 mr-1" />
                      Not Configured
                    </Badge>
                  )}
                </div>
                {coinbaseStatus?.network && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Network</span>
                    <span className="font-mono">{coinbaseStatus.network}</span>
                  </div>
                )}
                <p className="text-sm text-muted-foreground">
                  {coinbaseStatus?.message}
                </p>
              </div>

              {!coinbaseStatus?.configured && (
                <div className="p-4 border border-dashed rounded-lg space-y-3">
                  <h4 className="font-medium flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Setup Instructions
                  </h4>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Create a Coinbase Developer Platform (CDP) account at <a href="https://portal.cdp.coinbase.com" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">portal.cdp.coinbase.com</a></li>
                    <li>Create a new API Key for your project</li>
                    <li>Add the following secrets to your Replit environment:
                      <ul className="list-disc list-inside ml-4 mt-1 space-y-1">
                        <li><code className="bg-muted px-1 rounded">COINBASE_CDP_API_KEY_NAME</code> - Your CDP API key name</li>
                        <li><code className="bg-muted px-1 rounded">COINBASE_CDP_PRIVATE_KEY</code> - Your CDP private key</li>
                      </ul>
                    </li>
                    <li>Restart the application to apply changes</li>
                  </ol>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="font-medium flex items-center gap-2">
                  <Wallet className="w-4 h-4" />
                  Blockchain Features
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 border rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <Wallet className="w-4 h-4 text-blue-500" />
                      </div>
                      <span className="font-medium">Wallet Management</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Create and manage blockchain wallets for rights holders to receive royalty payments.
                    </p>
                  </div>
                  <div className="p-4 border rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                        <Link2 className="w-4 h-4 text-green-500" />
                      </div>
                      <span className="font-medium">USDC Payments</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Distribute royalty payments in USDC stablecoin on Base network with low transaction fees.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-blue-500/10 rounded-lg">
                <p className="text-sm">
                  <strong>Coming Soon:</strong> NFT ownership certificates for compositions and automated royalty split payments based on registered ownership percentages.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
