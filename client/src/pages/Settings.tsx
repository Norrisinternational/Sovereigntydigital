import { useState } from "react";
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
import { FileText, Plus, Trash2, ExternalLink, Settings as SettingsIcon, Bell, Upload } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Contract, Composition } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";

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

  const { data: contracts = [], isLoading: contractsLoading } = useQuery<Contract[]>({
    queryKey: ['/api/contracts'],
  });

  const { data: compositions = [] } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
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
          <TabsTrigger value="notifications" data-testid="tab-notifications">
            <Bell className="w-4 h-4 mr-2" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="general" data-testid="tab-general">
            <SettingsIcon className="w-4 h-4 mr-2" />
            General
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

        <TabsContent value="general" className="mt-4">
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
