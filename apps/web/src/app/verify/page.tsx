"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, FileCheck2, Sparkles } from "lucide-react";
import {
  buildEventLogTree,
  hexToBytes,
  merkleProof,
  sha256Hex,
  verifyProof,
  type MerkleProofStep,
} from "@taptrust/core";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/UiBits";

export default function PublicVerifyPage() {
  const [leafHex, setLeafHex] = useState("");
  const [rootHex, setRootHex] = useState("");
  const [proofJson, setProofJson] = useState("[]");
  const [result, setResult] = useState<boolean | null>(null);
  const [err, setErr] = useState("");

  function loadDemoProof() {
    const sampleHashes = [
      sha256Hex("evt_demo_1:GRANTED:OK"),
      sha256Hex("evt_demo_2:GRANTED:OK"),
      sha256Hex("evt_demo_3:DENIED:ERR_CLAIM_FAIL"),
      sha256Hex("evt_demo_4:GRANTED:OK"),
    ];
    const tree = buildEventLogTree(sampleHashes);
    const proof = merkleProof(tree, 1);
    setLeafHex(sampleHashes[1]!);
    setRootHex(tree.root);
    setProofJson(JSON.stringify(proof, null, 2));
    setResult(null);
    setErr("");
  }

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const proof = JSON.parse(proofJson) as MerkleProofStep[];
      const ok = verifyProof(hexToBytes(leafHex.trim()), proof, rootHex.trim());
      setResult(ok);
    } catch (error) {
      setResult(null);
      setErr(error instanceof Error ? error.message : "Invalid hex or proof JSON.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-[#E8EEF9]">
              <FileCheck2 className="h-6 w-6 text-[#2DD4BF]" /> Public Merkle Inclusion Verifier
            </h1>
            <p className="mt-1 text-sm text-[#93A3BF]">
              100% client-side verification using <code>@taptrust/core</code>. Zero server calls.
            </p>
          </div>
          <button onClick={loadDemoProof} className="tt-btn-secondary py-2 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" /> Load Sample Proof
          </button>
        </div>

        <form onSubmit={handleVerify} className="tt-card space-y-4 p-6">
          <div>
            <label htmlFor="leaf-hash" className="block text-xs font-medium text-[#93A3BF]">
              Event Hash (64 hex chars)
            </label>
            <input
              id="leaf-hash"
              className="tt-input mt-1 font-mono text-xs"
              placeholder="e.g. 9a4f..."
              value={leafHex}
              onChange={(e) => setLeafHex(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="root-hash" className="block text-xs font-medium text-[#93A3BF]">
              Anchored Merkle Root (64 hex chars)
            </label>
            <input
              id="root-hash"
              className="tt-input mt-1 font-mono text-xs"
              placeholder="e.g. 3d7c..."
              value={rootHex}
              onChange={(e) => setRootHex(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="proof-json" className="block text-xs font-medium text-[#93A3BF]">
              Inclusion Proof JSON (<code>[{`{ position: "left"|"right", hash: "..." }`}]</code>)
            </label>
            <textarea
              id="proof-json"
              rows={6}
              className="tt-input mt-1 font-mono text-xs"
              value={proofJson}
              onChange={(e) => setProofJson(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="tt-btn-primary w-full">
            Verify Inclusion Proof
          </button>

          {err ? <div className="text-xs text-red-300">{err}</div> : null}

          {result !== null ? (
            <div
              className={`flex items-center gap-3 rounded-xl border p-4 text-sm font-semibold ${
                result
                  ? "border-[#2DD4BF]/40 bg-[#2DD4BF]/12 text-[#2DD4BF]"
                  : "border-red-400/50 bg-red-500/15 text-red-300"
              }`}
            >
              {result ? (
                <>
                  <CheckCircle2 className="h-6 w-6 shrink-0" />
                  VALID PROOF — This event hash is committed inside the Merkle root.
                </>
              ) : (
                <>
                  <XCircle className="h-6 w-6 shrink-0" />
                  INVALID PROOF — Hash or proof steps do not match the Merkle root.
                </>
              )}
            </div>
          ) : null}
        </form>

        <div className="mt-6 tt-card p-5 text-xs text-[#93A3BF]">
          <div className="flex items-center gap-2 font-semibold text-[#E8EEF9]">
            What is checked? <Badge tone="teal">SHA-256 Domain-Separated</Badge>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Leaf hash computed as <code>SHA-256(0x00 || eventHashBytes)</code>.</li>
            <li>Each internal node computed as <code>SHA-256(0x01 || left || right)</code>.</li>
            <li>Odd tree layers duplicate the trailing node hash.</li>
            <li>Final computed root must match the anchored Merkle root verbatim.</li>
          </ul>
        </div>
      </main>
    </div>
  );
}
