import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

export default defineConfig({

  // Här ligger våra automatiska frontendtester.
  testDir: "./tests",

  // Kör testerna i ordning eftersom de använder
  // samma lokala testkedja.
  workers: 1,

  // Tillåt maximalt 60 sekunder per test.
  timeout: 60000,

  expect: {
    timeout: 20000,
  },

  reporter: "list",

  use: {
    baseURL: "http://127.0.0.1:5174",
    browserName: "chromium",

    // Webbläsaren körs i bakgrunden.
    headless: true,

    // Spara en skärmbild om ett test misslyckas.
    screenshot: "only-on-failure",
  },

  // Starta separata servrar för testerna.
  webServer: [

    {
      command: "npx hardhat node --hostname 127.0.0.1 --port 18545",

      // Hardhat ligger i projektets rotmapp.
      cwd: fileURLToPath(new URL("../", import.meta.url)),

      port: 18545,
      reuseExistingServer: false,
      timeout: 60000,
    },

    {
      command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock",

      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,

      // Uppgifterna används bara under testkörningen.
      env: {
        VITE_CHAIN_ID: "31337",
        VITE_RPC_URL: "http://127.0.0.1:18545",
        VITE_CONTRACT_ADDRESS:
          "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      },
    },

  ],

});