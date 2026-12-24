import { canonicalize, GENESIS_PREV_HASH, sha256Hex } from "@taptrust/core";
import { desc } from "drizzle-orm";
import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { polygonAmoy } from "viem/chains";
import { getDb, schema } from "@/db";
import { getServerConfig } from "./env";

export interface AnchorLogInput {
  deviceId: string;
  rootHex: string;
  count: number;
  fromTs: number;
  toTs: number;
}

export interface PublishRevocationInput {
  scope: string;
  version: number;
  rootHex: string;
}

export interface ChainAdapter {
  readonly mode: "simulated" | "onchain";
  anchorLogRoot(input: AnchorLogInput): Promise<{ txId: string; chainMode: "simulated" | "onchain" }>;
  publishRevocationRoot(
    input: PublishRevocationInput,
  ): Promise<{ txId: string; chainMode: "simulated" | "onchain" }>;
}

const REGISTRY_ABI = parseAbi([
  "function anchorLogRoot(bytes32 deviceId, bytes32 root, uint32 count, uint64 fromTs, uint64 toTs)",
  "function publishRevocationRoot(bytes32 scope, uint64 version, bytes32 root)",
]);

function toBytes32Hex(str: string): `0x${string}` {
  return `0x${sha256Hex(str)}`;
}

function normalizeRootBytes32(hex: string): `0x${string}` {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  return `0x${clean.padStart(64, "0").slice(0, 64)}`;
}

async function appendSimulatedLedger(
  kind: "anchor_log" | "revocation_root",
  payload: Record<string, unknown>,
): Promise<string> {
  const db = await getDb();
  const latest = await db
    .select({ hash: schema.chainLedger.hash })
    .from(schema.chainLedger)
    .orderBy(desc(schema.chainLedger.seq))
    .limit(1);

  const prevHash = latest[0]?.hash ?? GENESIS_PREV_HASH;
  const ts = Math.floor(Date.now() / 1000);
  const hash = sha256Hex(canonicalize({ kind, payload, prevHash, ts }));
  const txId = `sim_${hash.slice(0, 24)}`;

  await db.insert(schema.chainLedger).values({
    kind,
    payloadJson: payload,
    prevHash,
    hash,
    txId,
    ts,
  });

  return txId;
}

export class SimulatedChainAdapter implements ChainAdapter {
  readonly mode = "simulated" as const;

  async anchorLogRoot(input: AnchorLogInput) {
    const txId = await appendSimulatedLedger("anchor_log", {
      deviceId: input.deviceId,
      deviceIdHash: sha256Hex(input.deviceId),
      root: input.rootHex,
      count: input.count,
      fromTs: input.fromTs,
      toTs: input.toTs,
    });
    return { txId, chainMode: "simulated" as const };
  }

  async publishRevocationRoot(input: PublishRevocationInput) {
    const txId = await appendSimulatedLedger("revocation_root", {
      scope: input.scope,
      scopeHash: sha256Hex(input.scope),
      version: input.version,
      root: input.rootHex,
    });
    return { txId, chainMode: "simulated" as const };
  }
}

export class ViemChainAdapter implements ChainAdapter {
  readonly mode = "onchain" as const;
  private rpcUrl: string;
  private privateKey: `0x${string}`;
  private address: `0x${string}`;

  constructor(rpcUrl: string, privateKey: string, address: string) {
    this.rpcUrl = rpcUrl;
    this.privateKey = (privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`) as `0x${string}`;
    this.address = address as `0x${string}`;
  }

  private clients() {
    const account = privateKeyToAccount(this.privateKey);
    const transport = http(this.rpcUrl);
    return {
      publicClient: createPublicClient({ chain: polygonAmoy, transport }),
      walletClient: createWalletClient({ account, chain: polygonAmoy, transport }),
    };
  }

  async anchorLogRoot(input: AnchorLogInput) {
    const { walletClient, publicClient } = this.clients();
    const txHash = await walletClient.writeContract({
      address: this.address,
      abi: REGISTRY_ABI,
      functionName: "anchorLogRoot",
      args: [
        toBytes32Hex(input.deviceId),
        normalizeRootBytes32(input.rootHex),
        input.count,
        BigInt(input.fromTs),
        BigInt(input.toTs),
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash: txHash });
    return { txId: txHash, chainMode: "onchain" as const };
  }

  async publishRevocationRoot(input: PublishRevocationInput) {
    const { walletClient, publicClient } = this.clients();
    const txHash = await walletClient.writeContract({
      address: this.address,
      abi: REGISTRY_ABI,
      functionName: "publishRevocationRoot",
      args: [
        toBytes32Hex(input.scope),
        BigInt(input.version),
        normalizeRootBytes32(input.rootHex),
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash: txHash });
    return { txId: txHash, chainMode: "onchain" as const };
  }
}

export function getChainAdapter(): ChainAdapter {
  const cfg = getServerConfig();
  if (cfg.chainMode === "onchain" && cfg.amoyRpcUrl && cfg.deployerPrivateKey && cfg.registryAddress) {
    return new ViemChainAdapter(cfg.amoyRpcUrl, cfg.deployerPrivateKey, cfg.registryAddress);
  }
  return new SimulatedChainAdapter();
}

export function explorerUrlForTx(txId: string, chainMode: "simulated" | "onchain"): string | null {
  if (chainMode === "onchain" && txId.startsWith("0x")) {
    return `https://amoy.polygonscan.com/tx/${txId}`;
  }
  return null;
}
