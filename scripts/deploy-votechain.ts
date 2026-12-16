import assert from "node:assert/strict";
import { network } from "hardhat";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();

const LOCAL_CHAIN_ID = 31337n;
const AMOY_CHAIN_ID = 80002n;

if (chainId !== LOCAL_CHAIN_ID && chainId !== AMOY_CHAIN_ID) {
  throw new Error("Kör skriptet på Hardhats lokala nätverk eller Polygon Amoy.");
}

const title = "Vilken dag passar bäst för nästa möte?";
const options = ["Lördag", "Söndag"];

// Kontot som driftsätter kontraktet blir admin i kontraktets constructor.
const contract = await ethers.deployContract("VoteChainLite");
const deployment = contract.deploymentTransaction();

console.log("Nätverks-ID", chainId.toString());
console.log("Transaktion för driftsättning", deployment?.hash);

await contract.waitForDeployment();
console.log("Kontraktsadress", await contract.getAddress());

// Använd blockkedjans tid eftersom createPoll jämför med block.timestamp.
const latestBlock = await ethers.provider.getBlock("latest");
assert.ok(latestBlock, "Kunde inte läsa det senaste blocket.");

const startTime = BigInt(latestBlock.timestamp + 3600);
const endTime = startTime + 86400n;

// createPoll ändrar kontraktets lagrade data och kräver en transaktion.
const createTransaction = await contract.createPoll(
  title,
  options,
  startTime,
  endTime,
);

console.log("Transaktion för testomröstningen", createTransaction.hash);
await createTransaction.wait();

// Varje ny driftsättning börjar med nextPollId = 1.
const pollId = 1n;
const poll = await contract.getPoll(pollId);

// Kontrollera att värdena som lästes tillbaka matchar det vi skickade in.
assert.equal(poll.title, title);
assert.deepEqual([...poll.options], options);
assert.equal(poll.startTime, startTime);
assert.equal(poll.endTime, endTime);

console.log("Omröstning läst och verifierad");
console.log("ID", pollId.toString());
console.log("Rubrik", poll.title);
console.log("Alternativ", [...poll.options].join(", "));
console.log("Start", new Date(Number(poll.startTime) * 1000).toISOString());
console.log("Slut", new Date(Number(poll.endTime) * 1000).toISOString());