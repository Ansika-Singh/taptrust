import { expect } from "chai";
import { ethers } from "hardhat";

describe("TapTrustRegistry", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let registry: any;
  let admin: Awaited<ReturnType<typeof ethers.getSigners>>[number];
  let anchorer: Awaited<ReturnType<typeof ethers.getSigners>>[number];
  let stranger: Awaited<ReturnType<typeof ethers.getSigners>>[number];

  const issuerPubKey1 = ethers.sha256(ethers.toUtf8Bytes("issuer-key-1"));
  const issuerPubKey2 = ethers.sha256(ethers.toUtf8Bytes("issuer-key-2"));
  const scopeGlobal = ethers.sha256(ethers.toUtf8Bytes("global"));
  const scopeHostel = ethers.sha256(ethers.toUtf8Bytes("hostel-a"));
  const deviceId1 = ethers.sha256(ethers.toUtf8Bytes("dev_hostel_gate"));
  const deviceId2 = ethers.sha256(ethers.toUtf8Bytes("dev_locker_07"));
  const root1 = ethers.sha256(ethers.toUtf8Bytes("merkle-root-1"));
  const root2 = ethers.sha256(ethers.toUtf8Bytes("merkle-root-2"));

  beforeEach(async () => {
    [admin, anchorer, stranger] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("TapTrustRegistry");
    registry = await Factory.deploy(admin.address, anchorer.address);
    await registry.waitForDeployment();
  });

  it("assigns DEFAULT_ADMIN_ROLE and ANCHORER_ROLE correctly", async () => {
    const adminRole = await registry.DEFAULT_ADMIN_ROLE();
    const anchorerRole = await registry.ANCHORER_ROLE();
    expect(await registry.hasRole(adminRole, admin.address)).to.equal(true);
    expect(await registry.hasRole(anchorerRole, anchorer.address)).to.equal(true);
    expect(await registry.hasRole(anchorerRole, stranger.address)).to.equal(false);
  });

  it("allows admin to register an identity issuer and emits event", async () => {
    const expectedKid = ethers.sha256(issuerPubKey1);
    await expect(registry.connect(admin).registerIssuer(issuerPubKey1, "TapTrust Issuer", 1))
      .to.emit(registry, "IssuerRegistered")
      .withArgs(expectedKid, issuerPubKey1, "TapTrust Issuer", 1);

    const issuer = await registry.getIssuer(expectedKid);
    expect(issuer.kid).to.equal(expectedKid);
    expect(issuer.pubKey).to.equal(issuerPubKey1);
    expect(issuer.name).to.equal("TapTrust Issuer");
    expect(issuer.role).to.equal(1);
    expect(issuer.active).to.equal(true);
    expect(issuer.since).to.be.greaterThan(0);
    expect(await registry.issuerCount()).to.equal(1);
  });

  it("allows registering a grant issuer (role 2)", async () => {
    const expectedKid = ethers.sha256(issuerPubKey2);
    await registry.connect(admin).registerIssuer(issuerPubKey2, "Dreamers Owner Issuer", 2);
    const issuer = await registry.getIssuer(expectedKid);
    expect(issuer.role).to.equal(2);
    expect(issuer.active).to.equal(true);
  });

  it("rejects registerIssuer from non-admin", async () => {
    await expect(
      registry.connect(stranger).registerIssuer(issuerPubKey1, "Rogue", 1),
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("rejects registerIssuer with anchorer-only account", async () => {
    await expect(
      registry.connect(anchorer).registerIssuer(issuerPubKey1, "Anchorer", 1),
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("rejects duplicate issuer registration", async () => {
    await registry.connect(admin).registerIssuer(issuerPubKey1, "Issuer A", 1);
    const kid = ethers.sha256(issuerPubKey1);
    await expect(
      registry.connect(admin).registerIssuer(issuerPubKey1, "Issuer A Again", 1),
    )
      .to.be.revertedWithCustomError(registry, "DuplicateIssuer")
      .withArgs(kid);
  });

  it("rejects invalid role and zero public key", async () => {
    await expect(
      registry.connect(admin).registerIssuer(ethers.ZeroHash, "Zero", 1),
    ).to.be.revertedWithCustomError(registry, "InvalidPublicKey");
    await expect(
      registry.connect(admin).registerIssuer(issuerPubKey1, "Bad Role", 3),
    ).to.be.revertedWithCustomError(registry, "InvalidRole");
  });

  it("allows admin to deactivate an issuer and emits event", async () => {
    await registry.connect(admin).registerIssuer(issuerPubKey1, "Issuer A", 1);
    const kid = ethers.sha256(issuerPubKey1);
    await expect(registry.connect(admin).deactivateIssuer(kid))
      .to.emit(registry, "IssuerDeactivated")
      .withArgs(kid);
    expect((await registry.getIssuer(kid)).active).to.equal(false);
  });

  it("rejects deactivating missing, already inactive, or unauthorized issuer", async () => {
    const missingKid = ethers.sha256(issuerPubKey1);
    await expect(
      registry.connect(admin).deactivateIssuer(missingKid),
    ).to.be.revertedWithCustomError(registry, "IssuerNotFound");

    await registry.connect(admin).registerIssuer(issuerPubKey1, "Issuer A", 1);
    await expect(
      registry.connect(stranger).deactivateIssuer(missingKid),
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");

    await registry.connect(admin).deactivateIssuer(missingKid);
    await expect(
      registry.connect(admin).deactivateIssuer(missingKid),
    ).to.be.revertedWithCustomError(registry, "IssuerAlreadyInactive");
  });

  it("publishes revocation root with strictly increasing version per scope", async () => {
    await expect(registry.connect(anchorer).publishRevocationRoot(scopeGlobal, 1, root1))
      .to.emit(registry, "RevocationRootPublished")
      .withArgs(scopeGlobal, 1, root1);

    const rec1 = await registry.latestRevocation(scopeGlobal);
    expect(rec1.version).to.equal(1);
    expect(rec1.root).to.equal(root1);
    expect(rec1.ts).to.be.greaterThan(0);

    await registry.connect(anchorer).publishRevocationRoot(scopeGlobal, 2, root2);
    expect((await registry.latestRevocation(scopeGlobal)).version).to.equal(2);

    // Different scope starts independently
    await registry.connect(anchorer).publishRevocationRoot(scopeHostel, 1, root2);
    expect((await registry.latestRevocation(scopeHostel)).version).to.equal(1);
  });

  it("rejects non-increasing revocation versions", async () => {
    await registry.connect(anchorer).publishRevocationRoot(scopeGlobal, 5, root1);
    await expect(
      registry.connect(anchorer).publishRevocationRoot(scopeGlobal, 5, root2),
    ).to.be.revertedWithCustomError(registry, "InvalidVersion");
    await expect(
      registry.connect(anchorer).publishRevocationRoot(scopeGlobal, 4, root2),
    ).to.be.revertedWithCustomError(registry, "InvalidVersion");
  });

  it("rejects publishRevocationRoot from unauthorized caller", async () => {
    await expect(
      registry.connect(stranger).publishRevocationRoot(scopeGlobal, 1, root1),
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("anchors log roots and enumerates them per device", async () => {
    await expect(registry.connect(anchorer).anchorLogRoot(deviceId1, root1, 10, 1000, 2000))
      .to.emit(registry, "LogRootAnchored")
      .withArgs(deviceId1, root1, 10, 1000, 2000);

    await registry.connect(anchorer).anchorLogRoot(deviceId1, root2, 5, 2001, 3000);
    await registry.connect(anchorer).anchorLogRoot(deviceId2, root1, 3, 1500, 1600);

    expect(await registry.anchorCount(deviceId1)).to.equal(2);
    expect(await registry.anchorCount(deviceId2)).to.equal(1);

    const a0 = await registry.getAnchor(deviceId1, 0);
    expect(a0.root).to.equal(root1);
    expect(a0.count).to.equal(10);
    expect(a0.fromTs).to.equal(1000);
    expect(a0.toTs).to.equal(2000);
    expect(a0.ts).to.be.greaterThan(0);

    const a1 = await registry.getAnchor(deviceId1, 1);
    expect(a1.root).to.equal(root2);
    expect(a1.count).to.equal(5);
  });

  it("rejects empty batches, invalid time ranges, and unauthorized anchors", async () => {
    await expect(
      registry.connect(anchorer).anchorLogRoot(deviceId1, root1, 0, 1000, 2000),
    ).to.be.revertedWithCustomError(registry, "EmptyBatch");

    await expect(
      registry.connect(anchorer).anchorLogRoot(deviceId1, root1, 5, 3000, 2000),
    ).to.be.revertedWithCustomError(registry, "InvalidTimeRange");

    await expect(
      registry.connect(stranger).anchorLogRoot(deviceId1, root1, 5, 1000, 2000),
    ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
  });

  it("keeps anchorLogRoot gas usage reasonable (< 200k gas)", async () => {
    const tx = await registry.connect(anchorer).anchorLogRoot(deviceId1, root1, 25, 1000, 5000);
    const receipt = await tx.wait();
    expect(receipt?.gasUsed).to.be.lessThan(200_000n);
  });
});
