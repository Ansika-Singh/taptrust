"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserPlus, Ban, RefreshCw, Copy, Check } from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { Badge, formatTimestamp } from "@/components/UiBits";

interface InviteRow {
  token: string;
  group: string;
  deviceIds: string[];
  kind: "member" | "guest";
  maxUses: number;
  uses: number;
  expiresAt: number;
}

interface GrantRow {
  id: string;
  group: string;
  deviceIds: string[];
  holderPubHash: string;
  nbf: number;
  exp: number;
  revokedAt: number | null;
  revokedReason: string | null;
}

export default function OwnerMembersPage() {
  const router = useRouter();
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [grants, setGrants] = useState<GrantRow[]>([]);
  const [group, setGroup] = useState("hostel-a");
  const [kind, setKind] = useState<"member" | "guest">("member");
  const [msg, setMsg] = useState("");
  const [copiedToken, setCopiedToken] = useState("");

  const load = useCallback(async () => {
    const [invRes, grRes] = await Promise.all([
      fetch("/api/owner/invites"),
      fetch("/api/owner/grants"),
    ]);
    if (invRes.status === 401 || grRes.status === 401) {
      router.replace("/owner");
      return;
    }
    const invJson = await invRes.json();
    const grJson = await grRes.json();
    setInvites(invJson.invites || []);
    setGrants(grJson.grants || []);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group,
        kind,
        maxUses: kind === "guest" ? 1 : 10,
        deviceIds: group === "hostel-a" ? ["dev_hostel_gate"] : [],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setMsg(`Created invite: ${data.invite.token} (${data.joinPath})`);
      await load();
    }
  }

  async function revokeGrant(id: string) {
    const res = await fetch(`/api/owner/grants/${id}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Revoked from Owner Dashboard" }),
    });
    if (res.ok) {
      const data = await res.json();
      setMsg(
        `Grant revoked! Published revocation snapshot v${data.revocationVersion} (tx: ${data.txId}).`,
      );
      await load();
    }
  }

  async function publishRevocation() {
    const res = await fetch("/api/owner/revocations/publish", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setMsg(`Published revocation snapshot v${data.snapshot.version} (tx: ${data.txId}).`);
    }
  }

  return (
    <OwnerShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EEF9]">Members, Invites &amp; Revocation</h1>
          <p className="text-sm text-[#93A3BF]">
            Issue group access grants via invite links and revoke them immediately.
          </p>
        </div>
        <button onClick={publishRevocation} className="tt-btn-secondary text-xs">
          <RefreshCw className="h-3.5 w-3.5 text-[#FBBF24]" /> Publish Revocation Snapshot
        </button>
      </div>

      {msg ? (
        <div className="mb-4 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-4 py-2.5 text-xs text-[#2DD4BF]">
          {msg}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Create Invite */}
        <div className="tt-card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
            <UserPlus className="h-4 w-4 text-[#A78BFA]" /> Create Invite Link
          </h2>
          <form onSubmit={createInvite} className="mt-3 flex flex-wrap gap-2">
            <input
              className="tt-input flex-1"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              placeholder="Group (e.g. hostel-a)"
              required
            />
            <select
              className="tt-input w-32"
              value={kind}
              onChange={(e) => setKind(e.target.value as "member" | "guest")}
            >
              <option value="member">Member</option>
              <option value="guest">Guest (1x)</option>
            </select>
            <button type="submit" className="tt-btn-primary text-xs">
              Generate
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.token}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#25345A] bg-[#0D1527] p-3 text-xs"
              >
                <div>
                  <code className="font-semibold text-[#2DD4BF]">{inv.token}</code>
                  <div className="mt-0.5 text-[#93A3BF]">
                    group: <code>{inv.group}</code> · {inv.uses}/{inv.maxUses} used
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="violet">{inv.kind}</Badge>
                  <button
                    onClick={() => {
                      const url = `${window.location.origin}/wallet/join?token=${inv.token}`;
                      navigator.clipboard.writeText(url).catch(() => {});
                      setCopiedToken(inv.token);
                      setTimeout(() => setCopiedToken(""), 1500);
                    }}
                    className="tt-btn-secondary px-2 py-1 text-[11px]"
                  >
                    {copiedToken === inv.token ? (
                      <Check className="h-3 w-3 text-[#2DD4BF]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy Link
                  </button>
                  <Link
                    href={`/wallet/join?token=${inv.token}`}
                    className="text-[#A78BFA] hover:underline"
                  >
                    Open
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Grants */}
        <div className="tt-card p-5">
          <h2 className="text-base font-semibold text-[#E8EEF9]">
            Issued Grants ({grants.length})
          </h2>
          <p className="mt-1 text-xs text-[#93A3BF]">
            Only hashed holder public keys are stored (zero names or PII).
          </p>

          <div className="mt-3 max-h-96 space-y-2 overflow-auto">
            {grants.length === 0 ? (
              <div className="rounded-xl border border-[#25345A] bg-[#0D1527] p-4 text-center text-xs text-[#93A3BF]">
                No grants accepted yet. Open an invite link in your Wallet to receive one.
              </div>
            ) : (
              grants.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#25345A] bg-[#0D1527] p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#E8EEF9]">{g.group}</span>
                      <Badge tone={g.revokedAt ? "red" : "teal"}>
                        {g.revokedAt ? "REVOKED" : "ACTIVE"}
                      </Badge>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#6E80A3]">
                      id: {g.id.slice(0, 12)}… · holder: {g.holderPubHash.slice(0, 10)}…
                    </div>
                    <div className="text-[11px] text-[#6E80A3]">
                      Exp: {formatTimestamp(g.exp)}
                    </div>
                  </div>
                  {!g.revokedAt ? (
                    <button
                      onClick={() => revokeGrant(g.id)}
                      className="tt-btn-danger py-1.5 text-xs"
                    >
                      <Ban className="h-3.5 w-3.5" /> Revoke
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </OwnerShell>
  );
}
