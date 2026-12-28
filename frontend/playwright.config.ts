import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

export default defineConfig({

  testDir: "./tests",

  workers: 1,

  timeout: 60000,

  expect: {
    timeout: 20000,
  },

  reporter: "list",

  use: {
    baseURL: "http://127.0.0.1:5174",
    browserName: "chromium",

    headless: true,

    screenshot: "only-on-failure",
  },

  webServer: [

    {
      command: "npx hardhat node --hostname 127.0.0.1 --port 18545",

      cwd: fileURLToPath(new URL("../", import.meta.url)),

      port: 18545,
      reuseExistingServer: false,
      timeout: 60000,
    },

    {
      command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock",

      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,

      env: {
        VITE_CHAIN_ID: "31337",
        VITE_RPC_URL: "http://127.0.0.1:18545",
        VITE_CONTRACT_ADDRESS:
          "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      },
    },

  ],

});