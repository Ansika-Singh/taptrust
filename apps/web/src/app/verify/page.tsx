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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#DFDDD4] pb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Independent Audit
            </div>
            <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-bold tracking-tight text-[#141619]">
              <FileCheck2 className="h-7 w-7 text-[#0F5132]" /> Public Merkle Inclusion Verifier
            </h1>
            <p className="mt-1 text-sm text-[#525866]">
              100% client-side verification using <code>@taptrust/core</code>. Zero server calls.
            </p>
          </div>
          <button onClick={loadDemoProof} className="tt-btn-secondary py-2 text-sm">
            <Sparkles className="h-4 w-4 text-[#0F5132]" /> Load Sample Proof
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleVerify} className="tt-card space-y-4 p-6 sm:p-8 lg:col-span-8">
            <div>
              <label htmlFor="leaf-hash" className="block text-sm font-medium text-[#374151]">
                Event Hash (64 hex chars)
              </label>
              <input
                id="leaf-hash"
                className="tt-input mt-1.5 font-mono text-xs"
                placeholder="e.g. 9a4f..."
                value={leafHex}
                onChange={(e) => setLeafHex(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="root-hash" className="block text-sm font-medium text-[#374151]">
                Anchored Merkle Root (64 hex chars)
              </label>
              <input
                id="root-hash"
                className="tt-input mt-1.5 font-mono text-xs"
                placeholder="e.g. 3d7c..."
                value={rootHex}
                onChange={(e) => setRootHex(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="proof-json" className="block text-sm font-medium text-[#374151]">
                Inclusion Proof JSON (<code>[{`{ position: "left"|"right", hash: "..." }`}]</code>)
              </label>
              <textarea
                id="proof-json"
                rows={7}
                className="tt-input mt-1.5 font-mono text-xs"
                value={proofJson}
                onChange={(e) => setProofJson(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="tt-btn-primary w-full py-3 text-base">
              Verify Inclusion Proof
            </button>

            {err ? <div className="text-sm text-[#991B1B]">{err}</div> : null}

            {result !== null ? (
              <div
                className={`flex items-center gap-3 rounded-xl border p-4 text-sm font-semibold ${
                  result
                    ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                    : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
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

          <div className="tt-card-muted p-6 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141619]">What is checked?</h2>
              <Badge tone="teal">SHA-256</Badge>
            </div>
            <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm text-[#4A5160]">
              <li>
                Leaf hash computed as <code>SHA-256(0x00 || eventHashBytes)</code>.
              </li>
              <li>
                Each internal node computed as <code>SHA-256(0x01 || left || right)</code>.
              </li>
              <li>Odd tree layers duplicate the trailing node hash.</li>
              <li>Final computed root must match the anchored Merkle root verbatim.</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
