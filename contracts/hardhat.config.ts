import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env.local") });

const amoyRpc = process.env.AMOY_RPC_URL || "";
const deployerKey = process.env.DEPLOYER_PRIVATE_KEY || "";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {},
    ...(amoyRpc && deployerKey
      ? {
          amoy: {
            url: amoyRpc,
            accounts: [deployerKey.startsWith("0x") ? deployerKey : `0x${deployerKey}`],
          },
        }
      : {}),
  },
};

export default config;
