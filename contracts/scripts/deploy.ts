import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  if (network.name === "amoy" && (!process.env.AMOY_RPC_URL || !process.env.DEPLOYER_PRIVATE_KEY)) {
    console.log(
      "Skipping Polygon Amoy deployment: AMOY_RPC_URL or DEPLOYER_PRIVATE_KEY is missing.",
    );
    return;
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer signer configured.");
  console.log(`Deploying TapTrustRegistry to ${network.name} with ${deployer.address}...`);

  const Factory = await ethers.getContractFactory("TapTrustRegistry");
  const registry = await Factory.deploy(deployer.address, deployer.address);
  await registry.waitForDeployment();
  const address = await registry.getAddress();

  console.log(`TapTrustRegistry deployed at: ${address}`);

  const docsDir = path.resolve(__dirname, "../../docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const deploymentsPath = path.join(docsDir, "deployments.json");

  let existing: Record<string, unknown> = {};
  if (fs.existsSync(deploymentsPath)) {
    existing = JSON.parse(fs.readFileSync(deploymentsPath, "utf8")) as Record<string, unknown>;
  }
  existing[network.name] = {
    address,
    deployer: deployer.address,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(deploymentsPath, JSON.stringify(existing, null, 2) + "\n");
  console.log(`Recorded deployment in ${deploymentsPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
