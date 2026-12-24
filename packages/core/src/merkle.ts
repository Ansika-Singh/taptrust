import { bytesToHex, concatBytes, hexToBytes, sha256, utf8ToBytes } from "./crypto.js";

const LEAF_PREFIX = new Uint8Array([0x00]);
const NODE_PREFIX = new Uint8Array([0x01]);

export function hashLeaf(data: Uint8Array | string): Uint8Array {
  const raw = typeof data === "string" ? utf8ToBytes(data) : data;
  return sha256(concatBytes([LEAF_PREFIX, raw]));
}

export function hashNode(left: Uint8Array, right: Uint8Array): Uint8Array {
  return sha256(concatBytes([NODE_PREFIX, left, right]));
}

export interface MerkleProofStep {
  position: "left" | "right";
  hash: string; // hex
}

export interface MerkleTree {
  leaves: string[]; // hex leaf hashes
  layers: Uint8Array[][];
  root: string; // hex root
}

const EMPTY_ROOT = "0".repeat(64);

export function buildTree(items: (Uint8Array | string)[], options?: { sort?: boolean }): MerkleTree {
  if (items.length === 0) {
    return {
      leaves: [],
      layers: [],
      root: EMPTY_ROOT,
    };
  }

  let leafHashes = items.map((item) => hashLeaf(item));
  if (options?.sort) {
    leafHashes = [...leafHashes].sort((a, b) => bytesToHex(a).localeCompare(bytesToHex(b)));
  }

  const layers: Uint8Array[][] = [leafHashes];
  let current = leafHashes;

  while (current.length > 1) {
    const next: Uint8Array[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i]!;
      const right = i + 1 < current.length ? current[i + 1]! : left; // odd node duplicates itself
      next.push(hashNode(left, right));
    }
    layers.push(next);
    current = next;
  }

  return {
    leaves: leafHashes.map(bytesToHex),
    layers,
    root: bytesToHex(current[0]!),
  };
}

export function merkleRoot(items: (Uint8Array | string)[], options?: { sort?: boolean }): string {
  return buildTree(items, options).root;
}

export function merkleProof(tree: MerkleTree, index: number): MerkleProofStep[] {
  if (tree.layers.length === 0) {
    throw new Error("Cannot generate proof for empty tree");
  }
  if (index < 0 || index >= tree.leaves.length) {
    throw new Error(`Leaf index ${index} out of bounds`);
  }

  const proof: MerkleProofStep[] = [];
  let idx = index;

  for (let level = 0; level < tree.layers.length - 1; level++) {
    const layer = tree.layers[level]!;
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < layer.length ? idx + 1 : idx;
    const siblingHash = layer[siblingIdx]!;
    proof.push({
      position: isRight ? "left" : "right",
      hash: bytesToHex(siblingHash),
    });
    idx = Math.floor(idx / 2);
  }

  return proof;
}

export function verifyProof(
  leafData: Uint8Array | string,
  proof: MerkleProofStep[],
  expectedRoot: string,
): boolean {
  try {
    let computed = hashLeaf(leafData);
    for (const step of proof) {
      const sibling = hexToBytes(step.hash);
      if (sibling.length !== 32) return false;
      computed =
        step.position === "left" ? hashNode(sibling, computed) : hashNode(computed, sibling);
    }
    return bytesToHex(computed) === expectedRoot.toLowerCase();
  } catch {
    return false;
  }
}

export function buildRevocationRoot(revokedIds: string[]): string {
  const sortedIds = [...new Set(revokedIds)].sort();
  return merkleRoot(sortedIds.map((id) => utf8ToBytes(id)), { sort: true });
}

export function buildEventLogTree(eventHashesHex: string[]): MerkleTree {
  return buildTree(eventHashesHex.map((h) => hexToBytes(h)), { sort: false });
}
