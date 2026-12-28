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

const provider = new JsonRpcProvider(RPC_URL);

let voterAddress: string;
let outsiderAddress: string;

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

          if (
            method === "eth_accounts" ||
            method === "eth_requestAccounts"
          ) {
            return [walletAddress];
          }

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

test.beforeAll(async () => {

  const { chainId } = await provider.getNetwork();

  expect(chainId).toBe(31337n);

  const admin = await provider.getSigner(0);
  const voter = await provider.getSigner(1);
  const secondVoter = await provider.getSigner(2);
  const outsider = await provider.getSigner(3);

  voterAddress = await voter.getAddress();
  outsiderAddress = await outsider.getAddress();

  const artifact = JSON.parse(
    await readFile(
      new URL(
        "../../artifacts/contracts/VoteChainLite.sol/VoteChainLite.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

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

  const block = await provider.getBlock("latest");

  if (!block) {
    throw new Error("Kunde inte läsa senaste blocket.");
  }

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;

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

  await (
    await contract.setVoterEligibility(
      2n,
      voterAddress,
      true,
    )
  ).wait();

  await provider.send("evm_setNextBlockTimestamp", [
    startTime,
  ]);

  await provider.send("evm_mine", []);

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

  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("2");

  await expect(
    page.locator(".result-option").filter({ hasText: "Ja" }),
  ).toContainText("50 %");

  await expect(
    page.locator(".result-option").filter({ hasText: "Nej" }),
  ).toContainText("50 %");

});

test("visar korrekt omröstningsstatus", async ({ page }) => {

  await page.goto("/");

  const input = page.locator("#results-poll-id");

  const button = page.getByRole("button", {
    name: "Visa resultat",
  });

  await input.fill("1");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Pågående");

  await input.fill("3");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Kommande");

  await input.fill("4");
  await button.click();

  await expect(
    page.locator(".result-status"),
  ).toHaveText("Avslutad");

});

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

test("ansluter, avbryter, röstar och verifierar resultatet", async ({ page }) => {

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

  await voteButton.click();

  await expect(
    page.getByText("Du avbröt transaktionen."),
  ).toBeVisible();

  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("0");

  await provider.send("evm_setAutomine", [false]);

  try {

    await voteButton.click();

    await expect(
      page.getByRole("heading", {
        name: "Väntar på bekräftelse",
      }),
    ).toBeVisible();

    await expect(
      page.locator(".transaction-hash"),
    ).toBeVisible();

    await provider.send("evm_mine", []);

    await expect(
      page.getByText("Din röst har registrerats!"),
    ).toBeVisible();

  } finally {

    await provider.send("evm_setAutomine", [true]);

  }

  await expect(
    page.locator(".total-votes strong"),
  ).toHaveText("1");

  await expect(
    page.locator(".result-option").filter({ hasText: "Ja" }),
  ).toContainText("100 %");

  await expect(voteButton).toBeDisabled();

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