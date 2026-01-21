import { Coinbase, Wallet } from "@coinbase/coinbase-sdk";

interface WalletInfo {
  id: string;
  address: string;
  networkId: string;
}

interface TransferResult {
  transactionHash: string;
  status: string;
  amount: string;
  asset: string;
  destination: string;
}

export class CoinbaseService {
  private isConfigured: boolean = false;
  private networkId: string = "base-mainnet";

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    const apiKeyName = process.env.COINBASE_CDP_API_KEY_NAME;
    const privateKey = process.env.COINBASE_CDP_PRIVATE_KEY;

    if (apiKeyName && privateKey) {
      try {
        // Use the static configure method per official docs
        Coinbase.configure({
          apiKeyName,
          privateKey: privateKey.replace(/\\n/g, '\n'),
        });
        this.isConfigured = true;
        console.log("[Coinbase] SDK initialized successfully");
      } catch (error: any) {
        console.error("[Coinbase] Failed to initialize:", error.message);
        this.isConfigured = false;
      }
    } else {
      console.log("[Coinbase] Not configured - missing API credentials");
    }
  }

  isReady(): boolean {
    return this.isConfigured;
  }

  getStatus(): { configured: boolean; network: string; message: string } {
    return {
      configured: this.isConfigured,
      network: this.networkId,
      message: this.isConfigured 
        ? "Coinbase CDP SDK is configured and ready"
        : "Coinbase CDP SDK not configured - add COINBASE_CDP_API_KEY_NAME and COINBASE_CDP_PRIVATE_KEY secrets"
    };
  }

  async createWallet(): Promise<WalletInfo> {
    if (!this.isConfigured) {
      throw new Error("Coinbase SDK not configured");
    }

    try {
      const wallet = await Wallet.create({ networkId: this.networkId });
      const address = await wallet.getDefaultAddress();
      
      return {
        id: wallet.getId() || "",
        address: address?.getId() || "",
        networkId: this.networkId
      };
    } catch (error: any) {
      console.error("[Coinbase] Failed to create wallet:", error);
      throw new Error(`Failed to create wallet: ${error.message}`);
    }
  }

  async getWallet(walletId: string): Promise<WalletInfo | null> {
    if (!this.isConfigured) {
      throw new Error("Coinbase SDK not configured");
    }

    try {
      const wallet = await Wallet.fetch(walletId);
      if (!wallet) return null;
      
      const address = await wallet.getDefaultAddress();
      
      return {
        id: wallet.getId() || "",
        address: address?.getId() || "",
        networkId: this.networkId
      };
    } catch (error: any) {
      console.error("[Coinbase] Failed to fetch wallet:", error);
      return null;
    }
  }

  async listWallets(): Promise<WalletInfo[]> {
    if (!this.isConfigured) {
      throw new Error("Coinbase SDK not configured");
    }

    try {
      const response = await Wallet.listWallets();
      const wallets: WalletInfo[] = [];
      
      for (const wallet of response.data) {
        const address = await wallet.getDefaultAddress();
        wallets.push({
          id: wallet.getId() || "",
          address: address?.getId() || "",
          networkId: this.networkId
        });
      }
      
      return wallets;
    } catch (error: any) {
      console.error("[Coinbase] Failed to list wallets:", error);
      throw new Error(`Failed to list wallets: ${error.message}`);
    }
  }

  async transferUSDC(
    fromWalletId: string, 
    toAddress: string, 
    amount: number
  ): Promise<TransferResult> {
    if (!this.isConfigured) {
      throw new Error("Coinbase SDK not configured");
    }

    try {
      const wallet = await Wallet.fetch(fromWalletId);
      if (!wallet) {
        throw new Error("Source wallet not found");
      }

      let transfer = await wallet.createTransfer({
        amount,
        assetId: "usdc",
        destination: toAddress,
      });

      transfer = await transfer.wait();

      return {
        transactionHash: transfer.getTransactionHash() || "",
        status: transfer.getStatus() || "unknown",
        amount: amount.toString(),
        asset: "USDC",
        destination: toAddress
      };
    } catch (error: any) {
      console.error("[Coinbase] Transfer failed:", error);
      throw new Error(`Transfer failed: ${error.message}`);
    }
  }

  async getWalletBalance(walletId: string): Promise<{ asset: string; balance: string }[]> {
    if (!this.isConfigured) {
      throw new Error("Coinbase SDK not configured");
    }

    try {
      const wallet = await Wallet.fetch(walletId);
      if (!wallet) {
        throw new Error("Wallet not found");
      }

      const balances = await wallet.listBalances();
      const result: { asset: string; balance: string }[] = [];
      
      for (const [asset, balance] of Object.entries(balances)) {
        result.push({
          asset: asset.toUpperCase(),
          balance: balance.toString()
        });
      }
      
      return result;
    } catch (error: any) {
      console.error("[Coinbase] Failed to get balance:", error);
      throw new Error(`Failed to get balance: ${error.message}`);
    }
  }
}

export const coinbaseService = new CoinbaseService();
