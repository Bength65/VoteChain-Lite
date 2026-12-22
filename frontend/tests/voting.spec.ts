import { test, expect, type Page } from "@playwright/test";
import {
  Contract,
  ContractFactory,
  JsonRpcProvider,
} from "ethers";

import { readFile } from "node:fs/promises";

const RPC_URL = "http://127.0.0.1:18545";

const CONTRACT_ADDRESS =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

// Anslut testkoden till den separata lokala blockkedjan.
const provider = new JsonRpcProvider(RPC_URL);

let voterAddress: string;
let outsiderAddress: string;

// Den här funktionen simulerar en plånboksanslutning.
// Riktiga transaktioner skickas till den lokala Hardhat-kedjan.
async function installTestWallet(
  page: Page,
  address: string,
  rejectFirstVote = false,
) {

  await page.addInitScript(
    ({ rpcUrl, walletAddress, rejectFirstVote }) => {

      let rejectNextTransaction = rejectFirstVote;

      const wallet = {

        async request({
          method,
          params = [],
        }: {
          method: string;
          params?: unknown[];
        }) {

          // Simulera det konto som plånboken har anslutit.
          if (
            method === "eth_accounts" ||
            method === "eth_requestAccounts"
          ) {
            return [walletAddress];
          }

          // Simulera att användaren avvisar en transaktion.
          if (
            method === "eth_sendTransaction" &&
            rejectNextTransaction
          ) {

            rejectNextTransaction = false;

            throw Object.assign(
              new Error("User rejected the request"),
              { code: 4001 },
            );
          }

          // Övriga anrop skickas till den lokala testkedjan.
          const response = await fetch(rpcUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method,
              params,
            }),
          });

          const data = await response.json();

          if (data.error) {
            throw Object.assign(
              new Error(data.error.message),
              {
                code: data.error.code,
                data: data.error.data,
              },
            );
          }

          return data.result;
        },
      };

      // Gör testplånboken tillgänglig för Ethers BrowserProvider.
      Object.defineProperty(window, "ethereum", {
        value: wallet,
        configurable: true,
      });

    },
    {
      rpcUrl: RPC_URL,
      walletAddress: address,
      rejectFirstVote,
    },
  );
}

// Skapa testdata innan webbläsartesterna startar.
test.beforeAll(async () => {

  // Säkerställ att testet körs mot det lokala nätverket.
  const { chainId } = await provider.getNetwork();

  expect(chainId).toBe(31337n);

  const admin = await provider.getSigner(0);
  const voter = await provider.getSigner(1);
  const secondVoter = await provider.getSigner(2);
  const outsider = await provider.getSigner(3);

  voterAddress = await voter.getAddress();
  outsiderAddress = await outsider.getAddress();

  // Läs det kompilerade Solidity-kontraktet.
  const artifact = JSON.parse(
    await readFile(
      new URL(
        "../../artifacts/contracts/VoteChainLite.sol/VoteChainLite.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

  // Om testprocessen startas om, återanvänd testkontraktet.
  if ((await provider.getCode(CONTRACT_ADDRESS)) !== "0x") {
    return;
  }

  const factory = new ContractFactory(
    artifact.abi,
    artifact.bytecode,
    admin,
  );

  const deployed = await factory.deploy();

  await deployed.waitForDeployment();

  expect(
    (await deployed.getAddress()).toLowerCase(),
  ).toBe(CONTRACT_ADDRESS.toLowerCase());

  const contract = new Contract(
    CONTRACT_ADDRESS,
    artifact.abi,
    admin,
  );

  // Hämta blockkedjans tid.
  const block = await provider.getBlock("latest");

  if (!block) {
    throw new Error("Kunde inte läsa senaste blocket.");
  }

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;

  // Skapa fyra omröstningar för olika testfall.
  const polls = [
    {
      title: "Publik testomröstning",
      start: startTime,
      end: endTime,
    },
    {
      title: "Ska vi ordna en vårträff?",
      start: startTime,
      end: endTime,
    },
    {
      title: "Kommande omröstning",
      start: endTime,
      end: endTime + 3600,
    },
    {
      title: "Avslutad omröstning",
      start: block.timestamp + 120,
      end: block.timestamp + 240,
    },
  ];

  for (const poll of polls) {
    await (
      await contract.createPoll(
        poll.title,
        ["Ja", "Nej"],
        poll.start,
        poll.end,
      )
    ).wait();
  }

  // Ge två väljare rösträtt i den publika testomröstningen.
  await (
    await contract.setVoterEligibility(
      1n,
      voterAddress,
      true,
    )
  ).wait();

  await (
    await contract.setVoterEligibility(
      1n,
      await secondVoter.getAddress(),
      true,
    )
  ).wait();

  // Ge första väljaren rösträtt i omröstning 2.
  await (
    await contract.setVoterEligibility(
      2n,
      voterAddress,
      true,
    )
  ).wait();

  // Flytta testkedjans tid så att omröstning 1 och 2
  // är öppna och omröstning 4 är avslutad.
  await provider.send("evm_setNextBlockTimestamp", [
    startTime,
  ]);

  await provider.send("evm_mine", []);

  // Lägg två riktiga röster i omröstning 1.
  const asVoter = new Contract(
    CONTRACT_ADDRESS,
    artifact.abi,
    voter,
  );

  const asSecondVoter = new Contract(
    CONTRACT_ADDRESS,
    artifact.abi,
    secondVoter,
  );

  await (await asVoter.vote(1n, 0n)).wait();
  await (await asSecondVoter.vote(1n, 1n)).wait();

});

test.afterAll(() => {
  provider.destroy();
});

// TEST 1: Publika resultat ska visas utan ansluten plånbok.
test("visar publika resultat utan plånbok", async ({ page }) => {

  await page.goto("/");

  await expect(
    page.getByText("Ingen plånbok ansluten.", { exact: true }),
  ).toBeVisible();

  await page.getByLabel("Omröstnings-ID", { exact: true })
    .last()
    .fill("1");

  await page.getByRole("button", {
    name: "Visa resultat",
  }).click();

  await expect(
    page.getByRole("heading", {
      name: "Publik testomröstning",
    }),
  ).toBeVisible();

  // Två registrerade röster.
  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("2");

  // Ja och Nej har en röst var, alltså 50 procent.
  await expect(
    page.locator(".result-option").filter({ hasText: "Ja" }),
  ).toContainText("50 %");

  await expect(
    page.locator(".result-option").filter({ hasText: "Nej" }),
  ).toContainText("50 %");

});

// TEST 2: Kontrollera alla tre omröstningsstatusar.
test("visar korrekt omröstningsstatus", async ({ page }) => {

  await page.goto("/");

  const input = page.locator("#results-poll-id");

  const button = page.getByRole("button", {
    name: "Visa resultat",
  });

  // Pågående.
  await input.fill("1");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Pågående");

  // Kommande.
  await input.fill("3");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Kommande");

  // Avslutad.
  await input.fill("4");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Avslutad");

});

// TEST 3: Hantera en omröstning som inte finns.
test("visar felmeddelande för okänd omröstning", async ({ page }) => {

  await page.goto("/");

  await page.locator("#results-poll-id").fill("999");

  await page.getByRole("button", {
    name: "Visa resultat",
  }).click();

  await expect(
    page.locator(".results-message"),
  ).toHaveText("Omröstningen finns inte.");

});

// TEST 4: Testa hela röstningsflödet.
test("ansluter, avbryter, röstar och verifierar resultatet", async ({ page }) => {

  // Den första rösttransaktionen ska avvisas.
  await installTestWallet(page, voterAddress, true);

  await page.goto("/");

  await page.getByRole("button", {
    name: "Anslut plånbok",
  }).click();

  await expect(
    page.getByText("Plånboken är ansluten."),
  ).toBeVisible();

  await page.locator("#poll-id").fill("2");

  await page.getByRole("button", {
    name: "Hämta omröstning",
  }).click();

  await expect(
    page.getByText("Röstberättigad", { exact: true }),
  ).toBeVisible();

  // Hämta resultatet före röstningen.
  await page.locator("#results-poll-id").fill("2");

  await page.getByRole("button", {
    name: "Visa resultat",
  }).click();

  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("0");

  await page.getByRole("radio", {
    name: "Ja",
    exact: true,
  }).check();

  const voteButton = page.getByRole("button", {
    name: "Skicka min röst",
  });

  // Första försöket avbryts i testplånboken.
  await voteButton.click();

  await expect(
    page.getByText("Du avbröt transaktionen."),
  ).toBeVisible();

  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("0");

  // Pausa automatisk blockproduktion för att kunna
  // kontrollera den väntande transaktionen.
  await provider.send("evm_setAutomine", [false]);

  try {

    // Andra försöket godkänns i testplånboken.
    await voteButton.click();

    await expect(
      page.getByRole("heading", {
        name: "Väntar på bekräftelse",
      }),
    ).toBeVisible();

    await expect(
      page.locator(".transaction-hash"),
    ).toBeVisible();

    // Skapa nu blocket som bekräftar rösten.
    await provider.send("evm_mine", []);

    await expect(
      page.getByText("Din röst har registrerats!"),
    ).toBeVisible();

  } finally {

    // Aktivera alltid automatisk blockproduktion igen.
    await provider.send("evm_setAutomine", [true]);

  }

  // Resultatvyn ska uppdateras automatiskt.
  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("1");

  await expect(
    page.locator(".result-option").filter({ hasText: "Ja" }),
  ).toContainText("100 %");

  // Kontrollera att ytterligare en röst förhindras.
  await expect(voteButton).toBeDisabled();

  // Ladda om sidan för att verifiera att rösten finns kvar.
  await page.reload();

  await page.getByRole("button", {
    name: "Anslut plånbok",
  }).click();

  await page.locator("#poll-id").fill("2");

  await page.getByRole("button", {
    name: "Hämta omröstning",
  }).click();

  await expect(
    page.getByText("Du har redan röstat", { exact: true }),
  ).toBeVisible();

  await expect(voteButton).toBeDisabled();

});

// TEST 5: En obehörig väljare får inte rösta.
test("inaktiverar röstknappen för obehöriga väljare", async ({ page }) => {

  await installTestWallet(page, outsiderAddress);

  await page.goto("/");

  await page.getByRole("button", {
    name: "Anslut plånbok",
  }).click();

  await page.locator("#poll-id").fill("2");

  await page.getByRole("button", {
    name: "Hämta omröstning",
  }).click();

  await expect(
    page.getByText("Saknar rösträtt", { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByRole("button", {
      name: "Skicka min röst",
    }),
  ).toBeDisabled();

});